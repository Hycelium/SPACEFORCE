import {
  AI_DOUBLE_EDGED_APPEAL,
  CANDIDATES_PER_BALLOT,
  DOUBLE_EDGED_ODDS,
  ELECTIONS_PER_TURN,
  HOME_SHIP_PLATFORMS,
  LEGACY,
  LOYALTY_RANGE,
  PLATFORMS,
  QUALITY_CURVE,
  RACES,
  SUPPORT_RANGE,
  TRAIT_COUNT_ODDS,
  TRAITS,
  UNREST_KEPT_BY_NEW_LEADER,
  type PlatformId,
  type RaceId,
  type TraitId,
} from '../data'
import { aiPickCandidate } from './aiVote'
import { rollFlavor } from './candidateFlavor'
import { leaderPower, legacyFor } from './leaderPower'
import { applyPlatform, colonyAllocation, termLength } from './platforms'
import { makeGoal } from './promises'
import { colonyAt, colonyRebelling, empireById } from './query'
import type { Rng } from './rng'
import type { Candidate, Colony, Election, Empire, GameState, Leader } from './types'
import { reelectionOutlook } from './unrest'
import { judgeTerm, promiseResult } from './verdict'

export function isHomePlanet(state: GameState, colony: Colony): boolean {
  return empireById(state, colony.ownerId)?.homeStarId === colony.starId
}

function rollQuality(rng: Rng): number {
  const { min, alpha, max } = QUALITY_CURVE
  const raw = min / Math.pow(1 - rng.next(), 1 / alpha)
  return Math.round(Math.min(max, raw) * 100) / 100
}

function rollTraits(rng: Rng): TraitId[] {
  let roll = rng.next()
  let count = 0
  while (count < TRAIT_COUNT_ODDS.length - 1 && roll >= TRAIT_COUNT_ODDS[count]!) {
    roll -= TRAIT_COUNT_ODDS[count]!
    count += 1
  }
  return rng.shuffle(TRAITS.map((trait) => trait.id)).slice(0, count)
}

function makeCandidate(state: GameState, colony: Colony, platform: PlatformId, id: string, face: RaceId, used: Set<string>, rng: Rng): Candidate {
  const traits = platform === 'caretaker' ? [] : rollTraits(rng)
  const support = rng.int(SUPPORT_RANGE[0], SUPPORT_RANGE[1])
  return {
    id,
    ...rollFlavor(rng, used),
    face,
    platform,
    traits,
    support,
    loyalty: rng.int(LOYALTY_RANGE[0], LOYALTY_RANGE[1]),
    quality: platform === 'caretaker' ? 1 : rollQuality(rng),
    doubleEdged: platform !== 'caretaker' && rng.chance(DOUBLE_EDGED_ODDS),
    goal: makeGoal(state, colony, { platform, traits }, support),
  }
}

function ballotPlatforms(home: boolean, rng: Rng): PlatformId[] {
  const pool = PLATFORMS.filter((item) => item.level === 'colony' || (home && item.level === 'home')).map((item) => item.id)
  const picks = rng.shuffle(pool).slice(0, CANDIDATES_PER_BALLOT)
  if (home && !picks.some((id) => HOME_SHIP_PLATFORMS.includes(id))) {
    picks[rng.int(0, picks.length - 1)] = rng.pick(HOME_SHIP_PLATFORMS)
  }
  return picks
}

/** A different portrait for each candidate. One is always the empire's own race. */
function ballotFaces(own: RaceId, rng: Rng): RaceId[] {
  const others = rng.shuffle(RACES.map((race) => race.id).filter((id) => id !== own))
  return rng.shuffle([own, ...others.slice(0, CANDIDATES_PER_BALLOT - 1)])
}

/** The sitting leader's offer for one more term. */
function standAgain(state: GameState, colony: Colony, leader: Leader): Candidate {
  const goal = makeGoal(state, colony, leader, leader.support, { quality: leader.quality, terms: leader.terms + 1 })
  return { ...leader, id: `${colony.starId}-${state.turn}-again`, goal }
}

/** Rolls three candidates with three different platforms. */
export function createElection(state: GameState, colony: Colony, rng: Rng, outgoing = promiseResult(colony)): Election {
  const home = isHomePlanet(state, colony)
  const used = new Set<string>()
  const faces = ballotFaces(empireById(state, colony.ownerId)!.raceId, rng)
  const candidates = ballotPlatforms(home, rng).map((platform, index) =>
    makeCandidate(state, colony, platform, `${colony.starId}-${state.turn}-${index}`, faces[index]!, used, rng),
  )
  const leader = colony.leader
  const incumbent = leader && leader.platform !== 'caretaker' ? standAgain(state, colony, leader) : null
  return { starId: colony.starId, home, candidates, incumbent, outgoing }
}

/** Ends the term: settles the old promise, then rolls the new ballot. */
function openElection(state: GameState, colony: Colony, rng: Rng): Election {
  const outgoing = judgeTerm(state, colony, rng)
  return createElection(state, colony, rng, outgoing)
}

/** The term is fixed here. Population changes only affect the length of the next term. */
export function installLeader(state: GameState, colony: Colony, candidate: Candidate, terms = 1): void {
  const termTurns = termLength(colony.pop)
  colony.leader = { ...candidate, shipsBuilt: 0, researchDone: 0, terms, termTurns }
  colony.nextElectionTurn = state.turn + termTurns
  applyPlatform(state, colony)
}

