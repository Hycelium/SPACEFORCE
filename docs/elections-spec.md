# Elections Spec (Star Blazer fork of SPACEFORCE)

Status: draft v1, Dec 30 2026. Branch: `elections`.
Baseline: `npm test` passes (MOO1 unit + 200-turn soak tests, Vitest 26 files / 142 tests).

## Goal
Replace per-colony economy micromanagement (the 5 colony sliders, fuel-tank fiddling) with
macro decisions. Each colony elects a leader; the leader's platform runs the economy.
Success metric: clicks per turn with 10 colonies drops by at least 50% versus the slider game.

## Non-goals (for now)
- No removal of the underlying economy math.
- No multiplayer.
- No change to fleet movement, troop transports or tactical combat. The player still moves ships.

## Core rule: platforms drive the existing sliders
Do NOT delete the slider economy in `src/sim/`. A leader's platform is a preset of slider values
(Ship / Def / Ind / Eco / Tech, summing to 100%) plus a goal. Each turn the colony's sliders are set
from its leader's platform. The player no longer edits sliders directly.
Before coding: confirm in the code where slider state and slider-based output live.

## Leaders and candidates
Each election offers 3 randomly generated candidates. Each candidate has:
- `platform`: slider preset + a stated goal for the term (e.g. "grow pop to 80", "build 4 ships").
- `support`: 0-100, chance the platform's goal succeeds.
- `loyalty`: 0-100, resistance to enemy espionage (low loyalty = spy magnet).
- `traits`: 0-2 traits from the catalog in `src/data/`.
- `quality`: drawn from a power-law (Pareto-style) distribution. Most leaders are modest,
  a rare few are extreme outliers. Exact curve is tunable; put constants in `src/data/`.

The 3 options must each involve a real trade-off. No candidate type should always be best.

## Election timing
Term length by colony population:
| Population | Term (turns) |
|---|---|
| 100+ | 5 |
| 60-100 | 10 |
| 40-60 | 15 |
| under 40 | 20 |

Rules:
- First election at colony founding is offset by a random number of turns within the first term,
  so colonies founded together do not stay in sync.
- At most 2 elections resolve per turn (empire-wide). Extra due elections are delayed one turn and
  the sitting leader's term is extended. Show "election delayed" to the player.
- A term is locked when the leader is elected. Crossing a population bracket only sets the length of
  the next term (decided Dec 30; replaces recomputing the vote mid-term).
- Expected load at 20 colonies (5 per bracket): about 2.08 elections per turn on average.

## Two levels of election (decided Dec 30)
- **Home planet election:** the home planet's leader is the Home Leader (leader of the leaders; placeholder name). The Home Leader's platform
  sets empire-wide direction: colonization, exploration, war, research focus.
  Some platforms (e.g. Colonizer) appear ONLY in the Home Leader election.
- **Colony elections (every other planet):** the leader runs that planet's economy only
  (via the slider preset). A colony leader can still focus on building ships, including colony ships.
- The player still moves every fleet and picks the actual targets.
- **Home Council:** nudges the Home Leader's decisions between elections, but convenes ONLY when
  something happens (new system found, war declared, major event, research milestone, etc.).
  Quiet turns have no council prompt: they are free tempo for the player's own moves
  (fleets, transports), which can win or lose the game.
  Do NOT call it "Galactic Council" (that name is the victory vote).

## Race governments (decided Dec 30)
Each race has a government type that sets the election format and the candidate pool.
Candidates then run on platforms. Leaders are flavored per race, and rarely a unique
leader appears whose traits stack unusually well (legendary candidate + Synergy).
Examples:
- **Insects (hive):** no real election. The Queen picks one of three focuses each term:
  more growth, more production, or more research. Very simple.
- **Bears (clan):** a Medicine Clan Mother leads; her platform centres on ground invasion
  (which planets to invade, troop focus).
- Other 8 races: TBD.

## Platform catalog (first draft)
| Platform | Level | Focus | Trade-off |
|---|---|---|---|
| Colonizer | Home Leader only | Colony ships, scouting, settling, population growth | Less industry and defense now; pays off later |
| Environmentalist | Colony | Cleans pollution, sustainable growth | Costs production; keeps population stable, raises trust |
| Conservative Industrialist | Colony | High production capacity and wealth | Pollutes, lowers trust |
| Shipwright | Colony | Builds ships (incl. colony ships) | TBD |
Each platform needs: slider preset, a measurable term goal, what happens on success and failure.

