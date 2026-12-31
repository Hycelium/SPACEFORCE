import { DEFENSE_CAP, LOYALTY_BANDS, LOYALTY_SPY } from '../data'
import type { Colony, GameState } from './types'

export function loyaltyBand(loyalty: number): 'Low' | 'Medium' | 'High' {
  if (loyalty < LOYALTY_BANDS.medium) return 'Low'
  if (loyalty < LOYALTY_BANDS.high) return 'Medium'
  return 'High'
}

/** Target weight and sabotage strength. Higher when the leader is disloyal. 1 with no leader, and at loyalty 50. */
export function sabotageWeight(colony: Colony): number {
  if (!colony.leader) return 1
  const raw = 1 + LOYALTY_SPY.sabotageBonus * ((50 - colony.leader.loyalty) / 50)
  return Math.min(DEFENSE_CAP, Math.max(1 / DEFENSE_CAP, raw))
}

/** Small infiltrate-roll shift from the empire's average loyalty. 0 at 50. Low loyalty helps the thief. */
export function theftShift(state: GameState, empireId: string): number {
  const colonies = state.colonies.filter((colony) => colony.ownerId === empireId)
  if (colonies.length === 0) return 0
  const avg = colonies.reduce((sum, colony) => sum + (colony.leader?.loyalty ?? 50), 0) / colonies.length
  return LOYALTY_SPY.theftBonus * ((50 - avg) / 50)
}

/** Picks a colony with probability proportional to `sabotageWeight`. Equal weights stay uniform. */
export function pickSabotageTarget(colonies: Colony[], rng: { next(): number }): Colony {
  const weights = colonies.map(sabotageWeight)
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let roll = rng.next() * total
  for (let i = 0; i < colonies.length; i += 1) {
    roll -= weights[i]!
    if (roll <= 0) return colonies[i]!
  }
  return colonies[colonies.length - 1]!
}
