import {
  COUNCIL_SOON,
  GAME_STAGE,
  LOW_TRUST_TRIGGER,
  MATURE_POP,
  LOYALTY_RANGE,
  PLATFORM_BY_ID,
  REVOLT_RISK,
  type PlatformDef,
  type PlatformId,
  type TriggerId,
} from '../data'
import { atWar } from './aiVote'
import { colonizedHabitable, habitableStars, livingEmpires } from './council'
import { dist, empireById, fuelRange, starById, visibleFleets } from './query'
import type { Rng } from './rng'
import type { Colony, Empire, GameState } from './types'

function triggersOf(platform: PlatformDef): TriggerId[] {
  const { trigger } = platform.eligibility
  if (!trigger) return []
  return Array.isArray(trigger) ? trigger : [trigger]
}

export function isSituational(platform: PlatformDef): boolean {
  return triggersOf(platform).length > 0
}

export function gameStage(turn: number): 'early' | 'mid' | 'late' {
  if (turn >= GAME_STAGE.late) return 'late'
  if (turn >= GAME_STAGE.mid) return 'mid'
  return 'early'
}

/** True when a fleet this colony's owner can see is at the star, headed there, or close enough to fly in. */
export function planetThreatened(state: GameState, colony: Colony): boolean {
  const star = starById(state, colony.starId)
  const empire = empireById(state, colony.ownerId)
  if (!star || !empire) return false
  for (const fleet of visibleFleets(state, empire)) {
    if (fleet.ownerId === colony.ownerId) continue
    if (fleet.starId === colony.starId || fleet.destStarId === colony.starId) return true
    const owner = empireById(state, fleet.ownerId)
    if (!owner) continue
    const from = fleet.starId ? starById(state, fleet.starId) : null
    const pos = from ?? { x: fleet.x, y: fleet.y }
    if (dist(pos, star) <= fuelRange(owner)) return true
  }
  return false
}

const CRISIS_GNN = new Set(['plague', 'mineralPoor', 'mineralRich', 'comet', 'monster', 'rebellion'])

export function colonyEventActive(state: GameState, colony: Colony): boolean {
  if (colony.plague > 0 || colony.rebels > 0) return true
  if (state.comet?.starId === colony.starId) return true
  const notices = [state.pendingGnn, ...state.gnnQueue]
  return notices.some((notice) => notice?.starId === colony.starId && CRISIS_GNN.has(notice.kind))
}

export function councilVoteSoon(state: GameState): boolean {
  if (state.finalWar || state.winnerId) return false
  if (livingEmpires(state).length < 3) return false
  const need = Math.floor((habitableStars(state) * 2) / 3)
  if (!state.council.convened) return colonizedHabitable(state) >= need - COUNCIL_SOON.worlds
  const wait = (25 - (state.year % 25)) % 25
  return wait <= COUNCIL_SOON.years
}

export function triggerFires(state: GameState, colony: Colony, empire: Empire, trigger: TriggerId): boolean {
  if (trigger === 'atWar') return atWar(state, empire.id)
  if (trigger === 'planetThreatened') return planetThreatened(state, colony)
  if (trigger === 'event') return colonyEventActive(state, colony)
  if (trigger === 'plague') return colony.plague > 0
  if (trigger === 'early' || trigger === 'mid' || trigger === 'late') return gameStage(state.turn) === trigger
  if (trigger === 'lowTrust') return empire.trust < LOW_TRUST_TRIGGER
  if (trigger === 'highUnrest') return colony.unrest > REVOLT_RISK.from
  if (trigger === 'councilVoteSoon') return councilVoteSoon(state)
  if (trigger === 'developing') return colony.pop < MATURE_POP
  if (trigger === 'developed') return colony.pop >= MATURE_POP
  return false
}

/** Pure eligibility: race, home-only, and optional situational triggers. */
export function platformEligible(state: GameState, colony: Colony, platform: PlatformDef | PlatformId): boolean {
  const def = typeof platform === 'string' ? PLATFORM_BY_ID[platform] : platform
  if (def.level === 'caretaker') return false
  const empire = empireById(state, colony.ownerId)
  if (!empire) return false
  if (def.eligibility.races !== 'all' && !def.eligibility.races.includes(empire.raceId)) return false
  const home = empire.homeStarId === colony.starId
  if (def.eligibility.homeOnly && !home) return false
  if (def.level === 'home' && !home) return false
  const triggers = triggersOf(def)
  if (triggers.length === 0) return true
  return triggers.some((trigger) => triggerFires(state, colony, empire, trigger))
}

export function regularPlatforms(state: GameState, colony: Colony): PlatformId[] {
  return (Object.values(PLATFORM_BY_ID) as PlatformDef[])
    .filter((item) => !isSituational(item) && platformEligible(state, colony, item))
    .map((item) => item.id)
}

export function situationalPlatforms(state: GameState, colony: Colony): PlatformDef[] {
  return (Object.values(PLATFORM_BY_ID) as PlatformDef[]).filter((item) => isSituational(item) && platformEligible(state, colony, item))
}

/** Keep tech counts current, and swing a Shapeshifter's loyalty once at mid-term. */
export function tickPlatformRules(state: GameState, rng: Rng): void {
  for (const colony of state.colonies) {
    const leader = colony.leader
    const empire = empireById(state, colony.ownerId)
    if (!leader || !empire) continue
    leader.techsNow = empire.tech.known.length
    if (PLATFORM_BY_ID[leader.platform].rule !== 'loyaltySwing' || leader.loyaltySwung || colony.nextElectionTurn === null) continue
    const mid = colony.nextElectionTurn - Math.ceil(leader.termTurns / 2)
    if (state.turn < mid) continue
    leader.loyalty = rng.int(LOYALTY_RANGE[0], LOYALTY_RANGE[1])
    leader.loyaltySwung = true
  }
}
