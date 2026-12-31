import type { FleetRosterRow } from '../sim'

export type FleetSort = 'idle' | 'location' | 'dest' | 'eta' | 'size'

export const FLEET_SORTS: readonly { id: FleetSort; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'location', label: 'Location' },
  { id: 'dest', label: 'Destination' },
  { id: 'eta', label: 'ETA' },
  { id: 'size', label: 'Ships' },
]

function rank(row: FleetRosterRow, sort: FleetSort): number | string {
  if (sort === 'idle') return row.idle ? 0 : 1
  if (sort === 'eta') return row.eta ?? 99
  if (sort === 'size') return -row.size
  if (sort === 'dest') return row.dest ?? 'zzz'
  return row.location
}

/** Idle first by default, then the chosen field. */
export function sortFleets(rows: FleetRosterRow[], sort: FleetSort): FleetRosterRow[] {
  return [...rows].sort((a, b) => {
    const left = rank(a, sort)
    const right = rank(b, sort)
    if (left < right) return -1
    if (left > right) return 1
    return a.location.localeCompare(b.location) || a.fleetId.localeCompare(b.fleetId)
  })
}
