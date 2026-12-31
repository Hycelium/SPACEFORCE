import { describe, expect, it } from 'vitest'
import {
  applyCommand,
  colonyAt,
  colonyNet,
  colonyRebelling,
  resolveRebellion,
  tickGnn,
} from '../index'
import { Rng } from '../rng'
import type { Colony, GameState } from '../types'
import { clearBlocks, createLeaderlessGame as createGame } from './helpers'

function game(seed = 41): GameState {
  return createGame({
    seed,
    galaxySize: 'small',
    difficulty: 'average',
    opponents: 1,
    raceId: 'terran',
    color: '#3aa0ff',
    leaderName: 'Chancellor',
    homeworldName: 'Terra',
  })
}

function endTurn(state: GameState): GameState {
  return clearBlocks(applyCommand(state, { type: 'endTurn' }))
}

function playerHome(state: GameState): Colony {
  return state.colonies.find((colony) => colony.ownerId === state.playerId)!
}

function addPlayerColony(state: GameState, starId: string, pop: number): Colony {
  const home = playerHome(state)
  const colony: Colony = {
    ...home,
    starId,
    name: 'Outpost',
    pop,
    rebels: 0,
    plague: 0,
    justColonized: false,
    sliders: { ...home.sliders },
    locks: { ...home.locks },
  }
  state.colonies.push(colony)
  return colony
}

function nearbyEmptyStar(state: GameState, fromStarId: string) {
  const from = state.stars.find((star) => star.id === fromStarId)!
  const star = state.stars.find((item) => item.planet && item.id !== fromStarId && !colonyAt(state, item.id))!
  star.x = from.x + 1.2
  star.y = from.y
  return star
}

describe('colony rebellion', () => {
  it('puts odd-sized planets into real revolt when the news or a neighbor sets them off', () => {
    const state = game(45)
    const home = playerHome(state)
    const colonies = state.stars.filter((star) => star.planet && !colonyAt(state, star.id)).slice(0, 8).map((star) => addPlayerColony(state, star.id, 21))
    home.pop = 51
    state.turn = 60
    state.gnnChance = 1
    state.gnnUsed = ['plague', 'mineralRich', 'mineralPoor', 'comet', 'monster', 'boom', 'councilWarn']
    tickGnn(state, new Rng(3))
    const struck = [home, ...colonies].find((colony) => colony.rebels > 0)!
    expect(colonyRebelling(struck)).toBe(true)

    for (const colony of colonies) colony.rebels = colony === colonies[0] ? 0 : colony.pop
    let spread: Colony | undefined
    for (let seed = 1; seed < 200 && !spread; seed += 1) {
      const next = endTurn({ ...structuredClone(state), gnnChance: 0, rngState: seed })
      spread = next.colonies.find((colony) => colony.starId === colonies[0]!.starId && colony.rebels > 0)
    }
    expect(spread!.pop % 2).toBe(1)
    expect(colonyRebelling(spread!)).toBe(true)
  })

  it('never decreases rebels without player or AI action', () => {
    let state = game(41)
    const home = playerHome(state)
    home.rebels = 12
    const start = home.rebels
    for (let turn = 0; turn < 6; turn += 1) {
      const before = colonyAt(state, home.starId)!.rebels
      state = endTurn(state)
      const after = colonyAt(state, home.starId)
      expect(after).toBeTruthy()
      expect(after!.rebels).toBeGreaterThanOrEqual(before)
    }
    expect(colonyAt(state, home.starId)!.rebels).toBeGreaterThanOrEqual(start)

    const revolting = colonyAt(state, home.starId)!
    revolting.rebels = Math.ceil(revolting.pop * 0.5)
    const revoltStart = revolting.rebels
    expect(colonyRebelling(revolting)).toBe(true)
    expect(colonyNet(state, revolting)).toBe(0)
    for (let turn = 0; turn < 4; turn += 1) {
      const before = colonyAt(state, home.starId)!.rebels
      state = endTurn(state)
      expect(colonyAt(state, home.starId)!.rebels).toBeGreaterThanOrEqual(before)
    }
    expect(colonyAt(state, home.starId)!.rebels).toBeGreaterThanOrEqual(revoltStart)
    expect(colonyRebelling(colonyAt(state, home.starId)!)).toBe(true)
  })

  it('clears the revolt when a quell wins and lets the colony produce again', () => {
    const state = game(42)
    const home = playerHome(state)
    home.pop = 40
    const star = nearbyEmptyStar(state, home.starId)
    const colony = addPlayerColony(state, star.id, 20)
    colony.rebels = 1
    colony.bases = 8
    expect(colonyRebelling(colony)).toBe(false)
    colony.rebels = 10
    expect(colonyRebelling(colony)).toBe(true)
    expect(colonyNet(state, colony)).toBe(0)

    const report = resolveRebellion(state, colony.starId, state.playerId, 80)
    expect(report.rebellion).toBe(true)
    expect(report.captured).toBe(true)
    expect(colony.rebels).toBe(0)
    expect(colonyRebelling(colony)).toBe(false)
    expect(colony.pop).toBeGreaterThan(0)
    expect(colonyNet(state, colony)).toBeGreaterThan(0)
  })

  it('reduces rebels when a quell loses and leaves the colony in revolt', () => {
    const state = game(43)
    const home = playerHome(state)
    const star = nearbyEmptyStar(state, home.starId)
    const colony = addPlayerColony(state, star.id, 40)
    colony.rebels = 30
    const before = colony.rebels
    expect(colonyRebelling(colony)).toBe(true)

    // Five troops, not one: a lone soldier only has a coin flip to kill anyone before he falls.
    const report = resolveRebellion(state, colony.starId, state.playerId, 5)
    expect(report.rebellion).toBe(true)
    expect(report.captured).toBe(false)
    expect(colony.rebels).toBeLessThan(before)
    expect(colony.rebels).toBeGreaterThan(0)
    expect(colonyRebelling(colony)).toBe(true)
    expect(colonyNet(state, colony)).toBe(0)
  })

  it('launches reclaim transports to a rebelling own colony and still relocates pop to a loyal one', () => {
    const state = game(44)
    const home = playerHome(state)
    home.pop = 40
    const loyalStar = nearbyEmptyStar(state, home.starId)
    const loyal = addPlayerColony(state, loyalStar.id, 10)
    const revoltStar = state.stars.find((item) => item.planet && item.id !== home.starId && item.id !== loyalStar.id && !colonyAt(state, item.id))!
    const homeStar = state.stars.find((item) => item.id === home.starId)!
    revoltStar.x = homeStar.x
    revoltStar.y = homeStar.y + 1.2
    const revolt = addPlayerColony(state, revoltStar.id, 20)
    revolt.rebels = 12

    const moved = applyCommand(state, { type: 'sendTransports', fromStarId: home.starId, toStarId: loyal.starId, pop: 5 })
    expect(colonyAt(moved, loyal.starId)?.pop).toBe(15)
    expect(moved.fleets.some((fleet) => fleet.ownerId === moved.playerId && (fleet.ships.transport ?? 0) > 0)).toBe(false)

    const launched = applyCommand(moved, { type: 'sendTransports', fromStarId: home.starId, toStarId: revolt.starId, pop: 8 })
    const fleet = launched.fleets.find((item) => item.ownerId === launched.playerId && item.destStarId === revolt.starId)
    expect(fleet?.ships.transport).toBe(8)
    expect(colonyAt(launched, revolt.starId)?.pop).toBe(20)
    expect(colonyAt(launched, revolt.starId)?.rebels).toBe(12)
  })
})