### Goal types (decided Dec 30)
- **Paced goals** (e.g. "grow population by 20"): progress accrues every turn; support sets the pace.
  Falling short is partial, not all-or-nothing.
- **Pass/fail goals** (e.g. "research an advanced tech", "build a specific ship"): resolved once at
  the end of the term; support is the success chance. Higher variance, so they should pay more on
  success (Risk and Reward).

### Failure penalties (decided Dec 30)
- Failing a goal costs political trust and raises revolt risk.
- Penalty sizes follow a power law too: most failures carry a very small penalty, a few carry a
  big penalty, and rare events can permanently cripple the planet.
- High-variance candidates (who could deliver a huge win OR a permanent cripple) show a
  "double-edged sword" marker on the ballot. It signals both the huge upside and the huge risk,
  without revealing which will happen.

## Outlier leaders and rebellion (Phase 3)
- An outlier leader's output grows each consecutive term (power-law success).
- Unrest on that colony also grows each term he stays, and is visible.
- The player can retire him at any election for a permanent "legacy" bonus (bank),
  or re-elect him (push luck). Overstaying triggers a rebellion that wipes his gains.
- Every rebellion is telegraphed 2-3 turns ahead (news item + visible unrest on the planet).
- Leader rebellions must hook into the EXISTING revolt system (half pop in revolt = no output,
  troops required to end it). Do not build a second rebellion system.

## Political Capital (Phase 3)
One resource, two uses: back a candidate (raise support) OR calm unrest / overrule a leader.
Earned only when leaders keep platform promises. No free refill over time.
Snap elections and candidate rerolls cost Political Capital.

## Diegetic planet UI (Phase 3)
Planet View shows state on the globe itself: unrest as fires/protest lights on the night side,
prosperity as brighter city lights, enemy spies as a red blip in orbit, the leader's banner in orbit.

## Hard invariants (must not break)
- `src/sim/` stays pure: no Three.js, React, DOM, `Math.random` or `Date.now`.
- All election randomness uses the game's seeded RNG stored in `GameState`.
- Every player action is a `Command` handled by `applyCommand`. New commands at minimum:
  `electCandidate`, `rerollCandidates` (Phase 3: `callSnapElection`, `spendPoliticalCapital`).
- An unresolved election blocks Next Turn, the same way pending battles do.
- Computer empires use the same election rules (they pick a candidate instead of setting sliders).
- Save format: bump save version 3 -> 4 and add a migration that gives existing colonies a default
  leader, or document that v3 saves are unsupported.
- Ecology: the Eco slider also handles pollution cleanup. Guarantee cleanup still happens
  (an Ecologist platform and/or a minimum Eco floor on every platform).
- All existing tests keep passing, or each change to a test is explained.

## Phases
### Phase 1: leaders replace sliders (MVP)
- [x] Leader/platform/trait catalog in `src/data/`.
- [x] `leader` and `nextElectionTurn` on colonies in `src/sim/types.ts`.
- [x] `src/sim/elections.ts`: candidate generation, term length, offset, per-turn cap.
- [x] `electCandidate` wired into `applyCommand` (`rerollCandidates` waits for Phase 3, which prices it).
- [x] Election check in `finishTurn` (`src/sim/turn.ts`), blocking Next Turn when pending.
- [x] AI empires vote (`src/sim/aiVote.ts`).
- [x] UI: hide slider controls, add an election screen with 3 candidates.
- [x] Save v4 + migration.
- [x] Tests: term brackets, offset, cap of 2, determinism with a fixed seed, AI vote, soak tests pass.
Acceptance: a full game can be played to turn 200 with no slider input; soak tests pass.

Phase 1 decisions (approved Dec 30):
- Goals are tracked and reported kept or broken. They carry no reward or penalty yet. Support, loyalty
  and quality are rolled and saved but not shown, because nothing uses them yet.
- The home planet votes on turn 1. Its ballot always has a Colonizer or a Shipwright. Colonizer has no
  empire-wide effect yet. New, captured and v3-save colonies start with a Caretaker.
- During a term the player still sets Build, RELOC, TRANS, RESERVE, tax and research.
- A population on the line counts as the bigger bracket. Terms are locked at the election, so
  goals always get the full term they were set for. Only the cap of 2 or a revolt can delay a vote.
