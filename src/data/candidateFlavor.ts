/**
 * Word lists for candidate names, titles, and bios. Flavor only: nothing here affects play.
 * `src/sim/candidateFlavor.ts` assembles them with the seeded RNG.
 *
 * Slots: {creature} {creatures} {object} {place} {n} (a small number) {food}.
 * Bio lines leave out the subject ("Ran the docks...") so they fit any candidate.
 */

export type Oddness = 'ordinary' | 'odd' | 'bizarre'

/** How often each candidate leans ordinary, odd, or bizarre. */
export const ODDNESS_ODDS: Record<Oddness, number> = { ordinary: 0.4, odd: 0.35, bizarre: 0.25 }

/** Chance that one part of a candidate (name, title, or a bio line) comes from a different tier. */
export const ODDNESS_DRIFT = 0.25

export const FIRST_NAMES: Record<Oddness, string[]> = {
  ordinary: ['Mara', 'Tobin', 'Elia', 'Joss', 'Renna', 'Corin', 'Dela', 'Hale', 'Ines', 'Marek', 'Opal', 'Petra', 'Soren', 'Tamsin', 'Wes', 'Yara', 'Bram', 'Lena', 'Otis', 'Nadia'],
  odd: ['Quillon', 'Zephyrine', 'Bartok', 'Ombra', 'Fennimore', 'Isolde-Nine', 'Grix', 'Peverell', 'Thessaly', 'Wint', 'Orsolo', 'Vex', 'Calliope', 'Drumble', 'Yost', 'Marzipan', 'Ludo', 'Hesper'],
  bizarre: ['Blorp', 'Gary', 'Unit 7', 'Xzzyk', 'The Honorable Moss', 'Beeboop', 'Glurm', 'Tuesday', 'Skree', 'Ooze', 'Kevin-Kevin', 'Ambassador Lamp', 'Wob', 'Fjnn', 'Hum', 'Two Small Crabs', 'Error', 'Plinth'],
}

export const LAST_NAMES: Record<Oddness, string[]> = {
  ordinary: ['Voss', 'Hartwell', 'Okoro', 'Lindqvist', 'Tran', 'Castellane', 'Brandt', 'Moreau', 'Ashdown', 'Pell', 'Reyes', 'Kincaid', 'Sato', 'Whitlock', 'Duarte', 'Farrow', 'Novak', 'Bell'],
  odd: ['Copperwhistle', 'Starboard', 'Vantablack', 'Threnody', 'Quickly', 'Underhull', 'Moonpenny', 'Gristle', 'Halforbit', 'Pumblechute', 'Ironbiscuit', 'Nightsoil', 'Vacuum-Smythe', 'Crumb', 'Afterburn', 'Ledgerdemain'],
  bizarre: ['the Damp', 'of Seven Elbows', 'Prime Minus One', '(Deceased)', 'the Mostly Solid', '404', 'the Unblinking', 'and Associates', 'the Loud', 'von Tentacle', 'of the Vents', 'Who Hums', 'the Recently Hatched', 'McVoid', 'the Second Draft', 'Eats-Gravel'],
}

export const NICKNAMES: string[] = ['Sparks', 'Two-Moons', 'The Ledger', 'Biscuit', 'Airlock', 'No-Sleep', 'Gravy', 'Static', 'The Quiet One', 'Lefty', 'Decimal', 'Soup', 'Turbo', 'Paperwork']

export const TITLES: Record<Oddness, string[]> = {
  ordinary: [
    'Deputy Mayor', 'Dock Supervisor', 'Retired Schoolteacher', 'District Judge', 'Union Organizer', 'Hydroponics Manager',
    'Former Ship Captain', 'City Planner', 'Chief Accountant', 'Colony Physician', 'Transit Director', 'Reserve Colonel',
  ],
  odd: [
    'Three-Time Bingo Champion', 'Inspector of Doors', 'Professional Apologizer', 'Interim Weather', 'Baron of Lost Luggage',
    'Licensed Moon Critic', 'Undersecretary of Snacks', 'Competitive Napper', 'Keeper of the Good Stapler', 'Freelance Admiral',
    'Minister Without a Chair', 'Celebrity Plumber',
  ],
  bizarre: [
    'Acting Moon', 'Sentient Fog', 'Legally a Bridge', 'Duke of All Left Shoes', 'Third Reincarnation of a Toaster',
    'Voice in the Ducts', 'Emperor of One Room', 'Swarm Spokesperson', 'Oracle of the Vending Machine', 'Previously a Comet',
    'Egg (Pending)', 'High Priest of Tuesdays',
  ],
}

