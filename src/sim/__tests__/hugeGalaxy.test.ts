import { describe, expect, it } from 'vitest'
import { RACES } from '../../data'
import { applyCommand, createGame, dist, starById } from '../index'
import { clearBlocks } from './helpers'

describe('Huge galaxy with all ten races', () => {
  it('places 10 unique empires and runs several turns', () => {
    let state = createGame({
      seed: 1010,
      galaxySize: 'huge',
      difficulty: 'average',
      opponents: 9,
      raceId: 'terran',
      color: '#3a8cff',
      leaderName: 'Chancellor',
      homeworldName: 'Terra',
    })

    expect(state.stars.length).toBe(108)
    expect(state.empires.length).toBe(10)
    expect(new Set(state.empires.map((empire) => empire.raceId)).size).toBe(10)
    expect(new Set(state.empires.map((empire) => empire.raceId))).toEqual(new Set(RACES.map((race) => race.id)))
    expect(new Set(state.empires.map((empire) => empire.color.toLowerCase())).size).toBe(10)
    expect(state.colonies.length).toBe(10)

    const homeIds = state.colonies.map((colony) => colony.starId)
    expect(new Set(homeIds).size).toBe(10)
    const homes = homeIds.map((id) => starById(state, id)!)
    for (let i = 0; i < homes.length; i += 1) {
      for (let j = i + 1; j < homes.length; j += 1) {
        expect(dist(homes[i]!, homes[j]!)).toBeGreaterThanOrEqual(4)
      }
    }

    for (let turn = 0; turn < 8; turn += 1) {
      state = clearBlocks(state)
      if (state.winnerId) break
      state = applyCommand(state, { type: 'endTurn' })
      state = clearBlocks(state)
    }

    expect(state.empires.length).toBe(10)
    expect(state.turn).toBeGreaterThan(1)
  })

  it('clamps opponent count when the galaxy is too small for nine rivals', () => {
    const small = createGame({
      seed: 3,
      galaxySize: 'small',
      difficulty: 'easy',
      opponents: 9,
      raceId: 'lumen',
      color: '#2ee6c5',
      leaderName: 'Archivist',
      homeworldName: 'Prism',
    })
    expect(small.empires.length).toBe(6)
  })
})
