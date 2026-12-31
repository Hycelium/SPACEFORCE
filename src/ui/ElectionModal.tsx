import { BACKING_SUPPORT, CAPITAL_COST, CRIPPLE, PLATFORM_BY_ID, speciesPortrait, TRAIT_BY_ID, type TraitDef } from '../data'
import {
  capitalBlock,
  colonyAt,
  goalText,
  isNumberGoal,
  promiseNeed,
  leaderPower,
  legacyFor,
  loyaltyBand,
  nextTerms,
  plannedAllocation,
  playerEmpire,
  reelectionOutlook,
  SLIDER_IDS,
  starById,
  termLength,
  termsServed,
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
      <span><b>Double-edged sword.</b> A kept promise earns double capital. A broken one can cut max population {Math.round(CRIPPLE.maxPopLoss * 100)}% for good.</span>
    </p>
  )
}

/** Raises a candidate's support, which makes his promise easier to keep. */
function BackButton({ candidate, block, testId, onBack }: { candidate: Candidate; block: string | null; testId: string; onBack: () => void }) {
  const done = candidate.backed > 0
  return (
    <button className="btn" data-testid={testId} disabled={done || block !== null} title={block ?? `Support +${BACKING_SUPPORT}: an easier promise`} onClick={onBack}>
      {done ? 'Backed' : `Back (${CAPITAL_COST.back})`}
    </button>
  )
}

function CandidateCard({ candidate, index, block, onBack, onElect }: { candidate: Candidate; index: number; block: string | null; onBack: () => void; onElect: () => void }) {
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
      <p className="candidate-loyalty muted" data-testid={`loyalty-${index}`}>Loyalty {loyaltyBand(candidate.loyalty)}</p>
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
      {platform.eligibility.trigger ? <p className="candidate-goal muted" data-testid={`trigger-${index}`}>Called by the moment</p> : null}
      {candidate.goal ? <p className="candidate-goal">Promise: {goalText(candidate.goal)}{isNumberGoal(candidate.goal) ? <span className="muted"> · kept at {Math.ceil(promiseNeed(candidate.goal) - 1e-9)}</span> : null} <span className="muted">Support {candidate.support}</span></p> : null}
      {candidate.traits.map((id) => (
        <p key={id} className="candidate-trait"><b>{TRAIT_BY_ID[id].name}</b> {traitEffect(TRAIT_BY_ID[id])}</p>
      ))}
      <div className="candidate-actions">
        <BackButton candidate={candidate} block={block} testId={`back-${index}`} onBack={onBack} />
        <button className="btn primary" data-testid={`elect-${index}`} onClick={onElect}>Elect</button>
      </div>
    </article>
  )
}

/** The sitting leader's offer: what one more term would bring, and what he leaves behind if he goes. */
function ReelectStrip({ colony, trust, incumbent, block, onBack, onElect }: { colony: Colony; trust: number; incumbent: Candidate; block: string | null; onBack: () => void; onElect: () => void }) {
  const leader = colony.leader
  if (!leader) return null
  const served = termsServed(colony)
  const outlook = reelectionOutlook(colony, trust)
  const legacy = Math.round(legacyFor(served) * 100)
  const risk = Math.round(outlook.risk * 100)
  return (
    <section className="reelect-strip" data-testid="reelect-strip" style={{ ['--platform' as string]: PLATFORM_BY_ID[incumbent.platform].color }}>
      <img src={publicUrl(speciesPortrait(incumbent.face))} alt="" />
      <div className="reelect-id">
        <b>{incumbent.name}</b>
        <span>{PLATFORM_BY_ID[incumbent.platform].name}, {served === 1 ? '1 term' : `${served} terms`} served</span>
        <span className="muted" data-testid="reelect-loyalty">Loyalty {loyaltyBand(incumbent.loyalty)}</span>
      </div>
      <div className="reelect-facts">
        <span>Power <b className="good">{timesText(leaderPower(leader))} → {timesText(leaderPower({ quality: leader.quality, terms: nextTerms(colony) }))}</b></span>
        <span>Unrest <b className={outlook.risk > 0 ? 'bad' : undefined}>{Math.round(colony.unrest)} → {Math.round(outlook.unrest)}</b></span>
        {colony.rebellionIn !== null
          ? <span className="bad">Revolt in {turnsText(colony.rebellionIn)} if he stays</span>
          : <span>Revolt risk <b className={risk > 0 ? 'bad' : undefined}>{risk}%</b></span>}
        {incumbent.goal ? <span>Promise: {goalText(incumbent.goal)}{isNumberGoal(incumbent.goal) ? <span className="muted"> · kept at {Math.ceil(promiseNeed(incumbent.goal) - 1e-9)}</span> : null} <span className="muted">Support {incumbent.support}</span></span> : null}
        {incumbent.doubleEdged ? <span className="bad">Double-edged sword</span> : null}
        <span>{legacy > 0 ? `Retiring leaves +${legacy}% output` : 'No legacy until he serves 2 terms'}</span>
      </div>
      <div className="candidate-actions">
        <BackButton candidate={incumbent} block={block} testId="back-incumbent" onBack={onBack} />
        <button className="btn primary" data-testid="reelect" onClick={onElect}>Re-elect</button>
      </div>
    </section>
  )
}

/** The ballot. Like the Galactic Council vote, it has no close button: Next Turn waits for an answer. */
export function ElectionModal({ state, dispatch }: { state: GameState; dispatch: (command: Command) => void }) {
  const election = state.pendingElection!
  const colony = colonyAt(state, election.starId)
  const star = starById(state, election.starId)
  const waiting = state.electionQueue.length
  const player = playerEmpire(state)
  const backBlock = colony ? capitalBlock(state, colony, 'back') : null
  const rerollBlock = colony ? capitalBlock(state, colony, 'reroll') : null
  const back = (candidate: Candidate) => {
    playSfx('click')
    dispatch({ type: 'backCandidate', starId: election.starId, candidateId: candidate.id })
  }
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
          <div className="ballot-capital">
            <span>Capital <b data-testid="ballot-capital">{player.capital}</b></span>
            <button
              className="btn"
              data-testid="reroll"
              disabled={rerollBlock !== null}
              title={rerollBlock ?? 'Three new candidates'}
              onClick={() => {
                playSfx('click')
                dispatch({ type: 'rerollCandidates', starId: election.starId })
              }}
            >
              New candidates ({CAPITAL_COST.reroll})
            </button>
          </div>
        </header>
        {election.outgoing ? (
          <p className={`election-outgoing ${election.outgoing.kept ? 'kept' : 'broken'}`}>
            {election.outgoing.name} {election.outgoing.kept ? 'kept' : 'broke'} a promise: {election.outgoing.goal}.{verdictText(election.outgoing)}
          </p>
        ) : null}
        {colony && election.incumbent ? <ReelectStrip colony={colony} trust={player.trust} incumbent={election.incumbent} block={backBlock} onBack={() => back(election.incumbent!)} onElect={() => elect(election.incumbent!)} /> : null}
        <div className="candidate-grid">
          {election.candidates.map((candidate, index) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              index={index}
              block={backBlock}
              onBack={() => back(candidate)}
              onElect={() => elect(candidate)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
