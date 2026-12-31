export function timesText(power: number): string {
  return `×${power.toFixed(2)}`
}

export function turnsText(turns: number): string {
  return turns === 1 ? '1 turn' : `${turns} turns`
}
