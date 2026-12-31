import { applyCommand, colonyAt, colonyRebelling, createGame, defenseShare, isOutlier, planetPower, playerEmpire, reelectionOutlook } from '../index'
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
  /** Warnings that ran out: the planet revolted, or its leader was only ousted because it was the last loyal one. */
  leaderRevolts: { ai: number; player: number; ousted: number }
  /** The strongest leader seen, and the longest run in office by an outlier. */
  topPower: number
  topTerms: number
  /** Every time a safety cap held a planet back. Empty means no cap was reached. */
  caps: string[]
  /** Average trust at the end, lowest first among computer empires, and planets crippled along the way. */
  trust: { ai: number; aiLowest: number; player: number }
  crippled: number
  promises: { aiKept: number; aiBroken: number; playerKept: number; playerBroken: number }
  platformKeep: Record<string, { kept: number; broken: number; rate: number }>
}

/** On even seeds the player always re-elects an outlier; on odd seeds only while no revolt can start. */
function vote(state: GameState): number {
  const { incumbent, starId } = state.pendingElection!
  if (!incumbent || !isOutlier(incumbent)) return state.turn % 3
  return state.seed % 2 === 0 || reelectionOutlook(colonyAt(state, starId)!, playerEmpire(state).trust).risk <= 0 ? 3 : state.turn % 3
}

/** Plays whole campaigns with a player who only votes, and measures how the computer empires hold up. */
export function runSoak(seeds: number[], watch: (state: GameState) => void = () => undefined, turns = 200): SoakReport {
  const report: SoakReport = { games: 0, aiEmpires: 0, aiAlive: 0, aiColonies: 0, aiPop: 0, aiRevoltShare: 0, aiRevolts: 0, leaderRevolts: { ai: 0, player: 0, ousted: 0 }, topPower: 1, topTerms: 0, caps: [], trust: { ai: 0, aiLowest: 100, player: 0 }, crippled: 0, promises: { aiKept: 0, aiBroken: 0, playerKept: 0, playerBroken: 0 }, platformKeep: {} }
  let aiTurns = 0
  let revoltTurns = 0
  for (const seed of seeds) {
    let state = createGame({ seed, galaxySize: 'medium', difficulty: 'average', opponents: 4, raceId: 'terran', color: '#3aa0ff', leaderName: 'Chancellor', homeworldName: 'Terra' })
    for (let guard = 0; guard < turns + 20 && state.turn < turns && !state.winnerId; guard += 1) {
      state = clearBlocks(state, vote)
      const before = new Map(state.colonies.map((colony) => [colony.starId, colony]))
      state = applyCommand(state, { type: 'endTurn' })
      watch(state)
      for (const colony of state.colonies) {
        const old = before.get(colony.starId)
        const mine = colony.ownerId === state.playerId
        const power = planetPower(colony)
        report.topPower = Math.max(report.topPower, Math.round(power.value * 100) / 100)
        if (colony.leader && isOutlier(colony.leader)) report.topTerms = Math.max(report.topTerms, colony.leader.terms)
        if (power.raw > power.value) report.caps.push(`output cap: seed ${seed} turn ${state.turn} ${colony.name}`)
        if (defenseShare(colony) < 1) report.caps.push(`defense cap: seed ${seed} turn ${state.turn} ${colony.name}`)
        if (old?.rebellionIn === 1 && colony.rebellionIn === null) report.leaderRevolts[!colonyRebelling(colony) ? 'ousted' : mine ? 'player' : 'ai'] += 1
        if (!mine) {
          aiTurns += 1
          if (colonyRebelling(colony)) {
            revoltTurns += 1
            if (old && !colonyRebelling(old)) report.aiRevolts += 1
          }
        }
      }
    }
    const rivals = state.empires.filter((empire) => empire.id !== playerEmpire(state).id)
    const owned = state.colonies.filter((colony) => colony.ownerId !== state.playerId)
    report.games += 1
    report.aiEmpires += rivals.length
    report.aiAlive += rivals.filter((empire) => owned.some((colony) => colony.ownerId === empire.id)).length
    report.aiColonies += owned.length
    for (const empire of state.empires) {
      report.promises[empire.isPlayer ? 'playerKept' : 'aiKept'] += empire.promises.kept
      report.promises[empire.isPlayer ? 'playerBroken' : 'aiBroken'] += empire.promises.broken
      for (const [platform, row] of Object.entries(empire.promiseByPlatform ?? {})) {
        const slot = (report.platformKeep[platform] ??= { kept: 0, broken: 0, rate: 0 })
        slot.kept += row.kept
        slot.broken += row.broken
      }
      if (empire.isPlayer) report.trust.player += empire.trust / seeds.length
      else {
        report.trust.ai += empire.trust / seeds.length / rivals.length
        report.trust.aiLowest = Math.min(report.trust.aiLowest, empire.trust)
      }
    }
    report.crippled += state.stars.filter((star) => star.planet?.scar).length
    report.aiPop += owned.reduce((sum, colony) => sum + colony.pop, 0)
  }
  report.trust.ai = Math.round(report.trust.ai)
  report.trust.player = Math.round(report.trust.player)
  report.aiRevoltShare = Math.round((revoltTurns / Math.max(1, aiTurns)) * 1000) / 1000
  for (const slot of Object.values(report.platformKeep)) {
    const total = slot.kept + slot.broken
    slot.rate = total === 0 ? 0 : Math.round((slot.kept / total) * 1000) / 1000
  }
  return report
}
