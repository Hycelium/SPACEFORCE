import { describe, expect, it } from 'vitest'
import {
  applyCommand,
  canReach,
  colonyTargets,
  dist,
  explored,
  fleetDestinations,
  fleetRoster,
  playerEmpire,
  turnBlocker,
  warRoomAlert,
  type ColonyTarget,
  type GameState,
  type Star,
} from '../index'
import { sortFleets } from '../../ui/fleetSort'
import { sortTargets, TARGET_SORTS } from '../../ui/targetSort'
import { addDesign, addFleet, place, warGame } from './helpers'

const find = (state: GameState, star: Star): ColonyTarget | undefined => colonyTargets(state).targets.find((target) => target.starId === star.id)

describe('War Room: Colony Targets', () => {
  it('lists scouted planets in range with the facts for each card', () => {
    const { state, home, others } = warGame()
    const near = place(state, others[0]!, 2)
    const far = place(state, others[1]!, 40)
    addFleet(state, home, { colony: 1 })
    expect(find(state, far)).toBeUndefined()
    expect(find(state, near)).toMatchObject({
      scouted: true,
      planet: { name: near.name, environment: 'arid', maxPop: 60 },
      distance: 2,
      fromStarId: home.id,
      incoming: null,
      rivalShips: false,
    })
  })

  it('is empty without an idle colony ship', () => {
    const { state, home, others } = warGame()
    place(state, others[0]!, 2)
    const fleet = addFleet(state, home, { scout: 2 })
    expect(colonyTargets(state)).toEqual({ idleShips: 0, targets: [] })
    fleet.ships = { colony: 1 }
    fleet.starId = null
    fleet.destStarId = others[1]!.id
    expect(colonyTargets(state)).toEqual({ idleShips: 0, targets: [] })
  })

  it('sends one colony ship, leaves the escorts, and arrives when the card said', () => {
    const { state, home, others } = warGame()
    const star = place(state, others[0]!, 2.9)
    addDesign(state, 'slow-escort', { specials: [], warp: 1 })
    addDesign(state, 'des-ark', { specials: ['colony-standard'], warp: 2 })
    addFleet(state, home, { 'des-ark': 2, 'slow-escort': 3 })
    const card = find(state, star)!
    expect(card.eta).toBe(2)
    const after = applyCommand(state, { type: 'sendFleet', fleetId: card.fleetId, destStarId: card.starId, ships: { [card.designId]: 1 } })
    const sent = after.fleets.find((fleet) => fleet.destStarId === star.id)!
    expect(sent.ships).toEqual({ 'des-ark': 1 })
    expect(sent.remaining).toBe(card.eta)
    expect(after.fleets.find((fleet) => fleet.starId === home.id)!.ships).toEqual({ 'des-ark': 1, 'slow-escort': 3 })
    expect(find(after, star)?.incoming).toBe(card.eta)
  })

  it('offers a hostile planet only to a ship built for it', () => {
    const { state, home, others } = warGame()
    const star = place(state, others[0]!, 2)
    star.planet!.environment = 'barren'
    playerEmpire(state).tech.known.push('env-barren')
    const fleet = addFleet(state, home, { colony: 1 })
    expect(find(state, star)).toBeUndefined()
    addDesign(state, 'des-barren', { specials: ['colony-barren'] })
    fleet.ships = { colony: 1, 'des-barren': 1 }
    expect(find(state, star)?.designId).toBe('des-barren')
  })

  it('uses the idle ship that arrives soonest and names where it leaves from', () => {
    const { state, home, others } = warGame()
    const star = place(state, others[0]!, 3)
    const outpost = place(state, others[1]!, 2)
    addFleet(state, home, { colony: 1 }, 'fleet-home')
    addFleet(state, outpost, { colony: 1 }, 'fleet-near')
    expect(find(state, star)).toMatchObject({ fleetId: 'fleet-near', fromStarId: outpost.id, distance: 1 })
  })

  it('lists every unscouted system in range without revealing what is there', () => {
    const { state, home, others } = warGame()
    const star = place(state, others[0]!, 2, false)
    addFleet(state, home, { colony: 1 })
    const player = playerEmpire(state)
    expect(explored(player, star.id)).toBe(false)
    const before = colonyTargets(state)
    expect(before.targets.find((target) => target.starId === star.id)).toMatchObject({ scouted: false, planet: null })
    star.planet!.environment = 'radiated'
    star.planet!.maxPop = 5
    expect(colonyTargets(state)).toEqual(before)
    star.planet = null
    expect(colonyTargets(state)).toEqual(before)
    star.name = 'Secret'
    state.colonies.push({ ...structuredClone(state.colonies[0]!), starId: star.id, ownerId: state.empires.find((empire) => !empire.isPlayer)!.id })
    expect(colonyTargets(state)).toEqual(before)
  })

  it('drops planets known to be owned and warns only about rival ships in view', () => {
    const { state, home, others } = warGame()
    const star = place(state, others[0]!, 2)
    addFleet(state, home, { colony: 1 })
    const rival = state.empires.find((empire) => !empire.isPlayer)!
    const enemy = addFleet(state, star, { scout: 1 }, 'fleet-rival', rival.id)
    expect(find(state, star)?.rivalShips).toBe(true)
    Object.assign(enemy, { x: 900, y: 900 })
    expect(find(state, star)?.rivalShips).toBe(false)
    state.colonies.push({ ...structuredClone(state.colonies[0]!), starId: star.id, ownerId: rival.id })
    expect(find(state, star)).toBeUndefined()
  })

  it('never holds up Next Turn or changes the game', () => {
    const { state, home, others } = warGame()
    place(state, others[0]!, 2)
    const fleet = addFleet(state, home, { colony: 1 })
    expect(canReach(state, fleet, others[0]!)).toBe(true)
    const copy = structuredClone(state)
    expect(colonyTargets(state).targets).toHaveLength(1)
    expect(state).toEqual(copy)
    expect(turnBlocker(state)).toBeNull()
  })

  it('sorts best first by each field, with unscouted systems always last', () => {
    const { state, home, others } = warGame()
    const [big, near, unknown] = [place(state, others[0]!, 2.8), place(state, others[1]!, 1.5), place(state, others[2]!, 0.5, false)]
    big.planet!.maxPop = 90
    near.planet!.environment = 'ocean'
    addFleet(state, home, { colony: 1 })
    const { targets } = colonyTargets(state)
    const order = (sort: (typeof TARGET_SORTS)[number]['id']) => sortTargets(targets, sort).map((target) => target.starId)
    expect(dist(home, unknown)).toBeLessThan(dist(home, near))
    expect(order('maxPop')).toEqual([big.id, near.id, unknown.id])
    expect(order('type')).toEqual([near.id, big.id, unknown.id])
    expect(order('distance')).toEqual([near.id, big.id, unknown.id])
    expect(order('eta')).toEqual([near.id, big.id, unknown.id])
  })
})

