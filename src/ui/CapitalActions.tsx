import { useState } from 'react'
import { CALM_UNREST, CAPITAL_COST, REVOLT_RISK } from '../data'
import { capitalBlock, type CapitalAction, type Colony, type Command, type GameState } from '../sim'
import { playSfx } from '../audio/sfx'

const ACTIONS = [
  { id: 'calm', label: 'Calm', confirm: false, hint: `Unrest −${CALM_UNREST}. At ${REVOLT_RISK.from} or less a brewing revolt is called off.`, command: 'calmUnrest' },
  { id: 'snap', label: 'Snap vote', confirm: true, hint: 'Hold the election next turn. The unfinished term does not count as served.', command: 'callSnapElection' },
  { id: 'overrule', label: 'Overrule', confirm: true, hint: 'Remove the leader now. You set the sliders until the scheduled vote.', command: 'overruleLeader' },
] as const satisfies readonly { id: CapitalAction; label: string; confirm: boolean; hint: string; command: Command['type'] }[]

/** What Political Capital can do between elections. The two that cannot be undone ask for a second tap. */
export function CapitalActions({ state, colony, dispatch }: { state: GameState; colony: Colony; dispatch: (command: Command) => void }) {
  const [armed, setArmed] = useState<string | null>(null)
  return (
    <div className="capital-actions" data-testid="capital-actions">
      {ACTIONS.map((action) => {
        const block = capitalBlock(state, colony, action.id)
        const key = `${colony.starId}-${state.turn}-${action.id}`
        return (
          <button
            key={action.id}
            className={`btn${armed === key ? ' danger' : ''}`}
            data-testid={`capital-${action.id}`}
            disabled={block !== null}
            title={block ?? action.hint}
            onClick={() => {
              playSfx('click')
              if (action.confirm && armed !== key) {
                setArmed(key)
                return
              }
              setArmed(null)
              dispatch({ type: action.command, starId: colony.starId })
            }}
          >
            {armed === key ? 'Confirm?' : `${action.label} (${CAPITAL_COST[action.id]})`}
          </button>
        )
      })}
    </div>
  )
}
