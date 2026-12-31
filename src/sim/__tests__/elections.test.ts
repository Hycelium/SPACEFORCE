import { describe, expect, it } from 'vitest'
import { PLATFORM_BY_ID, PLATFORMS, speciesPortrait, TRAITS } from '../../data'
import {
  aiPickCandidate,
  applyCommand,
  applyPlatform,
  colonyAllocation,
  colonyAt,
  createElection,
  createGame,
  deserializeGame,
  ecoNeeded,
  electCandidate,
  plannedAllocation,
  playerEmpire,
  productionBudget,
  resolveInvasion,
  rollFlavor,
  runElections,
  seatCaretaker,
  serializeGame,
  sliderSum,
  termLength,
  turnBlocker,
} from '../index'
import { Rng } from '../rng'
import type { Candidate, Colony, GameState } from '../types'
import { clearBlocks } from './helpers'

function game(seed = 5, opponents = 1): GameState {
  return createGame({
    seed,
    galaxySize: 'small',
    difficulty: 'average',
    opponents,
    raceId: 'terran',
    color: '#3aa0ff',
    leaderName: 'Chancellor',
    homeworldName: 'Terra',
  })
}

function home(state: GameState): Colony {
  return state.colonies.find((colony) => colony.ownerId === state.playerId)!
}

/** Adds player colonies that already have a caretaker. */
function addColonies(state: GameState, count: number, pop = 20): Colony[] {
  const open = state.stars.filter((star) => star.planet && !star.orion && !colonyAt(state, star.id)).slice(0, count)
  const rng = new Rng(1)
  return open.map((star, index) => {
    const colony: Colony = { ...home(state), starId: star.id, name: `Outpost ${index}`, pop, factories: 5 }
    state.colonies.push(colony)
    seatCaretaker(state, colony, rng)
    return colony
  })
}

function voteOnce(state: GameState): GameState {
  const election = state.pendingElection!
  return applyCommand(state, { type: 'electCandidate', starId: election.starId, candidateId: election.candidates[0]!.id })
}

describe('election catalog', () => {
  it('keeps every preset at 100 and every trait at a net zero', () => {
    for (const platform of PLATFORMS) {
      expect(Object.values(platform.preset).reduce((sum, n) => sum + n, 0)).toBe(100)
    }
    for (const trait of TRAITS) {
      expect(Object.values(trait.shift).reduce((sum, n) => sum + n, 0)).toBe(0)
      for (const platform of PLATFORMS) {
        const plan = plannedAllocation({ platform: platform.id, traits: [trait.id] })
        expect(Object.values(plan).reduce((sum, n) => sum + n, 0)).toBe(100)
        expect(Object.values(plan).every((n) => n >= 0)).toBe(true)
      }
    }
  })
})

describe('election timing', () => {
  it('uses the population brackets, counting the line as the bigger bracket', () => {
    expect([100, 99, 60, 59, 40, 39, 2].map(termLength)).toEqual([5, 10, 10, 15, 15, 20, 20])
  })

  it('spreads first votes across the first term so colonies founded together do not sync', () => {
    const state = game()
    const colonies = addColonies(state, 12)
    const turns = colonies.map((colony) => colony.nextElectionTurn! - state.turn)
    expect(turns.every((turn) => turn >= 1 && turn <= 20)).toBe(true)
    expect(new Set(turns).size).toBeGreaterThan(4)
  })

  it('locks the term at the election: a new bracket only sets the length of the next term', () => {
    const state = voteOnce(game())
    const colony = home(state)
    expect(colony.nextElectionTurn).toBe(16)
    for (const [turn, pop] of [[5, 60], [9, 100], [12, 20], [15, 100]] as const) {
      state.turn = turn
      colony.pop = pop
      runElections(state, new Rng(1))
      expect(colony.nextElectionTurn).toBe(16)
      expect(state.pendingElection).toBeNull()
    }
    state.turn = 16
    runElections(state, new Rng(1))
    expect(state.pendingElection?.starId).toBe(colony.starId)
    electCandidate(state, colony.starId, state.pendingElection!.candidates[0]!.id)
    expect(colony.nextElectionTurn).toBe(21)
  })

  it('holds at most two elections a turn, delays the rest, and keeps the sitting leader', () => {
    const state = voteOnce(game())
    const colonies = addColonies(state, 5)
    colonies.forEach((colony, index) => {
      colony.nextElectionTurn = state.turn - index
    })
    runElections(state, new Rng(3))
    const ballots = [state.pendingElection!, ...state.electionQueue]
    // The longest wait votes first.
    expect(ballots.map((item) => item.starId)).toEqual([colonies[4]!.starId, colonies[3]!.starId])
    expect(state.events.filter((event) => event.text.startsWith('Election delayed'))).toHaveLength(3)
    expect(colonies[0]!.leader!.platform).toBe('caretaker')

    electCandidate(state, ballots[0]!.starId, ballots[0]!.candidates[0]!.id)
    electCandidate(state, ballots[1]!.starId, ballots[1]!.candidates[0]!.id)
    expect(state.pendingElection).toBeNull()
    state.turn += 1
    runElections(state, new Rng(4))
    expect([state.pendingElection!, ...state.electionQueue].map((item) => item.starId)).toEqual([colonies[2]!.starId, colonies[1]!.starId])
  })

  it('holds no vote on a colony in revolt until the revolt ends', () => {
    const state = voteOnce(game())
    const colony = home(state)
    colony.nextElectionTurn = state.turn
    colony.rebels = colony.pop
    runElections(state, new Rng(1))
    expect(state.pendingElection).toBeNull()
    colony.rebels = 0
    runElections(state, new Rng(1))
    expect(state.pendingElection?.starId).toBe(colony.starId)
  })
})

