import {
  CANDIDATES_PER_BALLOT,
  ELECTIONS_PER_TURN,
  GOAL_STRETCH,
  HOME_SHIP_PLATFORMS,
  LOYALTY_RANGE,
  PLATFORM_BY_ID,
  PLATFORMS,
  QUALITY_CURVE,
  RACES,
  SUPPORT_RANGE,
  TERM_BRACKETS,
  TRAIT_BY_ID,
  TRAIT_COUNT_ODDS,
  TRAITS,
  type PlatformId,
  type RaceId,
  type TraitId,
} from '../data'
import { aiPickCandidate } from './aiVote'
import { rollFlavor } from './candidateFlavor'
import { autoReserveEco, defaultLocks } from './colony'
import {
  colonyAt,
  colonyRebelling,
  empireById,
  factoryCost,
  factoryRefitDue,
  fittedControls,
  growthRate,
  maxFactories,
  productionBudget,
  raceOf,
  starById,
} from './query'
import type { Rng } from './rng'
import { SLIDER_IDS, type Candidate, type Colony, type Election, type Empire, type GameState, type LeaderGoal, type SliderId } from './types'

type Plan = Pick<Candidate, 'platform' | 'traits'>

export function termLength(pop: number): number {
  return (TERM_BRACKETS.find((bracket) => pop >= bracket.minPop) ?? TERM_BRACKETS[TERM_BRACKETS.length - 1]!).turns
}

export function isHomePlanet(state: GameState, colony: Colony): boolean {
  return empireById(state, colony.ownerId)?.homeStarId === colony.starId
}

/** Rounds to whole points that total exactly 100. Rounding dust goes to the largest slider. */
function toHundred(raw: Record<SliderId, number>): Record<SliderId, number> {
  const out = { ...raw }
  for (const id of SLIDER_IDS) out[id] = Math.max(0, out[id])
  const total = SLIDER_IDS.reduce((sum, id) => sum + out[id], 0)
  if (total <= 0) return { ...PLATFORM_BY_ID.caretaker.preset }
  for (const id of SLIDER_IDS) out[id] = Math.floor((out[id] / total) * 100)
  const biggest = SLIDER_IDS.reduce((best, id) => (out[id] > out[best] ? id : best), SLIDER_IDS[0]!)
  out[biggest] += 100 - SLIDER_IDS.reduce((sum, id) => sum + out[id], 0)
  return out
}

/** Platform preset plus trait shifts: what the candidate promises on the ballot. */
export function plannedAllocation(plan: Plan): Record<SliderId, number> {
  const sliders = { ...PLATFORM_BY_ID[plan.platform].preset }
  for (const trait of plan.traits) {
    for (const [id, points] of Object.entries(TRAIT_BY_ID[trait].shift) as [SliderId, number][]) sliders[id] += points
  }
  return toHundred(sliders)
}

/**
 * The plan adjusted to this colony. Once every colonist has a full set of factories,
 * Ind spending would only be refunded at half value, so it moves to the leader's other priorities.
 */
export function colonyAllocation(colony: Colony, empire: Empire, plan: Plan): Record<SliderId, number> {
  const sliders = plannedAllocation(plan)
  const staffed = colony.factories >= colony.pop * fittedControls(colony, empire) && factoryRefitDue(colony, empire) <= 0
  if (!staffed || sliders.ind <= 0) return sliders
  const spare = sliders.ind
  const others = sliders.ship + sliders.def + sliders.tech
  sliders.ind = 0
  if (others <= 0) {
    sliders.tech += spare
    return sliders
  }
  const scale = (others + spare) / others
  return toHundred({ ...sliders, ship: sliders.ship * scale, def: sliders.def * scale, tech: sliders.tech * scale })
}

/** Sets a led colony's sliders. Locks are cleared so Eco can always rise to cover pollution. */
export function applyPlatform(state: GameState, colony: Colony): void {
  const empire = empireById(state, colony.ownerId)
  if (!colony.leader || !empire) return
  colony.sliders = colonyAllocation(colony, empire, colony.leader)
  colony.locks = defaultLocks()
  autoReserveEco(state, colony)
}

export function applyPlatforms(state: GameState): void {
  for (const colony of state.colonies) applyPlatform(state, colony)
}

/** How far a colony has come on a goal. Ships and research count from the start of the term. */
export function goalProgress(colony: Colony, goal: LeaderGoal): number {
  if (goal.kind === 'pop') return colony.pop
  if (goal.kind === 'factories') return colony.factories
  if (goal.kind === 'bases') return colony.bases
  if (goal.kind === 'ships') return colony.leader?.shipsBuilt ?? 0
  return Math.floor(colony.leader?.researchDone ?? 0)
}

