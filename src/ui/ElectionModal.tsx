import { PLATFORM_BY_ID, speciesPortrait, TRAIT_BY_ID, type TraitDef } from '../data'
import {
  colonyAt,
  goalText,
  plannedAllocation,
  SLIDER_IDS,
  starById,
  termLength,
  type Candidate,
  type Command,
  type GameState,
  type SliderId,
} from '../sim'
import { playSfx } from '../audio/sfx'
import { publicUrl } from './publicUrl'
import { SLIDER_LABEL } from './sliderLabel'

function traitEffect(trait: TraitDef): string {
  return (Object.entries(trait.shift) as [SliderId, number][])
    .map(([id, points]) => `${points > 0 ? '+' : '−'}${Math.abs(points)} ${SLIDER_LABEL[id]}`)
    .join(', ')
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

/** The ballot. Like the Galactic Council vote, it has no close button: Next Turn waits for an answer. */
export function ElectionModal({ state, dispatch }: { state: GameState; dispatch: (command: Command) => void }) {
  const election = state.pendingElection!
  const colony = colonyAt(state, election.starId)
  const star = starById(state, election.starId)
  const waiting = state.electionQueue.length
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
            {election.outgoing.name} {election.outgoing.kept ? 'kept' : 'broke'} a promise: {election.outgoing.goal}.
          </p>
        ) : null}
        <div className="candidate-grid">
          {election.candidates.map((candidate, index) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              index={index}
              onElect={() => {
                playSfx('click')
                dispatch({ type: 'electCandidate', starId: election.starId, candidateId: candidate.id })
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
