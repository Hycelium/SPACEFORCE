import {
  BIO_BACKGROUND,
  BIO_QUIRK,
  CREATURES,
  FIRST_NAMES,
  FOODS,
  LAST_NAMES,
  NICKNAMES,
  OBJECTS,
  ODDNESS_DRIFT,
  ODDNESS_ODDS,
  PLACES,
  TITLES,
  type Oddness,
} from '../data'
import type { Rng } from './rng'

export type CandidateFlavor = { name: string; title: string; bio: string }

const TIERS: Oddness[] = ['ordinary', 'odd', 'bizarre']

function rollOddness(rng: Rng): Oddness {
  let roll = rng.next()
  for (const tier of TIERS) {
    roll -= ODDNESS_ODDS[tier]
    if (roll < 0) return tier
  }
  return 'ordinary'
}

/** Picks a line not already on this ballot, so three candidates never share one. */
function pickFresh(rng: Rng, lines: readonly string[], used: Set<string>): string {
  const fresh = lines.filter((line) => !used.has(line))
  const line = rng.pick(fresh.length > 0 ? fresh : lines)
  used.add(line)
  return line
}

function fillSlots(rng: Rng, line: string): string {
  return line
    .replace(/a \{creature\}/g, () => withArticle(rng.pick(CREATURES)[0]))
    .replace(/\{creature\}/g, () => rng.pick(CREATURES)[0])
    .replace(/\{creatures\}/g, () => rng.pick(CREATURES)[1])
    .replace(/\{object\}/g, () => rng.pick(OBJECTS))
    .replace(/\{place\}/g, () => rng.pick(PLACES))
    .replace(/\{food\}/g, () => rng.pick(FOODS))
    .replace(/\{n\}/g, () => String(rng.int(3, 19)))
}

function withArticle(noun: string): string {
  return `${/^[aeiou]/i.test(noun) ? 'an' : 'a'} ${noun}`
}

/** `used` is shared across one ballot. */
export function rollFlavor(rng: Rng, used: Set<string>): CandidateFlavor {
  const base = rollOddness(rng)
  const tier = () => (rng.chance(ODDNESS_DRIFT) ? rollOddness(rng) : base)
  const first = pickFresh(rng, FIRST_NAMES[tier()], used)
  const last = pickFresh(rng, LAST_NAMES[tier()], used)
  const name = rng.chance(0.15) ? `${first} "${pickFresh(rng, NICKNAMES, used)}" ${last}` : `${first} ${last}`
  const title = pickFresh(rng, TITLES[tier()], used)
  const background = fillSlots(rng, pickFresh(rng, BIO_BACKGROUND[tier()], used))
  const quirk = fillSlots(rng, pickFresh(rng, BIO_QUIRK[tier()], used))
  return { name, title, bio: `${background} ${quirk}` }
}
