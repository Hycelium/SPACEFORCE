/** Election catalog and tuning numbers. Rules live in `src/sim/elections.ts`; see `docs/elections-spec.md`. */

export type PlatformId =
  | 'industrialist'
  | 'environmentalist'
  | 'shipwright'
  | 'scholar'
  | 'warden'
  | 'colonizer'
  | 'caretaker'

/** Same keys as the sim's `SliderId`; kept here so the catalog has no sim import. */
export type Allocation = { ship: number; def: number; ind: number; eco: number; tech: number }

export type GoalKind = 'pop' | 'factories' | 'ships' | 'bases' | 'research'

export type PlatformDef = {
  id: PlatformId
  name: string
  /** `home` platforms only run on the home planet. `caretaker` is never on a ballot. */
  level: 'colony' | 'home' | 'caretaker'
  /** Slider preset. Always totals 100. */
  preset: Allocation
  focus: string
  tradeoff: string
  goal: GoalKind | null
  color: string
}

export const PLATFORMS: PlatformDef[] = [
  {
    id: 'industrialist',
    name: 'Industrialist',
    level: 'colony',
    preset: { ship: 10, def: 5, ind: 65, eco: 10, tech: 10 },
    focus: 'Factories first.',
    tradeoff: 'More pollution, little research.',
    goal: 'factories',
    color: '#ff9a3c',
  },
  {
    id: 'environmentalist',
    name: 'Environmentalist',
    level: 'colony',
    preset: { ship: 5, def: 5, ind: 25, eco: 45, tech: 20 },
    focus: 'Clean air and a growing population.',
    tradeoff: 'Slow industry, few ships.',
    goal: 'pop',
    color: '#7ad14a',
  },
  {
    id: 'shipwright',
    name: 'Shipwright',
    level: 'colony',
    preset: { ship: 55, def: 0, ind: 25, eco: 10, tech: 10 },
    focus: 'Builds whatever ship you pick.',
    tradeoff: 'No defenses, little research.',
    goal: 'ships',
    color: '#6ec8ff',
  },
  {
    id: 'scholar',
    name: 'Scholar',
    level: 'colony',
    preset: { ship: 5, def: 5, ind: 20, eco: 15, tech: 55 },
    focus: 'Research above all.',
    tradeoff: 'Factories and shipyards sit idle.',
    goal: 'research',
    color: '#2ee6c5',
  },
  {
    id: 'warden',
    name: 'Warden',
    level: 'colony',
    preset: { ship: 15, def: 45, ind: 20, eco: 10, tech: 10 },
    focus: 'Missile bases and shields.',
    tradeoff: 'Safe, but slow to grow.',
    goal: 'bases',
    color: '#ff6b6b',
  },
  {
    id: 'colonizer',
    name: 'Colonizer',
    level: 'home',
    preset: { ship: 45, def: 0, ind: 25, eco: 20, tech: 10 },
    focus: 'Ships and settlers for new worlds.',
    tradeoff: 'No defenses now, more worlds later.',
    goal: 'ships',
    color: '#f0d24a',
  },
  {
    id: 'caretaker',
    name: 'Caretaker',
    level: 'caretaker',
    preset: { ship: 0, def: 0, ind: 60, eco: 20, tech: 20 },
    focus: 'Keeps the lights on until the first vote.',
    tradeoff: 'No ships, no defenses.',
    goal: null,
    color: '#93a4c4',
  },
]

export const PLATFORM_BY_ID = Object.fromEntries(PLATFORMS.map((item) => [item.id, item])) as Record<PlatformId, PlatformDef>

/** Home ballots always carry at least one of these, so an empire is never locked out of building ships. */
export const HOME_SHIP_PLATFORMS: PlatformId[] = ['colonizer', 'shipwright']

export type TraitId =
  | 'greenThumb'
  | 'workaholic'
  | 'bookish'
  | 'paranoid'
  | 'shipyardTies'
  | 'pennyPincher'
  | 'stargazer'
  | 'oldSoldier'

export type TraitDef = {
  id: TraitId
  name: string
  /** Points moved between sliders. Always totals 0. */
  shift: Partial<Allocation>
}

export const TRAITS: TraitDef[] = [
  { id: 'greenThumb', name: 'Green Thumb', shift: { eco: 8, ind: -8 } },
  { id: 'workaholic', name: 'Workaholic', shift: { ind: 8, eco: -8 } },
  { id: 'bookish', name: 'Bookish', shift: { tech: 8, ship: -8 } },
  { id: 'paranoid', name: 'Paranoid', shift: { def: 8, tech: -8 } },
  { id: 'shipyardTies', name: 'Shipyard Ties', shift: { ship: 8, tech: -8 } },
  { id: 'pennyPincher', name: 'Penny Pincher', shift: { ind: 6, def: -6 } },
  { id: 'stargazer', name: 'Stargazer', shift: { tech: 6, def: -6 } },
  { id: 'oldSoldier', name: 'Old Soldier', shift: { def: 6, ship: 4, eco: -10 } },
]

export const TRAIT_BY_ID = Object.fromEntries(TRAITS.map((item) => [item.id, item])) as Record<TraitId, TraitDef>

/** Highest bracket first. A population on the line counts as the bigger bracket. */
export const TERM_BRACKETS = [
  { minPop: 100, turns: 5 },
  { minPop: 60, turns: 10 },
  { minPop: 40, turns: 15 },
  { minPop: 0, turns: 20 },
] as const

