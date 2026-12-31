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
- `support`: 0-100, how easy the promise is to keep. Higher support means a smaller target (decided Dec 30;
  replaces a dice roll at the end of the term).
- `loyalty`: 0-100, resistance to enemy espionage (low loyalty = spy magnet).
- `traits`: 0-2 traits from the catalog in `src/data/`.
- `quality`: drawn from a power-law (Pareto-style) distribution. Most leaders are modest,
  a rare few are extreme outliers. Exact curve is tunable; put constants in `src/data/`.

The 3 options must each involve a real trade-off. No candidate type should always be best.
Each platform has an `eligibility` of race(s), homeOnly, and an optional trigger. Regular cards fill the ballot.
A situational card replaces the weakest regular candidate; the ballot never grows past 3.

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
  `electCandidate`; since Phase 3 also `backCandidate`, `rerollCandidates`, `calmUnrest`, `callSnapElection`, `overruleLeader`.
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
- [x] Military fleet management (`src/sim/warRoom.ts`, Fleets tab).
- [ ] Later: population moves, ground invasions.

Fleet roster decisions (approved Dec 30):
- Idle means in orbit with no destination and at least one ship.
- Default sort is idle first, then location name.
- Batch send uses `sendFleet` for idle fleets and `redirectFleet` for fleets already in flight.
  Fleets that cannot reach stay selected and are named.
- Split peels ships into a new idle fleet at the same star. If neither group is sent, Next Turn
  merges them again.
- Merge joins only idle fleets at the same star.
- Troop transports appear in the list and can be recalled in flight.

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
Built in this order, one commit each. Work stops after (c) for a playtest.
- [x] 0. Groundwork: fair promises, revolt fix for odd populations, election soak test.
- [x] a. Outlier leaders, unrest, telegraphed rebellion, legacy bonus.
- [x] b. Trust, failure penalties, double-edged candidates.
- [x] c. Political Capital, snap elections, rerolls, overrule.
- [ ] d. Loyalty tied into espionage.
- [ ] e. Diegetic planet UI.
- [ ] f. Quirks.

Phase 3 decisions (approved Dec 30). Every number is a constant in `src/data/elections.ts`, and computer
empires follow the same rules.

**Promises**
- A candidate's target comes from a forecast of the term under the real colony rules, so pollution cleanup and
  upkeep are included. He promises a share of that forecast: less when support is high, more when it is low.
  `PROMISE_SHARE` is 1.72 at 0 support and 0.89 at 100. Each platform then stretches that share
  (`PROMISE_PLATFORM_SCALE`) so none is a trap or a free win.
- When the platform has nothing left to grow (for example population on a full planet), he promises research.
- There is no roll at the end of a term. A promise is kept or broken by what the planet did.
- Number goals (population, factories, ships, missile bases, research) use a grace threshold of 80%
  (`PROMISE_GRACE`). Reaching 80% or more of the target counts as fully kept: full trust and Political Capital,
  with no unrest penalty. Below 80%, the existing penalty applies unchanged. Pass/fail goals, such as a specific
  tech or a specific ship, stay binary. Cards and the on-track check use the same rule.
- Targets are tuned so election soak campaigns keep about 70% of promises (`TARGET_KEEP_RATE`). The 80% grace
  stays unchanged; the targets themselves are higher than before that grace rule.

**Player control during a term**
- The player keeps manual control of every fleet and star order: moves, scouting, transports, relocation,
  colonizing, invasions, bombardment, build design, reserve, tax and research. The leader only takes the five sliders.

**Outlier leaders**
- A candidate with quality 4 or more is an outlier: about 1 in 21. The ballot does not say so.
- Every leader adds 5% output per quality point above 1. An outlier's total also grows 25% with each consecutive
  term. There is no 2x ceiling: rebellion is the limit.
- Safety caps for game-breaking cases only: no output multiplier above 100x, no defensive or safety effect
  stronger than 10x. The soak test logs any cap that is reached.
- The sitting leader appears in a Re-elect strip above the three cards. Electing anyone else retires him.
- Unrest runs 0-100 per planet and is visible. Keeping an outlier adds 15, then 25, then 35 per extra term. Above 60,
  each turn has a growing chance of a 3-turn rebellion warning, so each extra term is a bigger gamble. Starting from
  a calm planet the chance of a warning is 0% in terms 2 and 3, about 10% in term 4, 68% in term 5 and 81% in term 6.
