import { PLATFORM_BY_ID, PROMISE_SHARE, type GoalKind } from '../data'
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
  return Math.floor(colony.leader?.researchDone ?? 0)
}

export function goalText(goal: LeaderGoal): string {
  if (goal.kind === 'pop') return `Reach ${goal.target} population`
  if (goal.kind === 'factories') return `Reach ${goal.target} factories`
  if (goal.kind === 'bases') return `Reach ${goal.target} missile bases`
  if (goal.kind === 'ships') return `Build ${goal.target} ${goal.target === 1 ? 'ship' : 'ships'}`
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

/** A platform with nothing left to grow, such as a full planet, promises research instead. */
export function makeGoal(state: GameState, colony: Colony, plan: Plan, support: number, record = UNKNOWN): LeaderGoal | null {
  const kind = PLATFORM_BY_ID[plan.platform].goal
  if (!kind || !empireById(state, colony.ownerId) || !starById(state, colony.starId)?.planet) return null
  const after = forecastTerm(state, colony, plan, record)
  const start = { ...colony, leader: null }
  const share = promiseShare(support)
  const reach = (goal: GoalKind) => {
    const now = goalProgress(start, { kind: goal, target: 0 })
    return { now, gain: goalProgress(after, { kind: goal, target: 0 }) - now }
  }
  const own = reach(kind)
  if (own.gain >= 1) return { kind, target: own.now + Math.max(1, Math.floor(own.gain * share)) }
  return { kind: 'research', target: Math.max(1, Math.floor(reach('research').gain * share)) }
}
