import {
  AI_CAPITAL,
  AI_DOUBLE_EDGED_APPEAL,
  CANDIDATES_PER_BALLOT,
  DOUBLE_EDGED_ODDS,
  ELECTIONS_PER_TURN,
  HOME_SHIP_PLATFORMS,
  LEGACY,
  INFILTRATOR_LOYALTY_MIN,
  LOYALTY_RANGE,
  MACHINE_LOYALTY_MAX,
  PLATFORM_BY_ID,
  QUALITY_CURVE,
  SUPPORT_RANGE,
  TRAIT_COUNT_ODDS,
  TRAITS,
  UNREST_KEPT_BY_NEW_LEADER,
  type PlatformId,
  type RaceId,
  type TraitId,
} from '../data'
import { regularPlatforms, situationalPlatforms } from './eligibility'
import { aiPickCandidate } from './aiVote'
import { rollFlavor } from './candidateFlavor'
import { aiBackWinner } from './capital'
import { leaderPower, legacyFor, nextTerms, termsServed } from './leaderPower'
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

function rollLoyalty(platform: PlatformId, rng: Rng): number {
  const rule = PLATFORM_BY_ID[platform].rule
  if (rule === 'lowLoyalty') return rng.int(LOYALTY_RANGE[0], MACHINE_LOYALTY_MAX)
  if (rule === 'highLoyalty') return rng.int(INFILTRATOR_LOYALTY_MIN, LOYALTY_RANGE[1])
  return rng.int(LOYALTY_RANGE[0], LOYALTY_RANGE[1])
}

function makeCandidate(state: GameState, colony: Colony, platform: PlatformId, id: string, face: RaceId, used: Set<string>, rng: Rng): Candidate {
  const traits = platform === 'caretaker' ? [] : rollTraits(rng)
  const support = rng.int(SUPPORT_RANGE[0], SUPPORT_RANGE[1])
  const alwaysEdged = PLATFORM_BY_ID[platform].rule === 'alwaysDoubleEdged'
  return {
    id,
    ...rollFlavor(rng, used),
    face,
    platform,
    traits,
    support,
    backed: 0,
    loyalty: rollLoyalty(platform, rng),
    quality: platform === 'caretaker' ? 1 : rollQuality(rng),
    doubleEdged: platform !== 'caretaker' && (alwaysEdged || rng.chance(DOUBLE_EDGED_ODDS)),
    goal: makeGoal(state, colony, { platform, traits }, support),
  }
}

function ballotPlatforms(state: GameState, colony: Colony, rng: Rng): PlatformId[] {
  const home = isHomePlanet(state, colony)
  const pool = regularPlatforms(state, colony)
  const picks = rng.shuffle(pool).slice(0, CANDIDATES_PER_BALLOT)
  if (home && !picks.some((id) => HOME_SHIP_PLATFORMS.includes(id))) {
    const ships = HOME_SHIP_PLATFORMS.filter((id) => pool.includes(id))
    if (ships.length > 0) picks[rng.int(0, picks.length - 1)] = rng.pick(ships)
  }
  return picks
}

function pickSituational(state: GameState, colony: Colony, rng: Rng): PlatformId | null {
  const pool = situationalPlatforms(state, colony)
  if (pool.length === 0) return null
  const total = pool.reduce((sum, item) => sum + (item.eligibility.weight ?? 1), 0)
  let roll = rng.next() * total
  for (const item of pool) {
    roll -= item.eligibility.weight ?? 1
    if (roll <= 0) return item.id
  }
  return pool[pool.length - 1]!.id
}

function replaceWeakest(state: GameState, colony: Colony, candidates: Candidate[], situational: PlatformId, face: RaceId, used: Set<string>, rng: Rng, rerolls: number): Candidate[] {
  const home = isHomePlanet(state, colony)
  let weakest = 0
  for (let i = 1; i < candidates.length; i += 1) {
    if (candidates[i]!.support < candidates[weakest]!.support) weakest = i
  }
  if (home && HOME_SHIP_PLATFORMS.includes(candidates[weakest]!.platform)) {
    const shipCount = candidates.filter((item) => HOME_SHIP_PLATFORMS.includes(item.platform)).length
    if (shipCount <= 1) {
      const alt = candidates.findIndex((item, index) => index !== weakest && !HOME_SHIP_PLATFORMS.includes(item.platform))
      if (alt >= 0) weakest = alt
    }
  }
  const next = candidates.slice()
  next[weakest] = makeCandidate(state, colony, situational, `${colony.starId}-${state.turn}-${rerolls}-sit`, face, used, rng)
  return next
}

/** Ordinary candidates belong to the planet owner's race and use that race's portrait. */
function ownerFace(state: GameState, colony: Colony): RaceId {
  return empireById(state, colony.ownerId)!.raceId
}

/** The sitting leader's offer for one more term. */
function standAgain(state: GameState, colony: Colony, leader: Leader): Candidate {
  const support = leader.support - leader.backed
  const goal = makeGoal(state, colony, leader, support, { quality: leader.quality, terms: nextTerms(colony) })
  return { ...leader, id: `${colony.starId}-${state.turn}-again`, support, backed: 0, goal, face: ownerFace(state, colony) }
}

