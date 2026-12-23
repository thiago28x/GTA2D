# Population editor

Open Map Editor → **Population**. Existing pedestrian controls live in **Roads**.
Nothing is placed on existing maps automatically.

- **Place:** pick an appearance (e.g. Club Bouncer), active hours, behavior and facing angle. Click **Place actor**, then click once per actor on clear ground. Select a pin or its list entry to edit, move or delete it. Heading 0° faces south (+Z), 90° east.
- **Paint:** choose an individual preset or a mix (bikini beachgoers, club crowd, dock workers, tourists). Set actors per 16 m cell and brush radius, then drag. Shift or Erase brush removes cells on the current layer. 0 people is an explicit no-ambient-spawn area; erase restores ordinary automatic behavior.
- **Live preview:** Actual game NPC and wildlife meshes appear immediately, even with movement paused. Play/Pause movement animates or freezes them; optional Dots identify yellow automatic pedestrians, orange authored people, green wildlife. Day/Night uses the same game clock split. The count reports active, invalid/blocked and capped sites; authored markers stay visible even when the simulation is paused. Optional Routes marks sidewalk/shore routes. The editor instances NPC rigs by preset to share geometry/paint; wildlife remains instanced by species. The brush is one undo step per stroke. Save File and reload the game; map saves use the existing guarded revision system.

## Spawn rules

The optional `population` map field contains exact anchors plus separate human and wildlife paint grids. Unpainted maps keep their existing population. Painted people cells replace road and beach **spawn sites**, not pedestrian routes: passing pedestrians and police can still walk through. Their designated hours may leave a zone empty when inactive. Authored people reserve room within the road civilian limit where possible; exact placements can still work with automatic roads disabled. A separate hard cap of 120 authored people and 48 wildlife prevents large paint strokes from overwhelming the room. Anchors take priority; invalid (e.g. inside buildings) sites are skipped rather than relocated elsewhere. Exact placements cannot be placed on blocked terrain; beach zones use the normal layout collision data.

Wildlife uses a separate authoritative decorative population and existing interest-filtered snapshot transport. Animals cannot currently be talked to, ridden, hit, hunted or used for mission/economy rewards; locomotion is a simple bounded wander, with no rig or combat. Alligators may enter water, while dogs and deer stay on land. Species use meter-scale, vertex-colored, single-primitive GLBs (1,440 / 1,038 / 1,280 triangles), loaded only when needed and GPU-instanced by species. No separate texture downloads.

Tests: `bun test server/test/authored-population.test.js server/test/sidewalk-routes.test.js server/test/beach-routes.test.js server/test/night-workers.test.js server/test/npc-manager.test.js server/test/reliability-snapshot-frame.test.js`.
