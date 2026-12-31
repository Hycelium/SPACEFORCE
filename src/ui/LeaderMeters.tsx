import { REVOLT_RISK } from '../data'
import { leaderPower, powerMeter, type Colony, type Leader } from '../sim'
import { timesText, turnsText } from './electionText'

/** The leader's output bonus and the planet's unrest, side by side, so both can be watched climbing. */
export function LeaderMeters({ colony, leader }: { colony: Colony; leader: Leader }) {
  const unrest = Math.round(colony.unrest)
  const hot = colony.unrest > REVOLT_RISK.from || colony.rebellionIn !== null
  return (
    <div className="leader-meters" data-testid="leader-meters">
      <div className="leader-meter power">
        <span>Power <b data-testid="leader-power">{timesText(leaderPower(leader))}</b></span>
        <i><u style={{ width: `${powerMeter(leader) * 100}%` }} /></i>
      </div>
      <div className={`leader-meter unrest${hot ? ' hot' : ''}`}>
        <span>Unrest <b data-testid="leader-unrest">{unrest}</b></span>
        <i><u style={{ width: `${unrest}%` }} /></i>
      </div>
      {colony.rebellionIn !== null ? <p className="revolt-warning" data-testid="revolt-warning">Revolt in {turnsText(colony.rebellionIn)}</p> : null}
    </div>
  )
}
