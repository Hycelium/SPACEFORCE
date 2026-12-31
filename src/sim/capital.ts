import { AI_CAPITAL, BACKING_SUPPORT, CALM_UNREST, CAPITAL, CAPITAL_COST, REVOLT_RISK, UNREST_KEPT_BY_NEW_LEADER } from '../data'
import { makeCaretaker, installLeader, rollCandidates } from './elections'
import { nextTerms } from './leaderPower'
import { makeGoal } from './promises'
import { colonyAt, colonyRebelling, empireById } from './query'
import { Rng } from './rng'
import type { Candidate, Colony, Election, Empire, GameState } from './types'

export type CapitalAction = keyof typeof CAPITAL_COST

/** Points for a kept promise: one per 5 turns of the term, doubled for double-edged leaders. */
export function earnCapital(empire: Empire, termTurns: number, doubleEdged: boolean): number {
  const points = Math.floor(termTurns / CAPITAL.turnsPerPoint) * (doubleEdged ? CAPITAL.doubleEdged : 1)
  const before = empire.capital
  empire.capital = Math.min(CAPITAL.max, before + points)
  return empire.capital - before
}

/** Why an action on a planet or its open ballot is not available right now. Null means it can be done. */
export function capitalBlock(state: GameState, colony: Colony, action: CapitalAction): string | null {
  const empire = empireById(state, colony.ownerId)
  const { leader } = colony
  if (!empire || !leader) return 'No leader here'
  const voting = [state.pendingElection, ...state.electionQueue].some((item) => item?.starId === colony.starId)
  if (action === 'back' || action === 'reroll') {
    if (state.pendingElection?.starId !== colony.starId && empire.isPlayer) return 'No open ballot'
  } else if (colonyRebelling(colony)) return 'The planet is in revolt'
  if (action === 'calm' && colony.unrest <= 0) return 'The planet is calm'
  if (action === 'snap' || action === 'overrule') {
    if (voting) return 'The vote is already open'
    if (action === 'overrule' && leader.platform === 'caretaker') return 'A caretaker is in charge'
    if (action === 'snap' && (colony.nextElectionTurn === null || colony.nextElectionTurn <= state.turn + 1)) return 'A vote is already due'
    if (action === 'snap' && colony.rebellionIn === 1) return 'Too late: the revolt comes first'
  }
  if (empire.capital < CAPITAL_COST[action]) return `Needs ${CAPITAL_COST[action]} Political Capital`
  return null
}

function pay(state: GameState, colony: Colony, action: CapitalAction): boolean {
  if (capitalBlock(state, colony, action)) return false
  empireById(state, colony.ownerId)!.capital -= CAPITAL_COST[action]
  return true
}

function report(state: GameState, colony: Colony, action: CapitalAction, text: string): void {
  if (colony.ownerId !== state.playerId) return
  state.events.push({ id: `${action}-${state.turn}-${colony.starId}-${state.events.length}`, turn: state.turn, text, starId: colony.starId })
}

/** More support means an easier promise, so the candidate's target is worked out again. Once per candidate per ballot. */
export function backCandidate(state: GameState, colony: Colony, election: Election, candidate: Candidate): boolean {
  if (candidate.backed > 0 || !pay(state, colony, 'back')) return false
  candidate.backed = Math.min(BACKING_SUPPORT, 100 - candidate.support)
  candidate.support += candidate.backed
  const track = candidate === election.incumbent ? { quality: candidate.quality, terms: nextTerms(colony) } : undefined
  candidate.goal = makeGoal(state, colony, candidate, candidate.support, track)
  return true
}

/** Three new candidates. The sitting leader's offer stays. */
export function rerollBallot(state: GameState, colony: Colony, election: Election, rng: Rng): boolean {
  if (!pay(state, colony, 'reroll')) return false
  election.rerolls += 1
  election.candidates = rollCandidates(state, colony, rng, election.rerolls)
  return true
}

/** Calming a planet back to the safe zone also calls off a brewing revolt. */
export function calmUnrest(state: GameState, colony: Colony): boolean {
  if (!pay(state, colony, 'calm')) return false
  colony.unrest = Math.max(0, colony.unrest - CALM_UNREST)
  const saved = colony.rebellionIn !== null && colony.unrest <= REVOLT_RISK.from
  if (saved) colony.rebellionIn = null
  report(state, colony, 'calm', `Unrest on ${colony.name} falls to ${Math.round(colony.unrest)}.${saved ? ' The revolt is called off.' : ''}`)
  return true
}

/** The vote is held at the end of this turn and counts toward the cap on elections per turn. */
export function callSnapElection(state: GameState, colony: Colony): boolean {
  if (!pay(state, colony, 'snap')) return false
  colony.nextElectionTurn = state.turn + 1
  colony.snapVote = true
  report(state, colony, 'snap', `Snap election called on ${colony.name}. The vote is next turn.`)
  return true
}

/** The leader goes at once, with no verdict on his promise and no legacy. A caretaker serves until the scheduled vote. */
export function overruleLeader(state: GameState, colony: Colony, rng: Rng): boolean {
  if (!pay(state, colony, 'overrule')) return false
  const { name } = colony.leader!
  const scheduled = colony.nextElectionTurn
  installLeader(state, colony, makeCaretaker(state, colony, rng))
  colony.nextElectionTurn = scheduled
  colony.unrest *= UNREST_KEPT_BY_NEW_LEADER
  colony.rebellionIn = null
  report(state, colony, 'overrule', `${name} is removed from office on ${colony.name}. A caretaker serves until the next vote.`)
  return true
}

/** Computer empires save capital for revolts: calm the planet if they can afford to, otherwise remove the leader. */
export function spendAiCapital(state: GameState, rng: Rng): void {
  for (const colony of state.colonies) {
    const empire = empireById(state, colony.ownerId)
    if (!empire || empire.isPlayer || colony.rebellionIn === null) continue
    const visits = Math.ceil((colony.unrest - REVOLT_RISK.from) / CALM_UNREST)
    if (visits * CAPITAL_COST.calm <= empire.capital) {
      while (colony.rebellionIn !== null && calmUnrest(state, colony));
    } else overruleLeader(state, colony, rng)
  }
}

/** With points to spare beyond that reserve, they back a winner whose promise looks hard to keep. */
export function aiBackWinner(state: GameState, empire: Empire, colony: Colony, election: Election, winner: Candidate): void {
  if (winner.support < AI_CAPITAL.backBelowSupport && empire.capital >= AI_CAPITAL.reserve + CAPITAL_COST.back) backCandidate(state, colony, election, winner)
}

/** Runs one of the player's capital commands. Returns without a change when it is not allowed. */
export function spendPlayerCapital(state: GameState, action: CapitalAction, starId: string, candidateId?: string): void {
  const colony = colonyAt(state, starId)
  if (!colony || colony.ownerId !== state.playerId) return
  const election = state.pendingElection
  const rng = new Rng(state.rngState)
  if (action === 'calm') calmUnrest(state, colony)
  else if (action === 'snap') callSnapElection(state, colony)
  else if (action === 'overrule') overruleLeader(state, colony, rng)
  else if (election?.starId === starId) {
    const candidate = [...election.candidates, election.incumbent].find((item) => item?.id === candidateId)
    if (action === 'reroll') rerollBallot(state, colony, election, rng)
    else if (candidate) backCandidate(state, colony, election, candidate)
  }
  state.rngState = rng.state
}