- A new leader halves the planet's unrest and calls off a brewing revolt.
- Computer empires re-elect an outlier only while the coming term carries no revolt risk, then bank his legacy.
- When the warning runs out the existing revolt system takes over: half the planet rebels and troops are needed.
  Only leader rebellions are warned. News events, spies and spreading revolts keep their Master of Orion rules.
- On an empire's last loyal planet the leader is thrown out and his gains are lost, but there is no revolt.
- Legacy: retiring at an election after two or more terms leaves +3% planet output per term served,
  at most 10% per leader and 30% per planet. It stays with the planet.
- A power meter sits next to the unrest meter on the leader card, and Planet View shows a glow that grows with it.

**Failure penalties**
- Trust is empire-wide, 0-100, and starts at 50. Low trust makes unrest rise faster.
- A broken promise usually costs 1-2 trust, 5 or more about 9% of the time, 10 or more about 3%, never above 25.
  Unrest rises by the same amount. A kept promise earns 2 trust. An outlier's unrest rises 1.5 times as fast at 0 trust
  and half as fast at 100.
- About 1 candidate in 10 is double-edged and marked on the ballot. Only they can cripple a planet, and they earn
  double Political Capital when they keep their promise. A broken promise cripples the planet 1 time in 4.
- A crippled planet permanently loses 15% of its maximum population. Terraforming cannot restore it.

**Political Capital**
- Earned only by keeping a promise: 1 point per 5 turns of the term. Starts at 0, holds at most 20, never refills by itself.
- Costs: back a candidate 2 (+15 support), reroll the ballot 2, calm a planet 3 (-20 unrest), snap election 4, overrule 5.
- Overrule removes the leader at once. The planet is under direct rule until the scheduled vote: the player sets
  the five sliders with the original slider UI and locks. There is no promise, no trust or unrest penalty for results,
  no Political Capital earned, and no legacy. Unrest rises by `DIRECT_RULE_UNREST` (3) each turn. The planet card and
  Planet View show "Direct rule until turn N". The normal ballot returns at that election.
- Snap elections are held at the end of the turn they are called and count toward the cap of 2 elections per turn.
- A snap vote drops an unfinished promise without a penalty; one already kept still pays. The cut term does not count as
  served, so snap votes cannot rush an outlier's bonus or a legacy.
- Backing works once per candidate per ballot. Calming a planet to 60 or less calls off a brewing revolt. Overruling
  halves unrest, calls off the revolt, and leaves no legacy.
- Computer empires calm a brewing revolt if they can afford it, otherwise overrule. Under direct rule they run that
  planet with their pre-elections slider logic. With spare points they back weak winners, and with 8 or more they accept
  up to a 15% revolt risk to keep an outlier. They do not reroll or call snap votes.

**Steps d to f (after the playtest)**
- d) Saboteurs prefer disloyal leaders and do better against them, and average loyalty slightly shifts technology theft.
  Loyalty shows as Low, Medium or High for the player's own leaders and candidates, never for rivals.
- e) On the player's own planets: fires and protest lights on the night side for unrest, brighter city lights for prosperity,
  the leader's banner in orbit, and a red blip for 3 turns after spies are caught or strike.
- f) 1 candidate in 4 has a quirk, with its effect in plain words on the card.

**Many platforms (Dec 30)**
- Existing presets stay. Colonizer stays home-only. Each race has at least four unique platforms.
- Situational platforms fire on war, threat, plague, game stage by turn (early &lt; 50, mid 50–99, late 100+),
  low trust, high unrest, council vote soon, or world maturity (pop 60).
- A planet is threatened only by fleets that empire can see, so a hidden fleet never puts a war card on the ballot.
- Religious Fanatics reuse Overrule's `directRule` slider path, keep a 1.5x promise, pay double capital if kept,
  and do not add Overrule's per-turn unrest.

**Race-matched and foreign leaders (planned, after loyalty is shown)**
- Candidates normally belong to the planet owner's race and use that race's portrait on the ballot card,
  Re-elect strip and leader card.
- Rarely (`FOREIGN_LEADER_ODDS`, start at 1 in 20), a candidate comes from another race the player has already met,
  with that race's portrait. A foreign leader brings that race's signature strength as a large bonus on the planet
  (for example a Lumen leader boosts research there). Foreign leaders always show the double-edged marker.
- Their loyalty is very low against spies from their own race only: that race's saboteurs strongly favor the planet
  and succeed more often there, while respecting `DEFENSE_CAP` and `OUTPUT_CAP`. Computer empires follow the same rules.

## Open design questions
- Should ship designs auto-fit fuel tanks to remove the fuel chore?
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
