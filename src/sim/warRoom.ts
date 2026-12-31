import type { EnvironmentId } from '../data'
import {
  canReach,
  colonyAt,
  colonyReach,
  colonyRebelling,
  dist,
  explored,
  isColonyShip,
  isScoutShip,
  playerEmpire,
  settlerAboard,
  shipCanSettle,
  shipCount,
  starById,
  travelEta,
  troopCount,
  visibleColonyOwner,
  visibleFleets,
} from './query'
import type { Empire, Fleet, GameState, Star } from './types'

export type ColonyTarget = {
  starId: string
  scouted: boolean
  /** Null while unscouted: the player has not seen what is there. */
  planet: { name: string; environment: EnvironmentId; maxPop: number } | null
  /** Parsecs from the ship that would go. */
  distance: number
  eta: number
  /** The ship that would go: the idle colony ship that arrives soonest. */
  fleetId: string
  designId: string
  fromStarId: string
  /** Turns until a colony ship already heading here arrives. */
  incoming: number | null
  /** Another empire's ships are in view at this star. */
  rivalShips: boolean
}

export type ColonyTargets = { idleShips: number; targets: ColonyTarget[] }

/** War Room: where the player's idle colony ships could go, using only what the player can see. */
export function colonyTargets(state: GameState): ColonyTargets {
  const player = playerEmpire(state)
  const mine = state.fleets.filter((fleet) => fleet.ownerId === player.id)
  // Range and speed are worked out for the colony ship alone, because it leaves its escorts behind.
  const idle = mine.flatMap((fleet) => {
    const from = fleet.destStarId ? undefined : starById(state, fleet.starId)
    if (!from) return []
    return Object.entries(fleet.ships)
      .filter(([designId, count]) => count > 0 && isColonyShip(player, designId))
      .map(([designId, count]) => ({ designId, count, from, lone: { ...fleet, ships: { [designId]: 1 } } as Fleet }))
  })
  const underWay = mine.filter((fleet) => fleet.destStarId)
  const rivals = new Set(visibleFleets(state, player).filter((fleet) => fleet.ownerId !== player.id).map((fleet) => fleet.starId))

  const targetAt = (star: Star): ColonyTarget | null => {
    const scouted = explored(player, star.id)
    if (scouted && (!star.planet || visibleColonyOwner(state, player, star.id))) return null
    const options = idle
      .filter((ship) => ship.from.id !== star.id && canReach(state, ship.lone, star))
      .filter((ship) => !scouted || shipCanSettle(player, ship.designId, star))
      .map((ship) => ({ ...ship, eta: travelEta(state, ship.lone, star), distance: dist(ship.from, star) }))
      .sort((a, b) => a.eta - b.eta || colonyReach(player, a.designId)! - colonyReach(player, b.designId)! || a.distance - b.distance)
    const best = options[0]
    if (!best) return null
    const arrivals = underWay
      .filter((fleet) => fleet.destStarId === star.id)
      .filter((fleet) => scouted
        ? settlerAboard(player, fleet, star) !== null
        : Object.entries(fleet.ships).some(([designId, count]) => count > 0 && isColonyShip(player, designId)))
      .map((fleet) => fleet.remaining)
    return {
      starId: star.id,
      scouted,
      planet: scouted && star.planet ? { name: star.name, environment: star.planet.environment, maxPop: star.planet.maxPop } : null,
      distance: best.distance,
      eta: best.eta,
      fleetId: best.lone.id,
      designId: best.designId,
      fromStarId: best.from.id,
      incoming: arrivals.length ? Math.min(...arrivals) : null,
      rivalShips: rivals.has(star.id),
    }
  }

  return {
    idleShips: idle.reduce((sum, ship) => sum + ship.count, 0),
    targets: state.stars.map(targetAt).filter((target) => target !== null),
  }
}

export type FleetRosterRow = {
  fleetId: string
  idle: boolean
  location: string
  dest: string | null
  destStarId: string | null
  eta: number | null
  mix: string
  size: number
  transport: boolean
  war: boolean
  starId: string | null
  ships: Record<string, number>
}

function starLabel(state: GameState, player: Empire, starId: string | null): string {
  if (!starId) return 'In flight'
  if (!explored(player, starId)) return 'Unexplored star'
  const colony = colonyAt(state, starId)
  return (colony?.ownerId === player.id ? colony.name : null) ?? starById(state, starId)?.name ?? 'Unknown star'
}

function shipMix(player: Empire, fleet: Fleet): string {
  return Object.entries(fleet.ships)
    .filter(([, count]) => count > 0)
    .map(([designId, count]) => `${count} ${designId === 'transport' ? 'Transport' : (player.designs.find((design) => design.id === designId)?.name ?? designId)}`)
    .join(', ')
}

function warFleet(player: Empire, fleet: Fleet): boolean {
  if (troopCount(fleet) > 0) return true
  return Object.entries(fleet.ships).some(([designId, count]) => count > 0 && !isColonyShip(player, designId) && !isScoutShip(player, designId))
}

/** Every player fleet the War Room can list. Hidden enemy fleets never appear. */
export function fleetRoster(state: GameState): FleetRosterRow[] {
  const player = playerEmpire(state)
  return state.fleets
    .filter((fleet) => fleet.ownerId === player.id && shipCount(fleet) > 0)
    .map((fleet) => ({
      fleetId: fleet.id,
      idle: Boolean(fleet.starId && !fleet.destStarId),
      location: fleet.starId ? starLabel(state, player, fleet.starId) : `${starLabel(state, player, fleet.fromStarId)} → ${starLabel(state, player, fleet.destStarId)}`,
      dest: fleet.destStarId ? starLabel(state, player, fleet.destStarId) : null,
      destStarId: fleet.destStarId,
      eta: fleet.destStarId ? fleet.remaining : null,
      mix: shipMix(player, fleet),
      size: shipCount(fleet),
      transport: troopCount(fleet) > 0 && Object.entries(fleet.ships).every(([designId, count]) => designId === 'transport' || count <= 0),
      war: warFleet(player, fleet),
      starId: fleet.starId,
      ships: { ...fleet.ships },
    }))
}

/** Stars at least one selected fleet can reach. Unexplored stars stay unnamed. */
export function fleetDestinations(state: GameState, fleetIds: string[]): { starId: string; name: string }[] {
  const player = playerEmpire(state)
  const fleets = fleetIds
    .map((id) => state.fleets.find((fleet) => fleet.id === id && fleet.ownerId === player.id))
    .filter((fleet): fleet is Fleet => Boolean(fleet))
  return state.stars
    .filter((star) => fleets.some((fleet) => {
      const fromId = fleet.starId ?? fleet.fromStarId
      if (!fromId || fromId === star.id) return false
      return canReach(state, { ...fleet, starId: fromId, destStarId: null }, star)
    }))
    .map((star) => ({ starId: star.id, name: starLabel(state, player, star.id) }))
}

/** True when the War Room badge should mark a revolt, a warning, or an idle war fleet. */
export function warRoomAlert(state: GameState): boolean {
  const player = playerEmpire(state)
  if (state.colonies.some((colony) => colony.ownerId === player.id && (colonyRebelling(colony) || colony.rebellionIn !== null))) return true
  return fleetRoster(state).some((row) => row.idle && row.war)
}