- Colonies in revolt hold no vote until the revolt ends.
- Every race uses the three-candidate election for now.
- Computer empires lost their emergency slider overrides and rely on their leaders like the player does.
- Candidate names, titles and bios are flavor only (`src/data/candidateFlavor.ts`).

### Phase 2: War Room + Home Council
**War Room:** a screen the player can open every turn. It is never forced and never blocks Next Turn.
It batches fleet chores: one-click transports, all colony targets side by side, and auto-scouting;
later population moves, ground invasions and military fleet management.

**First War Room tool: Colony Targets.** Appears when a colony ship is idle and at least one
colonizable planet is in range. Shows those planets as side-by-side cards with maximum population,
planet type, distance and ETA in turns, and scouted vs unscouted. Cards can be sorted.
One click sends the ship with the existing `sendFleet` command.

**Home Council:** event-driven decisions that pop up inside the War Room only when something happens.

- [x] War Room screen (`src/ui/WarRoom.tsx`), with a count of waiting colony ships on its button.
- [x] Colony Targets (`src/sim/warRoom.ts`).
- [ ] One-click transports.
- [x] Auto-scouting (`src/sim/scouts.ts`).
- [ ] Home Council events for colonize / explore / war / research direction.
- [ ] Later: population moves, ground invasions, military fleet management.

Colony Targets decisions (approved Dec 30):
- Every unscouted system in range gets a card, even an empty one, because hiding the empty ones would
  give them away. It shows "?" for what is unknown, says "Unscouted: may have no planet", and always
  sorts last.
- With several idle colony ships, each card uses the one that arrives soonest and names where it leaves from.
- Send launches only the colony ship. Its escorts stay behind.
- A planet a colony ship is already heading to keeps its card, marked "Ship on the way", with no Send button.
- A planet counts as colonizable only if the ship itself carries a colony base that suits it.

Auto-scouting rules (Dec 30):
- Each scout has an Auto toggle. "Auto all scouts" switches every scout, and while it is on new scouts start on auto.
- Next Turn sends each idle auto-scout to the nearest unexplored star in its own fuel range, closest pair first.
  A star with one of the player's fleets already on the way is skipped, so no two scouts share a target.
- The War Room shows the plan before Next Turn carries it out. Unexplored targets are never named.
- Turning Auto off, or sending, redirecting or recalling the ship by hand, returns it to manual control.
  A scout already in flight finishes its trip first.
- A scout is any unarmed design that is not a colony ship.
- Computer empires keep their own scouting rules (`sendScouts` in `src/sim/aiFleet.ts`).

### Phase 3: fun layer
- [ ] Power-law outlier leaders, unrest, telegraphed rebellion, legacy bonus.
- [ ] Political Capital, snap elections, rerolls.
- [ ] Loyalty tied into espionage.
- [ ] Diegetic planet UI.

## Open design questions
- During a term, what can the player still change on a colony, if anything, besides the vote?
- Should ship designs auto-fit fuel tanks to remove the fuel chore?
- Exact power-law curve and outlier growth rate (keep all numbers as tunable constants in src/data/).
- Trait list.
- Governments for the other 8 races.
- How AI empires choose candidates (Phase 1 can use a simple scoring rule).
- A real name for the Home Leader (maybe per race).

## Mechanic ideas backlog (from the game-mechanics skill)
Risk/Reward (safe vs radical candidate), Press Your Luck (outlier re-election), Combo Meter
(Trust streak from kept promises), Perfect Timing (snap election after a victory), Pick One of Three
(the candidates), Synergy (leader traits across neighbouring colonies), Hard Counters
(Zealot vs Technocrat vs spies), One Resource Two Uses (Political Capital), Telegraphed Danger
(rebellion warnings), Power Spike (Golden Age), Comeback (wartime candidates after losses),
Closing Space (leaders vote in the Galactic Council), So Close (real vote margins),
Instant Retry (reroll candidates), Surprise Reward (rare legendary candidates), Race Your Ghost
(best-ever leader per colony), Hidden Shortcut (sleeper candidate / dictatorship),
Tension and Release (calm rebuilding term after a rebellion), Tools That Open the World
(polling and xenopolitics techs), Systems That Collide (Industrialist pollution brings Ecologists).
