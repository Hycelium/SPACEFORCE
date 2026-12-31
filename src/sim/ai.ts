import { DIFFICULTY_INDEX, ENVIRONMENT_DEFS } from '../data'
import { colonyShipCanSettle, moveAiShips } from './aiFleet'
import { colonyShipId, designAiShips, newestWarships } from './aiDesign'
import { atWar, needsColonyShip, OBJECTIVE_WEIGHTS } from './aiVote'
import { foundColony } from './colony'
import { seatCaretaker } from './elections'
import {
  canColonize,
  colonyAt,
  empireById,
  raceOf,
  starById,
  starContested,
} from './query'
import { Rng } from './rng'
import type { Colony, Empire, GameState } from './types'

export function runAi(state: GameState): void {
  for (const empire of state.empires) {
    if (empire.isPlayer) continue
    designAiShips(state, empire)
    manageColonies(state, empire)
    moveAiShips(state, empire)
    tryColonize(state, empire.id)
    fundColonies(state, empire)
    setAiTax(state, empire)
  }
}

export function tryAiColonizeAll(state: GameState): void {
  for (const empire of state.empires) {
    if (empire.isPlayer) continue
    tryColonize(state, empire.id)
  }
}

/** Leaders set the sliders; the empire still picks what the shipyards build. */
function manageColonies(state: GameState, empire: Empire): void {
  const rng = new Rng(state.rngState)
  const warships = newestWarships(empire)
  const warship =
    warships.find((design) => design.weapons[0] && design.weapons[0].id !== 'nuclear-bomb' && !design.weapons.every((mount) => mount.id.includes('bomb'))) ??
    warships[0]
  const colonyId = colonyShipId(empire)
  const needColonyShip = needsColonyShip(state, empire)
  const war = atWar(state, empire.id)

  for (const colony of state.colonies) {
    if (colony.ownerId !== empire.id) continue
    const star = starById(state, colony.starId)
    if (!star?.planet) continue
    if (colony.justColonized || colony.pop < 20) {
      colony.buildDesignId = needColonyShip ? colonyId : warship?.id ?? 'fighter'
    } else if (needColonyShip && colony.factories >= colony.pop) {
      colony.buildDesignId = colonyId
    } else {
      colony.buildDesignId = warship?.id ?? 'fighter'
    }
    colony.justColonized = false
  }

  focusResearch(state, empire, war, rng)
  state.rngState = rng.state
}

function focusResearch(state: GameState, empire: Empire, war: boolean, rng: Rng): void {
  const year = state.turn
  const index = state.empires.findIndex((item) => item.id === empire.id)
  if (year % 10 !== index) return
  const sliders = { computers: 5, construction: 5, forceFields: 5, planetology: 5, propulsion: 5, weapons: 5 }
  if (year < 30 && rng.chance(0.5)) {
    sliders.propulsion = 75
    empire.tech.sliders = sliders
    return
  }
  const focusOwn = rng.int(0, 3) !== 0
  if ((empire.raceId === 'ursari' || empire.raceId === 'varkhul') && focusOwn) sliders.weapons = 75
  else if (empire.raceId === 'nyxari' && focusOwn) sliders.computers = 75
  else if (empire.raceId === 'ferrum' && focusOwn) sliders[rng.chance(0.5) ? 'construction' : 'planetology'] = 75
  else if (empire.raceId === 'aetheri' && focusOwn) sliders.propulsion = 75
  else if (empire.raceId === 'saurian' && focusOwn) sliders.planetology = 75
  else {
    const weights = OBJECTIVE_WEIGHTS[war ? 'war' : empire.objective]
    const wComp = weights[4]!
    const wCons = wComp + weights[5]!
    const wFf = wCons + weights[6]!
    const wProp = wFf + weights[8]!
    const wPlan = wProp + weights[7]!
    const r1 = rng.int(1, 16)
    if (r1 <= wComp) sliders.computers = 75
    else if (r1 <= wCons) sliders.construction = 75
    else if (r1 <= wFf) sliders.forceFields = 75
    else if (r1 <= wProp) sliders.propulsion = 75
    else if (r1 <= wPlan) sliders.planetology = 75
    else sliders.weapons = 75
  }
  empire.tech.sliders = sliders
}

function addReserve(empire: Empire, colony: Colony): void {
  const gift = Math.floor(empire.treasury / 5)
  if (gift <= 0) return
  empire.treasury -= gift
  colony.reserve += gift
}

