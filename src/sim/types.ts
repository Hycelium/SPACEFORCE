import type {
  Difficulty,
  EnvironmentId,
  GalaxySize,
  GnnEventKind,
  GoalKind,
  Objective,
  Personality,
  PlatformId,
  RaceId,
  HullId,
  ShipDesign,
  SpecialId,
  SpyMission,
  TreatyKind,
  WeaponMount,
  StarColor,
  TechField,
  TechNotice,
  TechState,
  TraitId,
} from '../data'

export type SliderId = 'ship' | 'def' | 'ind' | 'eco' | 'tech'
export const SLIDER_IDS: SliderId[] = ['ship', 'def', 'ind', 'eco', 'tech']

export type Planet = {
  environment: EnvironmentId
  maxPop: number
  baseMaxPop: number
  special: SpecialId
  fertile: boolean
  gaia?: boolean
  /** Maximum population lost for good to failed double-edged leaders. */
  scar?: number
}

export type Star = {
  id: string
  name: string
  x: number
  y: number
  z: number
  color: StarColor
  planet: Planet | null
  inNebula: boolean
  orion: boolean
}

export type LeaderGoal = { kind: GoalKind; target: number }

export type Candidate = {
  id: string
  /** Name, title, and bio are flavor only. */
  name: string
  title: string
  bio: string
  /** Portrait race. Ordinary candidates match the colony owner's race. */
  face: RaceId
  platform: PlatformId
  traits: TraitId[]
  /** Higher support means an easier promise. */
  support: number
  /** Support bought with Political Capital on this ballot. Part of `support`. */
  backed: number
  /** Rolled and saved now; espionage reads it from Phase 3 step (d). */
  loyalty: number
  /** Hidden on the ballot. Drives the leader's output bonus. */
  quality: number
  /** Shown on the ballot. A broken promise can cripple the planet. */
  doubleEdged: boolean
  goal: LeaderGoal | null
}

export type Leader = Candidate & {
  shipsBuilt: number
  researchDone: number
  /** Consecutive terms served, counting this one. */
  terms: number
  /** Length of the current term. */
  termTurns: number
  /** Empire tech count when this term started. Used by pass/fail tech goals. */
  techsAtSeat: number
  /** Empire tech count now. Kept in step after research each turn. */
  techsNow: number
  /** Shapeshifter loyalty has already swung this term. */
  loyaltySwung: boolean
}

/** How the last term ended: `trust` is the change in empire trust, `scar` the maximum population lost for good. */
export type Outgoing = { name: string; goal: string; kept: boolean; trust: number; scar: number; capital: number }

export type Election = {
  starId: string
  home: boolean
  candidates: Candidate[]
  /** The sitting leader standing for another term. Null after a caretaker. */
  incumbent: Candidate | null
  outgoing: Outgoing | null
  rerolls: number
}

export type Colony = {
  starId: string
  ownerId: string
  name: string
  pop: number
  popFrac: number
  factories: number
  waste: number
  bases: number
  planetShield: number
  shieldPaid: number
  /** Unspent Def BCs toward the next missile base. */
  baseProgress: number
  /** Unspent Ind BCs toward the next factory. */
  factoryProgress: number
  /** Robotic-control level the colony's factories are fitted for. */
  factoryControls: number
  /** BCs paid toward the current factory refit. */
  refitPaid: number
  /** Base-package cost the existing missile bases are fitted for. */
  baseFit: number
  /** BCs paid toward upgrading existing missile bases. */
  upgradePaid: number
  atmoPaid: number
  soilPaid: number
  /** Set every turn from the leader's platform while `leader` is not null. */
  sliders: Record<SliderId, number>
  locks: Record<SliderId, boolean>
  leader: Leader | null
  /** The vote is due once `turn` reaches this. Null means the colony holds no elections. */
  nextElectionTurn: number | null
  /** Player or classic AI sliders: Overrule (no leader) or Religious Fanatics (leader still seated). */
  directRule: boolean
  /** The coming vote was called early, so this term does not count as served. */
  snapVote: boolean
  buildDesignId: string
  shipProgress: number
  relocStarId: string | null
  reserve: number
  lastGrowth: number
  justColonized: boolean
  rebels: number
  /** 0-100. Above 60 a revolt warning can start. */
  unrest: number
  /** Turns until the planet revolts against its leader. Null when no revolt is brewing. */
  rebellionIn: number | null
  /** Permanent output bonus left by retired leaders: 0.06 is +6%. */
  legacy: number
  plague: number
}