describe('ballots', () => {
  it('opens on the home planet on turn 1 and blocks Next Turn until the player votes', () => {
    const state = game()
    expect(turnBlocker(state)).toBe('pendingElection')
    expect(applyCommand(state, { type: 'endTurn' }).turn).toBe(1)
    const ignored = applyCommand(state, { type: 'electCandidate', starId: home(state).starId, candidateId: 'nobody' })
    expect(turnBlocker(ignored)).toBe('pendingElection')
    const voted = voteOnce(state)
    expect(home(voted).leader?.name).toBe(state.pendingElection!.candidates[0]!.name)
    expect(turnBlocker(voted)).toBeNull()
    expect(applyCommand(voted, { type: 'endTurn' }).turn).toBe(2)
  })

  it('offers three different platforms, and Colonizer only at home', () => {
    const state = voteOnce(game())
    const outpost = addColonies(state, 1)[0]!
    for (let seed = 0; seed < 60; seed += 1) {
      const atHome = createElection(state, home(state), new Rng(seed)).candidates.map((item) => item.platform)
      const away = createElection(state, outpost, new Rng(seed)).candidates.map((item) => item.platform)
      expect(new Set(atHome).size).toBe(3)
      expect(new Set(away).size).toBe(3)
      expect(atHome.some((id) => id === 'colonizer' || id === 'shipwright')).toBe(true)
      expect(away).not.toContain('colonizer')
      expect([...atHome, ...away]).not.toContain('caretaker')
    }
  })

  it('gives every ordinary candidate the colony owner race and matching portrait', () => {
    const state = voteOnce(game())
    const outpost = addColonies(state, 1)[0]!
    const owner = playerEmpire(state)
    for (let seed = 0; seed < 40; seed += 1) {
      for (const colony of [home(state), outpost]) {
        const election = createElection(state, colony, new Rng(seed))
        const field = [...election.candidates, election.incumbent].filter((item) => item !== null)
        for (const candidate of field) {
          expect(candidate.face).toBe(owner.raceId)
          expect(speciesPortrait(candidate.face)).toBe(speciesPortrait(owner.raceId))
        }
      }
    }
    const rival = state.colonies.find((colony) => colony.ownerId !== state.playerId)!
    const rivalRace = state.empires.find((empire) => empire.id === rival.ownerId)!.raceId
    for (const candidate of createElection(state, rival, new Rng(3)).candidates) {
      expect(candidate.face).toBe(rivalRace)
      expect(speciesPortrait(candidate.face)).toBe(speciesPortrait(rivalRace))
    }
  })

  it('rolls the same candidates from the same seed', () => {
    expect(game(77).pendingElection).toEqual(game(77).pendingElection)
    expect(game(77).pendingElection).not.toEqual(game(78).pendingElection)
  })

  it('still holds a due election when a battle interrupts the turn', () => {
    const state = voteOnce(game())
    const foe = state.empires[1]!
    home(state).bases = 10
    home(state).nextElectionTurn = state.turn + 1
    const star = state.stars.find((item) => item.id === home(state).starId)!
    const raid = state.fleets.find((fleet) => fleet.ownerId === foe.id)!
    raid.ships = { fighter: 1 }
    raid.fromStarId = raid.starId
    raid.destStarId = star.id
    raid.remaining = 1
    let next = applyCommand(state, { type: 'endTurn' })
    expect(next.pendingBattle).toBeTruthy()
    expect(next.pendingElection).toBeNull()
    next = applyCommand(next, { type: 'combatResolve' })
    next = applyCommand(next, { type: 'ackBattleReport' })
    expect(next.turn).toBe(state.turn + 1)
    expect(next.pendingElection?.starId).toBe(star.id)
  })
})

