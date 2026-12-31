import { useMemo, useState } from 'react'
import { canReach, fleetDestinations, playerEmpire, starById, type Command, type FleetRosterRow, type GameState } from '../sim'
import { playSfx } from '../audio/sfx'
import { FLEET_SORTS, sortFleets, type FleetSort } from './fleetSort'

const turns = (count: number) => `${count} turn${count === 1 ? '' : 's'}`

/** Sortable player fleet list with batch send, merge, split and recall. */
export function FleetRoster({ state, rows, dispatch, onMap }: {
  state: GameState
  rows: FleetRosterRow[]
  dispatch: (command: Command) => void
  onMap: (starId: string) => void
}) {
  const player = playerEmpire(state)
  const [sort, setSort] = useState<FleetSort>('idle')
  const [selected, setSelected] = useState<string[]>([])
  const [destStarId, setDestStarId] = useState('')
  const [split, setSplit] = useState<Record<string, number>>({})
  const [left, setLeft] = useState<string[]>([])
  const ordered = sortFleets(rows, sort)
  const chosen = ordered.filter((row) => selected.includes(row.fleetId))
  const dests = useMemo(() => fleetDestinations(state, selected), [state, selected])
  const one = chosen.length === 1 ? chosen[0] : null
  const canMerge = chosen.length >= 2 && chosen.every((row) => row.idle && row.starId && row.starId === chosen[0]!.starId)
  const toggle = (fleetId: string) => {
    setSelected((current) => current.includes(fleetId) ? current.filter((id) => id !== fleetId) : [...current, fleetId])
    setLeft([])
  }
  const sendSelected = () => {
    if (!destStarId) return
    playSfx('launch')
    const missed: string[] = []
    const dest = starById(state, destStarId)
    for (const row of chosen) {
      const fleet = state.fleets.find((item) => item.id === row.fleetId)
      const fromId = fleet?.starId ?? fleet?.fromStarId
      if (!fleet || !dest || !fromId || fromId === dest.id || !canReach(state, { ...fleet, starId: fromId, destStarId: null }, dest)) {
        missed.push(row.mix)
        continue
      }
      if (fleet.destStarId) dispatch({ type: 'redirectFleet', fleetId: fleet.id, destStarId })
      else dispatch({ type: 'sendFleet', fleetId: fleet.id, destStarId, ships: { ...fleet.ships } })
    }
    setLeft(missed)
  }
  return (
    <section aria-label="Fleets">
      <div className="target-bar">
        <h3>Fleets</h3>
        <span className="muted">{rows.filter((row) => row.idle).length} idle</span>
        <span className="target-sorts" role="group" aria-label="Sort fleets by">
          {FLEET_SORTS.map(({ id, label }) => (
            <button key={id} className={`btn ${sort === id ? 'primary' : ''}`} aria-pressed={sort === id} onClick={() => { playSfx('click'); setSort(id) }}>{label}</button>
          ))}
        </span>
      </div>
      <ul className="fleet-roster">
        {ordered.map((row) => (
          <li key={row.fleetId} className={`fleet-roster-row${row.idle ? ' idle' : ''}`} data-testid={`fleet-row-${row.fleetId}`}>
            <label>
              <input type="checkbox" checked={selected.includes(row.fleetId)} onChange={() => toggle(row.fleetId)} />
              <b>{row.mix}</b>
            </label>
            <span>{row.location}</span>
            <span>{row.dest ?? '—'}</span>
            <span>{row.eta === null ? '—' : turns(row.eta)}</span>
            <span className={row.idle ? 'fleet-idle' : 'muted'}>{row.idle ? 'Idle' : 'Moving'}</span>
            {row.starId ? <button className="btn" onClick={() => onMap(row.starId!)}>Map</button> : row.destStarId ? <button className="btn" onClick={() => onMap(row.destStarId!)}>Map</button> : <span />}
            {row.eta !== null ? <button className="btn" data-testid={`recall-${row.fleetId}`} onClick={() => { playSfx('click'); dispatch({ type: 'recallFleet', fleetId: row.fleetId }) }}>Recall</button> : <span />}
          </li>
        ))}
      </ul>
      {rows.length === 0 ? <p className="muted">No fleets in space.</p> : null}
      <div className="fleet-orders">
        <label>
          Send selected to
          <select data-testid="fleet-dest" value={destStarId} onChange={(event) => setDestStarId(event.target.value)}>
            <option value="">Pick a star</option>
            {dests.map((star) => <option key={star.starId} value={star.starId}>{star.name}</option>)}
          </select>
        </label>
        <button className="btn primary" data-testid="fleet-send" disabled={!destStarId || chosen.length === 0} onClick={sendSelected}>Send</button>
        <button className="btn" data-testid="fleet-merge" disabled={!canMerge} onClick={() => { playSfx('click'); dispatch({ type: 'mergeFleets', fleetIds: selected }); setSelected([]) }}>Merge</button>
      </div>
      {left.length ? <p className="muted" data-testid="fleet-left">Could not send: {left.join('; ')}</p> : null}
      {one?.idle ? (
        <div className="fleet-split" data-testid="fleet-split">
          <span>Split from {one.mix}</span>
          {Object.entries(one.ships).filter(([, count]) => count > 0).map(([designId, have]) => (
            <label key={designId}>
              {designId === 'transport' ? 'Transport' : (player.designs.find((design) => design.id === designId)?.name ?? designId)}
              <input
                type="number"
                min={0}
                max={have}
                value={split[designId] ?? 0}
                onChange={(event) => setSplit({ ...split, [designId]: Math.max(0, Math.min(have, Math.floor(Number(event.target.value) || 0))) })}
              />
              / {have}
            </label>
          ))}
          <button
            className="btn"
            data-testid="fleet-split-go"
            onClick={() => {
              playSfx('click')
              dispatch({ type: 'splitFleet', fleetId: one.fleetId, ships: split })
              setSplit({})
              setSelected([])
            }}
          >
            Split
          </button>
        </div>
      ) : null}
    </section>
  )
}
