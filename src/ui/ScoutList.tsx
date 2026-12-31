import { colonyAt, explored, playerEmpire, starById, type Command, type GameState, type ScoutReport } from '../sim'
import { playSfx } from '../audio/sfx'

/** War Room: every scout, whether it runs itself, and where it is going. */
export function ScoutList({ state, scouts, dispatch, onMap }: {
  state: GameState
  scouts: ScoutReport[]
  dispatch: (command: Command) => void
  onMap: (starId: string) => void
}) {
  const player = playerEmpire(state)
  const all = Boolean(player.autoScoutAll)
  const place = (starId: string) => {
    if (!explored(player, starId)) return 'Unexplored star'
    const colony = colonyAt(state, starId)
    return (colony?.ownerId === player.id ? colony.name : null) ?? starById(state, starId)?.name ?? 'Unknown star'
  }
  const status = ({ auto, atStarId, target }: ScoutReport) => {
    if (target) return `${atStarId ? 'Next Turn' : 'Flying'}: ${place(target.starId)}, ${target.eta} turn${target.eta === 1 ? '' : 's'}`
    return auto ? 'No unexplored star in fuel range' : 'Waiting for your orders'
  }
  return (
    <section aria-label="Scouts">
      <div className="target-bar">
        <h3>Scouts</h3>
        <span className="muted">Auto-scouts fly to the nearest unexplored star.</span>
        <button
          className={`btn scout-all ${all ? 'primary' : ''}`}
          data-testid="auto-all-scouts"
          aria-pressed={all}
          onClick={() => { playSfx('click'); dispatch({ type: 'setAutoScoutAll', on: !all }) }}
        >
          Auto all scouts: {all ? 'On' : 'Off'}
        </button>
      </div>
      <ul className="scout-list">
        {scouts.map((scout) => (
          <li key={`${scout.fleetId}-${scout.designId}-${scout.index}`} className="scout-row" data-testid="scout-row">
            <b>{player.designs.find((design) => design.id === scout.designId)?.name}</b>
            <span className="muted">{scout.atStarId ? `At ${place(scout.atStarId)}` : 'In flight'}</span>
            <span className="scout-target">{status(scout)}</span>
            {scout.target ? <button className="btn" onClick={() => onMap(scout.target!.starId)}>Map</button> : <span />}
            <button
              className={`btn ${scout.auto ? 'primary' : ''}`}
              aria-pressed={scout.auto}
              onClick={() => {
                playSfx('click')
                dispatch({ type: 'setAutoScout', fleetId: scout.fleetId, designId: scout.designId, index: scout.index, on: !scout.auto })
              }}
            >
              Auto: {scout.auto ? 'On' : 'Off'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
