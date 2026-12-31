import { describe, expect, it } from 'vitest'
import { DEFENSE_CAP, LEGACY, OUTPUT_CAP, REVOLT_WARNING_TURNS } from '../../data'
import {
  applyCommand,
  colonyAt,
  colonyGross,
  colonyRebelling,
  createElection,
  createGame,
  defenseShare,
  deserializeGame,
  electCandidate,
  installLeader,
  leaderPower,
  planetPower,
  powerMeter,
  reelectionOutlook,
  resolveInvasion,
  serializeGame,
  termUnrest,
  tickUnrest,
} from '../index'
import { Rng } from '../rng'
import type { Colony, GameState } from '../types'
import { clearBlocks } from './helpers'

function game(seed = 5): { state: GameState; home: Colony } {
  const state = clearBlocks(createGame({ seed, galaxySize: 'small', difficulty: 'average', opponents: 1, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' }))
  const home = state.colonies.find((colony) => colony.ownerId === state.playerId)!
  home.leader = { ...home.leader!, quality: 5, terms: 1 }
  return { state, home }
}

/** A second player planet, so the first one is not the last loyal planet. */
function addOutpost(state: GameState, home: Colony): Colony {
  const star = state.stars.find((item) => item.planet && !item.orion && !colonyAt(state, item.id))!
  const colony: Colony = { ...structuredClone(home), starId: star.id, name: 'Outpost', pop: 30, leader: { ...home.leader!, quality: 1 } }
  state.colonies.push(colony)
  return colony
}

/** Opens the ballot on a colony and answers it. 3 is the sitting leader. */
function vote(state: GameState, colony: Colony, pick: number): void {
  const election = createElection(state, colony, new Rng(state.turn))
  state.pendingElection = election
  electCandidate(state, colony.starId, [...election.candidates, election.incumbent][pick]!.id)
}

describe('outlier leaders', () => {
  it('add output by quality, and only outliers compound each term', () => {
    expect(leaderPower({ quality: 1, terms: 1 })).toBe(1)
    expect(leaderPower({ quality: 3, terms: 5 })).toBeCloseTo(1.1)
    expect(leaderPower({ quality: 5, terms: 1 })).toBeCloseTo(1.2)
    expect(leaderPower({ quality: 5, terms: 2 })).toBeCloseTo(1.5)
    expect(leaderPower({ quality: 5, terms: 5 })).toBeGreaterThan(2)
    const { state, home } = game()
    const first = colonyGross(state, home)
    home.leader!.terms = 2
    expect(colonyGross(state, home)).toBeCloseTo(first * 1.25)
  })

  it('stop at the safety caps', () => {
    const { home } = game()
    home.leader!.terms = 60
    expect(planetPower(home).raw).toBeGreaterThan(OUTPUT_CAP)
    expect(planetPower(home).value).toBe(OUTPUT_CAP)
    expect(planetPower(home).value * defenseShare(home)).toBeCloseTo(DEFENSE_CAP)
    home.leader!.terms = 2
    expect(defenseShare(home)).toBe(1)
  })

  it('stand for re-election, keep their record if they win, and leave a legacy if they do not', () => {
    const { state, home } = game()
    const name = home.leader!.name
    vote(state, home, 3)
    expect(home.leader).toMatchObject({ name, terms: 2, shipsBuilt: 0 })
    expect(home.legacy).toBe(0)
    vote(state, home, 0)
    expect(home.leader!.terms).toBe(1)
    expect(home.legacy).toBeCloseTo(2 * LEGACY.perTerm)
    vote(state, home, 1)
    expect(home.legacy).toBeCloseTo(2 * LEGACY.perTerm)
    home.leader!.terms = 9
    vote(state, home, 0)
    expect(home.legacy).toBeCloseTo(2 * LEGACY.perTerm + LEGACY.leaderMax)
    for (let round = 0; round < 6; round += 1) {
      home.leader!.terms = 9
      vote(state, home, 0)
    }
    expect(home.legacy).toBe(LEGACY.planetMax)
  })
})

describe('unrest', () => {
  it('adds 15, then 25, then 35 over each extra term of an outlier, and nothing for ordinary leaders', () => {
    expect([1, 2, 3, 4].map((terms) => termUnrest({ quality: 5, terms }))).toEqual([0, 15, 25, 35])
    expect(termUnrest({ quality: 2, terms: 6 })).toBe(0)
    const { state, home } = game()
    installLeader(state, home, home.leader!, 2)
    for (let turn = home.leader!.termTurns; turn > 0; turn -= 1) tickUnrest(state, new Rng(1))
    expect(home.unrest).toBeCloseTo(15)
  })

  it('makes every extra term a bigger gamble, whatever the term length', () => {
    for (const pop of [30, 120]) {
      const { state, home } = game()
      home.pop = pop
      const risks: number[] = []
      for (let term = 2; term <= 7; term += 1) {
        const { unrest, risk } = reelectionOutlook(home, 50)
        risks.push(risk)
        installLeader(state, home, home.leader!, term)
        home.unrest = unrest
      }
      console.info(`revolt warning risk by term at ${pop} population:`, risks.map((risk) => `${Math.round(risk * 100)}%`).join(' '))
      expect(risks.slice(0, 2)).toEqual([0, 0])
      for (let index = 2; index < risks.length; index += 1) expect(risks[index]).toBeGreaterThan(risks[index - 1]!)
      expect(risks[5]).toBeGreaterThan(0.7)
    }
  })

  it('warns for three turns, then revolts through the existing system and wipes the gains', () => {
    const { state, home } = game()
    addOutpost(state, home)
    home.unrest = 100
    home.legacy = 0.06
    home.leader!.terms = 5
    const rng = new Rng(2)
    let guard = 0
    while (home.rebellionIn === null && guard++ < 200) tickUnrest(state, rng)
    expect(home.rebellionIn).toBe(REVOLT_WARNING_TURNS)
    expect(state.gnnQueue.at(-1)!.text).toContain('3 turns')
    for (let turn = 1; turn < REVOLT_WARNING_TURNS; turn += 1) {
      tickUnrest(state, rng)
      expect(colonyRebelling(home)).toBe(false)
    }
    tickUnrest(state, rng)
    expect(colonyRebelling(home)).toBe(true)
    expect(home.leader!.platform).toBe('caretaker')
    expect(home).toMatchObject({ unrest: 0, rebellionIn: null, legacy: 0.06 })
    expect(planetPower(home).value).toBeCloseTo(1.06)
  })

  it('throws the leader out without a revolt on the last loyal planet', () => {
    const { state, home } = game()
    home.rebellionIn = 1
    tickUnrest(state, new Rng(2))
    expect(home.rebels).toBe(0)
    expect(home.leader!.platform).toBe('caretaker')
    expect(state.gnnQueue.at(-1)!.title).toBe('Leader Ousted')
  })

  it('is halved, and a brewing revolt called off, when a new leader wins', () => {
    const { state, home } = game()
    Object.assign(home, { unrest: 80, rebellionIn: 2 })
    vote(state, home, 3)
    expect(home).toMatchObject({ unrest: 80, rebellionIn: 2 })
    vote(state, home, 0)
    expect(home).toMatchObject({ unrest: 40, rebellionIn: null })
  })

  it('starts over when the planet is captured, but the legacy stays', () => {
    const { state } = game()
    const target = state.colonies.find((colony) => colony.ownerId !== state.playerId)!
    Object.assign(target, { pop: 1, unrest: 90, rebellionIn: 1, legacy: 0.09 })
    expect(resolveInvasion(state, target.starId, state.playerId, 200).captured).toBe(true)
    expect(target).toMatchObject({ unrest: 0, rebellionIn: null, legacy: 0.09 })
  })
})

describe('older saves', () => {
  it('load version 4 campaigns with calm planets and first-term leaders', () => {
    const { state } = game()
    const raw = JSON.parse(serializeGame(state)) as { version: number; colonies: Record<string, unknown>[] }
    raw.version = 4
    for (const colony of raw.colonies) {
      for (const key of ['unrest', 'rebellionIn', 'legacy']) delete colony[key]
      for (const key of ['terms', 'termTurns']) delete (colony.leader as Record<string, unknown>)[key]
    }
    const loaded = deserializeGame(JSON.stringify(raw))!
    expect(loaded.version).toBe(5)
    for (const colony of loaded.colonies) {
      expect(colony).toMatchObject({ unrest: 0, rebellionIn: null, legacy: 0 })
      expect(colony.leader!.terms).toBe(1)
      expect(colony.leader!.termTurns).toBeGreaterThan(0)
    }
    expect(applyCommand(loaded, { type: 'endTurn' }).turn).toBe(loaded.turn + 1)
  })
})

describe('the power meter', () => {
  it('climbs every term and never fills', () => {
    const fills = [1, 2, 3, 6, 40].map((terms) => powerMeter({ quality: 5, terms }))
    for (let index = 1; index < fills.length; index += 1) expect(fills[index]).toBeGreaterThan(fills[index - 1]!)
    expect(powerMeter({ quality: 1, terms: 1 })).toBe(0)
    expect(fills.at(-1)).toBeLessThan(1)
  })
})
