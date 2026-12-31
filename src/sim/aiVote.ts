import type { Objective } from '../data'
import { colonyShipId } from './aiDesign'
import { colonyShipCanSettle } from './aiFleet'
import { getLink } from './diplomacy'
import { colonyAt, factoryRefitDue, fittedControls, starById } from './query'
import type { Candidate, Colony, Empire, GameState, SliderId } from './types'

/** 1oom AI p3 weights: ship/def/ind/eco then computer/construction/force/planetology/propulsion. */
export const OBJECTIVE_WEIGHTS: Record<Objective | 'war', readonly number[]> = {
  diplomat: [1, 2, 4, 1, 2, 2, 4, 2, 3],
  militarist: [4, 1, 2, 1, 3, 1, 4, 2, 1],
  expansionist: [2, 4, 1, 1, 1, 1, 3, 5, 2],
  technologist: [1, 2, 3, 1, 4, 2, 3, 2, 2],
  industrialist: [1, 2, 4, 1, 1, 5, 4, 1, 2],
  ecologist: [1, 1, 2, 4, 1, 2, 4, 1, 5],
  war: [4, 1, 1, 1, 2, 2, 4, 2, 1],
}

/** The first four weights are out of 13; the remainder goes to Tech. */
const WEIGHT_TOTAL = 13

export function atWar(state: GameState, empireId: string): boolean {
  return state.empires.some((other) => other.id !== empireId && getLink(state, empireId, other.id).treaty === 'war')
}

/** True while there is an open world this empire can settle and fewer than two colony ships in service. */
export function needsColonyShip(state: GameState, empire: Empire): boolean {
  const colonyId = colonyShipId(empire)
  const colonyShips = state.fleets
    .filter((fleet) => fleet.ownerId === empire.id)
    .reduce((sum, fleet) => sum + (fleet.ships[colonyId] ?? 0) + (colonyId === 'colony' ? 0 : fleet.ships.colony ?? 0), 0)
  return colonyShips < 2 && state.stars.some((star) => !colonyAt(state, star.id) && colonyShipCanSettle(empire, star))
}

function sliderNeeds(state: GameState, empire: Empire, colony: Colony): Record<SliderId, number> {
  const war = atWar(state, empire.id)
  const weights = OBJECTIVE_WEIGHTS[war ? 'war' : empire.objective]
  const [ship, def, ind, eco] = [weights[0]!, weights[1]!, weights[2]!, weights[3]!]
  const needs = { ship, def, ind, eco, tech: WEIGHT_TOTAL - ship - def - ind - eco }
  const maxPop = starById(state, colony.starId)?.planet?.maxPop ?? colony.pop
  const staffed = colony.factories >= colony.pop * fittedControls(colony, empire) && factoryRefitDue(colony, empire) <= 0
  if (staffed) needs.ind = 0
  else if (colony.pop < maxPop * 0.75) needs.ind += 6
  if (colony.pop < maxPop * 0.5) needs.eco += 2
  if (needsColonyShip(state, empire) && colony.factories >= colony.pop) needs.ship += 5
  if (war) needs.ship += 3
  if (colony.bases > 4) needs.def = 0
  return needs
}

/** Computer empires vote for the platform that best fits what the colony needs now. */
export function aiPickCandidate(
  state: GameState,
  empire: Empire,
  colony: Colony,
  candidates: Candidate[],
  allocationOf: (candidate: Candidate) => Record<SliderId, number>,
  appealOf: (candidate: Candidate) => number = () => 1,
): Candidate {
  const needs = sliderNeeds(state, empire, colony)
  let best = candidates[0]!
  let bestScore = -Infinity
  for (const candidate of candidates) {
    const plan = allocationOf(candidate)
    const fit = plan.ship * needs.ship + plan.def * needs.def + plan.ind * needs.ind + plan.eco * needs.eco + plan.tech * needs.tech
    const score = fit * appealOf(candidate)
    if (score > bestScore) {
      best = candidate
      bestScore = score
    }
  }
  return best
}
