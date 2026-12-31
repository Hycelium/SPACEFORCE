import type { Outgoing } from '../sim'

/** What the last promise did to trust and to the planet. */
export function verdictText(outgoing: Outgoing): string {
  const trust = outgoing.trust === 0 ? '' : ` Trust ${outgoing.trust > 0 ? '+' : '−'}${Math.abs(outgoing.trust)}.`
  const capital = outgoing.capital > 0 ? ` Political Capital +${outgoing.capital}.` : ''
  return trust + capital + (outgoing.scar > 0 ? ` Max population −${outgoing.scar} for good.` : '')
}

export function timesText(power: number): string {
  return `×${power.toFixed(2)}`
}

export function turnsText(turns: number): string {
  return turns === 1 ? '1 turn' : `${turns} turns`
}
