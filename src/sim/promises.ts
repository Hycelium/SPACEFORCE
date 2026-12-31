import { FANATIC_PROMISE_MULT, PLATFORM_BY_ID, PROMISE_GRACE, PROMISE_PLATFORM_SCALE, PROMISE_SHARE, type GoalKind } from '../data'
import { resolveColony } from './colony'
import { applyPlatform, termLength, type Plan } from './platforms'
import { empireById, starById } from './query'
import type { Colony, GameState, Leader, LeaderGoal } from './types'

/** How far a colony has come on a goal. Ships and research count from the start of the term. */
export function goalProgress(colony: Colony, goal: LeaderGoal): number {
  if (goal.kind === 'pop') return colony.pop
  if (goal.kind === 'factories') return colony.factories
  if (goal.kind === 'bases') return colony.bases
  if (goal.kind === 'ships') return colony.leader?.shipsBuilt ?? 0
  if (goal.kind === 'tech') return Math.max(0, (colony.leader?.techsNow ?? 0) - (colony.leader?.techsAtSeat ?? 0))
  return Math.floor(colony.leader?.researchDone ?? 0)
}

/** Number goals already in play. A later pass/fail goal would stay binary and skip the grace line. */
const NUMBER_GOALS: readonly GoalKind[] = ['pop', 'factories', 'ships', 'bases', 'research']

export function isNumberGoal(goal: LeaderGoal): boolean {
  return NUMBER_GOALS.includes(goal.kind)
}

/** Progress that counts as keeping the promise. Number goals use the grace share; pass/fail goals need the full target. */
export function promiseNeed(goal: LeaderGoal): number {
  return isNumberGoal(goal) ? goal.target * PROMISE_GRACE : goal.target
}

/** True when the colony has reached the grace line, or the full target for a pass/fail goal. */
export function promiseKept(colony: Colony, goal: LeaderGoal): boolean {
  return goalProgress(colony, goal) + 1e-9 >= promiseNeed(goal)
}

/** Whether the sitting leader's promise is already kept under the same rule used at the end of the term. */
export function promiseOnTrack(colony: Colony): boolean {
  return Boolean(colony.leader?.goal && promiseKept(colony, colony.leader.goal))
}

export function goalText(goal: LeaderGoal): string {
  if (goal.kind === 'pop') return `Reach ${goal.target} population`
  if (goal.kind === 'factories') return `Reach ${goal.target} factories`
  if (goal.kind === 'bases') return `Reach ${goal.target} missile bases`
  if (goal.kind === 'ships') return `Build ${goal.target} ${goal.target === 1 ? 'ship' : 'ships'}`
  if (goal.kind === 'tech') return `Finish ${goal.target} new ${goal.target === 1 ? 'technology' : 'technologies'}`
  return `Finish ${goal.target} RP of research`
}

type Track = Pick<Leader, 'quality' | 'terms'>
/** New candidates are forecast as ordinary leaders, so a promise never gives an outlier away. */
const UNKNOWN: Track = { quality: 1, terms: 1 }

/** Runs the real colony rules for one term on a private copy, so promises account for cleanup, upkeep and growth. */
function forecastTerm(state: GameState, colony: Colony, plan: Plan, record: Track): Colony {
  const leader = { ...plan, ...record, shipsBuilt: 0, researchDone: 0 } as Colony['leader']
  const copy: Colony = { ...colony, leader, sliders: { ...colony.sliders }, locks: { ...colony.locks }, plague: 0, relocStarId: null }
  const world: GameState = {
    ...state,
    colonies: state.colonies.map((item) => (item === colony ? copy : item)),
    empires: state.empires.map((item) => (item.id === colony.ownerId ? { ...item, tech: { ...item.tech } } : item)),
    stars: state.stars.map((item) => (item.id === colony.starId ? structuredClone(item) : item)),
    fleets: state.fleets.filter((item) => item.ownerId === colony.ownerId).map((item) => (item.starId === colony.starId ? structuredClone(item) : item)),
  }
  for (let turn = termLength(colony.pop); turn > 0; turn -= 1) {
    applyPlatform(world, copy)
    resolveColony(world, copy, [])
  }
  return copy
}

/** Popular candidates promise less of what the forecast says they can do, so their promises are easier to keep. */
export function promiseShare(support: number): number {
  const { none, full } = PROMISE_SHARE
  return none + (full - none) * (support / 100)
}

/** Support share, stretched by platform, so soak keep rates stay near `TARGET_KEEP_RATE`. */
export function promiseAsk(support: number, platform: Plan['platform']): number {
  return promiseShare(support) * PROMISE_PLATFORM_SCALE[platform]
}

/** A platform with nothing left to grow, such as a full planet, promises research instead. */
export function makeGoal(state: GameState, colony: Colony, plan: Plan, support: number, record = UNKNOWN): LeaderGoal | null {
  const kind = PLATFORM_BY_ID[plan.platform].goal
  if (!kind || !empireById(state, colony.ownerId) || !starById(state, colony.starId)?.planet) return null
  if (kind === 'tech') return { kind: 'tech', target: 1 }
  const after = forecastTerm(state, colony, plan, record)
  const start = { ...colony, leader: null }
  const share = promiseAsk(support, plan.platform)
  const reach = (goal: GoalKind) => {
    const now = goalProgress(start, { kind: goal, target: 0 })
    return { now, gain: goalProgress(after, { kind: goal, target: 0 }) - now }
  }
  const own = reach(kind)
  const fanatic = PLATFORM_BY_ID[plan.platform].rule === 'fanaticSliders' ? FANATIC_PROMISE_MULT : 1
  if (own.gain >= 1) return { kind, target: own.now + Math.max(1, Math.floor(own.gain * share * fanatic)) }
  return { kind: 'research', target: Math.max(1, Math.floor(reach('research').gain * share * fanatic)) }
}