/** 1oom: 20% of the reserve to threatened worlds, then to young colonies (pop < 20). */
function fundColonies(state: GameState, empire: Empire): void {
  const incoming = new Set<string>()
  for (const fleet of state.fleets) {
    if (fleet.ownerId === empire.id || !fleet.destStarId) continue
    if (colonyAt(state, fleet.destStarId)?.ownerId === empire.id) incoming.add(fleet.destStarId)
  }
  for (const colony of state.colonies) {
    if (colony.ownerId !== empire.id) continue
    if (!incoming.has(colony.starId)) continue
    addReserve(empire, colony)
  }
  for (const colony of state.colonies) {
    if (colony.ownerId === empire.id && colony.pop < 20) addReserve(empire, colony)
  }
}

/** 1oom tax is tenths of a percent: after year 20, rnd(1,10) + difficulty + 2. */
function setAiTax(state: GameState, empire: Empire): void {
  if (state.turn < 20) {
    empire.taxRate = 0
    return
  }
  const rng = new Rng(state.rngState)
  const tenths = rng.int(1, 10) + DIFFICULTY_INDEX[state.difficulty] + 2
  empire.taxRate = Math.max(0, Math.min(0.2, tenths / 1000))
  state.rngState = rng.state
}

function tryColonize(state: GameState, empireId: string): void {
  const empire = empireById(state, empireId)
  if (!empire) return
  const colonyId = colonyShipId(empire)
  for (const fleet of state.fleets) {
    if (fleet.ownerId !== empireId || !fleet.starId) continue
    const aboard = (fleet.ships[colonyId] ?? 0) + (colonyId === 'colony' ? 0 : fleet.ships.colony ?? 0)
    if (aboard <= 0) continue
    const star = starById(state, fleet.starId)
    if (!star || colonyAt(state, star.id) || !colonyShipCanSettle(empire, star)) continue
    if (starContested(state, star.id, empireId)) continue
    const founded = foundColony(state, star.id, empireId, star.name)
    const rng = new Rng(state.rngState)
    seatCaretaker(state, founded, rng)
    state.rngState = rng.state
    if ((fleet.ships[colonyId] ?? 0) > 0) fleet.ships[colonyId] = (fleet.ships[colonyId] ?? 1) - 1
    else fleet.ships.colony = (fleet.ships.colony ?? 1) - 1
    state.events.push({
      id: `ai-col-${state.turn}-${star.id}`,
      turn: state.turn,
      text: `${empire.name} founded a colony on ${star.name}.`,
      starId: star.id,
    })
  }
}

function fleetCanSettle(state: GameState, fleet: { ownerId: string; ships: Record<string, number> }, starId: string): boolean {
  const empire = empireById(state, fleet.ownerId)
  const star = starById(state, starId)
  if (!empire || !star?.planet) return false
  if (raceOf(empire).ignoreEnvironment || !ENVIRONMENT_DEFS[star.planet.environment].hostile) return true
  const order = ['barren', 'tundra', 'dead', 'inferno', 'toxic', 'radiated']
  const need = order.indexOf(star.planet.environment)
  for (const [designId, count] of Object.entries(fleet.ships)) {
    if (count <= 0) continue
    const design = empire.designs.find((item) => item.id === designId)
    if (!design) continue
    const reach = design.specials.find((special) => special.startsWith('colony-'))?.replace('colony-', '') ?? 'standard'
    if (reach === 'standard') continue
    if (order.indexOf(reach) >= need) return true
  }
  return false
}

export function playerColonizeReady(state: GameState): { starId: string; fleetId: string } | null {
  const player = state.playerId
  for (const fleet of state.fleets) {
    if (fleet.ownerId !== player || !fleet.starId) continue
    const empire = empireById(state, player)
    if (!empire) continue
    const hasColony = Object.entries(fleet.ships).some(([designId, count]) => {
      if (count <= 0) return false
      const design = empire.designs.find((item) => item.id === designId)
      return designId === 'colony' || Boolean(design?.specials.some((special) => special.startsWith('colony-')))
    })
    if (!hasColony) continue
    const star = starById(state, fleet.starId)
    if (!star || colonyAt(state, star.id) || !canColonize(empire, star)) continue
    if (starContested(state, star.id, player)) continue
    if (!fleetCanSettle(state, fleet, star.id)) continue
    return { starId: star.id, fleetId: fleet.id }
  }
  return null
}
