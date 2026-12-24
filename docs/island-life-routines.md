# Island life: outdoor routines

Vice Key, Mangrove Bay and Rust Harbor layer small activities onto pedestrian
life. There is no new collectible, reward, relationship progression or economy
entry. Existing authored/painted actors keep their authored choices.

| Island | Examples | Map inputs |
|---|---|---|
| Vice Key | Sunbathe by the surf, stretch, retake a bad selfie, study a shop window, sip coffee, gossip or dance off after dark | Sand routes, beachfront furnishings, real retail fronts, cafés and fishing piers |
| Mangrove Bay | Watch a bird, fish from a bank, fiddle with bait, mend a net, or check the water by lantern after dark | Fishing docks' dry landings, real bait and gear objects, gravel walks and storefronts |
| Rust Harbor | Clipboard counts, late flashlight inspections, a bench nap or coffee break, a coin toss, pawn-shop browsing | Warehouse/repair yards, diners, markets, real bench seats and canal walks |

Activities start in their time window and selected nearby pockets, with
chance/cooldowns and a strict room budget. A district's first usable spot of each kind is considered before adding extra choices to a crowded district. Fishing requires dry footing and genuinely open water in front of the actor. Rust Harbor retains up to two ordinary shift locals within the existing nighttime cap; Mangrove retains one waterfront local. Vice's crowd mix remains unchanged after dark. Returning later or on a different
route can reveal different people doing different things. Dialogue is brief
overhead-only, localized (EN, PT-BR, ES, IT) and scarce. It is suppressed in
missions, interiors, when driving, in a companion party or when pursued.

## Architecture

- `shared/ambient-life-activities.js`: activity profiles by role, venue and clock.
- `shared/ambient-life-habitats.js`: once-per-room map-derived spots. Checks
  actual ground, road/turn safety, parking, authoring overrides, door and
  obstacle clearance. Missing/blocked objects are skipped. Routes are short
  sampled walk-up detours, not a second city navmesh. Actors yield to parked or stopped vehicles and to on-foot players.
- `shared/ambient-life.js`: room-owned reservation and timing. Reserve one or
  two real nearby civilians; walk over, perform, then return to the original
  position/routine. Claims, death, driving, party solicitation, pursuit, and
  real pedestrian reactions take priority. No added pedestrian count or new
  wire tuple fields. At room boot a few generic walkers can be assigned to
  local foot loops around otherwise disconnected working waterfront/yard sites.
- `game3d/ambient-life-pose.js`: reusable existing rig pivots; temporary cup,
  clipboard, shopping bag, binoculars, towel, bait tin, hand-tracked net
  strand and fishing rod props are visual
  only and disposed with the activity. The same snapshot-fed renderer is used
  by solo and online play.
- `shared/ambient-bench.js` and `game3d/ambient-bench-pose.js`: Rust benches and the existing picnic
  tables use the same slat height as the actual rendered asset. Approach from the
  open side, reserve one seat, back onto it with networked XZ, then stand
  before returning. The articulated knee pose adapts to the bench height.
  A moved, deleted, blocked or nonstandard-height bench remains decoration
  rather than forcing NPCs into a bad seat. Other actors keep their usual rig.
- `game3d/ambient-interior-browse.js`: existing grocery/surf patrons inspect
  small cosmetic samples and return to idle. One compares bakery stock,
  another checks a carton label, and the surf shopper compares boards and
  turns a box of wax. Their authored locations,
  collisions, dialogue and inventory are unchanged. The preview in
  `npcs3d/index.html` → Emote viewer → World routines uses these same meshes
  and clips. It cannot start live routines or affect any save.

## QA and boundaries

Focused test command:

    bun test server/test/{ambient-life,npc-manager,beach-routes,authored-population,night-workers,reliability-snapshot-frame,interior-service}.test.js game3d/{ambient-life-pose,ambient-interior-browse}.test.js

Actual-map coverage validates the three regions' current semantic assets and
safe footprints rather than pinning incidental object counts or coordinates.
Synthetic tests cover blocked routes/parking, time gating, partner interruption,
unchanged actor state, limited chatter and costume render bounds. The standard
game bundle compiles. No release deployment or live account data was used.
A six-panel staged local Chromium review used the real outdoor NPC renderer,
existing stage props and grocery interior, not production. It led to fixes
for a floating fishing bobber, towels intersecting loungers, night lens
readability, and a coin arc that was hidden at the game's camera angle.
The existing NPC Studio preview was also checked with Spanish selected.
Separate local contact sheets checked actual seated Rust benches, two sizes
of authored beach towel, picnic seating and distinct dock/indoor poses. Tests
cover the clear approaches, posture, exclusivity, interruptions and release.
The real room broadcast does not deliver any outdoor snapshot to a private
home or date interior. The renderer also disposes props from its last
outdoor snapshot while hidden instead of animating them in the background.

## Reproducible coverage and CPU spot checks

Run `bun scripts/audit-island-life.mjs` for actual map assets and three
deterministic seeds. Set a region ID argument to check one map. Four survey
observers sample different neighborhoods every 35 simulated seconds; noise,
collision and corresponding room-budget edge cases are covered separately by
the unit tests. Each line reports a single 62.5-second trial at each listed
time, repeated for three seeds. There is no server, auth, live service, save
data or simulated traffic involved.

| Map | Day observed by seed | Late observed by seed | Deep night by seed | NPC simulation p50, off → on | p95, off → on |
|---|---:|---:|---:|---:|---:|
| Vice Key | 15 / 16 / 18 | 6 / 3 / 4 | 0 / 0 / 1 | .100 → .107 ms | .134 → .175 ms |
| Mangrove Bay | 17 / 18 / 19 | 4 / 5 / 3 | 2 / 2 / 2 | .017 → .018 ms | .019 → .038 ms |
| Rust Harbor | 16 / 10 / 11 | 4 / 2 / 1 | 4 / 2 / 1 | .177 → .201 ms | .224 → .320 ms |

Example CPU timing is the median across runs of each run's percentile, with
the canonical collider indices enabled and only the ambient layer toggled.
It is not whole-room/network timing, a client FPS claim or a guarantee on
specific hardware. That survey saw 22 Mangrove fishing episodes across
dawn/day/after-work, six Mangrove lantern checks in the late trials, and
five uses of existing Vice umbrella towels across midday and after-work. Vice is intentionally quiet past midnight; don't solve
that by flooding the island with shift characters or dialogue.

Quest-locked NPCs, authored crowds, map files, inventory, and named
characters are unchanged. On a tiny, blocked or dark patch, a scene may not
happen at all. Existing shops and waterfront scenery remain intact.