/** Rolls three candidates with three different platforms. */
export function rollCandidates(state: GameState, colony: Colony, rng: Rng, rerolls = 0): Candidate[] {
  const used = new Set<string>()
  const face = ownerFace(state, colony)
  const regular = ballotPlatforms(state, colony, rng).map((platform, index) =>
    makeCandidate(state, colony, platform, `${colony.starId}-${state.turn}-${rerolls}-${index}`, face, used, rng),
  )
  const situational = pickSituational(state, colony, rng)
  return situational ? replaceWeakest(state, colony, regular, situational, face, used, rng, rerolls) : regular
}

export function createElection(state: GameState, colony: Colony, rng: Rng, outgoing = promiseResult(colony, state)): Election {
  const candidates = rollCandidates(state, colony, rng)
  const leader = colony.leader
  const incumbent = leader && leader.platform !== 'caretaker' ? standAgain(state, colony, leader) : null
  return { starId: colony.starId, home: isHomePlanet(state, colony), candidates, incumbent, outgoing, rerolls: 0 }
}

/** Ends the term: settles the old promise, then rolls the new ballot. */
function openElection(state: GameState, colony: Colony, rng: Rng): Election {
  const outgoing = judgeTerm(state, colony, rng)
  return createElection(state, colony, rng, outgoing)
}

/** The term is fixed here. Population changes only affect the length of the next term. */
export function installLeader(state: GameState, colony: Colony, candidate: Candidate, terms = 1): void {
  const termTurns = termLength(colony.pop)
  const known = empireById(state, colony.ownerId)?.tech.known.length ?? 0
  colony.leader = { ...candidate, shipsBuilt: 0, researchDone: 0, terms, termTurns, techsAtSeat: known, techsNow: known, loyaltySwung: false }
  colony.nextElectionTurn = state.turn + termTurns
  colony.snapVote = false
  colony.directRule = PLATFORM_BY_ID[candidate.platform].rule === 'fanaticSliders'
  if (colony.directRule) colony.locks = { ship: false, def: false, ind: false, eco: false, tech: false }
  applyPlatform(state, colony)
}

/** Carries out a vote: another term for the sitting leader, or his retirement and a fresh start. */
function seatWinner(state: GameState, colony: Colony, election: Election, winner: Candidate): void {
  const old = colony.leader
  if (old && winner.id === election.incumbent?.id) {
    installLeader(state, colony, winner, nextTerms(colony))
    return
  }
  const legacy = old && old.platform !== 'caretaker' ? legacyFor(termsServed(colony)) : 0
  colony.legacy = Math.min(LEGACY.planetMax, colony.legacy + legacy)
  colony.unrest *= UNREST_KEPT_BY_NEW_LEADER
  colony.rebellionIn = null
  installLeader(state, colony, winner)
}

export function makeCaretaker(state: GameState, colony: Colony, rng: Rng): Candidate {
  const face = empireById(state, colony.ownerId)!.raceId
  return makeCandidate(state, colony, 'caretaker', `${colony.starId}-${state.turn}-care`, face, new Set(), rng)
}

/**
 * Caretakers run new, captured, and migrated colonies until the first vote. The vote lands on a random
 * turn of the first term, so colonies founded together stay out of step.
 */
export function seatCaretaker(state: GameState, colony: Colony, rng: Rng): void {
  installLeader(state, colony, makeCaretaker(state, colony, rng))
  colony.nextElectionTurn = state.turn + rng.int(1, termLength(colony.pop))
  colony.unrest = 0
  colony.rebellionIn = null
}

/** Computer empires keep a strong leader while no revolt can start, or a small risk if they hold the capital to calm it. */
function holdAiElection(state: GameState, empire: Empire, colony: Colony, rng: Rng): void {
  const election = openElection(state, colony, rng)
  const { incumbent } = election
  const daring = empire.capital >= AI_CAPITAL.gambleFrom ? AI_CAPITAL.gambleRisk : 0
  const safe = incumbent && colony.rebellionIn === null && reelectionOutlook(colony, empire.trust).risk <= daring
  const field = safe ? [...election.candidates, incumbent] : election.candidates
  const appeal = (item: Candidate) => {
    const output = item === incumbent ? leaderPower({ quality: item.quality, terms: nextTerms(colony) }) : 1
    return item.doubleEdged ? output * AI_DOUBLE_EDGED_APPEAL : output
  }
  const winner = aiPickCandidate(state, empire, colony, field, (item) => colonyAllocation(colony, empire, item), appeal)
  aiBackWinner(state, empire, colony, election, winner)
  seatWinner(state, colony, election, winner)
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
    const voting = state.colonies.filter((colony) => colony.ownerId === empire.id && colony.nextElectionTurn !== null && (colony.leader || colony.directRule))
    const due = voting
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
        text: colony.directRule && !colony.leader
          ? `Election delayed on ${colony.name}. Direct rule continues.`
          : `Election delayed on ${colony.name}. ${colony.leader!.name} stays on.`,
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
