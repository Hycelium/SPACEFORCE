import { CRIPPLE, PEACEMAKER_KEEP_TRUST, PLATFORM_BY_ID, PURGE_UNREST, REFORMER_KEEP_TRUST, TRUST, TRUST_LOSS, UNREST_MAX } from '../data'
import { earnCapital } from './capital'
import { enqueueNews } from './events'
import { goalText, promiseKept } from './promises'
import { empireById, starById } from './query'
import type { Rng } from './rng'
import type { Colony, Empire, GameState, Outgoing } from './types'

/** Whether the sitting leader kept his promise. Changes nothing. */
export function promiseResult(colony: Colony, state?: GameState): Outgoing | null {
  const { leader } = colony
  if (!leader?.goal) return null
  if (state && leader.goal.kind === 'tech') {
    const empire = empireById(state, colony.ownerId)
    if (empire) leader.techsNow = empire.tech.known.length
  }
  return { name: leader.name, goal: goalText(leader.goal), kept: promiseKept(colony, leader.goal), trust: 0, scar: 0, capital: 0 }
}

/** Most broken promises cost a point or two of trust; a few cost far more. */
export function rollTrustLoss(rng: Rng): number {
  const { min, alpha, max } = TRUST_LOSS
  return Math.min(max, Math.floor(min / Math.pow(1 - rng.next(), 1 / alpha)))
}

export function changeTrust(empire: Empire, points: number): number {
  const before = empire.trust
  empire.trust = Math.max(0, Math.min(TRUST.max, before + points))
  return empire.trust - before
}

/** Takes population room away for good. Terraforming adds on top of `baseMaxPop`, so lowering both keeps the loss. */
export function cripplePlanet(state: GameState, colony: Colony): number {
  const planet = starById(state, colony.starId)?.planet
  if (!planet) return 0
  const lost = Math.max(1, Math.round(planet.maxPop * CRIPPLE.maxPopLoss))
  if (planet.maxPop - lost < CRIPPLE.minMaxPop) return 0
  planet.maxPop -= lost
  planet.baseMaxPop = Math.max(1, planet.baseMaxPop - lost)
  planet.scar = (planet.scar ?? 0) + lost
  colony.pop = Math.min(colony.pop, planet.maxPop)
  return lost
}

/** Settles the finished term once, when its ballot opens. */
export function judgeTerm(state: GameState, colony: Colony, rng: Rng): Outgoing | null {
  const result = promiseResult(colony, state)
  const empire = empireById(state, colony.ownerId)
  if (!result || !empire) return result
  // A snap vote cuts the term short, so an unfinished promise is dropped, not broken.
  if (colony.snapVote && !result.kept) return null
  empire.promises[result.kept ? 'kept' : 'broken'] += 1
  const byPlatform = (empire.promiseByPlatform ??= {})
  const row = (byPlatform[colony.leader!.platform] ??= { kept: 0, broken: 0 })
  row[result.kept ? 'kept' : 'broken'] += 1
  const { termTurns, doubleEdged, platform } = colony.leader!
  const rule = PLATFORM_BY_ID[platform].rule
  if (result.kept) {
    const extra = rule === 'reformer' ? REFORMER_KEEP_TRUST - TRUST.kept : rule === 'peaceTrust' ? PEACEMAKER_KEEP_TRUST : 0
    if (rule === 'purgeUnrest') colony.unrest = Math.min(colony.unrest, PURGE_UNREST)
    const doubled = doubleEdged || rule === 'fanaticSliders'
    return { ...result, trust: changeTrust(empire, TRUST.kept + extra), capital: earnCapital(empire, termTurns, doubled) }
  }
  const loss = rollTrustLoss(rng)
  colony.unrest = Math.min(UNREST_MAX, colony.unrest + loss)
  const trust = changeTrust(empire, -loss)
  const scar = doubleEdged && rng.chance(CRIPPLE.chance) ? cripplePlanet(state, colony) : 0
  if (scar > 0 && empire.isPlayer) {
    enqueueNews(state, 'Lasting Damage', `${result.name} gambled with ${colony.name} and lost. Its maximum population is down by ${scar} for good.`, colony.starId)
  }
  return { ...result, trust, scar }
}
