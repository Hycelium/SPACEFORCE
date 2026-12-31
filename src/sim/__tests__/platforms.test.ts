import { describe, expect, it } from 'vitest'
import { FANATIC_PROMISE_MULT, PLATFORM_BY_ID, PLATFORMS, RACE_IDS, TARGET_KEEP_RATE } from '../../data'
import {
  applyCommand,
  createElection,
  createGame,
  empireVotes,
  installLeader,
  judgeTerm,
  makeGoal,
  platformEligible,
  playerEmpire,
  promiseKept,
  regularPlatforms,
  situationalPlatforms,
} from '../index'
import { Rng } from '../rng'
import type { Colony, GameState } from '../types'
import { clearBlocks } from './helpers'
import { runSoak } from './soak'

function game(seed = 5, raceId: (typeof RACE_IDS)[number] = 'terran'): GameState {
  return clearBlocks(createGame({ seed, galaxySize: 'small', difficulty: 'average', opponents: 1, raceId, color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' }))
}

const homeOf = (state: GameState) => state.colonies.find((colony) => colony.ownerId === state.playerId)!

describe('platform eligibility', () => {
  it('keeps existing presets and home-only Colonizer', () => {
    expect(PLATFORM_BY_ID.industrialist.preset).toEqual({ ship: 10, def: 5, ind: 65, eco: 10, tech: 10 })
    expect(PLATFORM_BY_ID.colonizer.eligibility.homeOnly).toBe(true)
    const state = game()
    const home = homeOf(state)
    expect(platformEligible(state, home, 'colonizer')).toBe(true)
    expect(platformEligible(state, { ...home, starId: 'away' }, 'colonizer')).toBe(false)
  })

  it('offers race platforms only to that race', () => {
    const terran = game(5, 'terran')
    const lumen = game(5, 'lumen')
    expect(regularPlatforms(terran, homeOf(terran))).toContain('tradeEnvoy')
    expect(regularPlatforms(terran, homeOf(terran))).not.toContain('grandArchivist')
    expect(regularPlatforms(lumen, homeOf(lumen))).toContain('grandArchivist')
    expect(regularPlatforms(lumen, homeOf(lumen))).not.toContain('tradeEnvoy')
  })

  it('gives every race four unique platforms', () => {
    for (const race of RACE_IDS) {
      const unique = PLATFORMS.filter((item) => item.eligibility.races !== 'all' && item.eligibility.races.includes(race))
      expect(unique.length, race).toBeGreaterThanOrEqual(4)
    }
  })
})

describe('situational ballots', () => {
  it('replaces one regular card when a trigger fires, never adding a fourth', () => {
    const state = game()
    const home = homeOf(state)
    playerEmpire(state).trust = 20
    expect(situationalPlatforms(state, home).some((item) => item.id === 'reformer')).toBe(true)
    let saw = false
    for (let seed = 0; seed < 40; seed += 1) {
      const election = createElection(state, home, new Rng(seed))
      expect(election.candidates).toHaveLength(3)
      expect(new Set(election.candidates.map((item) => item.platform)).size).toBe(3)
      if (election.candidates.some((item) => PLATFORM_BY_ID[item.platform].eligibility.trigger)) saw = true
    }
    expect(saw).toBe(true)
  })

  it('does not treat the opening news as a crisis', () => {
    const state = createGame({ seed: 1, galaxySize: 'small', difficulty: 'average', opponents: 1, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' })
    const home = homeOf(state)
    expect(state.events.some((event) => event.id === 'start')).toBe(true)
    expect(situationalPlatforms(state, home).some((item) => item.id === 'religiousFanatics')).toBe(false)
    expect(state.pendingElection?.candidates.some((item) => item.platform === 'religiousFanatics')).toBe(false)
  })

  it('only uses maturity cards when no crisis trigger fires', () => {
    const state = game()
    const home = homeOf(state)
    playerEmpire(state).trust = 50
    home.unrest = 0
    home.pop = 80
    home.plague = 0
    state.turn = 10
    state.comet = null
    for (let seed = 0; seed < 20; seed += 1) {
      const election = createElection(state, home, new Rng(seed))
      const situational = election.candidates.filter((item) => PLATFORM_BY_ID[item.platform].eligibility.trigger)
      expect(situational.length).toBeLessThanOrEqual(1)
      for (const card of situational) {
        expect(['frontierHomesteader', 'machinePolitician', 'technocrat']).toContain(card.platform)
      }
    }
  })
})

describe('religious fanatics', () => {
  function seatFanatics(state: GameState, colony: Colony): void {
    const face = playerEmpire(state).raceId
    installLeader(state, colony, {
      id: 'fan',
      name: 'Zeal',
      title: 'Voice',
      bio: 'A vow.',
      face,
      platform: 'religiousFanatics',
      traits: [],
      support: 50,
      backed: 0,
      loyalty: 50,
      quality: 1,
      doubleEdged: false,
      goal: makeGoal(state, colony, { platform: 'religiousFanatics', traits: [] }, 50),
    })
  }

  it('uses the same direct-rule slider path as Overrule, with a 1.5x promise', () => {
    const state = game()
    const home = homeOf(state)
    const harsh = makeGoal(state, home, { platform: 'religiousFanatics', traits: [] }, 50)!
    expect(harsh.target).toBeGreaterThan(0)
    expect(FANATIC_PROMISE_MULT).toBe(1.5)
    seatFanatics(state, home)
    expect(home.directRule).toBe(true)
    expect(home.leader?.platform).toBe('religiousFanatics')
    const moved = applyCommand(state, { type: 'setSlider', starId: home.starId, slider: 'eco', value: 40 })
    expect(homeOf(moved).sliders.eco).toBe(40)
  })

  it('pays double capital when the harsh promise is kept, and does not add Overrule unrest', () => {
    const state = game()
    const home = homeOf(state)
    seatFanatics(state, home)
    home.leader!.goal = { kind: 'pop', target: home.pop }
    home.unrest = 10
    const before = playerEmpire(state).capital
    const verdict = judgeTerm(state, home, new Rng(1))
    expect(verdict?.kept).toBe(true)
    expect(playerEmpire(state).capital).toBeGreaterThan(before)
    const next = clearBlocks(applyCommand(state, { type: 'endTurn' }))
    expect(homeOf(next).unrest).toBeLessThan(10 + 3)
  })
})

describe('special platform rules', () => {
  it('marks Dormancy and Overclocker as always double-edged', () => {
    expect(PLATFORM_BY_ID.dormancy.rule).toBe('alwaysDoubleEdged')
    expect(PLATFORM_BY_ID.overclocker.rule).toBe('alwaysDoubleEdged')
  })

  it('gives a Council Whip one extra vote', () => {
    const state = game()
    const home = homeOf(state)
    const before = empireVotes(state, state.playerId)
    home.leader = { ...home.leader!, platform: 'councilWhip' }
    expect(empireVotes(state, state.playerId)).toBe(before + 1)
  })

  it('keeps a Theorist tech goal binary', () => {
    const state = game(5, 'lumen')
    const home = homeOf(state)
    home.leader = { ...home.leader!, platform: 'theorist', goal: { kind: 'tech', target: 1 }, techsAtSeat: playerEmpire(state).tech.known.length, techsNow: playerEmpire(state).tech.known.length }
    expect(promiseKept(home, home.leader.goal!)).toBe(false)
    home.leader.techsNow += 1
    expect(promiseKept(home, home.leader.goal!)).toBe(true)
  })
})

describe('platform soak', () => {
  it('keeps computer empires alive and logs keep rates by platform', { timeout: 180_000 }, () => {
    const report = runSoak([1, 2, 3, 4, 5, 6])
    const kept = report.promises.aiKept + report.promises.playerKept
    const broken = report.promises.aiBroken + report.promises.playerBroken
    const rate = kept / Math.max(1, kept + broken)
    console.info('platform soak', JSON.stringify({ rate, platformKeep: report.platformKeep, aiAlive: report.aiAlive, aiEmpires: report.aiEmpires }))
    expect(report.aiAlive / report.aiEmpires).toBeGreaterThanOrEqual(0.85)
    expect(rate).toBeGreaterThan(TARGET_KEEP_RATE - 0.15)
    expect(rate).toBeLessThan(TARGET_KEEP_RATE + 0.15)
    for (const [platform, row] of Object.entries(report.platformKeep)) {
      if (row.kept + row.broken < 20) continue
      if (platform === 'religiousFanatics' || platform === 'theorist') continue
      expect(row.rate, platform).toBeGreaterThan(0.45)
      expect(row.rate, platform).toBeLessThan(0.95)
    }
  })
})
