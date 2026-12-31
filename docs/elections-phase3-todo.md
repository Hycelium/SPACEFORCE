# Elections Phase 3: remaining work, in small pieces

Do one piece per chat. Prompt to paste:

> Read docs/elections-phase3-todo.md and docs/elections-spec.md. Do piece N only, then stop and report.

Delete this file when every box is ticked.

## Rules for every piece
- `src/sim` is pure: seeded `Rng` only, no React, DOM, Three.js, `Math.random` or `Date.now`.
- Every number is a constant in `src/data/elections.ts`. Computer empires follow the same rules.
- New saved fields need a default in `deserializeGame` (`src/sim/game.ts`) with `??=`. Save version stays 5.
- Before committing: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. Check UI at desktop and 844x390.
- `src/sim/__tests__/electionSoak.test.ts` must pass. Baseline: 46 of 48 computer empires alive at turn 200.
- One commit per piece. Tick the box here in the same commit. Do not push unless asked.

## Where things are
| What | File |
|---|---|
| Ballots, voting, caretakers | `src/sim/elections.ts` |
| Output bonus, caps, legacy | `src/sim/leaderPower.ts` |
| Unrest, revolt warning | `src/sim/unrest.ts` |
| Trust, crippled planets | `src/sim/verdict.ts` |
| Political Capital | `src/sim/capital.ts` |
| Promise forecast and text | `src/sim/promises.ts` |
| Platform to sliders | `src/sim/platforms.ts` |
| Spies | `src/sim/espionage.ts` |
| Globe | `src/render/planetMesh.ts`, `src/render/planetPreview.ts`, `src/ui/PlanetPreview.tsx` |
| Leader card, ballot | `src/ui/LeaderCard.tsx`, `src/ui/ElectionModal.tsx` |

---

## [x] Piece 0: finish step (c), Political Capital
The code, tests, help text and spec text are written. If `git log` has no "Phase 3c" commit, they are still uncommitted.
1. Run the app and click: Back, New candidates, Re-elect (ballot); Calm, Snap vote, Overrule (leader card).
2. Run every check above.
3. Delete the temporary files in the repo root, if present: `bom.mjs`, `edits.mjs`, `step-edit.mjs`, `shoot.ps1`,
   `clickrun.ps1`, `tmpclick.mjs`, `tmpshots.mjs`, `tmpscenes.ts`, `tmpsoak.ts`.
4. Commit `docs` and `src` as "Elections Phase 3c: Political Capital, snap elections, rerolls and overrule".

**STOP. The player playtests here before piece 1.** Write any number changes into `src/data/elections.ts` first.

---

## Step (d): loyalty and spies

### [ ] Piece 1: saboteurs and disloyal leaders (sim only)
- Constants: `LOYALTY_SPY = { sabotageBonus, theftBonus }`, `LOYALTY_BANDS = { medium: 40, high: 70 }` (starting guesses).
- New `src/sim/loyalty.ts`:
  - `loyaltyBand(loyalty: number): 'Low' | 'Medium' | 'High'`
  - `sabotageWeight(colony: Colony): number`, higher for low loyalty, 1 with no leader
  - `theftShift(state: GameState, empireId: string): number`, small, from the empire's average loyalty, 0 at 50
- `resolveSpies`: computer saboteurs pick their target planet weighted by `sabotageWeight`.
- `sabotageColony`: chances and damage scale with it. The effect must respect `DEFENSE_CAP` (10x).
- `rollInfiltrate`: add `theftShift` to the roll. Keep it slight.
- Tests, over many seeds: disloyal planets are hit more often and harder; loyalty 50 matches today's average; same seed, same result.

### [ ] Piece 2: show loyalty (UI only)
- Low / Medium / High on the player's own leader card, ballot cards and Re-elect strip. Never show the number.
- Never show it for rivals, including on the sabotage target screen (`src/ui/CampaignModals.tsx`).
- Add one line to `src/ui/HelpOverlay.tsx`.

### [ ] Piece 2a: race-matched leaders (after piece 2)
- Candidates normally belong to the planet owner's race.
- Use that race's portrait on the ballot card, Re-elect strip and leader card.
- Stop rolling a different portrait for each candidate. One own-race face is no longer enough.
- Tests: every ordinary candidate on a ballot matches the colony owner's race, and the portrait path matches that race.