describe('War Room: Fleets', () => {
  it('lists player fleets with mix, idle flag, destination and ETA', () => {
    const { state, home, others } = warGame()
    const star = place(state, others[0]!, 2)
    addFleet(state, home, { fighter: 2, scout: 1 }, 'fleet-idle')
    const flying = addFleet(state, home, { fighter: 1 }, 'fleet-fly')
    flying.starId = null
    flying.destStarId = star.id
    flying.fromStarId = home.id
    flying.remaining = 2
    const rows = fleetRoster(state)
    expect(rows).toHaveLength(2)
    expect(rows.find((row) => row.fleetId === 'fleet-idle')).toMatchObject({ idle: true, dest: null, eta: null, size: 3 })
    expect(rows.find((row) => row.fleetId === 'fleet-fly')).toMatchObject({ idle: false, dest: star.name, eta: 2 })
    expect(rows.find((row) => row.fleetId === 'fleet-idle')?.mix).toMatch(/Fighter|fighter/)
  })

  it('never lists a rival fleet', () => {
    const { state, home } = warGame()
    const rival = state.empires.find((empire) => !empire.isPlayer)!
    addFleet(state, home, { fighter: 1 }, 'fleet-mine')
    addFleet(state, home, { fighter: 4 }, 'fleet-rival', rival.id)
    expect(fleetRoster(state).map((row) => row.fleetId)).toEqual(['fleet-mine'])
  })

  it('sorts idle fleets first, then by the chosen field', () => {
    const { state, home, others } = warGame()
    const near = place(state, others[0]!, 2)
    addFleet(state, home, { fighter: 1 }, 'fleet-idle')
    const flying = addFleet(state, near, { fighter: 3 }, 'fleet-fly')
    flying.starId = null
    flying.destStarId = home.id
    flying.fromStarId = near.id
    flying.remaining = 1
    const rows = fleetRoster(state)
    expect(sortFleets(rows, 'idle').map((row) => row.fleetId)).toEqual(['fleet-idle', 'fleet-fly'])
    expect(sortFleets(rows, 'size').map((row) => row.fleetId)[0]).toBe('fleet-fly')
  })

  it('sends every selected fleet that can reach and names the rest', () => {
    const { state, home, others } = warGame()
    const near = place(state, others[0]!, 2)
    const far = place(state, others[1]!, 40)
    addFleet(state, home, { fighter: 2 }, 'fleet-a')
    addFleet(state, home, { scout: 1 }, 'fleet-b')
    expect(fleetDestinations(state, ['fleet-a', 'fleet-b']).some((star) => star.starId === near.id)).toBe(true)
    expect(canReach(state, state.fleets.find((fleet) => fleet.id === 'fleet-a')!, far)).toBe(false)
    let next = applyCommand(state, { type: 'sendFleet', fleetId: 'fleet-a', destStarId: near.id, ships: { fighter: 2 } })
    next = applyCommand(next, { type: 'sendFleet', fleetId: 'fleet-b', destStarId: near.id, ships: { scout: 1 } })
    expect(next.fleets.filter((fleet) => fleet.destStarId === near.id)).toHaveLength(2)
  })

  it('splits a fleet and merges idle fleets at the same star', () => {
    const { state, home } = warGame()
    addFleet(state, home, { fighter: 3 }, 'fleet-home')
    const split = applyCommand(state, { type: 'splitFleet', fleetId: 'fleet-home', ships: { fighter: 1 } })
    expect(split.fleets.filter((fleet) => fleet.ownerId === split.playerId && fleet.starId === home.id)).toHaveLength(2)
    expect(split.fleets.find((fleet) => fleet.id === 'fleet-home')?.ships.fighter).toBe(2)
    const ids = split.fleets.filter((fleet) => fleet.ownerId === split.playerId).map((fleet) => fleet.id)
    const merged = applyCommand(split, { type: 'mergeFleets', fleetIds: ids })
    expect(merged.fleets.filter((fleet) => fleet.ownerId === merged.playerId && fleet.starId === home.id)).toHaveLength(1)
    expect(merged.fleets.find((fleet) => fleet.starId === home.id)?.ships.fighter).toBe(3)
  })

  it('does not change the game or hold up Next Turn', () => {
    const { state, home } = warGame()
    addFleet(state, home, { fighter: 1 })
    const copy = structuredClone(state)
    expect(fleetRoster(state)).toHaveLength(1)
    expect(warRoomAlert(state)).toBe(true)
    expect(state).toEqual(copy)
    expect(turnBlocker(state)).toBeNull()
  })
})
