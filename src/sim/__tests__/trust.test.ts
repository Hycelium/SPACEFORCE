import { describe, expect, it } from 'vitest'
import { DOUBLE_EDGED_ODDS, TRUST, TRUST_LOSS } from '../../data'
import {
  applyCommand,
  createElection,
  createGame,
  cripplePlanet,
  deserializeGame,
  judgeTerm,
  playerEmpire,
  reelectionOutlook,
  resolveColony,
  rollTrustLoss,
  runElections,
  serializeGame,
  starById,
  termUnrest,
} from '../index'
import { Rng } from '../rng'
import type { Colony, GameState } from '../types'
import { clearBlocks } from './helpers'

function game(seed = 5): { state: GameState; home: Colony } {
  const state = clearBlocks(createGame({ seed, galaxySize: 'small', difficulty: 'average', opponents: 1, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' }))
  const home = state.colonies.find((colony) => colony.ownerId === state.playerId)!
  home.leader = { ...home.leader!, goal: { kind: 'ships', target: 2 }, shipsBuilt: 0, doubleEdged: false }
  return { state, home }
}

describe('trust', () => {
  it('starts at 50, rises for a kept promise, and falls with unrest for a broken one', () => {
    const { state, home } = game()
    const player = playerEmpire(state)
    expect(player.trust).toBe(TRUST.start)
    home.leader!.shipsBuilt = 2
    expect(judgeTerm(state, home, new Rng(1))).toMatchObject({ kept: true, trust: TRUST.kept })
    expect(player.trust).toBe(TRUST.start + TRUST.kept)
    expect(home.unrest).toBe(0)
    home.leader!.shipsBuilt = 1
    const verdict = judgeTerm(state, home, new Rng(1))!
    expect(verdict.kept).toBe(false)
    expect(player.trust).toBe(TRUST.start + TRUST.kept + verdict.trust)
    expect(home.unrest).toBe(-verdict.trust)
  })

  it('follows a power law: small losses are common, big ones rare, none above 25', () => {
    const rng = new Rng(8)
    const rolls = Array.from({ length: 20_000 }, () => rollTrustLoss(rng))
    const share = (from: number) => rolls.filter((loss) => loss >= from).length / rolls.length
    expect(Math.min(...rolls)).toBe(1)
    expect(Math.max(...rolls)).toBe(TRUST_LOSS.max)
    expect(1 - share(3)).toBeGreaterThan(0.75)
    expect(share(5)).toBeCloseTo(0.09, 1)
    expect(share(10)).toBeGreaterThan(0.02)
    expect(share(10)).toBeLessThan(0.045)
  })

  it('makes unrest rise faster when it is low', () => {
    const leader = { quality: 5, terms: 3 }
    expect(termUnrest(leader, 0)).toBeGreaterThan(termUnrest(leader, 50))
    expect(termUnrest(leader, 50)).toBe(25)
    expect(termUnrest(leader, 100)).toBeLessThan(25)
    const { home } = game()
    Object.assign(home.leader!, { quality: 5, terms: 3 })
    home.unrest = 40
    expect(reelectionOutlook(home, 0).risk).toBeGreaterThan(reelectionOutlook(home, 100).risk)
  })

  it('judges a term once, when its ballot opens', () => {
    const { state, home } = game()
    home.nextElectionTurn = state.turn
    runElections(state, new Rng(3))
    const { trust } = playerEmpire(state)
    expect(trust).toBeLessThan(TRUST.start)
    expect(state.pendingElection!.outgoing).toMatchObject({ kept: false, trust: trust - TRUST.start })
    const voted = applyCommand(state, { type: 'electCandidate', starId: home.starId, candidateId: state.pendingElection!.candidates[0]!.id })
    expect(playerEmpire(voted).trust).toBe(trust)
    expect(playerEmpire(applyCommand(voted, { type: 'endTurn' })).trust).toBe(trust)
  })
})

describe('double-edged candidates', () => {
  it('are about 1 in 10', () => {
    const { state, home } = game()
    let marked = 0
    for (let seed = 0; seed < 400; seed += 1) marked += createElection(state, home, new Rng(seed)).candidates.filter((item) => item.doubleEdged).length
    expect(marked / 1200).toBeGreaterThan(DOUBLE_EDGED_ODDS * 0.6)
    expect(marked / 1200).toBeLessThan(DOUBLE_EDGED_ODDS * 1.4)
  })

  it('are the only ones who can cripple a planet, and only by breaking a promise', () => {
    const scars = (doubleEdged: boolean, shipsBuilt: number) => {
      let count = 0
      for (let seed = 0; seed < 200; seed += 1) {
        const { state, home } = game()
        Object.assign(home.leader!, { doubleEdged, shipsBuilt })
        if (judgeTerm(state, home, new Rng(seed))!.scar > 0) count += 1
      }
      return count
    }
    expect(scars(false, 0)).toBe(0)
    expect(scars(true, 2)).toBe(0)
    expect(scars(true, 0)).toBeGreaterThan(20)
    expect(scars(true, 0)).toBeLessThan(90)
  })

  it('leave damage that terraforming cannot restore', () => {
    const terraformed = (hurt: boolean) => {
      const { state, home } = game()
      const planet = starById(state, home.starId)!.planet!
      Object.assign(planet, { maxPop: 100, baseMaxPop: 100, fertile: true, gaia: true })
      playerEmpire(state).tech.known.push('terra-80')
      if (hurt) expect(cripplePlanet(state, home)).toBe(15)
      home.leader = null
      for (let turn = 0; turn < 80; turn += 1) {
        Object.assign(home, { pop: planet.maxPop, waste: 0, sliders: { ship: 0, def: 0, ind: 0, eco: 100, tech: 0 } })
        resolveColony(state, home, [])
      }
      return planet.maxPop
    }
    expect(terraformed(false)).toBe(180)
    expect(terraformed(false) - terraformed(true)).toBe(15)
  })
})

it('gives older saves the starting trust and plain candidates', () => {
  const state = createGame({ seed: 9, galaxySize: 'small', difficulty: 'average', opponents: 1, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' })
  const raw = JSON.parse(serializeGame(state))
  raw.version = 4
  for (const empire of raw.empires) delete empire.trust
  for (const candidate of raw.pendingElection.candidates) delete candidate.doubleEdged
  const loaded = deserializeGame(JSON.stringify(raw))!
  expect(loaded.empires.map((empire) => empire.trust)).toEqual([TRUST.start, TRUST.start])
  expect(loaded.pendingElection!.candidates.every((item) => item.doubleEdged === false)).toBe(true)
})