export type Fleet = {
  id: string
  ownerId: string
  starId: string | null
  destStarId: string | null
  fromStarId: string | null
  x: number
  y: number
  ships: Record<string, number>
  remaining: number
  speed: number
  arrived: boolean
  /** Which scouts aboard are on auto, per design. Read it with `autoFlags`: missing entries are off. */
  autoScouts?: Record<string, boolean[]>
}

export type StarIntel = {
  ownerId: string | null
  seenTurn: number
}

export type Empire = {
  id: string
  raceId: RaceId
  name: string
  leaderName: string
  homeworldName: string
  /** The home planet, whose ballot can carry home-only platforms. */
  homeStarId: string | null
  color: string
  isPlayer: boolean
  treasury: number
  taxRate: number
  tech: TechState
  designs: ShipDesign[]
  explored: string[]
  intel: Record<string, StarIntel>
  personality: Personality
  objective: Objective
  securityPct: number
  /** 0-100. Kept promises raise it, broken ones lower it. Low trust makes unrest rise faster. */
  trust: number
  /** Political Capital. Earned only by kept promises. */
  capital: number
  /** Promises kept and broken over the campaign. */
  promises: { kept: number; broken: number }
  /** Same counts, split by platform id. */
  promiseByPlatform?: Record<string, { kept: number; broken: number }>
  /** Turns until the next classic AI redesign cycle (1oom ai_p2_countdown). */
  aiDesignCountdown?: number
  /** Turns until the next classic AI colony-slider rebalance, used while a planet is under direct rule. */
  aiSliderCountdown?: number
  /** Fingerprint of ship-design tech; AI redesigns when this changes. */
  aiDesignTechKey?: string
  aiDesignsCreated?: number
  aiDesignsScrapped?: number
  /** War Room setting: newly built scouts start on auto. */
  autoScoutAll?: boolean
}

export type GameEvent = {
  id: string
  turn: number
  text: string
  starId?: string
}

export type NewGameOptions = {
  seed?: number
  galaxySize: GalaxySize
  difficulty: Difficulty
  opponents: number
  raceId: RaceId
  color: string
  leaderName: string
  homeworldName: string
}

export type CombatFx = {
  kind: 'beam' | 'missile' | 'torpedo' | 'bomb' | 'shield' | 'explode'
  fromX: number
  fromY: number
  toX: number
  toY: number
  hit: boolean
  weaponId?: string
}

export type CombatStack = {
  id: string
  ownerId: string
  fleetId: string
  designId: string
  name: string
  hull: string
  x: number
  y: number
  hullHp: number[]
  maxHp: number
  shield: number
  computer: number
  ecm: number
  maneuver: number
  speed: number
  attack: number
  beamDef: number
  missileDef: number
  initiative: number
  scanner: boolean
  repair: number
  specials: string[]
  cloaked: boolean
  skipTurn: boolean
  weapons: { id: string; count: number; heavy: boolean; ammo: number }[]
  moved: boolean
  fired: boolean
  done: boolean
  waited: boolean
  retreated: boolean
}

export type BattleMissile = {
  id: string
  ownerId: string
  targetId: string
  x: number
  y: number
  speed: number
  ttl: number
  damage: number
  attack: number
  tier: number
  kind: 'missile' | 'torpedo'
  weaponId: string
}

export type BattleState = {
  starId: string
  attackerId: string
  defenderId: string
  round: number
  stacks: CombatStack[]
  missiles: BattleMissile[]
  log: string[]
  fx: CombatFx[]
  activeId: string | null
  done: boolean
  winnerId: string | null
  planetHits: number
  basesAtStart: number
  planetPopAcc?: number
  planetFactAcc?: number
  popLost?: number
  factoriesLost?: number
  popAtStart?: number
  factoriesAtStart?: number
}

export type BattleSideReport = {
  empireId: string
  lost: Record<string, number>
  survived: Record<string, number>
}

export type BattleReport = {
  starId: string
  result: 'Victory' | 'Defeat' | 'Retreated' | 'Draw'
  attacker: BattleSideReport
  defender: BattleSideReport
  basesDestroyed: number
  planetHits: number
  planetInvolved: boolean
  popLost?: number
  factoriesLost?: number
}