describe('candidate flavor', () => {
  it('fills every slot, stays short, and does not repeat inside a ballot', () => {
    const rng = new Rng(9)
    const names = new Set<string>()
    for (let ballot = 0; ballot < 300; ballot += 1) {
      const used = new Set<string>()
      const trio = [rollFlavor(rng, used), rollFlavor(rng, used), rollFlavor(rng, used)]
      expect(new Set(trio.map((item) => item.title)).size).toBe(3)
      for (const item of trio) {
        expect(`${item.name} ${item.title} ${item.bio}`).not.toMatch(/[{}]|undefined/)
        expect(item.bio.length).toBeLessThan(150)
        names.add(item.name)
      }
    }
    expect(names.size).toBeGreaterThan(700)
  })

  it('has no effect on play', () => {
    const state = voteOnce(game())
    const twin = structuredClone(state)
    Object.assign(home(twin).leader!, { name: 'X', title: 'Y', bio: 'Z' })
    const after = applyCommand(twin, { type: 'endTurn' })
    Object.assign(home(after).leader!, { name: home(state).leader!.name, title: home(state).leader!.title, bio: home(state).leader!.bio })
    expect(after).toEqual(applyCommand(state, { type: 'endTurn' }))
  })
})

describe('leaders run the sliders', () => {
  it('ignores slider commands on a led colony', () => {
    const state = voteOnce(game())
    const before = { ...home(state).sliders }
    const moved = applyCommand(state, { type: 'setSlider', starId: home(state).starId, slider: 'tech', value: 100 })
    expect(home(moved).sliders).toEqual(before)
    const locked = applyCommand(state, { type: 'toggleLock', starId: home(state).starId, slider: 'eco' })
    expect(home(locked).locks.eco).toBe(false)
  })

  it('always covers pollution cleanup, whatever the platform', () => {
    const state = voteOnce(game())
    const colony = home(state)
    colony.factories = 100
    for (const platform of PLATFORMS.filter((item) => item.rule !== 'fanaticSliders')) {
      colony.locks.eco = true
      colony.directRule = false
      colony.leader = { ...colony.leader!, platform: platform.id, traits: [] }
      applyPlatform(state, colony)
      const budget = productionBudget(state, colony)
      expect((colony.sliders.eco / 100) * budget).toBeGreaterThanOrEqual(ecoNeeded(colony, playerEmpire(state)) - 0.5)
      expect(sliderSum(colony)).toBe(100)
    }
  })

  it('moves Ind spending elsewhere once every colonist has factories', () => {
    const state = voteOnce(game())
    const colony = home(state)
    const plan = { platform: 'shipwright' as const, traits: [] }
    expect(colonyAllocation(colony, playerEmpire(state), plan).ind).toBe(PLATFORM_BY_ID.shipwright.preset.ind)
    colony.factories = colony.pop * 10
    colony.factoryControls = 2
    const full = colonyAllocation(colony, playerEmpire(state), plan)
    expect(full.ind).toBe(0)
    expect(full.ship).toBeGreaterThan(PLATFORM_BY_ID.shipwright.preset.ship)
    expect(Object.values(full).reduce((sum, n) => sum + n, 0)).toBe(100)
  })

  it('reports whether the outgoing leader kept the promise', () => {
    const state = voteOnce(game())
    const colony = home(state)
    colony.leader!.goal = { kind: 'ships', target: 2 }
    colony.leader!.shipsBuilt = 1
    expect(createElection(state, colony, new Rng(1)).outgoing?.kept).toBe(false)
    colony.leader!.shipsBuilt = 2
    expect(createElection(state, colony, new Rng(1)).outgoing?.kept).toBe(true)
  })
})

