# Island life: outdoor routines

Vice Key, Mangrove Bay and Rust Harbor layer small activities onto pedestrian
life. There is no new collectible, reward, relationship progression or economy
entry. Existing authored/painted actors keep their authored choices.

| Island | Examples | Map inputs |
|---|---|---|
| Vice Key | Sunbathe by the surf, shake out a stubborn sunscreen tube, stretch, retake a bad selfie, study a shop window, sip coffee, gossip or dance off after dark | Sand routes, beachfront furnishings, real retail fronts, cafés and fishing piers |
| Mangrove Bay | Watch a bird, fish from a bank, fiddle with bait, mend a net, shoo the same mosquito twice, or check the water by lantern after dark | Fishing docks' dry landings, real bait and gear objects, gravel walks and storefronts |
| Rust Harbor | Clipboard counts, the lunchbox's lonely pickle, late flashlight inspections, a bench nap or coffee break, a coin toss, pawn-shop browsing | Warehouse/repair yards, diners, markets, real bench seats and canal walks |

Activities start in their time window and selected nearby pockets, with
chance/cooldowns and a strict room budget. A district's first usable spot of each kind is considered before adding extra choices to a crowded district. Fishing requires dry footing and genuinely open water in front of the actor. Rust Harbor retains up to two ordinary shift locals within the existing nighttime cap; Mangrove retains one waterfront local. Vice's crowd mix remains unchanged after dark. Returning later or on a different
route can reveal different people doing different things. Dialogue is brief
overhead-only, localized (EN, PT-BR, ES, IT) and scarce. It is suppressed in
missions, interiors, when driving, in a companion party or when pursued.
An exchange gets one chance only after an on-foot observer is close enough
and has a clear line of sight. This avoids spending the line down the block,
repeating it as a player comes and goes, or playing it through a wall.
The listener cooldown still imposes at least 31 seconds between lines.

## Architecture

- `shared/ambient-life-activities.js`: activity profiles by role, venue and clock.
- `shared/ambient-life-habitats.js`: map-derived spots shared only across
  canonical server rooms on the same validated layout. Checks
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
- `game3d/ambient-island-small-props.js`: sunscreen, mosquito and lunchbox
  use short windows instead of replaying everywhere all day. The sunscreen
  hand tracks the actor's cheek; the other hand steadies the bottle. A
  hinged lunchbox follows the wrist and the free hand meets the real latch.
  Only those two hand-contact scenes request a two-bone street rig. The
  mosquito is a temporary pose detail, not wildlife, a collectible or loot.
- `game3d/ambient-colored-boxes.js`: rigid prop faces share one
  vertex-colored mesh, with a separate movable lunchbox lid. Six poses'
  separate prop meshes drop from 34 to 7 overall, retaining all 408
  triangles. A direct before/after Chromium render of sunscreen, open
  lunchbox, clipboard and receipt changed zero pixels in each 292×260
  view; measured draw calls for those complete local preview frames
  went 179→173, 135→119, 143→133 and 143→133. That's draw submission,
  not a game FPS number.
- `shared/ambient-retail.js`: Laurel Bay Outfitters, Mudlark Bait & Ice and
  Deadbolt Pawn have their own localized jokes. A solo walker can compare a
  receipt with the posted price; two walkers may disagree about the deal
  if both routes fit. The receipt is cosmetic. No purchase or shopkeeper
  interaction is simulated. At most one existing walker can use a local
  market loop if the sidewalk does not reliably serve the storefront.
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
An isolated Chromium pass also loaded the actual Solo game on all three
maps and used its localhost player/camera hook to look from valid walking
positions. A real nearby snapshot showed a Sundial Cove umbrella lounger,
a worker mending a net beside Mangrove's working-yard racks, and a Harbor
clipboard round in front of Harrow Shop. QA held the time and stepped the
room clock forward; no actor was placed, assigned a test pose or awarded
anything. The real-world camera pass immediately caught shots hidden
behind the player avatar or props; repositioned views make the scenes legible.
The optional browser audit can repeat this with a disposable profile:

    CHROMIUM_BIN=/path/to/chromium bun scripts/audit-island-life-browser.mjs mangrove-bay-2 retail review.png