/** Carries out a vote: another term for the sitting leader, or his retirement and a fresh start. */
function seatWinner(state: GameState, colony: Colony, election: Election, winner: Candidate): void {
  const old = colony.leader
  if (old && winner.id === election.incumbent?.id) {
    installLeader(state, colony, winner, old.terms + 1)
    return
  }
  const legacy = old && old.platform !== 'caretaker' ? legacyFor(old.terms) : 0
  colony.legacy = Math.min(LEGACY.planetMax, colony.legacy + legacy)
  colony.unrest *= UNREST_KEPT_BY_NEW_LEADER
  colony.rebellionIn = null
  installLeader(state, colony, winner)
}

/**
 * Caretakers run new, captured, and migrated colonies until the first vote. The vote lands on a random
 * turn of the first term, so colonies founded together stay out of step.
 */
export function seatCaretaker(state: GameState, colony: Colony, rng: Rng): void {
  const face = empireById(state, colony.ownerId)!.raceId
  installLeader(state, colony, makeCandidate(state, colony, 'caretaker', `${colony.starId}-${state.turn}-care`, face, new Set(), rng))
  colony.nextElectionTurn = state.turn + rng.int(1, termLength(colony.pop))
  colony.unrest = 0
  colony.rebellionIn = null
}

/** Computer empires keep a strong leader while the coming term stays below the unrest where revolts start. */
function holdAiElection(state: GameState, empire: Empire, colony: Colony, rng: Rng): void {
  const election = openElection(state, colony, rng)
  const { incumbent } = election
  const safe = incumbent && colony.rebellionIn === null && reelectionOutlook(colony, empire.trust).risk <= 0
  const field = safe ? [...election.candidates, incumbent] : election.candidates
  const appeal = (item: Candidate) => {
    const output = item === incumbent ? leaderPower({ quality: item.quality, terms: colony.leader!.terms + 1 }) : 1
    return item.doubleEdged ? output * AI_DOUBLE_EDGED_APPEAL : output
  }
  seatWinner(state, colony, election, aiPickCandidate(state, empire, colony, field, (item) => colonyAllocation(colony, empire, item), appeal))
}

/** Home planets vote on turn 1. Computer empires settle theirs at once; the player gets a ballot. */
export function openFirstElections(state: GameState, rng: Rng): void {
  for (const colony of state.colonies) {
    const empire = empireById(state, colony.ownerId)
    if (!empire) continue
    seatCaretaker(state, colony, rng)
    if (empire.isPlayer) state.electionQueue.push(createElection(state, colony, rng))
    else holdAiElection(state, empire, colony, rng)
  }
  state.pendingElection = state.electionQueue.shift() ?? null
}

/**
 * Runs once per turn, after the turn counter advances. Colonies in revolt cannot vote until the revolt ends.
 * Elections over the cap stay due, longest wait first, and the sitting leader stays on.
 */
export function runElections(state: GameState, rng: Rng): void {
  for (const empire of state.empires) {
    const led = state.colonies.filter((colony) => colony.ownerId === empire.id && colony.leader && colony.nextElectionTurn !== null)
    const due = led
      .filter((colony) => colony.nextElectionTurn! <= state.turn && !colonyRebelling(colony))
      .sort((a, b) => a.nextElectionTurn! - b.nextElectionTurn!)
    for (const colony of due.slice(0, ELECTIONS_PER_TURN)) {
      if (empire.isPlayer) state.electionQueue.push(openElection(state, colony, rng))
      else holdAiElection(state, empire, colony, rng)
    }
    if (!empire.isPlayer) continue
    for (const colony of due.slice(ELECTIONS_PER_TURN)) {
      state.events.push({
        id: `vote-delay-${state.turn}-${colony.starId}`,
        turn: state.turn,
        text: `Election delayed on ${colony.name}. ${colony.leader!.name} stays on.`,
        starId: colony.starId,
      })
    }
  }
  if (!state.pendingElection) state.pendingElection = state.electionQueue.shift() ?? null
}

/** The player's vote. Ignored unless it names a candidate on the open ballot. */
export function electCandidate(state: GameState, starId: string, candidateId: string): void {
  const election = state.pendingElection
  if (!election || election.starId !== starId) return
  const winner = [...election.candidates, election.incumbent].find((item) => item?.id === candidateId)
  if (!winner) return
  const colony = colonyAt(state, starId)
  if (colony && colony.ownerId === state.playerId) {
    const again = winner === election.incumbent
    const before = colony.legacy
    seatWinner(state, colony, election, winner)
    const gained = Math.round((colony.legacy - before) * 100)
    state.events.push({
      id: `elected-${state.turn}-${starId}`,
      turn: state.turn,
      text: again
        ? `${winner.name} stays on for term ${colony.leader!.terms} on ${colony.name}.`
        : `${winner.name} now leads ${colony.name}.${gained > 0 ? ` ${election.incumbent!.name} leaves a +${gained}% legacy.` : ''}`,
      starId,
    })
  }
  state.pendingElection = state.electionQueue.shift() ?? null
}

/** v3 saves had no leaders: every colony gets a caretaker and a staggered first vote. */
export function migrateToElections(state: GameState, rng: Rng): void {
  state.pendingElection = null
  state.electionQueue = []
  for (const empire of state.empires) {
    const owned = state.colonies.filter((colony) => colony.ownerId === empire.id)
    const home = owned.find((colony) => colony.name === empire.homeworldName) ?? [...owned].sort((a, b) => b.pop - a.pop)[0]
    empire.homeStarId = home?.starId ?? null
  }
  for (const colony of state.colonies) seatCaretaker(state, colony, rng)
}