describe('computer empires and conquest', () => {
  it('elects AI home leaders at once and never queues them for the player', () => {
    const state = game(6, 3)
    const rivals = state.colonies.filter((colony) => colony.ownerId !== state.playerId)
    expect(rivals).toHaveLength(3)
    for (const colony of rivals) expect(colony.leader?.platform).not.toBe('caretaker')
    expect(state.electionQueue).toHaveLength(0)
  })

  it('votes for ships at war and for factories on a young world at peace', () => {
    const state = game()
    const ai = state.empires[1]!
    ai.objective = 'industrialist'
    const colony = state.colonies.find((item) => item.ownerId === ai.id)!
    const ballot = (['scholar', 'shipwright', 'industrialist'] as const).map(
      (platform) => ({ ...colony.leader!, id: platform, platform, traits: [] }) as Candidate,
    )
    const pick = () => aiPickCandidate(state, ai, colony, ballot, (item) => colonyAllocation(colony, ai, item)).platform
    colony.factories = 10
    expect(pick()).toBe('industrialist')
    colony.pop = 90
    colony.factories = 90
    for (const link of Object.values(state.links)) link.treaty = 'war'
    expect(pick()).toBe('shipwright')
  })

  it('replaces the leader when a colony is captured', () => {
    const state = voteOnce(game())
    const target = state.colonies.find((colony) => colony.ownerId !== state.playerId)!
    target.pop = 1
    const before = target.leader!.id
    expect(resolveInvasion(state, target.starId, state.playerId, 200).captured).toBe(true)
    expect(target.leader!.id).not.toBe(before)
    expect(target.leader!.platform).toBe('caretaker')
    expect(target.nextElectionTurn).toBeGreaterThan(state.turn)
  })
})

describe('save migration', () => {
  function asV3(state: GameState): string {
    const raw = JSON.parse(serializeGame(state)) as Record<string, unknown> & { colonies: Record<string, unknown>[]; empires: Record<string, unknown>[] }
    raw.version = 3
    delete raw.pendingElection
    delete raw.electionQueue
    for (const colony of raw.colonies) {
      for (const key of ['leader', 'nextElectionTurn']) delete colony[key]
      colony.locks = { ship: true, def: true, ind: true, eco: true, tech: true }
    }
    for (const empire of raw.empires) {
      delete empire.homeStarId
      empire.aiSliderCountdown = 4
    }
    return JSON.stringify(raw)
  }

  it('gives v3 colonies a caretaker, a staggered vote, and unlocked sliders', () => {
    const old = game(12, 2)
    old.turn = 60
    const loaded = deserializeGame(asV3(old))!
    expect(loaded.version).toBe(5)
    expect(loaded.pendingElection).toBeNull()
    for (const colony of loaded.colonies) {
      expect(colony.leader?.platform).toBe('caretaker')
      expect(colony.nextElectionTurn).toBeGreaterThan(60)
      expect(colony.locks.eco).toBe(false)
    }
    for (const empire of loaded.empires) expect(colonyAt(loaded, empire.homeStarId!)?.ownerId).toBe(empire.id)
    expect(deserializeGame(asV3(old))).toEqual(loaded)
    expect(applyCommand(loaded, { type: 'endTurn' }).turn).toBe(61)
  })

  it('keeps an open ballot through a save and load, and rejects unknown versions', () => {
    const state = game(13)
    expect(deserializeGame(serializeGame(state))!.pendingElection).toEqual(state.pendingElection)
    expect(deserializeGame(JSON.stringify({ ...state, version: 6 }))).toBeNull()
  })
})

describe('full campaign', () => {
  it('reaches turn 200 by voting alone, with no slider input', () => {
    let state = game(42, 3)
    let ballots = 0
    for (let guard = 0; guard < 220 && state.turn < 200 && !state.winnerId; guard += 1) {
      state = clearBlocks(state, (current) => {
        ballots += 1
        return current.turn % 3
      })
      state = applyCommand(state, { type: 'endTurn' })
      for (const colony of state.colonies) expect(sliderSum(colony)).toBe(100)
    }
    expect(state.turn >= 200 || Boolean(state.winnerId)).toBe(true)
    expect(ballots).toBeGreaterThan(10)
  })
})
