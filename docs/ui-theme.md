# Player UI theme + unified mission UI

Reference art: `reference art/UI/` (Ricky's Repo menu, JOB DONE receipt,
Brian dialogue). One theme synthesizes all three:

- Cream paper panels, thick ink-navy outlines, hard offset shadows.
  No black-glass / translucent-dark panels in player UI.
- Hot pink + teal checker strips on panel tops and name tabs.
- Yellow/orange/red retro speed stripes under display headings.
- Chunky italic display headings (Arial Black stack, no webfonts, so
  offline/local play keeps working) with layered offset shadows.
- Slanted parallelogram buttons: ink by default, bright yellow selected,
  pink for destructive/primary emphasis.

## Where it lives

`css/theme.css` is the single shared theme. `game.html`, `lobby.html` and
`setup.html` link it after their inline styles and carry a body class
(`th-game`, `th-lobby`, `th-setup`) that scopes the overrides. It defines
the palette as `--th-*` variables plus reusable components (`.th-panel`,
`.th-btn`, `.th-heading`, `.th-chip`, checker strip, receipt, dialogue).
`admin.html` (internal tool) and `landing.html` (marketing) do not load it.
Note: `css/` is in the server's static allowlist (`PUBLIC_STATIC_DIRS`);
new top-level asset dirs are not served until added there.

JS-built surfaces use theme classes instead of inline styles:
NPC dialogue/contacts (`game3d/npc-ui.js`), crime popups + level-up toast
(`game3d/crime-ui.js`), nameplates (`game3d/nametag.js`), weapon wheel
(its injected stylesheet in `game3d/weapon-wheel.js`).

## Unified mission UI

Every mission type (contracts, taxi fares, future storyline/repo jobs)
uses the same components from `game3d/mission-ui.js`, styled in
`css/theme.css`. Mission logic/rewards stay in `shared/missions.js` and
`server/services/mission-service.js`; this layer is presentation only.

- **Status language** (`MISSION_STATUS`): Available, In progress, On a
  job, Saving payout, Completed, Failed, Dropped, Locked — same chips
  (`.mission-chip.is-*`) and colors on cards and tracker. Kind chips:
  Taxi (teal) / Contract (pink), derived from the title prefix.
- **Offer/list card** (`missionCard`): checker strip, giver portrait +
  name, kind/status chips, title, briefing, navy payout bar
  (Payout/Saving/Collected), slanted Start/Replay/Abandon button.
- **Objective notice** (`MissionHUD` banner): title, objective, and a
  countdown for timed objectives. It hides after 6.5 seconds and returns
  for a new objective or outcome, not for each countdown update. Tap
  **Current Mission** or press **J** to find the live objective at the
  top of the existing Missions tab; there is no second saved run.
  Minimap route is pink with a cream casing (`game3d/mission-nav.js`);
  objective marker is yellow (pickup) / pink (destination)
  (`game3d/mission-world.js`).
- **Completion receipt**: JOB DONE cream receipt (checker strip, huge
  pink heading, dashed divider, navy PAID bar with yellow amount,
  zigzag bottom) fires on every completion transition, whatever the
  mission type. First-clear cash shows `PAID $X`; repeat completions
  show `CRIME PTS / BANKED` (cash is first-clear only).
- **Failure/dropped**: same receipt component, JOB FAILED (red) /
  JOB DROPPED (orange) variants with $0 payout bar.

New mission types inherit all of this by feeding the same state shape
(`catalog` entries with giver/title/briefing/rewardCash/completed/
rewardPending + `run` with status/stepIndex/stepCount/objective/
remainingSec) into `MissionHUD`.
