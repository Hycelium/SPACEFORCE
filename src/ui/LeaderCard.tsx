import { PLATFORM_BY_ID, speciesPortrait, TRAIT_BY_ID } from '../data'
import { goalProgress, goalText, isOutlier, SLIDER_IDS, type Colony, type GameState } from '../sim'
import { previewColonyReadout } from './colonyPreview'
import { LeaderMeters } from './LeaderMeters'
import { publicUrl } from './publicUrl'
import { SLIDER_LABEL } from './sliderLabel'

function voteText(state: GameState, colony: Colony): string {
  if (colony.nextElectionTurn === null) return 'No elections'
  if ([state.pendingElection, ...state.electionQueue].some((item) => item?.starId === colony.starId)) return 'Voting now'
  if (colony.nextElectionTurn <= state.turn) return 'Vote delayed'
  return `Term ends turn ${colony.nextElectionTurn}`
}

/** Who runs this colony, what they promised, and where the money goes. Read-only: the vote is the control. */
export function LeaderCard({ state, colony, budget }: { state: GameState; colony: Colony; budget: number }) {
  const leader = colony.leader
  const platform = leader ? PLATFORM_BY_ID[leader.platform] : null
  return (
    <div className="leader-card" data-testid="leader-card">
      {leader && platform ? (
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
            </div>
          </div>
          <LeaderMeters colony={colony} leader={leader} />
          {isOutlier(leader) || leader.doubleEdged || colony.legacy > 0 ? (
            <p className="leader-goal muted">
              {[
                leader.doubleEdged ? 'Double-edged sword' : '',
                isOutlier(leader) ? 'Outlier: output and unrest grow each term he stays' : '',
                colony.legacy > 0 ? `Legacy +${Math.round(colony.legacy * 100)}% output` : '',
              ].filter(Boolean).join(' · ')}
            </p>
          ) : null}
          {leader.goal ? (
            <p className="leader-goal">
              Promise: {goalText(leader.goal)} <b>({goalProgress(colony, leader.goal)}/{leader.goal.target})</b>
            </p>
          ) : (
            <p className="leader-goal">{platform.focus}</p>
          )}
          {leader.traits.length > 0 ? <p className="leader-goal muted">{leader.traits.map((id) => TRAIT_BY_ID[id].name).join(' · ')}</p> : null}
        </>
      ) : null}
      {SLIDER_IDS.map((id) => {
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