export type BombardReport = {
  hits: number
  popLost: number
  factoriesLost: number
  basesLost: number
  destroyed: boolean
  popBefore: number
  popAfter: number
  factoriesBefore: number
  factoriesAfter: number
  basesBefore: number
  basesAfter: number
  payloads: string[]
}

export type GroundRound = {
  attacker: number
  defender: number
  attackerLost: boolean
}

export type InvasionReport = {
  starId: string
  attackerId: string
  defenderId: string
  attackerTroops: number
  defenderTroops: number
  attackerLeft: number
  defenderLeft: number
  captured: boolean
  salvage: string[]
  rounds: GroundRound[]
  transportsSent?: number
  transportsLanded?: number
  factories?: number
  rebellion?: boolean
  attackerGear?: string[]
  defenderGear?: string[]
  attackerForce?: number
  defenderForce?: number
}

export type DiploLink = {
  contacted: boolean
  relations: number
  baseDp: number
  treaty: TreatyKind
  tradeBc: number
  tradeProfit: number
  peaceLeft: number
  spies: number
  spyBank: number
  spySpend: number
  spyMission: SpyMission
  techTribute: number
  oathBreak: number
  wars: number
  tempTreaty: number
  tempPeace: number
  tempTrade: number
  tempExchange: number
  tempDiplomat: number
  lastVote: string | null
  warDealt: number
  warTaken: number
  changed: boolean
}

export type AudienceOffer = {
  fromId: string
  toId: string
  kind: 'greeting' | 'trade' | 'tech' | 'peace' | 'war' | 'warning' | 'tribute' | 'nap' | 'alliance'
  text: string
  tradeBc?: number
  giveTech?: string
  wantTech?: string
  tributeBc?: number
}

export type CouncilState = {
  candidateIds: [string, string]
  votes: Record<string, string | null>
  totals: Record<string, number>
  needed: number
  playerVoted: boolean
  winnerId: string | null
}

export type GnnBroadcast = {
  kind: GnnEventKind | 'news'
  title: string
  text: string
  starId?: string
}

export type SpyReport = {
  text: string
  starId?: string
  actorId?: string
  techId?: string
}

export type SalvageNotice = {
  techs: string[]
  raceId: RaceId
}

export type SabotagePick = {
  targetId: string
  spies: number
}

export type VictoryKind = 'diplomatic' | 'conquest' | 'defeat' | 'councilLoss'

export type GameState = {
  version: 5
  seed: number
  rngState: number
  turn: number
  year: number
  galaxySize: GalaxySize
  difficulty: Difficulty
  width: number
  height: number
  stars: Star[]
  colonies: Colony[]
  fleets: Fleet[]
  empires: Empire[]
  playerId: string
  events: GameEvent[]
  pendingColonize: { starId: string; fleetId: string } | null
  pendingBattle: BattleState | null
  pendingBattleReport: BattleReport | null
  pendingBombard: { starId: string; attackerId: string } | null
  bombardReport: BombardReport | null
  pendingInvasion: InvasionReport | null
  pendingTech: TechNotice | null
  techQueue: TechNotice[]
  pendingSalvage: SalvageNotice | null
  midTurn: boolean
  settledStars: string[]
  winnerId: string | null
  selectedStarId: string | null
  links: Record<string, DiploLink>
  pendingAudience: AudienceOffer | null
  pendingCouncil: CouncilState | null
  pendingCouncilVerdict: { winnerId: string } | null
  pendingGnn: GnnBroadcast | null
  gnnQueue: GnnBroadcast[]
  pendingSpy: SpyReport | null
  spyQueue: SpyReport[]
  pendingSabotage: SabotagePick | null
  pendingSteal: { targetId: string; fields: TechField[] } | null
  council: { convened: boolean; lastYear: number }
  pendingElection: Election | null
  electionQueue: Election[]
  finalWar: boolean
  guardianAlive: boolean
  ancientStarId: string | null
  gnnChance: number
  gnnUsed: GnnEventKind[]
  victoryKind: VictoryKind | null
  comet: { starId: string; turns: number; hp: number } | null
}

