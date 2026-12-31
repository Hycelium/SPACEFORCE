import { describe, expect, it } from 'vitest'
import {
  applyCommand,
  autoFlags,
  createBattle,
  deserializeGame,
  explored,
  finishBattle,
  isScoutShip,
  playerEmpire,
  scoutReports,
  serializeGame,
  type GameState,
  type Star,
} from '../index'
import { addDesign, addFleet, clearBlocks, place, warGame } from './helpers'

const endTurn = (state: GameState): GameState => clearBlocks(applyCommand(state, { type: 'endTurn' }))
const toggle = (state: GameState, on = true, index = 0, fleetId = 'fleet-test'): GameState =>
  applyCommand(state, { type: 'setAutoScout', fleetId, designId: 'scout', index, on })
const targets = (state: GameState) => scoutReports(state).map((scout) => scout.target?.starId ?? null)

/** Unexplored stars far enough apart that no colony scanner charts them: scanner range is 3.2, scout range is longer. */
function scoutGame(ships: Record<string, number>, distances: number[]): { state: GameState; home: Star; stars: Star[] } {
  const { state, home, others } = warGame()
  const stars = distances.map((distance, index) => place(state, others[index]!, distance, false))
  // Fuel range 6, so every star here is in range unless a test says otherwise.
  playerEmpire(state).designs.find((design) => design.id === 'scout')!.rangeBonus = 3
  addFleet(state, home, ships)
  return { state, home, stars }
}

