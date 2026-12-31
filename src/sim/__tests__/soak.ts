import { applyCommand, colonyRebelling, createGame, goalProgress, playerEmpire } from '../index'
import type { GameState } from '../types'
import { clearBlocks } from './helpers'

export type SoakReport = {
  games: number
  aiEmpires: number
  /** AI empires that still hold a colony at the end. */
  aiAlive: number
  aiColonies: number
  aiPop: number
  /** Share of AI colony-turns spent in revolt. */
  aiRevoltShare: number
  aiRevolts: number
  /** Kept and broken promises, by empire type and goal. */
  promises: Record<string, [kept: number, broken: number]>
}

/** Plays whole campaigns with a player who only votes, and measures how the computer empires hold up. */
export function runSoak(seeds: number[], watch: (state: GameState) => void = () => undefined, turns = 200): SoakReport {
  const report: SoakReport = { games: 0, aiEmpires: 0, aiAlive: 0, aiColonies: 0, aiPop: 0, aiRevoltShare: 0, aiRevolts: 0, promises: {} }
  let aiTurns = 0
  let revoltTurns = 0
  const count = (key: string, kept: boolean) => { (report.promises[key] ??= [0, 0])[kept ? 0 : 1] += 1 }
  for (const seed of seeds) {
    let state = createGame({ seed, galaxySize: 'medium', difficulty: 'average', opponents: 4, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' })
    for (let guard = 0; guard < turns + 20 && state.turn < turns && !state.winnerId; guard += 1) {
      state = clearBlocks(state, (current) => current.turn % 3)
      const before = new Map(state.colonies.map((colony) => [colony.starId, colony]))
      state = applyCommand(state, { type: 'endTurn' })
      watch(state)
      for (const colony of state.colonies) {
        const old = before.get(colony.starId)
        const mine = colony.ownerId === state.playerId
        if (!mine) {
          aiTurns += 1
          if (colonyRebelling(colony)) {
            revoltTurns += 1
            if (old && !colonyRebelling(old)) report.aiRevolts += 1
          }
        }
        const ballot = [state.pendingElection, ...state.electionQueue].find((item) => item?.starId === colony.starId)
        const goal = old?.leader?.goal
        if (ballot?.outgoing && goal) {
          count('player all', ballot.outgoing.kept)
          count(`player ${goal.kind}`, ballot.outgoing.kept)
        } else if (!mine && goal && old!.ownerId === colony.ownerId && old!.leader!.id !== colony.leader?.id) {
          const kept = goalProgress(old!, goal) >= goal.target
          count('ai all', kept)
          count(`ai ${goal.kind}`, kept)
        }
      }
    }
    const rivals = state.empires.filter((empire) => empire.id !== playerEmpire(state).id)
    const owned = state.colonies.filter((colony) => colony.ownerId !== state.playerId)
    report.games += 1
    report.aiEmpires += rivals.length
    report.aiAlive += rivals.filter((empire) => owned.some((colony) => colony.ownerId === empire.id)).length
    report.aiColonies += owned.length
    report.aiPop += owned.reduce((sum, colony) => sum + colony.pop, 0)
  }
  report.aiRevoltShare = Math.round((revoltTurns / Math.max(1, aiTurns)) * 1000) / 1000
  return report
}
