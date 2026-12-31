import { SLIDER_IDS, type Colony, type Command, type GameState } from '../sim'
import { previewColonyReadout } from './colonyPreview'
import { LockToggle } from './LockToggle'
import { SLIDER_LABEL } from './sliderLabel'

/** Original colony slider rows, with locks. Used while a planet is under direct rule. */
export function ColonySliders({
  state,
  colony,
  budget,
  dispatch,
  lockPrefix,
}: {
  state: GameState
  colony: Colony
  budget: number
  dispatch: (command: Command) => void
  lockPrefix: string
}) {
  return (
    <>
      {SLIDER_IDS.map((id) => {
        const readout = previewColonyReadout(state, colony.starId, id, budget)
        return (
          <div key={id} className="slider-row">
            <LockToggle
              locked={colony.locks[id]}
              onToggle={() => dispatch({ type: 'toggleLock', starId: colony.starId, slider: id })}
              testId={`${lockPrefix}-lock-${id}`}
            />
            <span>{SLIDER_LABEL[id]}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={colony.sliders[id]}
              disabled={colony.locks[id]}
              data-testid={`${lockPrefix}-slider-${id}`}
              onChange={(e) => dispatch({ type: 'setSlider', starId: colony.starId, slider: id, value: Number(e.target.value) })}
            />
            <em className={readout.alert ? 'waste' : undefined}>{readout.text}</em>
          </div>
        )
      })}
    </>
  )
}
