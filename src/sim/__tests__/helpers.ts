import { applyCommand, createGame, playerEmpire, starById, turnBlocker } from '../index'
import type { Fleet, GameState, NewGameOptions, Star } from '../types'

/** Takes one empire's colonies out of the election system, so a test can set sliders by hand. */
export function withoutLeaders(state: GameState, ownerId = state.playerId): GameState {
  for (const colony of state.colonies) {
    if (colony.ownerId !== ownerId) continue
    colony.leader = null
    colony.nextElectionTurn = null
  }
  if (ownerId === state.playerId) {
    state.pendingElection = null
    state.electionQueue = []
  }
  return state
}

/** A new campaign whose player colonies hold no elections. Computer empires still have leaders. */
export function createLeaderlessGame(options: NewGameOptions): GameState {
  return withoutLeaders(createGame(options))
}

/** Answers everything that blocks Next Turn. Ballots go to the first candidate unless `vote` picks another; 3 is the sitting leader. */
export function clearBlocks(current: GameState, vote: (state: GameState) => number = () => 0): GameState {
  let next = current
  for (let guard = 0; guard < 60; guard += 1) {
    // A finished battle stays pending behind its report, so the report has to be closed first.
    const blocker = next.pendingBattleReport ? 'pendingBattleReport' : turnBlocker(next)
    if (blocker === 'pendingTech') next = applyCommand(next, { type: 'ackTech' })
    else if (blocker === 'pendingSalvage') next = applyCommand(next, { type: 'ackSalvage' })
    else if (blocker === 'pendingBattle') next = applyCommand(next, { type: 'combatResolve' })
    else if (blocker === 'pendingBattleReport') next = applyCommand(next, { type: 'ackBattleReport' })
    else if (blocker === 'pendingBombard') next = applyCommand(next, { type: 'bombard', accept: false })
    else if (blocker === 'pendingInvasion') next = applyCommand(next, { type: 'ackInvasion' })
    else if (blocker === 'pendingColonize') next = applyCommand(next, { type: 'colonize', accept: true })
    else if (blocker === 'pendingSteal' || blocker === 'pendingSabotage') next = applyCommand(next, { type: 'skipCovert' })
    else if (blocker === 'pendingSpy') next = applyCommand(next, { type: 'ackSpy' })
    else if (blocker === 'pendingAudience') next = applyCommand(next, { type: 'answerAudience', accept: false })
    else if (blocker === 'pendingGnn') next = applyCommand(next, { type: 'ackGnn' })
    else if (blocker === 'pendingCouncil') next = applyCommand(next, { type: 'voteCouncil', candidateId: null })
    else if (blocker === 'pendingCouncilVerdict') next = applyCommand(next, { type: 'councilVerdict', accept: false })
    else if (blocker === 'pendingElection') {
      const election = next.pendingElection!
      const field = [...election.candidates, election.incumbent]
      next = applyCommand(next, { type: 'electCandidate', starId: election.starId, candidateId: field[vote(next)]!.id })
    } else break
  }
  return next
}

/** Home at the origin with every other star out of reach until a test places it. */
export function warGame(): { state: GameState; home: Star; others: Star[] } {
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

export function addFleet(state: GameState, star: Star, ships: Record<string, number>, id = 'fleet-test', ownerId = state.playerId): Fleet {
  const fleet: Fleet = { id, ownerId, starId: star.id, destStarId: null, fromStarId: null, x: star.x, y: star.y, ships, remaining: 0, speed: 1, arrived: true }
  state.fleets.push(fleet)
  return fleet
}

export function place(state: GameState, star: Star, x: number, scouted = true): Star {
  Object.assign(star, { x, y: 0 })
  star.planet = { environment: 'arid', maxPop: 60, baseMaxPop: 60, special: 'none', fertile: false } as Star['planet']
  if (scouted) playerEmpire(state).explored.push(star.id)
  return star
}

export function addDesign(state: GameState, id: string, changes: object): void {
  const designs = playerEmpire(state).designs
  designs.push({ ...structuredClone(designs.find((design) => design.id === 'colony')!), id, name: id, ...changes })
}