/** Elections one empire can hold per turn. The rest wait a turn. */
export const ELECTIONS_PER_TURN = 2
export const CANDIDATES_PER_BALLOT = 3

/** Chance of 0, 1, or 2 traits. */
export const TRAIT_COUNT_ODDS = [0.35, 0.45, 0.2] as const

export const SUPPORT_RANGE = [25, 90] as const
export const LOYALTY_RANGE = [15, 95] as const

/** Pareto curve: most leaders sit near `min`, a rare few reach `max`. Lower alpha means more outliers. */
export const QUALITY_CURVE = { min: 1, alpha: 2.2, max: 10 } as const

/**
 * Share of the forecast a candidate promises, at 0 and at 100 support. Higher support means an easier promise.
 * Tuned with `PROMISE_GRACE` so about `TARGET_KEEP_RATE` of number-goal promises are kept.
 */
export const PROMISE_SHARE = { none: 1.72, full: 0.89 } as const
/**
 * Per-platform stretch on that share, so no platform is a trap or a free win.
 * 1 keeps the global share. Above 1 asks for more.
 */
export const PROMISE_PLATFORM_SCALE = {
  industrialist: 1.05,
  environmentalist: 1.03,
  shipwright: 0.98,
  scholar: 1.03,
  warden: 1.16,
  colonizer: 1,
  caretaker: 1,
} as const

/**
 * Number goals count as fully kept at this share of the target. Pass/fail goals, once they exist, stay binary.
 */
export const PROMISE_GRACE = 0.8

/** Soak campaigns should keep about this share of promises. No platform should sit far from it. */
export const TARGET_KEEP_RATE = 0.7

/** Every leader adds this share of planet output per quality point above 1. */
export const QUALITY_OUTPUT = 0.05
/** Leaders of this quality or more are outliers: about 1 candidate in 21 on the curve above. */
export const OUTLIER_QUALITY = 4
/** An outlier's whole output multiplier grows by this factor each consecutive term. Rebellion is the real limit. */
export const OUTLIER_GROWTH = 1.25

/** Safety caps for game-breaking cases only. The election soak test logs any that are reached. */
export const OUTPUT_CAP = 100
export const DEFENSE_CAP = 10

export const UNREST_MAX = 100
/** Unrest an outlier adds over his first extra term, and how much more each term after that adds. */
export const UNREST_PER_EXTRA_TERM = { first: 15, step: 10 } as const
/** Above `from`, each turn can start a revolt warning. The risk keeps rising with every extra term beyond `extraTerms`. */
export const REVOLT_RISK = { from: 60, extraTerms: 3 } as const
export const REVOLT_WARNING_TURNS = 3
/** A new leader keeps this share of the planet's unrest. */
export const UNREST_KEPT_BY_NEW_LEADER = 0.5

/** Empire-wide trust in its leaders, 0-100. */
export const TRUST = { start: 50, max: 100, kept: 2 } as const
/** Trust lost by a broken promise, and unrest gained: 5 or more about 9% of the time, 10 or more about 3%. */
export const TRUST_LOSS = { min: 1, alpha: 1.5, max: 25 } as const
/** Outlier unrest rises this many times as fast at no trust and at full trust. It is normal at 50. */
export const TRUST_UNREST = { none: 1.5, full: 0.5 } as const

/** Chance that a candidate is double-edged. Only they can cripple a planet. */
export const DOUBLE_EDGED_ODDS = 0.1
/** Chance that a double-edged leader's broken promise cripples the planet, and the share of maximum population lost. */
export const CRIPPLE = { chance: 0.25, maxPopLoss: 0.15, minMaxPop: 5 } as const
/** How much computer empires like a double-edged candidate compared with an ordinary one. */
export const AI_DOUBLE_EDGED_APPEAL = 0.9

/** Political Capital comes only from kept promises: 1 point per `turnsPerPoint` turns of the term, times `doubleEdged` for those leaders. */
export const CAPITAL = { start: 0, max: 20, turnsPerPoint: 5, doubleEdged: 2 } as const
export const CAPITAL_COST = { back: 2, reroll: 2, calm: 3, snap: 4, overrule: 5 } as const
/** Unrest added each turn while a planet is under direct rule after an overrule. */
export const DIRECT_RULE_UNREST = 3
/** Support added by backing a candidate. */
export const BACKING_SUPPORT = 15
/** Unrest removed by calming a planet. */
export const CALM_UNREST = 20
/**
 * Computer empires keep `reserve` points for revolts and back winners below `backBelowSupport` with the rest.
 * With `gambleFrom` points in hand they accept up to `gambleRisk` chance of a revolt warning to keep an outlier.
 */
export const AI_CAPITAL = { reserve: 5, backBelowSupport: 60, gambleFrom: 8, gambleRisk: 0.15 } as const

/** Permanent output bonus a leader leaves when he retires at an election. */
export const LEGACY = { perTerm: 0.03, minTerms: 2, leaderMax: 0.1, planetMax: 0.3 } as const

/**
 * How loyalty bends spies. `sabotageBonus` is the extra weight at loyalty 0 versus 50.
 * `theftBonus` is the infiltrate-roll shift at loyalty 0 versus 50. Both are 0 at 50.
 */
export const LOYALTY_SPY = { sabotageBonus: 0.8, theftBonus: 4 } as const
/** Loyalty below `medium` is Low, below `high` is Medium, otherwise High. */
export const LOYALTY_BANDS = { medium: 40, high: 70 } as const
