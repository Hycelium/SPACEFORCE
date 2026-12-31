import { describe, expect, it } from 'vitest'
import { CAPITAL, PLATFORMS, SUPPORT_RANGE, TRUST } from '../../data'
import { applyCommand, applyPlatform, createGame, goalProgress, judgeTerm, makeGoal, playerEmpire, promiseKept, promiseOnTrack, promiseShare, resolveColony, termLength } from '../index'
import { Rng } from '../rng'
import type { Colony, GameState, LeaderGoal } from '../types'
import { clearBlocks } from './helpers'

function game(): { state: GameState; home: Colony } {
  const state = clearBlocks(createGame({ seed: 5, galaxySize: 'small', difficulty: 'average', opponents: 1, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' }))
  return { state, home: state.colonies.find((colony) => colony.ownerId === state.playerId)! }
}

const ask = (goal: LeaderGoal, colony: Colony) => goal.target - (goal.kind === 'ships' || goal.kind === 'research' ? 0 : goalProgress(colony, goal))

describe('campaign promises', () => {
  it('ask for less when support is higher', () => {
    expect(promiseShare(SUPPORT_RANGE[1])).toBeLessThan(promiseShare(SUPPORT_RANGE[0]))
    const { state, home } = game()
    home.pop = 40
    home.factories = 60
    for (const platform of PLATFORMS.filter((item) => item.goal && item.goal !== 'tech' && item.rule !== 'fanaticSliders')) {
      const plan = { platform: platform.id, traits: [] }
      const popular = makeGoal(state, home, plan, 90)!
      const unpopular = makeGoal(state, home, plan, 25)!
      expect(ask(popular, home)).toBeLessThanOrEqual(ask(unpopular, home))
      expect(ask(popular, home)).toBeGreaterThanOrEqual(1)
    }
  })

  it('can be kept by a popular leader even on a heavily polluting planet', () => {
    const { state, home } = game()
    home.pop = 60
    home.factories = 120
    home.waste = 20
    for (const platform of PLATFORMS.filter((item) => item.goal && item.goal !== 'tech' && item.rule !== 'fanaticSliders')) {
      const world = structuredClone(state)
      const colony = world.colonies.find((item) => item.starId === home.starId)!
      const plan = { platform: platform.id, traits: [] }
      colony.directRule = false
      colony.leader = { ...colony.leader!, ...plan, goal: makeGoal(world, colony, plan, 80), shipsBuilt: 0, researchDone: 0 }
      for (let turn = termLength(home.pop); turn > 0; turn -= 1) {
        applyPlatform(world, colony)
        resolveColony(world, colony, [])
      }
      expect(promiseKept(colony, colony.leader.goal!), platform.id).toBe(true)
    }
  })

  it('never promise something already done: a full planet promises research', () => {
    const { state, home } = game()
    const planet = state.stars.find((star) => star.id === home.starId)!.planet!
    home.pop = planet.maxPop
    expect(makeGoal(state, home, { platform: 'environmentalist', traits: [] }, 50)!.kind).toBe('research')
  })

  it('are worked out on a copy, so the campaign itself does not move', () => {
    const { state, home } = game()
    const before = structuredClone(state)
    for (const platform of PLATFORMS) makeGoal(state, home, { platform: platform.id, traits: ['workaholic'] }, 50)
    expect(state).toEqual(before)
  })
})

describe('promise grace', () => {
  function judged(progress: number) {
    const { state, home } = game()
    home.leader = { ...home.leader!, goal: { kind: 'research', target: 100 }, researchDone: progress, shipsBuilt: 0, doubleEdged: false, termTurns: 10 }
    const player = playerEmpire(state)
    player.trust = TRUST.start
    player.capital = 0
    home.unrest = 0
    const verdict = judgeTerm(state, home, new Rng(1))!
    return { state, home, player, verdict }
  }

  it('breaks a number goal at 79% of the target, with the usual penalty', () => {
    const { home, player, verdict } = judged(79)
    expect(promiseKept(home, home.leader!.goal!)).toBe(false)
    expect(promiseOnTrack(home)).toBe(false)
    expect(verdict.kept).toBe(false)
    expect(verdict.capital).toBe(0)
    expect(player.capital).toBe(0)
    expect(player.trust).toBeLessThan(TRUST.start)
    expect(home.unrest).toBeGreaterThan(0)
  })

  it('keeps a number goal at 80% and at 100%, with the full reward', () => {
    for (const progress of [80, 100]) {
      const { home, player, verdict } = judged(progress)
      expect(promiseKept(home, home.leader!.goal!), String(progress)).toBe(true)
      expect(promiseOnTrack(home), String(progress)).toBe(true)
      expect(verdict.kept, String(progress)).toBe(true)
      expect(verdict.capital, String(progress)).toBe(2)
      expect(player.capital, String(progress)).toBe(2)
      expect(player.trust, String(progress)).toBe(TRUST.start + TRUST.kept)
      expect(home.unrest, String(progress)).toBe(0)
    }
    expect(CAPITAL.turnsPerPoint).toBe(5)
  })
})

describe('what the player still controls during a term', () => {
  it('accepts every fleet and planet order while a leader is in office', () => {
    const { state, home } = game()
    expect(home.leader).toBeTruthy()
    const fleet = state.fleets.find((item) => item.ownerId === state.playerId && (item.ships.scout ?? 0) > 0)!
    const dest = [...state.stars].filter((star) => star.id !== fleet.starId).sort((a, b) => Math.hypot(a.x - fleet.x, a.y - fleet.y) - Math.hypot(b.x - fleet.x, b.y - fleet.y))[0]!
    const sent = applyCommand(state, { type: 'sendFleet', fleetId: fleet.id, destStarId: dest.id, ships: { scout: 1 } })
    expect(sent.fleets.some((item) => item.destStarId === dest.id)).toBe(true)

    const at = (next: GameState) => next.colonies.find((colony) => colony.starId === home.starId)!
    expect(at(applyCommand(state, { type: 'setBuildDesign', starId: home.starId, designId: 'scout' })).buildDesignId).toBe('scout')
    const taxed = applyCommand(state, { type: 'setTax', rate: 0.1 })
    expect(playerEmpire(taxed).taxRate).toBeCloseTo(0.1)
    // The five sliders are the only thing the leader takes over.
    expect(at(applyCommand(state, { type: 'setSlider', starId: home.starId, slider: 'ship', value: 100 })).sliders).toEqual(home.sliders)
  })
})
