import type { EnvironmentId } from '../data'
import {
  canReach,
  colonyReach,
  dist,
  explored,
  isColonyShip,
  playerEmpire,
  settlerAboard,
  shipCanSettle,
  starById,
  travelEta,
  visibleColonyOwner,
  visibleFleets,
} from './query'
import type { Fleet, GameState, Star } from './types'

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