describe('auto-scouting', () => {
  it('leaves scouts alone until the player turns auto on', () => {
    const { state, home } = scoutGame({ scout: 2 }, [4])
    expect(targets(state)).toEqual([null, null])
    expect(endTurn(state).fleets.find((fleet) => fleet.ownerId === state.playerId)?.starId).toBe(home.id)
  })

  it('shows the nearest unexplored star in range as the target, and Next Turn sends the scout there', () => {
    const { state, stars } = scoutGame({ scout: 1, fighter: 1, colony: 1 }, [5, 4, 9])
    const auto = toggle(state)
    const [report] = scoutReports(auto)
    expect(report).toMatchObject({ auto: true, target: { starId: stars[1]!.id } })
    const after = endTurn(auto)
    const sent = after.fleets.find((fleet) => fleet.destStarId === stars[1]!.id)!
    expect(sent.ships).toEqual({ scout: 1 })
    expect(sent.remaining).toBe(report!.target!.eta - 1)
    expect(after.fleets.find((fleet) => fleet.id === 'fleet-test')!.ships).toMatchObject({ fighter: 1, colony: 1 })
  })

  it('never sends two scouts to one star, and skips stars a fleet is already heading to', () => {
    const { state, home, stars } = scoutGame({ scout: 3 }, [4, 5])
    let next = [0, 1, 2].reduce((current, index) => toggle(current, true, index), state)
    expect(targets(next)).toEqual([stars[0]!.id, stars[1]!.id, null])
    addFleet(next, home, { fighter: 1 }, 'fleet-busy')
    Object.assign(next.fleets.at(-1)!, { starId: null, fromStarId: home.id, destStarId: stars[0]!.id, remaining: 5 })
    expect(targets(next)).toEqual([stars[1]!.id, null, null])
    next = endTurn(next)
    const destinations = next.fleets.filter((fleet) => fleet.destStarId).map((fleet) => fleet.destStarId)
    expect(new Set(destinations).size).toBe(destinations.length)
  })

  it('gives each star to the closest scout', () => {
    const { state, home, stars } = scoutGame({ scout: 1 }, [4, 5.5])
    addFleet(state, place(state, state.stars.find((star) => star.planet && star.x > 400 && !star.orion)!, 3), { scout: 1 }, 'fleet-near')
    const auto = toggle(toggle(state), true, 0, 'fleet-near')
    const byFleet = Object.fromEntries(scoutReports(auto).map((scout) => [scout.fleetId, scout.target?.starId]))
    expect(home.x).toBe(0)
    expect(byFleet).toEqual({ 'fleet-near': stars[0]!.id, 'fleet-test': stars[1]!.id })
  })

  it('obeys fuel range', () => {
    const { state } = scoutGame({ scout: 1 }, [6.5])
    const auto = toggle(state)
    expect(targets(auto)).toEqual([null])
    expect(endTurn(auto).fleets.find((fleet) => fleet.id === 'fleet-test')!.destStarId).toBeNull()
  })

  it('plans the same whatever is hidden at unexplored stars', () => {
    const { state, stars } = scoutGame({ scout: 2 }, [4, 5])
    const auto = toggle(toggle(state), true, 1)
    const before = scoutReports(auto)
    const hidden = auto.stars.find((star) => star.id === stars[0]!.id)!
    hidden.planet = null
    hidden.name = 'Secret'
    const rival = auto.empires.find((empire) => !empire.isPlayer)!
    auto.colonies.push({ ...structuredClone(auto.colonies[0]!), starId: stars[1]!.id, ownerId: rival.id })
    addFleet(auto, hidden, { fighter: 5 }, 'fleet-rival', rival.id)
    expect(scoutReports(auto)).toEqual(before)
  })

  it('keeps going star after star until everything in range is explored', () => {
    const { state, stars } = scoutGame({ scout: 1 }, [4, 5, 5.5])
    let next = toggle(state)
    for (let turn = 0; turn < 20; turn += 1) next = endTurn(next)
    expect(stars.every((star) => explored(playerEmpire(next), star.id))).toBe(true)
    expect(scoutReports(next)).toMatchObject([{ auto: true, atStarId: expect.any(String), target: null }])
  })

  it('returns a scout to manual control when auto is turned off, even in flight', () => {
    const { state, stars } = scoutGame({ scout: 1 }, [4, 5])
    expect(targets(toggle(toggle(state), false))).toEqual([null])
    let next = endTurn(toggle(state))
    const flying = scoutReports(next)[0]!
    expect(flying).toMatchObject({ auto: true, atStarId: null, target: { starId: stars[0]!.id } })
    next = toggle(next, false, 0, flying.fleetId)
    for (let turn = 0; turn < 8; turn += 1) next = endTurn(next)
    expect(scoutReports(next)).toMatchObject([{ auto: false, atStarId: stars[0]!.id, target: null }])
  })

  it('treats an order given by hand as taking the ship back', () => {
    const { state, home, stars } = scoutGame({ scout: 1 }, [4, 5])
    const sent = applyCommand(toggle(state), { type: 'sendFleet', fleetId: 'fleet-test', destStarId: stars[1]!.id, ships: { scout: 1 } })
    expect(scoutReports(sent)).toMatchObject([{ auto: false, target: { starId: stars[1]!.id } }])
    const flying = endTurn(toggle(state))
    const recalled = applyCommand(flying, { type: 'recallFleet', fleetId: scoutReports(flying)[0]!.fleetId })
    expect(scoutReports(recalled)).toMatchObject([{ auto: false, target: { starId: home.id } }])
  })

  it('keeps each ship on its own setting through splits and merges, sending manual scouts first', () => {
    const { state, home, stars } = scoutGame({ scout: 3 }, [4])
    const auto = toggle(state, true, 0)
    const split = applyCommand(auto, { type: 'sendFleet', fleetId: 'fleet-test', destStarId: stars[0]!.id, ships: { scout: 2 } })
    expect(autoFlags(split.fleets.find((fleet) => fleet.id === 'fleet-test')!, 'scout')).toEqual([true])
    const { state: other } = scoutGame({ scout: 1 }, [9])
    addFleet(other, home, { scout: 2 }, 'fleet-second')
    const merged = endTurn(toggle(other, true, 1, 'fleet-second'))
    expect(merged.fleets.filter((fleet) => fleet.ownerId === merged.playerId)).toHaveLength(1)
    expect(scoutReports(merged).map((scout) => scout.auto)).toEqual([false, false, true])
  })

  it('leaves everything as it was when an order is refused', () => {
    const { state, stars } = scoutGame({ scout: 2 }, [30])
    const auto = toggle(state)
    const refused = applyCommand(auto, { type: 'sendFleet', fleetId: 'fleet-test', destStarId: stars[0]!.id, ships: { scout: 2 } })
    expect(scoutReports(refused)).toEqual(scoutReports(auto))
  })

  it('switches every scout with Auto all, including ones built later', () => {
    const { state } = scoutGame({ scout: 2, fighter: 1 }, [])
    let next = applyCommand(state, { type: 'setAutoScoutAll', on: true })
    expect(scoutReports(next).map((scout) => scout.auto)).toEqual([true, true])
    const home = next.colonies.find((colony) => colony.ownerId === next.playerId)!
    Object.assign(home, { buildDesignId: 'scout', shipProgress: 1000, sliders: { ship: 100, def: 0, ind: 0, eco: 0, tech: 0 }, locks: { ship: true, def: false, ind: false, eco: true, tech: false } })
    next = endTurn(next)
    expect(scoutReports(next).length).toBeGreaterThan(2)
    expect(scoutReports(next).every((scout) => scout.auto)).toBe(true)
    next = applyCommand(next, { type: 'setAutoScoutAll', on: false })
    expect(scoutReports(next).some((scout) => scout.auto)).toBe(false)
  })

  it('stays on auto after a retreat', () => {
    const { state, stars } = scoutGame({}, [4])
    const player = playerEmpire(state)
    const rival = state.empires.find((empire) => !empire.isPlayer)!
    addFleet(state, stars[0]!, { scout: 1 }, 'fleet-out')
    addFleet(state, stars[0]!, { fighter: 1 }, 'fleet-rival', rival.id)
    const auto = toggle(state, true, 0, 'fleet-out')
    createBattle(auto, stars[0]!.id, player.id, rival.id)
    auto.pendingBattle!.stacks.find((stack) => stack.fleetId === 'fleet-out')!.retreated = true
    finishBattle(auto)
    expect(scoutReports(auto)).toMatchObject([{ auto: true, atStarId: auto.colonies.find((colony) => colony.ownerId === player.id)!.starId }])
  })

  it('ignores ships that are not scouts, and other empires\' ships', () => {
    const { state, home } = scoutGame({ fighter: 1, colony: 1 }, [4])
    const player = playerEmpire(state)
    addDesign(state, 'des-probe', { specials: [], weapons: [] })
    expect(['scout', 'des-probe', 'fighter', 'colony', 'transport'].map((id) => isScoutShip(player, id))).toEqual([true, true, false, false, false])
    const rival = state.empires.find((empire) => !empire.isPlayer)!
    addFleet(state, home, { scout: 1 }, 'fleet-rival', rival.id)
    expect(toggle(state, true, 0, 'fleet-rival').fleets.find((fleet) => fleet.id === 'fleet-rival')!.autoScouts).toBeUndefined()
    expect(applyCommand(state, { type: 'setAutoScout', fleetId: 'fleet-test', designId: 'fighter', index: 0, on: true }).fleets.find((fleet) => fleet.id === 'fleet-test')!.autoScouts).toBeUndefined()
  })

  it('survives a save and load', () => {
    const { state } = scoutGame({ scout: 2 }, [4, 5])
    const auto = toggle(state, true, 1)
    expect(scoutReports(deserializeGame(serializeGame(auto))!)).toEqual(scoutReports(auto))
  })
})
