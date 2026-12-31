import { describe, expect, it } from 'vitest'
import {
  applyCommand,
  canReach,
  colonyTargets,
  dist,
  explored,
  playerEmpire,
  starById,
  turnBlocker,
  type ColonyTarget,
  type Fleet,
  type GameState,
  type Star,
} from '../index'
import { sortTargets, TARGET_SORTS } from '../../ui/targetSort'
import { createLeaderlessGame } from './helpers'

/** Home at the origin with every other star out of reach until a test places it. */
function warGame(): { state: GameState; home: Star; others: Star[] } {
  const state = createLeaderlessGame({
    seed: 21,
    galaxySize: 'small',
    difficulty: 'average',
    opponents: 1,
    raceId: 'terran',
    color: '#3aa0ff',
    leaderName: 'Chancellor',
    homeworldName: 'Terra',
  })
  const player = playerEmpire(state)
  const home = starById(state, state.colonies.find((colony) => colony.ownerId === player.id)!.starId)!
  Object.assign(home, { x: 0, y: 0 })
  const others = state.stars.filter((star) => star.id !== home.id && !star.orion && !state.colonies.some((colony) => colony.starId === star.id))
  state.stars.filter((star) => star.id !== home.id).forEach((star, index) => Object.assign(star, { x: 500 + index * 50, y: 500 }))
  player.explored = [home.id]
  player.intel = {}
  state.fleets = []
  return { state, home, others }
}

function addFleet(state: GameState, star: Star, ships: Record<string, number>, id = 'fleet-test', ownerId = state.playerId): Fleet {
  const fleet: Fleet = { id, ownerId, starId: star.id, destStarId: null, fromStarId: null, x: star.x, y: star.y, ships, remaining: 0, speed: 1, arrived: true }
  state.fleets.push(fleet)
  return fleet
}

function place(state: GameState, star: Star, x: number, scouted = true): Star {
  Object.assign(star, { x, y: 0 })
  star.planet = { environment: 'arid', maxPop: 60, baseMaxPop: 60, special: 'none', fertile: false } as Star['planet']
  if (scouted) playerEmpire(state).explored.push(star.id)
  return star
}

function addDesign(state: GameState, id: string, changes: object): void {
  const designs = playerEmpire(state).designs
  designs.push({ ...structuredClone(designs.find((design) => design.id === 'colony')!), id, name: id, ...changes })
}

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
