import { PLATFORM_BY_ID, TERM_BRACKETS, TRAIT_BY_ID } from '../data'
import { autoReserveEco, defaultLocks } from './colony'
import { empireById, factoryRefitDue, fittedControls } from './query'
import { SLIDER_IDS, type Candidate, type Colony, type Empire, type GameState, type SliderId } from './types'

export type Plan = Pick<Candidate, 'platform' | 'traits'>

export function termLength(pop: number): number {
  return (TERM_BRACKETS.find((bracket) => pop >= bracket.minPop) ?? TERM_BRACKETS[TERM_BRACKETS.length - 1]!).turns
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

/** Sets a led colony's sliders. Direct rule leaves the sliders alone so Eco can still be reserved. */
export function applyPlatform(state: GameState, colony: Colony): void {
  const empire = empireById(state, colony.ownerId)
  if (!empire) return
  if (colony.directRule || !colony.leader) {
    autoReserveEco(state, colony)
    return
  }
  colony.sliders = colonyAllocation(colony, empire, colony.leader)
  colony.locks = defaultLocks()
  autoReserveEco(state, colony)
}

export function applyPlatforms(state: GameState): void {
  for (const colony of state.colonies) applyPlatform(state, colony)
}
