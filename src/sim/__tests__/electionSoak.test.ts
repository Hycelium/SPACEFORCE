import { expect, it } from 'vitest'
import { runSoak } from './soak'

/** Whole campaigns under the election rules. Read the logged line after any balance change. */
it('keeps computer empires alive for 200 turns under the election rules', { timeout: 180_000 }, () => {
  const report = runSoak([1, 2, 3, 4, 5, 6])
  console.info('election soak', JSON.stringify({ ...report, caps: report.caps.length }))
  if (report.caps.length > 0) console.warn(`safety cap reached ${report.caps.length} times, first at ${report.caps[0]}`)
  // Before Phase 3, 46 of 48 computer empires lived to turn 200, with about 25 colonies a game between them.
  expect(report.aiAlive / report.aiEmpires).toBeGreaterThanOrEqual(0.85)
  expect(report.aiColonies / report.games).toBeGreaterThan(18)
  expect(report.aiRevoltShare).toBeLessThan(0.06)
})
