import { applyCommand, createGame, turnBlocker } from '../index'
import type { GameState, NewGameOptions } from '../types'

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

/** Answers everything that blocks Next Turn. Ballots go to the first candidate unless `vote` picks another. */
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
      next = applyCommand(next, { type: 'electCandidate', starId: election.starId, candidateId: election.candidates[vote(next)]!.id })
    } else break
  }
  return next
}
