import { DIRECT_RULE_UNREST, LOGICIAN_UNREST, PLATFORM_BY_ID, REVOLT_RISK, REVOLT_WARNING_TURNS, TRUST, TRUST_UNREST, UNREST_MAX, UNREST_PER_EXTRA_TERM } from '../data'
import { seatCaretaker } from './elections'
import { enqueueNews } from './events'
import { isOutlier, nextTerms } from './leaderPower'
import { termLength } from './platforms'
import { colonyRebelling, empireById, revoltSize } from './query'
import type { Rng } from './rng'
import type { Colony, GameState, Leader } from './types'

type Track = Pick<Leader, 'quality' | 'terms'>

/** Low trust makes a leader's unrest rise faster, high trust slower. */
export function trustFactor(trust: number): number {
  return TRUST_UNREST.none + (TRUST_UNREST.full - TRUST_UNREST.none) * (trust / TRUST.max)
}

/** Unrest an outlier adds over his current term. His first term is free. */
export function termUnrest(leader: Track, trust: number = TRUST.start): number {
  const extra = leader.terms - 1
  if (extra < 1 || !isOutlier(leader)) return 0
  return (UNREST_PER_EXTRA_TERM.first + UNREST_PER_EXTRA_TERM.step * (extra - 1)) * trustFactor(trust)
}

/** Chance this turn that the crowd turns and the countdown starts. Short terms carry more risk per turn, so every term counts the same. */
export function revoltRisk(unrest: number, leader: Track & Pick<Leader, 'termTurns'>): number {
  if (unrest <= REVOLT_RISK.from) return 0
  const heat = (unrest - REVOLT_RISK.from) / (UNREST_MAX - REVOLT_RISK.from)
  const stay = Math.max(1, (leader.terms - 1) / REVOLT_RISK.extraTerms)
  return 1 - Math.exp((-heat * stay) / leader.termTurns)
}

/** What one more term with the sitting leader looks like: unrest at the end, and the chance of a revolt warning on the way. */
export function reelectionOutlook(colony: Colony, trust: number): { unrest: number; risk: number } {
  const leader = { quality: colony.leader?.quality ?? 1, terms: nextTerms(colony), termTurns: termLength(colony.pop) }
  let unrest = colony.unrest
  let calm = colony.rebellionIn === null ? 1 : 0
  for (let turn = 0; turn < leader.termTurns; turn += 1) {
    unrest = Math.min(UNREST_MAX, unrest + termUnrest(leader, trust) / leader.termTurns)
    calm *= 1 - revoltRisk(unrest, leader)
  }
  return { unrest, risk: 1 - calm }
}

function tell(state: GameState, colony: Colony, title: string, text: string): void {
  if (colony.ownerId === state.playerId) enqueueNews(state, title, text, colony.starId)
}

/** The leader falls and his gains go with him. The last loyal planet does not revolt, because no troops could retake it. */
function overthrow(state: GameState, colony: Colony, rng: Rng): void {
  const name = colony.leader!.name
  const helped = state.colonies.some((item) => item !== colony && item.ownerId === colony.ownerId && !colonyRebelling(item))
  if (helped) colony.rebels = Math.max(colony.rebels, revoltSize(colony))
  seatCaretaker(state, colony, rng)
  if (helped) tell(state, colony, 'Revolt', `${colony.name} has risen against ${name} and produces nothing. Land troops to retake it.`)
  else tell(state, colony, 'Leader Ousted', `Crowds on ${colony.name} have thrown out ${name}. A caretaker holds office until the next vote.`)
}

/** Runs once per turn. News events, spies and spreading revolts keep their own rules and give no warning. */
export function tickUnrest(state: GameState, rng: Rng): void {
  for (const colony of state.colonies) {
    const leader = colony.leader
    const empire = empireById(state, colony.ownerId)
    if (!empire) continue
    if (colony.directRule && !leader) {
      if (!colonyRebelling(colony)) colony.unrest = Math.min(UNREST_MAX, colony.unrest + DIRECT_RULE_UNREST)
      continue
    }
    if (!leader) continue
    if (colonyRebelling(colony)) {
      colony.rebellionIn = null
      continue
    }
    colony.unrest = Math.min(UNREST_MAX, colony.unrest + termUnrest(leader, empire.trust) / leader.termTurns)
    if (PLATFORM_BY_ID[leader.platform].rule === 'calmUnrest') colony.unrest = Math.max(0, colony.unrest - LOGICIAN_UNREST)
    if (colony.rebellionIn !== null) {
      colony.rebellionIn -= 1
      if (colony.rebellionIn <= 0) overthrow(state, colony, rng)
    } else if (rng.chance(revoltRisk(colony.unrest, leader))) {
      colony.rebellionIn = REVOLT_WARNING_TURNS
      tell(state, colony, 'Unrest', `Crowds on ${colony.name} have turned against ${leader.name}. They will revolt in ${REVOLT_WARNING_TURNS} turns.`)
    }
  }
}