export function goalText(goal: LeaderGoal): string {
  if (goal.kind === 'pop') return `Reach ${goal.target} population`
  if (goal.kind === 'factories') return `Reach ${goal.target} factories`
  if (goal.kind === 'bases') return `Reach ${goal.target} missile bases`
  if (goal.kind === 'ships') return `Build ${goal.target} ${goal.target === 1 ? 'ship' : 'ships'}`
  return `Finish ${goal.target} RP of research`
}

function makeGoal(state: GameState, colony: Colony, plan: Plan): LeaderGoal | null {
  const kind = PLATFORM_BY_ID[plan.platform].goal
  const empire = empireById(state, colony.ownerId)
  const star = starById(state, colony.starId)
  if (!kind || !empire || !star?.planet) return null
  const sliders = colonyAllocation(colony, empire, plan)
  const turns = termLength(colony.pop)
  const spend = (id: SliderId) => (sliders[id] / 100) * productionBudget(state, colony) * turns * GOAL_STRETCH
  if (kind === 'pop') {
    let pop = colony.pop
    for (let turn = 0; turn < turns; turn += 1) pop += pop * growthRate({ ...colony, pop }, star, empire)
    const target = Math.max(colony.pop, Math.floor(colony.pop + (pop - colony.pop) * GOAL_STRETCH))
    return { kind, target: Math.min(star.planet.maxPop, target) }
  }
  if (kind === 'factories') {
    const built = Math.max(1, Math.floor(spend('ind') / factoryCost(empire, fittedControls(colony, empire))))
    const cap = Math.max(colony.factories, maxFactories(colony, star, empire))
    return { kind, target: Math.min(cap, colony.factories + built) }
  }
  if (kind === 'bases') return { kind, target: colony.bases + Math.max(1, Math.floor(spend('def') / 100)) }
  if (kind === 'ships') {
    const design = empire.designs.find((item) => item.id === colony.buildDesignId) ?? empire.designs[0]
    return { kind, target: Math.max(1, Math.floor(spend('ship') / Math.max(1, design?.cost ?? 1))) }
  }
  return { kind, target: Math.max(1, Math.floor(spend('tech') * raceOf(empire).research)) }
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
  return {
    id,
    ...rollFlavor(rng, used),
    face,
    platform,
    traits,
    support: rng.int(SUPPORT_RANGE[0], SUPPORT_RANGE[1]),
    loyalty: rng.int(LOYALTY_RANGE[0], LOYALTY_RANGE[1]),
    quality: rollQuality(rng),
    goal: makeGoal(state, colony, { platform, traits }),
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

/** Rolls three candidates with three different platforms, and scores the outgoing leader's promise. */
export function createElection(state: GameState, colony: Colony, rng: Rng): Election {
  const home = isHomePlanet(state, colony)
  const used = new Set<string>()
  const faces = ballotFaces(empireById(state, colony.ownerId)!.raceId, rng)
  const candidates = ballotPlatforms(home, rng).map((platform, index) =>
    makeCandidate(state, colony, platform, `${colony.starId}-${state.turn}-${index}`, faces[index]!, used, rng),
  )
  const leader = colony.leader
  const outgoing = leader?.goal
    ? { name: leader.name, goal: goalText(leader.goal), kept: goalProgress(colony, leader.goal) >= leader.goal.target }
    : null
  return { starId: colony.starId, home, candidates, outgoing }
}

/** The term is fixed here. Population changes only affect the length of the next term. */
export function installLeader(state: GameState, colony: Colony, candidate: Candidate): void {
  colony.leader = { ...candidate, shipsBuilt: 0, researchDone: 0 }
  colony.nextElectionTurn = state.turn + termLength(colony.pop)
  applyPlatform(state, colony)
}

/**
 * Caretakers run new, captured, and migrated colonies until the first vote. The vote lands on a random
 * turn of the first term, so colonies founded together stay out of step.
 */
export function seatCaretaker(state: GameState, colony: Colony, rng: Rng): void {
  const face = empireById(state, colony.ownerId)!.raceId
  installLeader(state, colony, makeCandidate(state, colony, 'caretaker', `${colony.starId}-${state.turn}-care`, face, new Set(), rng))
  colony.nextElectionTurn = state.turn + rng.int(1, termLength(colony.pop))
}

function holdAiElection(state: GameState, empire: Empire, colony: Colony, rng: Rng): void {
  const { candidates } = createElection(state, colony, rng)
  installLeader(state, colony, aiPickCandidate(state, empire, colony, candidates, (item) => colonyAllocation(colony, empire, item)))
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
      if (empire.isPlayer) state.electionQueue.push(createElection(state, colony, rng))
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
  const winner = election.candidates.find((item) => item.id === candidateId)
  if (!winner) return
  const colony = colonyAt(state, starId)
  if (colony && colony.ownerId === state.playerId) {
    installLeader(state, colony, winner)
    state.events.push({
      id: `elected-${state.turn}-${starId}`,
      turn: state.turn,
      text: `${winner.name} now leads ${colony.name}.`,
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