The default mode looks for each island's signature scene. Retail mode
verified a naturally scheduled receipt check at Mudlark Bait & Ice and
Deadbolt Pawn in the real game. The short Vice Key boutique probe did not
see a receipt check; exact authored positions, the solo/pair state machine,
and the conversation hints were tested separately. A missed encounter is
not a boot failure and does not imply that every walk will show the scene.
Actual local Chrome also rendered a seeded Vice shoreline quip in PT-BR
and Spanish. With the quip on screen, the real keyboard E action opened
the normal portrait conversation and removed the incidental line.
The real room broadcast does not deliver any outdoor snapshot to a private
home or date interior. The renderer also disposes props from its last
outdoor snapshot while hidden instead of animating them in the background.
An isolated two-WebSocket test verifies that ordinary clients receive the
same live actor row and a player who actually goes through a grocery door
stops receiving outdoor snapshots while the remaining observer still does.
Direct conversations and gameplay prompts suppress scenery lines, rather
than replaying them when the player closes the conversation. The scene
planner avoids authored mission positions and reserved story building
aprons. Normal foot traffic remains unchanged in those areas.
Actual browser review caught an optional pair lingering on unconfigured
parking paint at Gator Gal's. The full drive-through and standalone parking
prefabs now supply their exact asphalt dimensions to the linger checks,
including rotated/scaled placements. This does not create a new wall or
prohibit pedestrian crossings; it only keeps routine stops off car aisles.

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
| Vice Key | 15 / 16 / 18 | 6 / 3 / 4 | 0 / 0 / 1 | .102 → .109 ms | .123 → .166 ms |
| Mangrove Bay | 17 / 18 / 19 | 4 / 5 / 3 | 2 / 2 / 2 | .017 → .017 ms | .018 → .033 ms |
| Rust Harbor | 16 / 10 / 12 | 4 / 2 / 1 | 4 / 2 / 1 | .169 → .191 ms | .199 → .289 ms |

Example CPU timing is the median across runs of each run's percentile, with
the canonical collider indices enabled and only the ambient layer toggled.
It is not whole-room/network timing, a client FPS claim or a guarantee on
specific hardware. That survey saw 23 Mangrove fishing episodes across
dawn/day/after-work, six Mangrove lantern checks in the late trials, and
five uses of existing Vice umbrella towels across midday and after-work.
The three smallest new scenes were intentionally rare: three sunscreen
stops, five swats, and one lunchbox reveal across those trials. Vice is
intentionally quiet past midnight; don't solve that by flooding the island
with shift characters or dialogue.

Quest-locked NPCs, authored crowds, map files, inventory, and named
characters are unchanged. On a tiny, blocked or dark patch, a scene may not
happen at all. Existing shops and waterfront scenery remain intact.


## Traveling through the world

Use `bun scripts/audit-travel-ambient-life.mjs` to replay short sections of
actual authored streets in isolated game rooms. It uses the real room tick,
NPC logic, vehicle observer mode and wall visibility check; positions along
the road are scripted, not a vehicle handling test. Each island has three
independent route types, tested both ways at midday/after-work and at foot,
cruising and brisk speed (1.55, 10 and 16.1 m/s). An encounter means a
performing scene within 24m and visible through the room's collision shells
for at least 0.8 seconds of sampling, not just an NPC walking to a spot.
It is a scripted visibility audit, not a count of what every camera sees.

| Map | Foot, before → after | Cruise, before → after | Brisk, before → after |
|---|---:|---:|---:|
| Vice Key | 8 → 8 | 1 → 5 | 0 → 1 |
| Mangrove Bay | 8 → 8 | 2 → 2 | 0 → 0 |
| Rust Harbor | 10 → 10 | 4 → 3 | 0 → 3 |

The original viewer radius often discovered a venue too late for an NPC to
finish approaching while the driver passed. The lead is now bounded and
ahead-only for ordinary urban speeds. It does not increase the two nearby
planned scenes per observer or the nine-scene room budget. Fast traffic,
missions, quiet parties, boats, aircraft and private interiors don't initiate extra
scenes. Mangrove's short streets remain deliberately sparse at brisk speed.
With thirty real room participants (mixed moving/quiet/private roles),
`--stress` recorded a peak of 9/8/9 simultaneous scenes in Vice/Mangrove/
Rust, and 10/8/10 unique reserved actors (pairs reserve two), no duplicates.
The measured whole-tick p95 with routines was .85/.25/1.67 ms on the cloud
fixture, not a client FPS number or a performance guarantee.

`bun scripts/audit-travel-ambient-life.mjs --mixed-soak` adds 30 normal
traffic vehicles to the 30 scripted room participants and follows those
rooms for three simulated minutes each. At 87.5 seconds, all remaining
public observers become quiet for 25 seconds. In all three maps the
outdoor reservations drained and new scenes could start after the quiet
period. Across two runs the maximum simultaneous scenes were 9/9/8,
with 10–11/9/9 distinct reserved NPCs and no duplicate reservation.
The two mixed runs had no incidental lines; the separate paused-foot
audit above verifies positive delivery to eligible listeners.

