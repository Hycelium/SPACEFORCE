/** Election catalog and tuning numbers. Rules live in `src/sim/elections.ts`; see `docs/elections-spec.md`. */

import type { RaceId } from './races'

export type PlatformId =
  | 'industrialist'
  | 'environmentalist'
  | 'shipwright'
  | 'scholar'
  | 'warden'
  | 'colonizer'
  | 'caretaker'
  | 'religiousFanatics'
  | 'warChiefNationalist'
  | 'plagueHealer'
  | 'frontierHomesteader'
  | 'machinePolitician'
  | 'reformer'
  | 'councilWhip'
  | 'technocrat'
  | 'tradeEnvoy'
  | 'senateModerate'
  | 'charterMerchant'
  | 'peacemaker'
  | 'prideHuntress'
  | 'warlordsClaw'
  | 'honorDuelist'
  | 'royalHunt'
  | 'deepLithic'
  | 'slowCrystal'
  | 'stoneArchitect'
  | 'dormancy'
  | 'broodMother'
  | 'swarmSettler'
  | 'hatcheryWarlord'
  | 'greatFeast'
  | 'grandArchivist'
  | 'mindAscendant'
  | 'theorist'
  | 'logician'
  | 'skyMarshal'
  | 'aeriePatrol'
  | 'wingCaptain'
  | 'featherweightShipwright'
  | 'queensBrood'
  | 'queensLabor'
  | 'queensMind'
  | 'queensWrath'
  | 'medicineClanMother'
  | 'warChiefBear'
  | 'denKeeper'
  | 'salmonRun'
  | 'overclocker'
  | 'patchNetwork'
  | 'assemblyPrime'
  | 'purgeProtocol'
  | 'shadowBroker'
  | 'maskDiplomat'
  | 'infiltrator'
  | 'shapeshifterPretender'

/** Same keys as the sim's `SliderId`; kept here so the catalog has no sim import. */
export type Allocation = { ship: number; def: number; ind: number; eco: number; tech: number }

export type GoalKind = 'pop' | 'factories' | 'ships' | 'bases' | 'research' | 'tech'

export type TriggerId =
  | 'atWar'
  | 'planetThreatened'
  | 'event'
  | 'plague'
  | 'early'
  | 'mid'
  | 'late'
  | 'lowTrust'
  | 'highUnrest'
  | 'councilVoteSoon'
  | 'developing'
  | 'developed'

export type PlatformRule =
  | 'fanaticSliders'
  | 'lowLoyalty'
  | 'highLoyalty'
  | 'reformer'
  | 'councilVote'
  | 'alwaysDoubleEdged'
  | 'calmUnrest'
  | 'purgeUnrest'
  | 'loyaltySwing'
  | 'peaceTrust'

export type PlatformEligibility = {
  races: 'all' | RaceId[]
  homeOnly: boolean
  /** Any listed trigger makes a situational platform eligible. Omit for a regular card. */
  trigger?: TriggerId | TriggerId[]
  weight?: number
}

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
  eligibility: PlatformEligibility
  rule?: PlatformRule
}

const ALL: PlatformEligibility = { races: 'all', homeOnly: false }

function plat(
  id: PlatformId,
  name: string,
  preset: Allocation,
  goal: GoalKind | null,
  focus: string,
  tradeoff: string,
  color: string,
  eligibility: PlatformEligibility = ALL,
  rule?: PlatformRule,
  level: PlatformDef['level'] = eligibility.homeOnly ? 'home' : 'colony',
): PlatformDef {
  return { id, name, level, preset, focus, tradeoff, goal, color, eligibility, rule }
}

