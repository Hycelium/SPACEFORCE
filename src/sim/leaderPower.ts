import { DEFENSE_CAP, LEGACY, OUTLIER_GROWTH, OUTLIER_QUALITY, OUTPUT_CAP, QUALITY_OUTPUT } from '../data'
import type { Colony, Leader } from './types'

type Track = Pick<Leader, 'quality' | 'terms'>

export function isOutlier(leader: Pick<Leader, 'quality'>): boolean {
  return leader.quality >= OUTLIER_QUALITY
}

/** Output multiplier from the leader alone, before the safety cap. An outlier's total compounds every consecutive term. */
export function leaderPower(leader: Track): number {
  const base = 1 + QUALITY_OUTPUT * Math.max(0, leader.quality - 1)
  return isOutlier(leader) ? base * Math.pow(OUTLIER_GROWTH, Math.max(0, leader.terms - 1)) : base
}

/** `raw` is what the leader and past legacies add up to; `value` is what the planet gets after the safety cap. */
export function planetPower(colony: Pick<Colony, 'leader' | 'legacy'>): { raw: number; value: number } {
  const raw = (colony.leader ? leaderPower(colony.leader) : 1) * (1 + colony.legacy)
  return { raw, value: Math.min(OUTPUT_CAP, raw) }
}

/** Share of defense spending that counts, so leaders never make a planet's defenses grow more than the cap. */
export function defenseShare(colony: Pick<Colony, 'leader' | 'legacy'>): number {
  return Math.min(1, DEFENSE_CAP / planetPower(colony).value)
}

/** Fill of the power meter and strength of the planet's glow: 0 at no bonus, and it keeps climbing toward 1. */
export function powerMeter(leader: Track): number {
  return 1 - 1 / Math.min(OUTPUT_CAP, leaderPower(leader))
}

/** What a leader leaves behind if he retires at an election after this many terms. */
export function legacyFor(terms: number): number {
  return terms < LEGACY.minTerms ? 0 : Math.min(LEGACY.leaderMax, terms * LEGACY.perTerm)
}
