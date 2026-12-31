import { ENVIRONMENT_DEFS } from '../data'
import type { ColonyTarget } from '../sim'

export type TargetSort = 'maxPop' | 'type' | 'distance' | 'eta'

export const TARGET_SORTS: readonly { id: TargetSort; label: string }[] = [
  { id: 'maxPop', label: 'Max pop' },
  { id: 'type', label: 'Planet type' },
  { id: 'distance', label: 'Distance' },
  { id: 'eta', label: 'ETA' },
]

/** The catalog lists planet types from harshest to kindest. */
const TYPE_ORDER = Object.keys(ENVIRONMENT_DEFS)

/** Lower comes first: biggest, kindest, nearest or soonest. */
function rank(target: ColonyTarget, sort: TargetSort): number {
  if (sort === 'distance') return target.distance
  if (sort === 'eta') return target.eta
  if (!target.planet) return 0
  return sort === 'maxPop' ? -target.planet.maxPop : -TYPE_ORDER.indexOf(target.planet.environment)
}

/** Best first for the chosen field, with unscouted systems always last. */
export function sortTargets(targets: ColonyTarget[], sort: TargetSort): ColonyTarget[] {
  return [...targets].sort((a, b) =>
    Number(b.scouted) - Number(a.scouted) || rank(a, sort) - rank(b, sort) || a.distance - b.distance)
}
