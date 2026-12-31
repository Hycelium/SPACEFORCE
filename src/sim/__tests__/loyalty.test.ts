import { describe, expect, it } from 'vitest'
import { DEFENSE_CAP, LOYALTY_BANDS, LOYALTY_SPY } from '../../data'
import {
  createGame,
  finishSabotage,
  getLink,
  loyaltyBand,
  resolveSpies,
  sabotageWeight,
  serializeGame,
  theftShift,
} from '../index'
import { Rng } from '../rng'
import type { Colony, GameState } from '../types'

const SEEDS = 400

function game(seed: number): GameState {
  return structuredClone(createGame({ seed, galaxySize: 'small', difficulty: 'average', opponents: 1, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' }))
}

function victimHome(state: GameState): Colony {
  return state.colonies.find((colony) => colony.ownerId === state.empires[1]!.id)!
}

function playerHome(state: GameState): Colony {
  return state.colonies.find((colony) => colony.ownerId === state.playerId)!
}

function setLoyalty(colony: Colony, loyalty: number): void {
  colony.leader = { ...colony.leader!, loyalty }
}

function addPlayerColony(state: GameState, home: Colony, name: string, loyalty: number): Colony {
  const star = state.stars.find((item) => item.planet && !item.orion && !state.colonies.some((colony) => colony.starId === item.id))!
  const colony: Colony = {
    ...structuredClone(home),
    starId: star.id,
    name,
    factories: 40,
    bases: 8,
    pop: 80,
    rebels: 0,
    leader: { ...home.leader!, loyalty },
  }
  state.colonies.push(colony)
  return colony
}

function armSaboteurs(state: GameState): void {
  const player = state.empires[0]!
  const foe = state.empires[1]!
  player.securityPct = 0
  getLink(state, foe.id, player.id).contacted = true
  getLink(state, player.id, foe.id).contacted = true
  getLink(state, foe.id, player.id).spies = 10
  getLink(state, foe.id, player.id).spyMission = 'sabotage'
}

function hitName(state: GameState, before: string[]): string | null {
  for (const colony of state.colonies.filter((item) => item.ownerId === state.playerId)) {
    const prev = before.find((row) => row.startsWith(`${colony.name}:`))
    if (!prev) continue
    if (`${colony.name}:${colony.factories}:${colony.bases}:${colony.rebels}` !== prev) return colony.name
  }
  return null
}

function snapshotPlayer(state: GameState): string[] {
  return state.colonies
    .filter((colony) => colony.ownerId === state.playerId)
    .map((colony) => `${colony.name}:${colony.factories}:${colony.bases}:${colony.rebels}`)
}

describe('loyalty bands and spy weights', () => {
  it('names Low, Medium, and High from the band constants', () => {
    expect(loyaltyBand(LOYALTY_BANDS.medium - 1)).toBe('Low')
    expect(loyaltyBand(LOYALTY_BANDS.medium)).toBe('Medium')
    expect(loyaltyBand(LOYALTY_BANDS.high - 1)).toBe('Medium')
    expect(loyaltyBand(LOYALTY_BANDS.high)).toBe('High')
  })

  it('weights sabotage higher for low loyalty, and 1 with no leader or at 50', () => {
    const home = playerHome(game(5))
    setLoyalty(home, 50)
    expect(sabotageWeight(home)).toBe(1)
    home.leader = null
    expect(sabotageWeight(home)).toBe(1)
    const low = playerHome(game(5))
    const high = playerHome(game(5))
    setLoyalty(low, 15)
    setLoyalty(high, 95)
    expect(sabotageWeight(low)).toBeGreaterThan(sabotageWeight(high))
    expect(sabotageWeight(low)).toBeLessThanOrEqual(DEFENSE_CAP)
    expect(sabotageWeight(high)).toBeGreaterThanOrEqual(1 / DEFENSE_CAP)
  })

  it('shifts theft from average loyalty, and is 0 at 50', () => {
    const state = game(5)
    for (const colony of state.colonies.filter((item) => item.ownerId === state.playerId)) setLoyalty(colony, 50)
    expect(theftShift(state, state.playerId)).toBe(0)
    for (const colony of state.colonies.filter((item) => item.ownerId === state.playerId)) setLoyalty(colony, 0)
    expect(theftShift(state, state.playerId)).toBe(LOYALTY_SPY.theftBonus)
    for (const colony of state.colonies.filter((item) => item.ownerId === state.playerId)) setLoyalty(colony, 100)
    expect(theftShift(state, state.playerId)).toBe(-LOYALTY_SPY.theftBonus)
    expect(Math.abs(theftShift(state, state.playerId))).toBeLessThanOrEqual(LOYALTY_SPY.theftBonus)
  })
})

describe('spies follow loyalty', () => {
  it('hits disloyal planets more often', () => {
    const hits = { Disloyal: 0, Loyal: 0 }
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const state = game(seed)
      const home = playerHome(state)
      home.factories = 40
      home.bases = 8
      home.pop = 80
      home.rebels = 0
      home.name = 'Disloyal'
      setLoyalty(home, 15)
      addPlayerColony(state, home, 'Loyal', 95)
      armSaboteurs(state)
      const before = snapshotPlayer(state)
      resolveSpies(state, new Rng(seed * 17))
      const name = hitName(state, before)
      if (name === 'Disloyal' || name === 'Loyal') hits[name] += 1
    }
    expect(hits.Disloyal).toBeGreaterThan(hits.Loyal)
  })

  it('hits disloyal planets harder', () => {
    let lowDamage = 0
    let highDamage = 0
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      for (const [loyalty, add] of [[15, (n: number) => { lowDamage += n }], [95, (n: number) => { highDamage += n }]] as const) {
        const state = game(seed)
        const home = victimHome(state)
        home.factories = 40
        home.bases = 10
        home.pop = 80
        home.rebels = 0
        setLoyalty(home, loyalty)
        const beforeF = home.factories
        const beforeB = home.bases
        state.pendingSabotage = { targetId: home.ownerId, spies: 3 }
        finishSabotage(state, home.starId, 'factories')
        add(beforeF - home.factories)
        home.factories = beforeF
        home.bases = beforeB
        state.pendingSabotage = { targetId: home.ownerId, spies: 3 }
        finishSabotage(state, home.starId, 'bases')
        add(beforeB - home.bases)
        home.bases = beforeB
        home.rebels = 0
        state.pendingSabotage = { targetId: home.ownerId, spies: 3 }
        finishSabotage(state, home.starId, 'revolt')
        add(home.rebels)
      }
    }
    expect(lowDamage).toBeGreaterThan(highDamage)
  })

  it('matches today\'s average when loyalty is 50', () => {
    let factoryHits = 0
    let factoryDamage = 0
    let baseHits = 0
    let baseDamage = 0
    let revoltHits = 0
    let revoltDamage = 0
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      {
        const state = game(seed)
        const home = victimHome(state)
        home.factories = 40
        home.bases = 10
        home.pop = 80
        home.rebels = 0
        setLoyalty(home, 50)
        const beforeF = home.factories
        state.pendingSabotage = { targetId: home.ownerId, spies: 3 }
        finishSabotage(state, home.starId, 'factories')
        const lost = beforeF - home.factories
        if (lost > 0) factoryHits += 1
        factoryDamage += lost
      }
      {
        const state = game(seed)
        const home = victimHome(state)
        home.factories = 40
        home.bases = 10
        setLoyalty(home, 50)
        const beforeB = home.bases
        state.pendingSabotage = { targetId: home.ownerId, spies: 3 }
        finishSabotage(state, home.starId, 'bases')
        const lost = beforeB - home.bases
        if (lost > 0) baseHits += 1
        baseDamage += lost
      }
      {
        const state = game(seed)
        const home = victimHome(state)
        home.pop = 80
        home.rebels = 0
        setLoyalty(home, 50)
        state.pendingSabotage = { targetId: home.ownerId, spies: 3 }
        finishSabotage(state, home.starId, 'revolt')
        if (home.rebels > 0) revoltHits += 1
        revoltDamage += home.rebels
      }
    }
    expect(factoryHits).toBe(SEEDS)
    expect(factoryDamage / SEEDS).toBeCloseTo(8.9725, 5)
    expect(baseHits).toBe(354)
    expect(baseDamage / SEEDS).toBeCloseTo(1.545, 5)
    expect(revoltHits).toBe(SEEDS)
    expect(revoltDamage / SEEDS).toBeCloseTo(13.335, 5)
  })

  it('gives the same result from the same seed', () => {
    const run = (seed: number) => {
      const state = game(seed)
      const home = playerHome(state)
      home.factories = 40
      home.bases = 8
      home.pop = 80
      setLoyalty(home, 20)
      addPlayerColony(state, home, 'Outpost', 80)
      armSaboteurs(state)
      resolveSpies(state, new Rng(seed * 17))
      return serializeGame(state)
    }
    expect(run(11)).toBe(run(11))
    expect(run(11)).not.toBe(run(12))
  })
})