### [ ] Piece 2b: foreign leaders (after 2a)
- Constant: `FOREIGN_LEADER_ODDS` in `src/data/elections.ts`, start at 1 in 20 candidates.
- A foreign candidate comes from another race the player has already met, with that race's portrait.
- A foreign leader brings that race's signature strength as a large bonus on the planet (for example a Lumen leader boosts research there).
- Foreign leaders always show the double-edged marker.
- Their loyalty is very low against spies from their own race only: that race's saboteurs strongly favor the planet and succeed more often there.
- The bonus and the spy effect must respect `DEFENSE_CAP` and `OUTPUT_CAP`.
- Computer empires follow the same rules. They only draw foreign leaders from races they have met.
- Tests over many seeds: foreign leaders only come from met races, and their planet is hit more often by their own race's spies and not by others.

---

## Step (e): the planet shows its state
Only on the player's own planets, in Planet View and the side panel. Pass values the way `aura` is passed now:
`PlanetView` / `PlanetShowcase` -> `PlanetPreview` -> `planetPreview.setPlanet` -> `createAaaPlanetMesh`.

### [ ] Piece 3: city lights on the night side only
- Lights currently glow on the day side too, through `emissiveMap` in `createAaaPlanetMesh`. Mask them by sun direction
  with `onBeforeCompile` or a separate night shell. Leave the `inferno` lava glow alone.
- Add option `prosperity` (0 to 1): brighter lights. Suggested value: share of factories built and population filled.

### [ ] Piece 4: unrest on the night side
- Add option `unrest` (0 to 1): fires and flickering protest lights, night side only, none at 0. Reuse piece 3's mask.
- Stronger when `colony.rebellionIn !== null`, strongest in revolt (`colonyRebelling`).

### [ ] Piece 5: leader's banner in orbit
- Small banner circling the planet, in the platform color (`PLATFORM_BY_ID[...].color`). None for a caretaker.
- Animate it in `tickAaaPlanet`. Hide it on thumbnails.

### [ ] Piece 6: red spy blip
- New field `Colony.spyBlipUntil: number | null`, default null. Constant `SPY_BLIP_TURNS = 3`.
- Set it in `espionage.ts` when enemy spies are caught or strike: on the planet hit, otherwise on the home planet.
- Red blinking dot in orbit while `turn < spyBlipUntil`. Test the field in the sim; the dot is render only.

---

## Step (f): quirks

### [ ] Piece 7: quirk data and rolling, no effects yet
- `src/data/quirks.ts`: `QuirkId`, `QUIRKS` (id, bio line, plain-words effect), `QUIRK_ODDS = 0.25`.
- New field `Candidate.quirk: QuirkId | null`, default null. Roll it in `makeCandidate`; caretakers never have one.
- The bio line must match the quirk. Remove those five lines from the random pools in `src/data/candidateFlavor.ts`,
  so a bio never claims an effect the candidate lacks.
- Show the effect in plain words on the ballot card, Re-elect strip and leader card. Check that the ballot still fits 844x390.
- Narrow the test `'has no effect on play'` in `elections.test.ts` to names and titles.

### [ ] Piece 8: the three simple effects
| Id | Bio line | Effect | Hook |
|---|---|---|---|
| `alternateDays` | Exists only on alternate days | Double output one turn, none the next | `planetPower` (needs the turn; stay under `OUTPUT_CAP`) |
| `foodBringer` | Brings {food} to every meeting | Unrest rises more slowly | `termUnrest` |
| `contrarian` | Votes against own policies on principle | Swaps the top two priorities | `plannedAllocation` |

- Promise forecasts must include them. `forecastTerm` in `promises.ts` needs to pass the turn forward for `alternateDays`.
- `alternateDays` also needs care in `defenseShare` and anywhere that divides by output, because output can be 0.

### [ ] Piece 9: the two remaining effects
| Id | Bio line | Effect | Hook |
|---|---|---|---|
| `unphotographable` | Cannot be photographed or folded | Spies almost never succeed here; strength limited by `DEFENSE_CAP` (10x) | piece 1's `sabotageWeight` |
| `glowsWhenLying` | Glows when lying | Card shows whether the promise is on track | new `promiseOnTrack(state, colony)` in `promises.ts`, shown on `LeaderCard` |

- "Immune to spies" has to mean at most 10x safer, to respect the safety cap. Say that in the card text.

### [ ] Piece 10: wrap up
- Tick (d), (e) and (f) in `docs/elections-spec.md` and record the final numbers there.
- Run a 12-seed soak with `runSoak` from `src/sim/__tests__/soak.ts`. Compare with the baseline and list any caps reached.
- Delete this file.
