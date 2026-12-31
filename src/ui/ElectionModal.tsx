import { CRIPPLE, PLATFORM_BY_ID, speciesPortrait, TRAIT_BY_ID, type TraitDef } from '../data'
import {
  colonyAt,
  goalText,
  leaderPower,
  legacyFor,
  plannedAllocation,
  playerEmpire,
  reelectionOutlook,
  SLIDER_IDS,
  starById,
  termLength,
  type Candidate,
  type Colony,
  type Command,
  type GameState,
  type SliderId,
} from '../sim'
import { playSfx } from '../audio/sfx'
import { timesText, turnsText, verdictText } from './electionText'
import { publicUrl } from './publicUrl'
import { SLIDER_LABEL } from './sliderLabel'

function traitEffect(trait: TraitDef): string {
  return (Object.entries(trait.shift) as [SliderId, number][])
    .map(([id, points]) => `${points > 0 ? '+' : '−'}${Math.abs(points)} ${SLIDER_LABEL[id]}`)
    .join(', ')
}

function DoubleEdged() {
  return (
    <p className="double-edged" data-testid="double-edged">
      <svg viewBox="0 0 12 24" aria-hidden="true"><path d="M6 0 8 4v11h3v2H7v5H5v-5H1v-2h3V4z" fill="currentColor" /></svg>
      <span><b>Double-edged sword.</b> A broken promise can cut {Math.round(CRIPPLE.maxPopLoss * 100)}% of max population for good.</span>
    </p>
  )
}

function CandidateCard({ candidate, index, onElect }: { candidate: Candidate; index: number; onElect: () => void }) {
  const platform = PLATFORM_BY_ID[candidate.platform]
  const plan = plannedAllocation(candidate)
  return (
    <article className="candidate-card" data-testid={`candidate-${index}`} style={{ ['--platform' as string]: platform.color }}>
      <div className="candidate-thumb">
        <img src={publicUrl(speciesPortrait(candidate.face))} alt="" />
        <span className="candidate-platform">{platform.name}</span>
      </div>
      {candidate.doubleEdged ? <DoubleEdged /> : null}
      <div className="candidate-id">
        <b>{candidate.name}</b>
        <span>{candidate.title}</span>
      </div>
      <p className="candidate-bio">{candidate.bio}</p>
      <div className="candidate-plan" aria-label="Planned spending">
        {SLIDER_IDS.map((id) => (
          <span key={id}>
            <i><u style={{ height: `${plan[id]}%` }} /></i>
            <b>{plan[id]}</b>
            {SLIDER_LABEL[id]}
          </span>
        ))}
      </div>
      <p className="candidate-pitch">{platform.focus} <span className="muted">{platform.tradeoff}</span></p>
      {candidate.goal ? <p className="candidate-goal">Promise: {goalText(candidate.goal)}</p> : null}
      {candidate.traits.map((id) => (
        <p key={id} className="candidate-trait"><b>{TRAIT_BY_ID[id].name}</b> {traitEffect(TRAIT_BY_ID[id])}</p>
      ))}
      <button className="btn primary" data-testid={`elect-${index}`} onClick={onElect}>Elect</button>
    </article>
  )
}

/** The sitting leader's offer: what one more term would bring, and what he leaves behind if he goes. */
function ReelectStrip({ colony, trust, incumbent, onElect }: { colony: Colony; trust: number; incumbent: Candidate; onElect: () => void }) {
  const leader = colony.leader
  if (!leader) return null
  const outlook = reelectionOutlook(colony, trust)
  const legacy = Math.round(legacyFor(leader.terms) * 100)
  const risk = Math.round(outlook.risk * 100)
  return (
    <section className="reelect-strip" data-testid="reelect-strip" style={{ ['--platform' as string]: PLATFORM_BY_ID[incumbent.platform].color }}>
      <img src={publicUrl(speciesPortrait(incumbent.face))} alt="" />
      <div className="reelect-id">
        <b>{incumbent.name}</b>
        <span>{PLATFORM_BY_ID[incumbent.platform].name}, {leader.terms === 1 ? '1 term' : `${leader.terms} terms`} served</span>
      </div>
      <div className="reelect-facts">
        <span>Power <b className="good">{timesText(leaderPower(leader))} → {timesText(leaderPower({ quality: leader.quality, terms: leader.terms + 1 }))}</b></span>
        <span>Unrest <b className={outlook.risk > 0 ? 'bad' : undefined}>{Math.round(colony.unrest)} → {Math.round(outlook.unrest)}</b></span>
        {colony.rebellionIn !== null
          ? <span className="bad">Revolt in {turnsText(colony.rebellionIn)} if he stays</span>
          : <span>Revolt risk <b className={risk > 0 ? 'bad' : undefined}>{risk}%</b></span>}
        {incumbent.goal ? <span>Promise: {goalText(incumbent.goal)}</span> : null}
        {incumbent.doubleEdged ? <span className="bad">Double-edged sword</span> : null}
        <span>{legacy > 0 ? `Retiring leaves +${legacy}% output` : 'No legacy until he serves 2 terms'}</span>
      </div>
      <button className="btn primary" data-testid="reelect" onClick={onElect}>Re-elect</button>
    </section>
  )
}

/** The ballot. Like the Galactic Council vote, it has no close button: Next Turn waits for an answer. */
export function ElectionModal({ state, dispatch }: { state: GameState; dispatch: (command: Command) => void }) {
  const election = state.pendingElection!
  const colony = colonyAt(state, election.starId)
  const star = starById(state, election.starId)
  const waiting = state.electionQueue.length
  const elect = (candidate: Candidate) => {
    playSfx('click')
    dispatch({ type: 'electCandidate', starId: election.starId, candidateId: candidate.id })
  }
  return (
    <div className="modal-back" data-testid="election-modal">
      <div className="modal election-modal" role="dialog" aria-label={`Election on ${colony?.name ?? 'colony'}`}>
        <header>
          <h2>{election.home ? 'Home election' : 'Election'}: {colony?.name}</h2>
          {colony ? (
            <span className="election-facts">
              Pop {colony.pop}/{star?.planet?.maxPop ?? colony.pop} · Factories {colony.factories} · Bases {colony.bases} · Term ends turn {state.turn + termLength(colony.pop)}
              {waiting > 0 ? ` · ${waiting} more to vote` : ''}
            </span>
          ) : null}
        </header>
        {election.outgoing ? (
          <p className={`election-outgoing ${election.outgoing.kept ? 'kept' : 'broken'}`}>
            {election.outgoing.name} {election.outgoing.kept ? 'kept' : 'broke'} a promise: {election.outgoing.goal}.{verdictText(election.outgoing)}
          </p>
        ) : null}
        {colony && election.incumbent ? <ReelectStrip colony={colony} trust={playerEmpire(state).trust} incumbent={election.incumbent} onElect={() => elect(election.incumbent!)} /> : null}
        <div className="candidate-grid">
          {election.candidates.map((candidate, index) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              index={index}
              onElect={() => elect(candidate)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
