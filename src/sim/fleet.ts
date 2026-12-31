import { canReach, colonyRebelling, dist, empireById, fleetWarp, shipCount, snapshotStarIntel, starById, travelEta } from './query'
import type { Fleet, GameState } from './types'

/** One flag per ship of this design aboard: is it on auto-scout? Losses drop flags from the end. */
export function autoFlags(fleet: Fleet, designId: string): boolean[] {
  return Array.from({ length: Math.max(0, fleet.ships[designId] ?? 0) }, (_, index) => fleet.autoScouts?.[designId]?.[index] ?? false)
}

export function setAutoFlags(fleet: Fleet, designId: string, flags: boolean[]): void {
  const next = { ...fleet.autoScouts }
  if (flags.includes(true)) next[designId] = flags
  else delete next[designId]
  if (Object.keys(next).length > 0) fleet.autoScouts = next
  else delete fleet.autoScouts
}

export function addShips(fleet: Fleet, designId: string, flags: boolean[]): void {
  const all = [...autoFlags(fleet, designId), ...flags]
  fleet.ships[designId] = all.length
  setAutoFlags(fleet, designId, all)
}

/** Splitting takes ships on manual control before auto-scouts. */
export function splitFleet(state: GameState, fleet: Fleet, ships: Record<string, number>): Fleet {
  const moving: Record<string, number> = {}
  const movingAuto: Record<string, boolean[]> = {}
  let any = false
  for (const [designId, count] of Object.entries(ships)) {
    const have = fleet.ships[designId] ?? 0
    const take = Math.max(0, Math.min(have, Math.floor(count)))
    if (take > 0) {
      const flags = autoFlags(fleet, designId)
      const order = flags.map((_, index) => index).sort((a, b) => Number(flags[a]) - Number(flags[b]) || a - b)
      const taken = new Set(order.slice(0, take))
      moving[designId] = take
      movingAuto[designId] = flags.filter((_, index) => taken.has(index))
      fleet.ships[designId] = have - take
      setAutoFlags(fleet, designId, flags.filter((_, index) => !taken.has(index)))
      any = true
    }
  }
  if (!any) return fleet
  if (shipCount(fleet) <= 0) {
    fleet.ships = moving
    for (const [designId, flags] of Object.entries(movingAuto)) setAutoFlags(fleet, designId, flags)
    return fleet
  }
  const created: Fleet = {
    id: `fleet-${state.turn}-${state.fleets.length + 1}-${Math.floor(state.rngState % 997)}`,
    ownerId: fleet.ownerId,
    starId: fleet.starId,
    destStarId: null,
    fromStarId: fleet.fromStarId,
    x: fleet.x,
    y: fleet.y,
    ships: moving,
      remaining: 0,
      speed: fleet.speed,
      arrived: fleet.arrived,
    }
  for (const [designId, flags] of Object.entries(movingAuto)) setAutoFlags(created, designId, flags)
  state.fleets.push(created)
  return created
}

/** Returns the fleet that set off, or null if the order was refused. */
export function orderFleet(state: GameState, fleetId: string, destStarId: string, ships: Record<string, number>): Fleet | null {
  const fleet = state.fleets.find((item) => item.id === fleetId)
  const dest = starById(state, destStarId)
  if (!fleet || !dest || !fleet.starId) return null
  if (fleet.starId === destStarId) return null
  if (!Object.values(ships).some((count) => count > 0)) return null
  const group = splitFleet(state, fleet, ships)
  if (group === fleet && shipCount(fleet) > 0 && !Object.values(ships).some((count) => count > 0)) return null
  if (!canReach(state, group, dest)) {
    // put ships back if we split
    if (group !== fleet) {
      for (const designId of Object.keys(group.ships)) addShips(fleet, designId, autoFlags(group, designId))
      state.fleets = state.fleets.filter((item) => item.id !== group.id)
    }
    return null
  }
  group.destStarId = destStarId
  group.fromStarId = group.starId
  group.starId = null
  group.remaining = travelEta(state, { ...group, starId: group.fromStarId }, dest)
  group.speed = fleetWarp(state, group)
  group.arrived = false
  return group
}