export const PLATFORMS: PlatformDef[] = [
  plat('industrialist', 'Industrialist', { ship: 10, def: 5, ind: 65, eco: 10, tech: 10 }, 'factories', 'Factories first.', 'More pollution, little research.', '#ff9a3c'),
  plat('environmentalist', 'Environmentalist', { ship: 5, def: 5, ind: 25, eco: 45, tech: 20 }, 'pop', 'Clean air and a growing population.', 'Slow industry, few ships.', '#7ad14a'),
  plat('shipwright', 'Shipwright', { ship: 55, def: 0, ind: 25, eco: 10, tech: 10 }, 'ships', 'Builds whatever ship you pick.', 'No defenses, little research.', '#6ec8ff'),
  plat('scholar', 'Scholar', { ship: 5, def: 5, ind: 20, eco: 15, tech: 55 }, 'research', 'Research above all.', 'Factories and shipyards sit idle.', '#2ee6c5'),
  plat('warden', 'Warden', { ship: 15, def: 45, ind: 20, eco: 10, tech: 10 }, 'bases', 'Missile bases and shields.', 'Safe, but slow to grow.', '#ff6b6b'),
  plat('colonizer', 'Colonizer', { ship: 45, def: 0, ind: 25, eco: 20, tech: 10 }, 'ships', 'Ships and settlers for new worlds.', 'No defenses now, more worlds later.', '#f0d24a', { races: 'all', homeOnly: true }),
  plat('caretaker', 'Caretaker', { ship: 0, def: 0, ind: 60, eco: 20, tech: 20 }, null, 'Keeps the lights on until the first vote.', 'No ships, no defenses.', '#93a4c4', ALL, undefined, 'caretaker'),

  plat('religiousFanatics', 'Religious Fanatics', { ship: 15, def: 10, ind: 30, eco: 25, tech: 20 }, 'pop', 'You set the sliders. The promise is harsh.', 'A failed vow still costs the usual trust.', '#e8c36a', { races: 'all', homeOnly: false, trigger: ['lowTrust', 'highUnrest', 'event'] }, 'fanaticSliders'),
  plat('warChiefNationalist', 'War Chief Nationalist', { ship: 40, def: 35, ind: 15, eco: 5, tech: 5 }, 'ships', 'Hulls and batteries while the war lasts.', 'Growth and research wait.', '#ff6b6b', { races: 'all', homeOnly: false, trigger: ['atWar', 'planetThreatened'] }),
  plat('plagueHealer', 'Plague Healer', { ship: 5, def: 5, ind: 20, eco: 50, tech: 20 }, 'pop', 'Recover the people the plague took.', 'Little industry until the colony is whole.', '#7ad14a', { races: 'all', homeOnly: false, trigger: 'plague' }),
  plat('frontierHomesteader', 'Frontier Homesteader', { ship: 10, def: 5, ind: 25, eco: 45, tech: 15 }, 'pop', 'Fill a young world.', 'Slow yards and thin defenses.', '#c8f5a8', { races: 'all', homeOnly: false, trigger: 'developing' }),
  plat('machinePolitician', 'Machine Politician', { ship: 10, def: 5, ind: 60, eco: 10, tech: 15 }, 'factories', 'Squeeze a developed world for wealth.', 'Low loyalty. Spies notice.', '#ff9a3c', { races: 'all', homeOnly: false, trigger: 'developed' }, 'lowLoyalty'),
  plat('reformer', 'Reformer', { ship: 5, def: 5, ind: 25, eco: 30, tech: 35 }, 'research', 'Restore trust with modest work.', 'No output bonus from quality.', '#9ad4ff', { races: 'all', homeOnly: false, trigger: 'lowTrust' }, 'reformer'),
  plat('councilWhip', 'Council Whip', { ship: 10, def: 10, ind: 25, eco: 20, tech: 35 }, 'research', 'One extra vote when the Council sits.', 'The planet itself grows slowly.', '#f0d24a', { races: 'all', homeOnly: true, trigger: 'councilVoteSoon' }, 'councilVote'),
  plat('technocrat', 'Technocrat', { ship: 5, def: 5, ind: 15, eco: 15, tech: 60 }, 'research', 'Late labs above all else.', 'A harder research ask than a Scholar.', '#2ee6c5', { races: 'all', homeOnly: false, trigger: 'late' }),

  plat('tradeEnvoy', 'Trade Envoy', { ship: 15, def: 5, ind: 50, eco: 15, tech: 15 }, 'factories', 'Turn a human colony into a market.', 'Defense stays thin.', '#3a8cff', { races: ['terran'], homeOnly: false }),
  plat('senateModerate', 'Senate Moderate', { ship: 10, def: 10, ind: 30, eco: 30, tech: 20 }, 'pop', 'A balanced Senate ticket.', 'Never the strongest in any one field.', '#9ad4ff', { races: ['terran'], homeOnly: false }),
  plat('charterMerchant', 'Charter Merchant', { ship: 25, def: 5, ind: 45, eco: 15, tech: 10 }, 'ships', 'Chartered hulls and busy factories.', 'Light on labs and bases.', '#6ec8ff', { races: ['terran'], homeOnly: false }),
  plat('peacemaker', 'Peacemaker', { ship: 5, def: 10, ind: 25, eco: 35, tech: 25 }, 'pop', 'Keep the colony calm and growing.', 'Few ships.', '#7ad14a', { races: ['terran'], homeOnly: false }, 'peaceTrust'),

  plat('prideHuntress', 'Pride Huntress', { ship: 45, def: 10, ind: 25, eco: 10, tech: 10 }, 'ships', 'Hunt with a full shipyard.', 'The ground stays lightly held.', '#ff4f9a', { races: ['varkhul'], homeOnly: false }),
  plat('warlordsClaw', "Warlord's Claw", { ship: 50, def: 25, ind: 15, eco: 5, tech: 5 }, 'ships', 'War footing: ships and claws.', 'The colony eats last.', '#ff6b6b', { races: ['varkhul'], homeOnly: false, trigger: 'atWar' }),
  plat('honorDuelist', 'Honor Duelist', { ship: 20, def: 40, ind: 20, eco: 10, tech: 10 }, 'bases', 'Hold the world in single combat.', 'Yards slow while batteries rise.', '#ffb0d4', { races: ['varkhul'], homeOnly: false }),
  plat('royalHunt', 'Royal Hunt', { ship: 40, def: 5, ind: 20, eco: 15, tech: 20 }, 'ships', 'The royal hunt wants hulls in the void.', 'Almost no planetary defense.', '#ff4f9a', { races: ['varkhul'], homeOnly: true }),

  plat('deepLithic', 'Deep Lithic', { ship: 10, def: 10, ind: 55, eco: 5, tech: 20 }, 'factories', 'Cut deep. Waste does not bind the Choir.', 'Slow growth, thin ecology.', '#d8d0c4', { races: ['lithari'], homeOnly: false }),
  plat('slowCrystal', 'Slow Crystal', { ship: 5, def: 10, ind: 25, eco: 15, tech: 45 }, 'research', 'A late crystal harvest of research.', 'Little built until the lattice sings.', '#efe8dc', { races: ['lithari'], homeOnly: false }),
  plat('stoneArchitect', 'Stone Architect', { ship: 10, def: 50, ind: 20, eco: 5, tech: 15 }, 'bases', 'Raise stone batteries.', 'Shipyards stay quiet.', '#d8d0c4', { races: ['lithari'], homeOnly: false }),
  plat('dormancy', 'Dormancy', { ship: 5, def: 15, ind: 20, eco: 10, tech: 50 }, 'research', 'Sleep, then wake with a hard promise.', 'Always a double-edged sword.', '#93a4c4', { races: ['lithari'], homeOnly: false }, 'alwaysDoubleEdged'),

  plat('broodMother', 'Brood Mother', { ship: 5, def: 5, ind: 20, eco: 55, tech: 15 }, 'pop', 'Fill the brood halls.', 'Industry waits on the next clutch.', '#7ad14a', { races: ['saurian'], homeOnly: false }),
  plat('swarmSettler', 'Swarm Settler', { ship: 40, def: 0, ind: 20, eco: 30, tech: 10 }, 'ships', 'Colony hulls for the swarm.', 'Home world only. No defenses.', '#c8f5a8', { races: ['saurian'], homeOnly: true }),
  plat('hatcheryWarlord', 'Hatchery Warlord', { ship: 45, def: 20, ind: 20, eco: 10, tech: 5 }, 'ships', 'Hatch warriors and hulls.', 'The brood grows slowly in wartime.', '#ff6b6b', { races: ['saurian'], homeOnly: false, trigger: 'atWar' }),
  plat('greatFeast', 'Great Feast', { ship: 5, def: 5, ind: 15, eco: 60, tech: 15 }, 'pop', 'A feast that fills every hall.', 'Factories sit cold.', '#7ad14a', { races: ['saurian'], homeOnly: false }),

  plat('grandArchivist', 'Grand Archivist', { ship: 5, def: 5, ind: 15, eco: 15, tech: 60 }, 'research', 'Open the deep archive.', 'The colony builds almost nothing.', '#2ee6c5', { races: ['lumen'], homeOnly: false }),
  plat('mindAscendant', 'Mind Ascendant', { ship: 5, def: 5, ind: 10, eco: 10, tech: 70 }, 'research', 'All thought to the next theorem.', 'A fragile, brilliant world.', '#c8fff2', { races: ['lumen'], homeOnly: false }),
  plat('theorist', 'Theorist', { ship: 5, def: 5, ind: 15, eco: 10, tech: 65 }, 'tech', 'Finish one new technology this term.', 'Pass or fail. No partial credit.', '#2ee6c5', { races: ['lumen'], homeOnly: false }),
  plat('logician', 'Logician', { ship: 5, def: 10, ind: 20, eco: 25, tech: 40 }, 'research', 'Cool tempers with clean proofs.', 'Output stays ordinary.', '#2ee6c5', { races: ['lumen'], homeOnly: false }, 'calmUnrest'),

  plat('skyMarshal', 'Sky Marshal', { ship: 40, def: 15, ind: 20, eco: 10, tech: 15 }, 'ships', 'Marshal the aerie fleet.', 'Factories share the sky.', '#4de2ff', { races: ['aetheri'], homeOnly: false }),
  plat('aeriePatrol', 'Aerie Patrol', { ship: 35, def: 10, ind: 15, eco: 15, tech: 25 }, 'ships', 'Patrol hulls for the high clans.', 'A modest yard, thinner bases.', '#d7f8ff', { races: ['aetheri'], homeOnly: false }),
  plat('wingCaptain', 'Wing Captain', { ship: 25, def: 35, ind: 20, eco: 10, tech: 10 }, 'bases', 'Guard the thermals.', 'Fewer hulls than a Marshal.', '#4de2ff', { races: ['aetheri'], homeOnly: false }),
  plat('featherweightShipwright', 'Featherweight Shipwright', { ship: 60, def: 0, ind: 20, eco: 10, tech: 10 }, 'ships', 'Light hulls, fast yards.', 'No planetary defense at all.', '#6ec8ff', { races: ['aetheri'], homeOnly: false }),

  plat('queensBrood', "Queen's Brood", { ship: 5, def: 5, ind: 25, eco: 50, tech: 15 }, 'pop', 'The Queen wants more workers.', 'Labs stay dim.', '#f0d24a', { races: ['kithari'], homeOnly: false }),
  plat('queensLabor', "Queen's Labor", { ship: 5, def: 5, ind: 70, eco: 10, tech: 10 }, 'factories', 'Every drone to the line.', 'Almost no ships or research.', '#ff9a3c', { races: ['kithari'], homeOnly: false }),
  plat('queensMind', "Queen's Mind", { ship: 5, def: 5, ind: 30, eco: 10, tech: 50 }, 'research', 'The hive thinks as one.', 'Yards idle.', '#2ee6c5', { races: ['kithari'], homeOnly: false }),
  plat('queensWrath', "Queen's Wrath", { ship: 45, def: 25, ind: 20, eco: 5, tech: 5 }, 'ships', 'The hive goes to war.', 'Growth stops for the war effort.', '#ff6b6b', { races: ['kithari'], homeOnly: false, trigger: 'atWar' }),

  plat('medicineClanMother', 'Medicine Clan Mother', { ship: 20, def: 25, ind: 25, eco: 15, tech: 15 }, 'bases', 'Hold the den and the landing grounds.', 'No single craft leads.', '#c9843a', { races: ['ursari'], homeOnly: false }),
  plat('warChiefBear', 'War Chief Bear', { ship: 35, def: 30, ind: 20, eco: 10, tech: 5 }, 'ships', 'The war chief calls the clans.', 'The den grows slowly.', '#ff6b6b', { races: ['ursari'], homeOnly: false, trigger: 'atWar' }),
  plat('denKeeper', 'Den Keeper', { ship: 5, def: 25, ind: 20, eco: 40, tech: 10 }, 'pop', 'Keep the den fed and guarded.', 'Few hulls.', '#f0d0a0', { races: ['ursari'], homeOnly: false }),
  plat('salmonRun', 'Salmon Run', { ship: 5, def: 10, ind: 20, eco: 50, tech: 15 }, 'pop', 'A rich run fills the clans.', 'Industry waits on the season.', '#7ad14a', { races: ['ursari'], homeOnly: false }),

  plat('overclocker', 'Overclocker', { ship: 10, def: 5, ind: 70, eco: 5, tech: 10 }, 'factories', 'Overclock every line.', 'Always a double-edged sword.', '#ff9a3c', { races: ['ferrum'], homeOnly: false }, 'alwaysDoubleEdged'),
  plat('patchNetwork', 'Patch Network', { ship: 10, def: 10, ind: 40, eco: 10, tech: 30 }, 'factories', 'Patch the grid and keep building.', 'No one slider dominates.', '#ffd0a0', { races: ['ferrum'], homeOnly: false }),
  plat('assemblyPrime', 'Assembly Prime', { ship: 15, def: 5, ind: 65, eco: 5, tech: 10 }, 'factories', 'The prime assembly never stops.', 'Ecology is a rounding error.', '#ff9a3c', { races: ['ferrum'], homeOnly: false }),
  plat('purgeProtocol', 'Purge Protocol', { ship: 10, def: 20, ind: 40, eco: 10, tech: 20 }, 'factories', 'Purge unrest if the quota is met.', 'A cold, hard term.', '#ff6b6b', { races: ['ferrum'], homeOnly: false, trigger: 'highUnrest' }, 'purgeUnrest'),

  plat('shadowBroker', 'Shadow Broker', { ship: 10, def: 10, ind: 25, eco: 15, tech: 40 }, 'research', 'Buy secrets and sell silence.', 'The colony stays in half-light.', '#b07cff', { races: ['nyxari'], homeOnly: false }),
  plat('maskDiplomat', 'Mask Diplomat', { ship: 10, def: 10, ind: 25, eco: 25, tech: 30 }, 'pop', 'A pleasant mask and a growing world.', 'Nothing extreme.', '#d8ccff', { races: ['nyxari'], homeOnly: false }),
  plat('infiltrator', 'Infiltrator', { ship: 15, def: 5, ind: 20, eco: 10, tech: 50 }, 'research', 'Labs first. Loyalty runs high.', 'The yards stay thin.', '#b07cff', { races: ['nyxari'], homeOnly: false }, 'highLoyalty'),
  plat('shapeshifterPretender', 'Shapeshifter Pretender', { ship: 20, def: 10, ind: 25, eco: 15, tech: 30 }, 'ships', 'A new face halfway through the term.', 'Loyalty can swing either way.', '#b07cff', { races: ['nyxari'], homeOnly: false }, 'loyaltySwing'),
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
export const PROMISE_PLATFORM_SCALE: Record<PlatformId, number> = {
  industrialist: 1.05,
  environmentalist: 1.03,
  shipwright: 0.98,
  scholar: 1.03,
  warden: 1.16,
  colonizer: 1,
  caretaker: 1,
  religiousFanatics: 1,
  warChiefNationalist: 1,
  plagueHealer: 1.03,
  frontierHomesteader: 1.03,
  machinePolitician: 1.05,
  reformer: 1,
  councilWhip: 1,
  technocrat: 0.9,
  tradeEnvoy: 1.05,
  senateModerate: 1.03,
  charterMerchant: 1,
  peacemaker: 1.03,
  prideHuntress: 0.98,
  warlordsClaw: 0.98,
  honorDuelist: 1.16,
  royalHunt: 0.98,
  deepLithic: 1.05,
  slowCrystal: 0.88,
  stoneArchitect: 1.16,
  dormancy: 1.03,
  broodMother: 1.03,
  swarmSettler: 1,
  hatcheryWarlord: 0.98,
  greatFeast: 1.03,
  grandArchivist: 1.03,
  mindAscendant: 1.03,
  theorist: 1,
  logician: 1,
  skyMarshal: 0.98,
  aeriePatrol: 0.98,
  wingCaptain: 1.16,
  featherweightShipwright: 0.98,
  queensBrood: 1.03,
  queensLabor: 1.05,
  queensMind: 1.03,
  queensWrath: 0.98,
  medicineClanMother: 1.16,
  warChiefBear: 0.98,
  denKeeper: 1.03,
  salmonRun: 1.03,
  overclocker: 1.05,
  patchNetwork: 1.45,
  assemblyPrime: 1.35,
  purgeProtocol: 1.05,
  shadowBroker: 1.03,
  maskDiplomat: 1.03,
  infiltrator: 1.03,
  shapeshifterPretender: 0.98,
}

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

/** Game stage by turn. GNN events start at turn 50; soak campaigns run to 200. */
export const GAME_STAGE = { mid: 50, late: 100 } as const
/** Pop at or above this is a developed world (short-term band). Below it is developing. */
export const MATURE_POP = 60
export const LOW_TRUST_TRIGGER = 40
export const COUNCIL_SOON = { years: 3, worlds: 2 } as const
export const FANATIC_PROMISE_MULT = 1.5
export const FANATIC_CAPITAL = 2
export const REFORMER_KEEP_TRUST = 4
export const PEACEMAKER_KEEP_TRUST = 1
export const LOGICIAN_UNREST = 1
export const PURGE_UNREST = 40
export const COUNCIL_WHIP_VOTES = 1
export const MACHINE_LOYALTY_MAX = 55
export const INFILTRATOR_LOYALTY_MIN = 55
