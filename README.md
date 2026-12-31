# SpaceForce

A commercial-clean, faithful reboot of *Master of Orion* (1993). Milestone 3 completes the campaign loop: diplomacy, spies, the Galactic Council, Aethelgard, GNN events, and victory or defeat.

Milestones 1–3 add research, ship design, tactical combat, diplomacy, spies, the Galactic Council, and Aethelgard. Milestone 4 polishes the campaign for desktop and phone landscape.

The previous MOO1+MOO2 hybrid lives on the `legacy-hybrid` branch.

## Run

```bash
npm install
npm run dev
```

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Play

- New Game: pick galaxy size (24 / 48 / 70 / 108), difficulty, opponents (Small 1–5, Medium 1–7, Large 1–8, Huge 1–9), one of ten races, banner color, leader, and homeworld. Huge galaxies can include all 10 races.
- Control screen: 3D galaxy on the left, the colony's elected leader or fleet deployment on the right, MOO1 button bar at the bottom (`Game | Design | Fleet | War Room | Map | Races | Planets | Tech | Next Turn`).
- Colonies elect leaders, whose platforms set the Ship / Def / Ind / Eco / Tech spending. Select a friendly colony to see its leader.
- War Room compares every colony target in range side by side and sends an idle colony ship in one click. Scouts can be set to explore on their own, one by one or all at once. Select orbiting ships to send them; green lines are in range, red lines are out of range.
- Next Turn moves fleets, explores stars, and resolves growth, factories, waste, and shipbuilding. A colony ship arriving at a habitable world offers colonization.
- Hotkeys: Esc closes overlays, F1 opens Quick Help, Enter/Space advances Next Turn, +/− zoom the galaxy. Game menu controls Music, SFX, and fullscreen.

See [`docs/moo1-spec.md`](docs/moo1-spec.md) for race mapping and formulas.

## GitHub Pages

Pushes to `main` deploy to https://ka9krew.github.io/SPACEFORCE/. Local `npm run dev` stays at `/`.