/** The player's own order: ships sent by hand leave auto-scouting. */
export function sendByHand(state: GameState, fleetId: string, destStarId: string, ships: Record<string, number>): void {
  delete orderFleet(state, fleetId, destStarId, ships)?.autoScouts
}

/** Peel ships into a new idle fleet at the same star. Next Turn merges them again unless one group leaves. */
export function splitPlayerFleet(state: GameState, ownerId: string, fleetId: string, ships: Record<string, number>): boolean {
  const fleet = state.fleets.find((item) => item.id === fleetId)
  if (!fleet || fleet.ownerId !== ownerId || !fleet.starId || fleet.destStarId) return false
  const moving = splitFleet(state, fleet, ships)
  return moving !== fleet
}

/** Combine idle fleets of one owner at the same star. */
export function mergePlayerFleets(state: GameState, ownerId: string, fleetIds: string[]): boolean {
  const unique = [...new Set(fleetIds)]
  const fleets = unique.map((id) => state.fleets.find((item) => item.id === id)).filter((item): item is Fleet => Boolean(item))
  if (fleets.length < 2 || fleets.length !== unique.length) return false
  if (fleets.some((fleet) => fleet.ownerId !== ownerId || !fleet.starId || fleet.destStarId)) return false
  const starId = fleets[0]!.starId
  if (fleets.some((fleet) => fleet.starId !== starId)) return false
  const keep = fleets[0]!
  for (const fleet of fleets.slice(1)) {
    for (const designId of Object.keys(fleet.ships)) addShips(keep, designId, autoFlags(fleet, designId))
  }
  const drop = new Set(fleets.slice(1).map((fleet) => fleet.id))
  state.fleets = state.fleets.filter((fleet) => !drop.has(fleet.id))
  return true
}

export function recallFleet(state: GameState, fleetId: string): boolean {
  const fleet = state.fleets.find((item) => item.id === fleetId)
  if (!fleet || !fleet.destStarId || !fleet.fromStarId) return false
  const origin = starById(state, fleet.fromStarId)
  const previousDest = fleet.destStarId
  if (!origin) return false
  fleet.destStarId = fleet.fromStarId
  fleet.fromStarId = previousDest
  fleet.remaining = Math.max(1, Math.ceil(Math.hypot(fleet.x - origin.x, fleet.y - origin.y) / Math.max(1, fleet.speed)))
  fleet.arrived = false
  delete fleet.autoScouts
  return true
}

export function redirectFleet(state: GameState, fleetId: string, destStarId: string): boolean {
  const fleet = state.fleets.find((item) => item.id === fleetId)
  const dest = starById(state, destStarId)
  if (!fleet || !dest) return false
  if (fleet.starId) {
    const sent = orderFleet(state, fleetId, destStarId, fleet.ships)
    delete sent?.autoScouts
    return sent !== null
  }
  if (!fleet.destStarId) return false
  if (!canReach(state, { ...fleet, starId: fleet.fromStarId, destStarId: null }, dest)) return false
  fleet.fromStarId = fleet.destStarId
  fleet.destStarId = destStarId
  fleet.remaining = Math.max(1, Math.ceil(Math.hypot(fleet.x - dest.x, fleet.y - dest.y) / Math.max(1, fleet.speed)))
  fleet.arrived = false
  delete fleet.autoScouts
  return true
}

