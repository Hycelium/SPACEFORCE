import { PLATFORM_BY_ID, speciesPortrait, TRAIT_BY_ID } from '../data'
import { goalProgress, goalText, isOutlier, loyaltyBand, promiseOnTrack, SLIDER_IDS, type Colony, type Command, type GameState } from '../sim'
import { previewColonyReadout } from './colonyPreview'
import { CapitalActions } from './CapitalActions'
import { ColonySliders } from './ColonySliders'
import { LeaderMeters } from './LeaderMeters'
import { publicUrl } from './publicUrl'
import { SLIDER_LABEL } from './sliderLabel'

function voteText(state: GameState, colony: Colony): string {
  if (colony.nextElectionTurn === null) return 'No elections'
  if ([state.pendingElection, ...state.electionQueue].some((item) => item?.starId === colony.starId)) return 'Voting now'
  if (colony.nextElectionTurn <= state.turn) return 'Vote delayed'
  if (colony.snapVote) return 'Snap vote next turn'
  return `Term ends turn ${colony.nextElectionTurn}`
}

function directRuleText(colony: Colony): string {
  return colony.nextElectionTurn === null ? 'Direct rule' : `Direct rule until turn ${colony.nextElectionTurn}`
}

/** Who runs this colony, what they promised, and where the money goes. Direct rule restores the slider UI. */
export function LeaderCard({ state, colony, budget, dispatch, lockPrefix = 'colony' }: { state: GameState; colony: Colony; budget: number; dispatch: (command: Command) => void; lockPrefix?: string }) {
  const leader = colony.leader
  const platform = leader ? PLATFORM_BY_ID[leader.platform] : null
  const notes = [
    leader?.doubleEdged ? 'Double-edged sword' : '',
    leader && isOutlier(leader) ? 'Outlier: grows each term' : '',
    colony.legacy > 0 ? `Legacy +${Math.round(colony.legacy * 100)}%` : '',
    ...(leader?.traits.map((id) => TRAIT_BY_ID[id].name) ?? []),
  ].filter(Boolean)
  return (
    <div className="leader-card" data-testid="leader-card">
      {colony.directRule && !leader ? (
        <>
          <p className="leader-goal" data-testid="direct-rule">{directRuleText(colony)}</p>
          <div className={`leader-meter unrest${colony.unrest > 60 ? ' hot' : ''}`}>
            <span>Unrest <b data-testid="leader-unrest">{Math.round(colony.unrest)}</b></span>
          </div>
          {colony.ownerId === state.playerId ? <ColonySliders state={state} colony={colony} budget={budget} dispatch={dispatch} lockPrefix={lockPrefix} /> : null}
        </>
      ) : leader && platform ? (
        <>
          <div className="leader-card-head">
            <img src={publicUrl(speciesPortrait(leader.face))} alt="" style={{ borderColor: platform.color }} />
            <div>
              <b>{leader.name}</b>
              <span className="muted">{leader.title}</span>
              <span>
                <i className="platform-chip" style={{ color: platform.color }}>{platform.name}</i>
                <span data-testid="leader-vote">{leader.terms > 1 ? `Term ${leader.terms} · ` : ''}{voteText(state, colony)}</span>
              </span>
              {colony.ownerId === state.playerId ? <span className="muted" data-testid="leader-loyalty">Loyalty {loyaltyBand(leader.loyalty)}</span> : null}
            </div>
          </div>
          <LeaderMeters colony={colony} leader={leader} />
          <CapitalActions state={state} colony={colony} dispatch={dispatch} />
          {colony.directRule ? <p className="leader-goal" data-testid="direct-rule">You set the sliders this term.</p> : null}
          {notes.length > 0 ? <p className="leader-goal muted">{notes.join(' · ')}</p> : null}
          {leader.goal ? (
            <p className="leader-goal">
              Promise: {goalText(leader.goal)} <b>({goalProgress(colony, leader.goal)}/{leader.goal.target})</b>
              {promiseOnTrack(colony) ? <span className="muted"> · kept</span> : null}
            </p>
          ) : (
            <p className="leader-goal">{platform.focus}</p>
          )}
        </>
      ) : null}
      {colony.directRule && colony.leader && colony.ownerId === state.playerId ? (
        <ColonySliders state={state} colony={colony} budget={budget} dispatch={dispatch} lockPrefix={lockPrefix} />
      ) : colony.directRule ? null : SLIDER_IDS.map((id) => {
        const readout = previewColonyReadout(state, colony.starId, id, budget)
        return (
          <div key={id} className="alloc-row" data-testid={`alloc-${id}`}>
            <span>{SLIDER_LABEL[id]}</span>
            <div className="alloc-bar"><i style={{ width: `${colony.sliders[id]}%` }} /></div>
            <b>{colony.sliders[id]}%</b>
            <em className={readout.alert ? 'waste' : undefined}>{readout.text}</em>
          </div>
        )
      })}
    </div>
  )
}
