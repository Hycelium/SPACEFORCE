import { ENVIRONMENT_DEFS } from '../data'
import { canColonize, explored, type Empire, type Star } from '../sim'

/** Galaxy Map environments mode. An unexplored star looks the same whatever its planet is. */
export function environmentMark(player: Empire, star: Star): { text: string; color: string } {
  if (!explored(player, star.id)) return { text: '?', color: '#89a' }
  return {
    text: star.planet ? ENVIRONMENT_DEFS[star.planet.environment].letter : '-',
    color: canColonize(player, star) ? '#6dff8a' : '#ff6b6b',
  }
}