### Longer cadence pass

Run `bun scripts/audit-ambient-cadence.mjs --minutes=3` to spend three
simulated minutes in each time/speed combination, visiting three real
streets per island. Unlike the short steering probe, this run uses the
normal traffic count and authored parked vehicles. It counts an encounter
only after four consecutive nearby, unobstructed 0.20-second samples.
The observer's positions are scripted, so this is not an input, vehicle
handling or FPS test.

| Island | Day (foot / cruise / brisk) | Dusk | Night | After midnight | Peak nearby |
|---|---:|---:|---:|---:|---:|
| Vice Key | 5 / 5 / 5 | 4 / 6 / 5 | 1 / 0 / 0 | 1 / 0 / 0 | 2 |
| Mangrove Bay | 4 / 8 / 6 | 5 / 6 / 6 | 0 / 1 / 1 | 0 / 1 / 1 | 2 |
| Rust Harbor | 5 / 4 / 3 | 5 / 4 / 3 | 2 / 1 / 0 | 2 / 1 / 0 | 2 |

The sample found long ordinary gaps: 35–159 seconds even on some routes
that did see activity in daylight or at dusk. It caught a Vice receipt
check in Vice's longer run even though the shorter browser probe did not.
By night the Vice foot passes saw one coin toss each, Mangrove's observed
late scenes were lanterns, and Rust's were coffee breaks or night
inspections. None of the Vice nighttime driving passes saw a vignette.
This is more useful than tuning every neighborhood to guarantee a scene
on every pass.

The matching `--linger` mode stands on three clear public aprons instead
of driving or walking a circuit. After moving the optional line into an
actual listening window, separate three-minute day/night trials yielded
3/1 Vice Key lines, 2/0 Mangrove lines, and 3/1 Harbor lines. Both real
mission-freeze and companion-quiet controls got zero scenes and lines on
every island. The audit also rejects any driver's line or two lines within
the listener cooldown.

**Good places to walk through for a quick visual check:**

- Vice Key: Seagrape Crescent toward the coast and Sundial Lookout for sand,
  towels and picnic props, or Aster Coast Road/Myrtle Loop for storefronts.
- Mangrove Bay: Dock Row's dry dock approaches for bait and net activity,
  then Cove Ridge Avenue or Bayfront Loop for the quiet picnic and bird
  moments. The lantern is a late-night chance encounter.
- Rust Harbor: Grayside Boulevard for waterfront breaks, Electric Avenue
  for the shops, Freightway and the North Steps area for shift workers
  and public bench rests.

The audit derives the sampled sections from nearby eligible fixtures; these
are street/area names, not fixed quest markers or guaranteed spawns. Rotation
and deletion tests rebuild the actual layout with an edited copy of a bench
and umbrella. A valid rotated prop gets the new pose and approach; a blocked
or removed prop cannot leave an old active anchor behind. Worlds already in
use retain the map revision that they were loaded with until the normal
room reload.

## Opening additional rooms

The server reuses static layout and routine geometry when it opens multiple
rooms on the same validated map revision. The map object and exact immutable
collider array identify that geometry, not the island name. Each room still
owns its own pedestrians, furniture reservations, parked vehicles, doors and
timers. An editor save uses a new map identity and rebuilds the static layout;
mutable test/editor overrides do not share it. This avoids rebuilding the
full storefront and shoreline sample set when a second room fills, while
leaving the first build and live choreography unchanged.

Sidewalk setup also uses the already registered static collider broad
phase. The original swept-box comparisons still decide whether each
segment fits. Collider overrides and mutable editor layouts use the
unindexed path, and all ten maps produced byte-for-byte identical routes.
An authored walker starting exactly at a node uses the first matching
node without scanning the remaining network; tied nodes keep their
original order and filtered lookups retain the ordinary scan.

Run `bun scripts/benchmark-sidewalk-routes.mjs` to compare the exact
unindexed and indexed solvers. In one ten-sample median run, the Rust
route calculation took 12.52 ms without the index, 1.81 ms with a cold
index, and 1.63 ms with the index already built. Vice was 3.12 / 1.12 /
.92 ms; Mangrove was .35 / .28 / .23 ms. Four hundred exact spawn-point
queries at Rust took 18.93 ms with the full scan and 9.99 ms with the
early match. These are local CPU measurements for just these functions,
not total room startup time or a client frame-rate result.