export const BIO_BACKGROUND: Record<Oddness, string[]> = {
  ordinary: [
    'Ran {place} for {n} years without a complaint.',
    'Raised {n} children and one very old {creature}.',
    'Rebuilt {place} after the last reactor scare.',
    'Paid off the colony debt by selling {object}.',
    'Started out sweeping floors at {place}.',
    'Won the last debate by staying calm.',
    'Knows every worker at {place} by name.',
    'Balanced the budget {n} years running.',
  ],
  odd: [
    'Once negotiated peace with a {creature}.',
    'Lost {place} in a card game, then won it back.',
    'Holds {n} patents, all for {object}.',
    'Was mayor of {place} for one confusing afternoon.',
    'Trained by {n} monks and a retired {creature}.',
    'Claims to have invented {food}.',
    'Survived {n} shipwrecks and enjoyed most of them.',
    'Campaigns entirely from inside {place}.',
  ],
  bizarre: [
    'Is technically {n} {creatures} in a coat.',
    'Hatched from {object} during a solar flare.',
    'Remembers the future, but only the boring parts.',
    'Was elected once before, by {n} ghosts.',
    'Married to {place}. The ceremony was lovely.',
    'Arrived in a crate labeled "{food}".',
    'Exists only on alternate days.',
    'Was a {creature} until the paperwork cleared.',
  ],
}

export const BIO_QUIRK: Record<Oddness, string[]> = {
  ordinary: [
    'Never misses breakfast.',
    'Answers every letter by hand.',
    'Keeps a spotless desk.',
    'Hates long speeches.',
    'Still takes the public shuttle.',
    'Brings {food} to every meeting.',
    'Goes to bed at nine sharp.',
    'Coaches the junior zero-g team.',
  ],
  odd: [
    'Refuses to discuss the {creature} incident.',
    'Carries {object} at all times.',
    'Whistles during emergencies.',
    'Has strong opinions about {food}.',
    'Allergic to carpets and compromise.',
    'Sleeps standing up at {place}.',
    'Blames everything on a {creature}.',
    'Owns {n} identical hats.',
  ],
  bizarre: [
    'Communicates mostly through {object}.',
    'Must be watered twice a day.',
    'Casts {n} shadows, one of them rude.',
    'Promises {food} for all, forever.',
    'Cannot be photographed or folded.',
    'Votes against own policies on principle.',
    'Glows when lying. Glows a lot.',
    'Is being slowly replaced by a {creature}.',
  ],
}

/** Singular, plural. */
export const CREATURES: [string, string][] = [
  ['goose', 'geese'],
  ['space whale', 'space whales'],
  ['moon goat', 'moon goats'],
  ['hamster', 'hamsters'],
  ['void eel', 'void eels'],
  ['tax auditor', 'tax auditors'],
  ['mantis', 'mantises'],
  ['cave snail', 'cave snails'],
  ['parrot', 'parrots'],
  ['plasma ferret', 'plasma ferrets'],
  ['otter', 'otters'],
  ['badger', 'badgers'],
]
export const OBJECTS: string[] = ['a brass kettle', 'a haunted wrench', 'spare airlocks', 'a cracked helmet', 'novelty spoons', 'an antique fax machine', 'a jar of moon dust', 'a very small gong', 'a decommissioned torpedo', 'used gravity boots', 'a framed receipt', 'an accordion']
export const PLACES: string[] = ['the ore docks', 'the central greenhouse', 'Reactor Four', 'the lost-and-found', 'the night market', 'the water plant', 'the east airlock', 'the orbital car wash', 'the public library', 'the noodle district', 'the cargo elevator', 'the old observatory']
export const FOODS: string[] = ['lukewarm soup', 'algae toast', 'cube cheese', 'dehydrated pie', 'pickled starfruit', 'reactor-baked bread', 'purple gravy', 'emergency pudding', 'vacuum noodles', 'fermented jam']
