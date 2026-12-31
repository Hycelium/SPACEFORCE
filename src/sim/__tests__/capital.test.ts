import { describe, expect, it } from 'vitest'
import { BACKING_SUPPORT, CAPITAL, CAPITAL_COST } from '../../data'
import {
  applyCommand,
  capitalBlock,
  colonyAt,
  createElection,
  createGame,
  deserializeGame,
  earnCapital,
  electCandidate,
  goalProgress,
  judgeTerm,
  playerEmpire,
  runElections,
  serializeGame,
  spendAiCapital,
} from '../index'
import { Rng } from '../rng'
import type { Colony, Command, GameState } from '../types'
import { clearBlocks } from './helpers'

function game(capital = 10): { state: GameState; home: Colony } {
  const state = clearBlocks(createGame({ seed: 5, galaxySize: 'small', difficulty: 'average', opponents: 1, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' }))
  playerEmpire(state).capital = capital
  const home = homeOf(state)
  home.leader = { ...home.leader!, goal: { kind: 'ships', target: 2 }, shipsBuilt: 0, doubleEdged: false, quality: 5 }
  return { state, home }
}

const homeOf = (state: GameState) => state.colonies.find((colony) => colony.ownerId === state.playerId)!
const capitalOf = (state: GameState) => playerEmpire(state).capital

/** Runs a command on the home planet. */
function act(state: GameState, type: 'rerollCandidates' | 'calmUnrest' | 'callSnapElection' | 'overruleLeader'): GameState {
  return applyCommand(state, { type, starId: homeOf(state).starId } as Command)
}

function openBallot(state: GameState): void {
  state.pendingElection = createElection(state, homeOf(state), new Rng(3))
}

describe('earning Political Capital', () => {
  it('pays 1 point per 5 turns of a kept term, double for double-edged leaders, up to 20', () => {
    const player = playerEmpire(game(0).state)
    for (const [turns, points] of [[5, 1], [10, 2], [15, 3], [20, 4]] as const) {
      player.capital = 0
      expect(earnCapital(player, turns, false)).toBe(points)
      expect(earnCapital(player, turns, true)).toBe(points * 2)
    }
    player.capital = CAPITAL.max - 1
    expect(earnCapital(player, 20, true)).toBe(1)
    expect(player.capital).toBe(CAPITAL.max)
  })

  it('pays nothing for a broken promise, and never refills by itself', () => {
    const { state, home } = game(0)
    expect(judgeTerm(state, home, new Rng(1))!.capital).toBe(0)
    expect(capitalOf(state)).toBe(0)
    let next = state
    for (let turn = 0; turn < 5; turn += 1) next = clearBlocks(applyCommand(next, { type: 'endTurn' }))
    expect(capitalOf(next)).toBe(0)
  })
})

describe('spending on a ballot', () => {
  it('backs a candidate once: more support and an easier promise', () => {
    const { state, home } = game()
    openBallot(state)
    const before = state.pendingElection!.candidates[0]!
    const command: Command = { type: 'backCandidate', starId: home.starId, candidateId: before.id }
    const next = applyCommand(state, command)
    const after = next.pendingElection!.candidates[0]!
    expect(after.support).toBe(Math.min(100, before.support + BACKING_SUPPORT))
    expect(after.goal!.target).toBeLessThanOrEqual(before.goal!.target)
    expect(capitalOf(next)).toBe(10 - CAPITAL_COST.back)
    expect(capitalOf(applyCommand(next, command))).toBe(10 - CAPITAL_COST.back)
  })

  it('draws three new candidates and keeps the sitting leader on the ballot', () => {
    const { state } = game()
    openBallot(state)
    const next = act(state, 'rerollCandidates')
    const names = (from: GameState) => from.pendingElection!.candidates.map((item) => item.name)
    expect(names(next)).toHaveLength(3)
    expect(names(next)).not.toEqual(names(state))
    expect(next.pendingElection!.incumbent).toEqual(state.pendingElection!.incumbent)
    expect(capitalOf(next)).toBe(10 - CAPITAL_COST.reroll)
    expect(next.pendingElection).toEqual(act(state, 'rerollCandidates').pendingElection)
  })

  it('does nothing without enough capital or an open ballot', () => {
    const { state } = game(1)
    expect(act(state, 'rerollCandidates')).toEqual(state)
    openBallot(state)
    expect(act(state, 'rerollCandidates')).toEqual(state)
    expect(capitalBlock(state, homeOf(state), 'reroll')).toContain('Needs 2')
  })
})

describe('spending between elections', () => {
  it('calms unrest, and calls off a revolt only once the planet is back to 60', () => {
    const { state, home } = game()
    Object.assign(home, { unrest: 90, rebellionIn: 2 })
    const once = act(state, 'calmUnrest')
    expect(homeOf(once)).toMatchObject({ unrest: 70, rebellionIn: 2 })
    const twice = act(once, 'calmUnrest')
    expect(homeOf(twice)).toMatchObject({ unrest: 50, rebellionIn: null })
    expect(capitalOf(twice)).toBe(10 - 2 * CAPITAL_COST.calm)
    home.unrest = 0
    expect(capitalBlock(state, home, 'calm')).toBe('The planet is calm')
  })

  it('overrules a leader: a caretaker serves until the scheduled vote, with no verdict and no legacy', () => {
    const { state, home } = game()
    Object.assign(home, { unrest: 80, rebellionIn: 1 })
    home.leader!.terms = 4
    const next = act(state, 'overruleLeader')
    expect(homeOf(next)).toMatchObject({ unrest: 40, rebellionIn: null, legacy: 0, nextElectionTurn: home.nextElectionTurn })
    expect(homeOf(next).leader).toMatchObject({ platform: 'caretaker', goal: null })
    expect(playerEmpire(next)).toMatchObject({ capital: 10 - CAPITAL_COST.overrule, trust: playerEmpire(state).trust })
    expect(act(next, 'overruleLeader')).toEqual(next)
  })
})

describe('snap elections', () => {
  it('open the ballot next turn', () => {
    const { state } = game()
    const called = act(state, 'callSnapElection')
    expect(capitalOf(called)).toBe(10 - CAPITAL_COST.snap)
    expect(called.pendingElection).toBeNull()
    expect(act(called, 'callSnapElection')).toEqual(called)
    const next = clearBlocks(applyCommand(called, { type: 'endTurn' }), () => 0)
    expect(homeOf(next).leader!.id).not.toBe(homeOf(called).leader!.id)
    expect(homeOf(next).snapVote).toBe(false)
  })

  it('count toward the two elections a turn', () => {
    const { state, home } = game()
    for (const star of state.stars.filter((item) => item.planet && !item.orion && !colonyAt(state, item.id)).slice(0, 2)) {
      state.colonies.push({ ...structuredClone(home), starId: star.id, name: star.name, nextElectionTurn: state.turn })
    }
    const called = act(state, 'callSnapElection')
    called.turn += 1
    runElections(called, new Rng(1))
    expect([called.pendingElection, ...called.electionQueue]).toHaveLength(2)
    expect(called.events.at(-1)!.text).toBe(`Election delayed on ${home.name}. ${home.leader!.name} stays on.`)
  })

  it('drop an unfinished promise but still pay for a kept one', () => {
    const { state, home } = game()
    home.snapVote = true
    expect(judgeTerm(state, home, new Rng(1))).toBeNull()
    expect(playerEmpire(state)).toMatchObject({ trust: 50, capital: 10 })
    home.leader!.shipsBuilt = 2
    expect(goalProgress(home, home.leader!.goal!)).toBe(2)
    expect(judgeTerm(state, home, new Rng(1))!.kept).toBe(true)
    expect(capitalOf(state)).toBeGreaterThan(10)
  })

  it('cannot rush an outlier: the cut term adds neither power nor legacy', () => {
    for (const [pick, terms, legacy] of [[3, 2, 0], [0, 1, 0]] as const) {
      const { state, home } = game()
      home.leader!.terms = 2
      home.snapVote = true
      openBallot(state)
      const { candidates, incumbent } = state.pendingElection!
      electCandidate(state, home.starId, [...candidates, incumbent][pick]!.id)
      expect(home.leader!.terms).toBe(terms)
      expect(home.legacy).toBe(legacy)
    }
  })
})

describe('computer empires', () => {
  function brewing(capital: number, unrest: number): Colony {
    const { state } = game()
    const colony = state.colonies.find((item) => item.ownerId !== state.playerId)!
    Object.assign(colony, { unrest, rebellionIn: 3 })
    state.empires.find((empire) => empire.id === colony.ownerId)!.capital = capital
    spendAiCapital(state, new Rng(1))
    return colony
  }

  it('calm a brewing revolt when they can, and otherwise remove the leader', () => {
    const calmed = brewing(6, 95)
    expect(calmed).toMatchObject({ unrest: 55, rebellionIn: null })
    expect(calmed.leader!.platform).not.toBe('caretaker')
    expect(brewing(5, 95).leader!.platform).toBe('caretaker')
    expect(brewing(2, 65)).toMatchObject({ unrest: 65, rebellionIn: 3 })
  })
})

it('gives older saves no capital and an unbacked ballot', () => {
  const raw = JSON.parse(serializeGame(createGame({ seed: 9, galaxySize: 'small', difficulty: 'average', opponents: 1, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' })))
  raw.version = 4
  for (const empire of raw.empires) delete empire.capital
  for (const colony of raw.colonies) delete colony.snapVote
  delete raw.pendingElection.rerolls
  for (const candidate of raw.pendingElection.candidates) delete candidate.backed
  const loaded = deserializeGame(JSON.stringify(raw))!
  expect(loaded.empires.every((empire) => empire.capital === 0)).toBe(true)
  expect(loaded.colonies.every((colony) => colony.snapVote === false)).toBe(true)
  expect(loaded.pendingElection).toMatchObject({ rerolls: 0 })
  expect(loaded.pendingElection!.candidates.every((item) => item.backed === 0)).toBe(true)
})
