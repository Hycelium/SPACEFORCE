import { useState } from 'react'
import { ENVIRONMENT_DEFS } from '../data'
import { colonyAt, colonyTargets, fleetRoster, playerEmpire, scoutReports, starById, visibleColonyOwner, type ColonyTarget, type Command, type GameState } from '../sim'
import { playSfx } from '../audio/sfx'
import { planetMapUrl } from '../render/planetMesh'
import { FleetRoster } from './FleetRoster'
import { ScoutList } from './ScoutList'
import { sortTargets, TARGET_SORTS, type TargetSort } from './targetSort'

const turns = (count: number) => `${count} turn${count === 1 ? '' : 's'}`

function TargetCard({ target, ship, from, onSend, onMap }: {
  target: ColonyTarget
  ship: string
  from: string
  onSend: () => void
  onMap: () => void
}) {
  const { planet } = target
  return (
    <article className={`target-card ${planet ? '' : 'unscouted'}`} data-testid={`target-${target.starId}`}>
      <div className="target-thumb" style={planet ? { backgroundImage: `url(${planetMapUrl(planet.environment)})` } : undefined}>
        {planet ? null : '?'}
      </div>
      <b className="target-name">{planet?.name ?? 'Unexplored star'}</b>
      <dl>
        <dt>Max pop</dt><dd>{planet?.maxPop ?? '?'}</dd>
        <dt>Type</dt><dd>{planet ? ENVIRONMENT_DEFS[planet.environment].name : '?'}</dd>
        <dt>Distance</dt><dd>{target.distance.toFixed(1)} pc</dd>
        <dt>ETA</dt><dd>{turns(target.eta)}</dd>
      </dl>
      <p className={planet ? 'target-scouted' : 'target-unscouted'}>{planet ? 'Scouted' : 'Unscouted: may have no planet'}</p>
      {target.rivalShips ? <p className="target-rival">Rival ships seen here</p> : null}
      <div className="target-actions">
        {target.incoming === null ? (
          <>
            <p className="muted">{ship} from {from}</p>
            <button className="btn primary" data-testid={`send-${target.starId}`} onClick={onSend}>Send</button>
          </>
        ) : <p className="target-incoming">Ship on the way: {turns(target.incoming)}</p>}
        <button className="btn" onClick={onMap}>Map</button>
      </div>
    </article>
  )
}

/** Fleet chores in one place. Always optional: it never opens by itself and never holds up Next Turn. */
export function WarRoom({ state, dispatch, onClose }: {
  state: GameState
  dispatch: (command: Command) => void
  onClose: () => void
}) {
  const [sort, setSort] = useState<TargetSort>('maxPop')
  const [tab, setTab] = useState<'targets' | 'fleets'>('targets')
  const { idleShips, targets } = colonyTargets(state)
  const scouts = scoutReports(state)
  const roster = fleetRoster(state)
  const player = playerEmpire(state)
  const showOnMap = (starId: string) => {
    playSfx('click')
    dispatch({ type: 'selectStar', starId })
    onClose()
  }
  return (
    <div className="modal-back" data-testid="war-room" onClick={onClose}>
      <div className="modal war-room" role="dialog" aria-label="War Room" onClick={(event) => event.stopPropagation()}>
        <header>
          <h2>War Room</h2>
          <button className="btn" onClick={onClose}>OK</button>
        </header>
        <div className="war-tabs" role="tablist" aria-label="War Room tools">
          <button className={`btn ${tab === 'targets' ? 'primary' : ''}`} role="tab" aria-selected={tab === 'targets'} data-testid="war-tab-targets" onClick={() => { playSfx('click'); setTab('targets') }}>Targets</button>
          <button className={`btn ${tab === 'fleets' ? 'primary' : ''}`} role="tab" aria-selected={tab === 'fleets'} data-testid="war-tab-fleets" onClick={() => { playSfx('click'); setTab('fleets') }}>Fleets</button>
        </div>
        {tab === 'targets' ? (
          <>
            {targets.length ? (
              <section aria-label="Colony Targets">
                <div className="target-bar">
                  <h3>Colony Targets</h3>
                  <span className="muted">{idleShips} idle colony ship{idleShips === 1 ? '' : 's'}</span>
                  <span className="target-sorts" role="group" aria-label="Sort cards by">
                    {TARGET_SORTS.map(({ id, label }) => (
                      <button key={id} className={`btn ${sort === id ? 'primary' : ''}`} aria-pressed={sort === id} onClick={() => { playSfx('click'); setSort(id) }}>{label}</button>
                    ))}
                  </span>
                </div>
                <div className="target-grid">
                  {sortTargets(targets, sort).map((target) => (
                    <TargetCard
                      key={target.starId}
                      target={target}
                      ship={player.designs.find((design) => design.id === target.designId)?.name ?? 'Colony Ship'}
                      from={(visibleColonyOwner(state, player, target.fromStarId) ? colonyAt(state, target.fromStarId)?.name : null) ?? starById(state, target.fromStarId)!.name}
                      onSend={() => {
                        playSfx('launch')
                        dispatch({ type: 'sendFleet', fleetId: target.fleetId, destStarId: target.starId, ships: { [target.designId]: 1 } })
                      }}
                      onMap={() => showOnMap(target.starId)}
                    />
                  ))}
                </div>
              </section>
            ) : idleShips ? (
              <p className="muted">Your idle colony ships have no planet to settle in range. Better fuel or planetology opens more.</p>
            ) : null}
            {scouts.length ? <ScoutList state={state} scouts={scouts} dispatch={dispatch} onMap={showOnMap} /> : null}
            {!targets.length && !idleShips && !scouts.length ? (
              <p className="muted" data-testid="war-room-empty">Nothing needs you here. Idle colony ships and scouts show up in this room.</p>
            ) : null}
          </>
        ) : (
          <FleetRoster state={state} rows={roster} dispatch={dispatch} onMap={showOnMap} />
        )}
      </div>
    </div>
  )
}