export type Command =
  | { type: 'selectStar'; starId: string | null }
  | { type: 'setSlider'; starId: string; slider: SliderId; value: number }
  | { type: 'toggleLock'; starId: string; slider: SliderId }
  | { type: 'electCandidate'; starId: string; candidateId: string }
  | { type: 'backCandidate'; starId: string; candidateId: string }
  | { type: 'rerollCandidates' | 'calmUnrest' | 'callSnapElection' | 'overruleLeader'; starId: string }
  | { type: 'setBuildDesign'; starId: string; designId: string }
  | { type: 'setReloc'; starId: string; destStarId: string | null }
  | { type: 'sendFleet'; fleetId: string; destStarId: string; ships: Record<string, number> }
  | { type: 'recallFleet'; fleetId: string }
  | { type: 'redirectFleet'; fleetId: string; destStarId: string }
  | { type: 'splitFleet'; fleetId: string; ships: Record<string, number> }
  | { type: 'mergeFleets'; fleetIds: string[] }
  | { type: 'setAutoScout'; fleetId: string; designId: string; index: number; on: boolean }
  | { type: 'setAutoScoutAll'; on: boolean }
  | { type: 'colonize'; accept: boolean; name?: string }
  | { type: 'sendTransports'; fromStarId: string; toStarId: string; pop: number }
  | { type: 'transferReserve'; starId: string; amount: number }
  | { type: 'setTax'; rate: number }
  | { type: 'setResearchSlider'; field: TechField; value: number }
  | { type: 'toggleResearchLock'; field: TechField }
  | { type: 'equalizeResearch' }
  | { type: 'setProject'; field: TechField; techId: string }
  | { type: 'ackTech' }
  | { type: 'ackSalvage' }
  | {
      type: 'saveDesign'
      draft: {
        name: string
        hull: HullId
        computer: number
        shield: number
        ecm: number
        armor: string
        engine: number
        maneuver: number
        weapons: WeaponMount[]
        specials: string[]
      }
    }
  | { type: 'scrapDesign'; designId: string }
  | { type: 'combatMove'; stackId: string; x: number; y: number }
  | { type: 'combatFire'; stackId: string; targetId: string }
  | { type: 'combatWait'; stackId: string }
  | { type: 'combatRetreat'; stackId: string }
  | { type: 'combatDone'; stackId: string }
  | { type: 'combatSpecial'; stackId: string; special: string; targetId?: string }
  | { type: 'combatAuto' }
  | { type: 'combatStep' }
  | { type: 'combatResumeAi' }
  | { type: 'combatResolve' }
  | { type: 'ackBattleReport' }
  | { type: 'bombard'; accept: boolean }
  | { type: 'ackInvasion' }
  | { type: 'setSecurity'; pct: number }
  | { type: 'setSpySpend'; targetId: string; pct: number }
  | { type: 'setSpyMission'; targetId: string; mission: SpyMission }
  | { type: 'openAudience'; targetId: string }
  | { type: 'closeAudience' }
  | { type: 'proposeTreaty'; targetId: string; treaty: 'nap' | 'alliance' | 'peace' }
  | { type: 'breakTreaty'; targetId: string; what: 'nap' | 'alliance' | 'peace' | 'trade' }
  | { type: 'declareWar'; targetId: string }
  | { type: 'offerTrade'; targetId: string; amount: number }
  | { type: 'exchangeTech'; targetId: string; giveId: string; takeId: string }
  | { type: 'giveTribute'; targetId: string; bc?: number; techId?: string }
  | { type: 'demandTribute'; targetId: string }
  | { type: 'threaten'; targetId: string }
  | { type: 'answerAudience'; accept: boolean }
  | { type: 'voteCouncil'; candidateId: string | null }
  | { type: 'councilVerdict'; accept: boolean }
  | { type: 'ackGnn' }
  | { type: 'ackSpy' }
  | { type: 'chooseSabotage'; starId: string; mode: 'bases' | 'factories' | 'revolt' }
  | { type: 'chooseSteal'; field: TechField }
  | { type: 'skipCovert' }
  | { type: 'endTurn' }

export type {
  Difficulty,
  EnvironmentId,
  GalaxySize,
  GnnEventKind,
  HullId,
  Objective,
  Personality,
  RaceId,
  ShipDesign,
  SpecialId,
  SpyMission,
  StarColor,
  TechField,
  TechNotice,
  TechState,
  TreatyKind,
  WeaponMount,
}
