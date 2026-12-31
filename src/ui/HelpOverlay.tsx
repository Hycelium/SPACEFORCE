const HELP: Record<string, { title: string; lines: string[] }> = {
  menu: {
    title: 'Main Menu',
    lines: ['New Game starts a campaign.', 'Continue restores the latest save. Load picks Autosave or one of six named slots.', 'F1 toggles this help. Esc closes overlays.'],
  },
  setup: {
    title: 'New Game',
    lines: ['Pick galaxy size, difficulty, opponents, race, and banner. Huge galaxies allow all 10 races.', 'Begin Campaign opens the Control screen.', 'Esc returns to the previous overlay or menu.'],
  },
  game: {
    title: 'Control Screen',
    lines: [
      'Click a star to inspect it. View or the planet preview opens Planet View. Friendly colonies show their leader, plus Build, TRANS, RELOC, and RESERVE.',
      'Each colony elects a leader whose platform sets its spending. Pick one of three candidates; Next Turn waits for your vote. Bigger colonies vote more often. Each race has its own tickets, and a crisis can replace the weakest card with a situational one.',
      'Re-elect keeps the sitting leader. A rare outlier adds more output every term he stays, but unrest climbs with it. Above 60 unrest the planet can revolt, with 3 turns of warning. Retire a leader after two or more terms and he leaves a permanent output bonus.',
      'Trust (bottom bar) rises when leaders keep promises and falls when they break them. A number goal counts as kept at 80% of the target. Low trust makes unrest climb faster. Candidates marked as a double-edged sword can permanently shrink the planet if they fail.',
      'Kept promises earn Political Capital, more for longer terms. On a ballot, spend it to back a candidate (an easier promise) or draw new candidates. Between votes, spend it on the leader card to calm unrest, call a snap vote, or overrule the leader. Overrule removes the leader: you set that planet\'s sliders until the scheduled vote, unrest rises each turn, and the planet earns no promise, trust, capital, or legacy.',
      'Your leaders and candidates show loyalty as Low, Medium, or High. Low loyalty draws enemy saboteurs. Rival loyalty stays hidden.',
      'Religious Fanatics leave you the planet sliders, same as Overrule, but they still carry a harder promise. A kept vow pays double capital.',
      'Planets lists your colonies. Click a row or View to open Planet View. Map jumps to that star. ‹ › cycle colonies.',
      'Select orbiting ships to open Fleet Deployment. Green lines are in range. Recall or redirect fleets in transit.',
      'Enter or Space advances Next Turn when no modal is open.',
      '+ / − zoom the galaxy map. Esc closes the current submenu, then the colony sidebar.',
      'A colony ship in orbit asks Build a new colony? YES plays the landing scene, then Colony Name. Game menu can turn the landing scene off.',
      'Ground invasions play the MOO1 landing and troop fight. Game menu can turn the invasion scene off and show only the result.',
      'Game · Design · Fleet · War Room · Map · Races · Planets · Tech · Next Turn',
      'Game menu Save writes a named slot. Load picks Autosave or a slot. Autosave updates each turn.',
      'Game menu and the Tech screen open the Tech Library of discovered technologies.',
    ],
  },
  fleet: {
    title: 'Fleet Deployment',
    lines: ['Use « ‹ › » to choose how many ships to send. Click a ship name to inspect it in 3D.', 'Pick a destination star. ETA shows turns to arrival.', 'Accept launches the fleet. Cancel or Esc closes the panel.', 'Fleet opens a ship view: pick a design or fleet, then a class, to read its specs.'],
  },
  war: {
    title: 'War Room',
    lines: ['Fleet chores in one place. It is always optional and never holds up Next Turn.', 'Colony Targets appears when a colony ship is idle and a system is in range. Its button shows how many ships are waiting.', 'Send launches one colony ship and leaves its escorts behind. With several idle ships, each card uses the one that arrives soonest.', 'Sort by max pop, planet type, distance, or ETA. Unscouted systems come last and may have no planet.', 'Scouts on Auto fly to the nearest unexplored star in fuel range each turn, and never two to the same star. Auto all scouts also covers new ones. Turn Auto off, or give the ship an order, to take it back.', 'Fleets lists every ship you own: location, destination, ETA and mix. Sort the list, select several fleets, and send them to one star. Merge joins idle fleets at the same star. Split peels ships into a new idle fleet; send one group this turn or they join again on Next Turn. Idle fleets are marked.', 'Map selects the star on the Control map. OK, Esc, or a tap outside closes the War Room.'],
  },
  design: {
    title: 'Ship Design',
    lines: ['Pick a slot or New, then set hull, systems, weapons, and specials.', 'Drag the ship preview to orbit. Wheel or pinch zooms.', 'Build saves a legal design into one of six slots. Scrap refunds 25% of remaining hulls. Esc closes Design.'],
  },
  tech: {
    title: 'Technology',
    lines: ['Six research sliders always total 100. Locks pin a field.', 'Bulbs fill toward the base cost, then show breakthrough chance.', 'Tap a known or researching tech to read its description and effect.', 'Library opens the encyclopedia of discovered technologies.', 'Equal restores the default split. Esc or OK closes Tech.'],
  },
  library: {
    title: 'Tech Library',
    lines: ['Known technologies are grouped by the six research fields.', 'Search filters by name, field, description, or effect.', 'Tap a tech for the detail panel. Unknown techs stay hidden or show as ???.', 'Esc, OK, Close, or a tap outside the detail panel dismisses it.'],
  },
  races: {
    title: 'Races',
    lines: ['Report shows contacted empires. Audience opens the MOO1 chamber: treaty, trade, tribute, and tech exchange.', 'Spies sets funding and mission. Internal Security spends 0–20%.', 'Esc or OK closes Races. Good Bye leaves Audience.'],
  },
  combat: {
    title: 'Tactical Combat',
    lines: ['Move, then Fire, or Fire then Move. Specials uses cloak, repulsor, stasis, or black-hole gear.', 'Planet inspects the colony. Scan reads a stack’s HP, shields, defenses, speed, weapons, and specials.', 'Wait delays the stack. Retreat leaves the battle. Auto plays the fight on the board; tap Auto or Manual to take control back. Speed cycles 1x / 2x / 4x. A battle report follows every fight. Esc does not abandon combat.'],
  },
}

export function HelpOverlay({ screen, onClose }: { screen: string; onClose: () => void }) {
  const page = HELP[screen] ?? HELP.game!
  return (
    <div className="modal-back" data-testid="help-overlay" onClick={onClose}>
      <div className="modal help-modal" onClick={(event) => event.stopPropagation()}>
        <header>
          <h2>Quick Help · {page.title}</h2>
          <button className="btn" onClick={onClose}>OK</button>
        </header>
        <ul className="help-list">
          {page.lines.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <p className="muted">F1 closes help. Classic MOO1 hotkeys stay available on every Control screen.</p>
      </div>
    </div>
  )
}

