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
 * Computer empires usually reach 80-95% of the forecast, because their fleet upkeep keeps growing.
 */
export const PROMISE_SHARE = { none: 1.2, full: 0.65 } as const