export function moveFleets(state: GameState): void {
  for (const fleet of state.fleets) fleet.arrived = false
  for (const fleet of state.fleets) {
    if (!fleet.destStarId) continue
    const dest = starById(state, fleet.destStarId)
    const from = starById(state, fleet.fromStarId)
    if (!dest) {
      fleet.destStarId = null
      continue
    }
    fleet.remaining -= 1
    const total = Math.max(1, travelEta(state, { ...fleet, starId: fleet.fromStarId, destStarId: null }, dest))
    const done = 1 - Math.max(0, fleet.remaining) / total
    if (from) {
      fleet.x = from.x + (dest.x - from.x) * Math.min(1, done)
      fleet.y = from.y + (dest.y - from.y) * Math.min(1, done)
    }
    if (fleet.remaining <= 0) {
      fleet.starId = dest.id
      fleet.destStarId = null
      fleet.fromStarId = null
      fleet.x = dest.x
      fleet.y = dest.y
      fleet.remaining = 0
      fleet.arrived = true
    }
  }
  mergeOrbiting(state)
}

function mergeOrbiting(state: GameState): void {
  const kept: Fleet[] = []
  for (const fleet of state.fleets) {
    if (shipCount(fleet) <= 0) continue
    if (!fleet.starId) {
      kept.push(fleet)
      continue
    }
    const existing = kept.find((item) => item.ownerId === fleet.ownerId && item.starId === fleet.starId && !item.destStarId)
    if (!existing) {
      kept.push(fleet)
      continue
    }
    for (const designId of Object.keys(fleet.ships)) addShips(existing, designId, autoFlags(fleet, designId))
  }
  state.fleets = kept
}

export function exploreArrivals(state: GameState): void {
  for (const fleet of state.fleets) {
    if (!fleet.starId) continue
    const empire = empireById(state, fleet.ownerId)
    if (!empire) continue
    if (!empire.explored.includes(fleet.starId)) {
      empire.explored.push(fleet.starId)
      const star = starById(state, fleet.starId)
      if (empire.isPlayer && star) {
        state.events.push({
          id: `exp-${state.turn}-${star.id}`,
          turn: state.turn,
          text: star.planet
            ? `Explored ${star.name}: ${star.planet.environment} ${star.planet.maxPop}.`
            : `Explored ${star.name}: no habitable planet.`,
          starId: star.id,
        })
      }
    }
    snapshotStarIntel(state, empire, fleet.starId)
  }
}

export function fleetDistanceLeft(fleet: Fleet, dest: { x: number; y: number }): number {
  return dist({ x: fleet.x, y: fleet.y }, dest)
}

/** Launch troop transports from a colony. Used by the player command and classic AI (1oom trans_en / trans_own). */
export function launchTransports(
  state: GameState,
  ownerId: string,
  fromStarId: string,
  toStarId: string,
  pop: number,
): boolean {
  const from = state.colonies.find((colony) => colony.starId === fromStarId)
  const toStar = starById(state, toStarId)
  if (!from || !toStar || from.ownerId !== ownerId) return false
  const moving = Math.max(0, Math.min(from.pop - 1, Math.floor(pop)))
  if (moving <= 0) return false
  const to = state.colonies.find((colony) => colony.starId === toStarId)
  if (to && to.ownerId === ownerId && !colonyRebelling(to)) {
    from.pop -= moving
    to.pop += moving
    if (toStar.planet && to.pop > toStar.planet.maxPop) {
      from.pop += to.pop - toStar.planet.maxPop
      to.pop = toStar.planet.maxPop
    }
    return true
  }
  if (!to) return false
  const origin = starById(state, from.starId)
  if (!origin) return false
  from.pop -= moving
  const fleet: Fleet = {
    id: `trans-${state.turn}-${state.fleets.length}-${ownerId}`,
    ownerId,
    starId: null,
    destStarId: to.starId,
    fromStarId: from.starId,
    x: origin.x,
    y: origin.y,
    ships: { transport: moving },
    remaining: 1,
    speed: 1,
    arrived: false,
  }
  if (!canReach(state, { ...fleet, starId: from.starId, destStarId: null }, toStar)) {
    from.pop += moving
    return false
  }
  fleet.speed = fleetWarp(state, { ...fleet, starId: from.starId })
  fleet.remaining = Math.max(1, Math.ceil(Math.hypot(origin.x - toStar.x, origin.y - toStar.y) / Math.max(1, fleet.speed)))
  state.fleets.push(fleet)
  return true
}
