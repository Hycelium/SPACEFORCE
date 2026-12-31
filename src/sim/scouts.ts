import { autoFlags, orderFleet, setAutoFlags } from './fleet'
import { canReach, dist, explored, isScoutShip, playerEmpire, starById, travelEta } from './query'
import type { Fleet, GameState } from './types'

export type ScoutTarget = { starId: string; eta: number }

export type ScoutReport = {
  fleetId: string
  designId: string
  /** Which of the fleet's ships of this design. */
  index: number
  auto: boolean
  /** Null while travelling. */
  atStarId: string | null
  /** Where it is flying, or where Next Turn will send it. */
  target: ScoutTarget | null
}

type Unit = ScoutReport & { lone: Fleet }

function playerScouts(state: GameState): Unit[] {
  const player = playerEmpire(state)
  return state.fleets.filter((fleet) => fleet.ownerId === player.id).flatMap((fleet) =>
    Object.keys(fleet.ships).filter((designId) => isScoutShip(player, designId)).flatMap((designId) =>
      autoFlags(fleet, designId).map((auto, index) => ({
        fleetId: fleet.id,
        designId,
        index,
        auto,
        atStarId: fleet.destStarId ? null : fleet.starId,
        target: fleet.destStarId ? { starId: fleet.destStarId, eta: fleet.remaining } : null,
        // Range and speed are the scout's own, because it leaves the rest of the fleet behind.
        lone: { ...fleet, ships: { [designId]: 1 } },
      }))))
}

/**
 * Every player scout with its current target. Idle auto-scouts are matched to the nearest unexplored star in
 * fuel range, closest pair first, skipping stars that already have one of the player's fleets on the way.
 */
function planScouts(state: GameState): Unit[] {
  const player = playerEmpire(state)
  const units = playerScouts(state)
  const claimed = new Set(state.fleets.filter((fleet) => fleet.ownerId === player.id && fleet.destStarId).map((fleet) => fleet.destStarId))
  const open = state.stars.filter((star) => !explored(player, star.id) && !claimed.has(star.id))
  const pairs = units.filter((unit) => unit.auto && unit.atStarId).flatMap((unit) => {
    const from = starById(state, unit.atStarId)!
    return open.filter((star) => canReach(state, unit.lone, star)).map((star) => ({ unit, star, distance: dist(from, star) }))
  })
  for (const { unit, star } of pairs.sort((a, b) => a.distance - b.distance)) {
    if (unit.target || claimed.has(star.id)) continue
    unit.target = { starId: star.id, eta: travelEta(state, unit.lone, star) }
    claimed.add(star.id)
  }
  return units
}

export function scoutReports(state: GameState): ScoutReport[] {
  return planScouts(state).map(({ fleetId, designId, index, auto, atStarId, target }) => ({ fleetId, designId, index, auto, atStarId, target }))
}

/** Next Turn sends idle auto-scouts exactly where `scoutReports` said they would go. */
export function runAutoScouts(state: GameState): void {
  const launches = planScouts(state).filter((unit) => unit.auto && unit.atStarId && unit.target)
  // Highest index first, so the ships still waiting keep their places in the fleet.
  for (const { fleetId, designId, index, target } of launches.sort((a, b) => b.index - a.index)) {
    const fleet = state.fleets.find((item) => item.id === fleetId)!
    const flags = autoFlags(fleet, designId)
    const sent = orderFleet(state, fleetId, target!.starId, { [designId]: 1 })
    if (!sent) continue
    if (sent !== fleet) setAutoFlags(fleet, designId, flags.filter((_, item) => item !== index))
    setAutoFlags(sent, designId, [true])
  }
}

export function setAutoScout(state: GameState, fleetId: string, designId: string, index: number, on: boolean): void {
  const player = playerEmpire(state)
  const fleet = state.fleets.find((item) => item.id === fleetId && item.ownerId === player.id)
  if (!fleet || !isScoutShip(player, designId)) return
  setAutoFlags(fleet, designId, autoFlags(fleet, designId).map((flag, item) => (item === index ? on : flag)))
}

/** Switches every scout the player has. While on, newly built scouts start on auto. */
export function setAutoScoutAll(state: GameState, on: boolean): void {
  const player = playerEmpire(state)
  player.autoScoutAll = on
  for (const unit of playerScouts(state)) setAutoScout(state, unit.fleetId, unit.designId, unit.index, on)
}
