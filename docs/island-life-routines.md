# Island life: outdoor routines

Vice Key, Mangrove Bay and Rust Harbor layer small activities onto pedestrian
life. There is no new collectible, reward, relationship progression or economy
entry. Existing authored/painted actors keep their authored choices.

| Island | Examples | Map inputs |
|---|---|---|
| Vice Key | Sunbathe by the surf, stretch, retake a bad selfie, study a shop window, sip coffee, gossip or dance off after dark | Sand routes, beachfront furnishings, real retail fronts, cafés and fishing piers |
| Mangrove Bay | Watch a bird, fish from a bank, fiddle with bait, mend a net, stop for a snack | Fishing docks' dry landings, real bait and gear objects, gravel walks and storefronts |
| Rust Harbor | Clipboard counts, flashlight inspections, nodding off on break, flipping a coin, pawn-shop browsing or grumbling about work | Warehouse/repair yards, diners, markets, benches and canal walks |

Activities start in their time window and selected nearby pockets, with
chance/cooldowns and a strict room budget. A district's first usable spot of each kind is considered before adding extra choices to a crowded district. Fishing requires dry footing and genuinely open water in front of the actor. Rust Harbor retains up to two ordinary shift locals within the existing nighttime cap. Returning later or on a different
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
  clipboard, shopping bag, binoculars, towel and fishing rod props are visual
  only and disposed with the activity. The same snapshot-fed renderer is used
  by solo and online play.

## QA and boundaries

Focused test command:

    bun test server/test/{ambient-life,npc-manager,beach-routes,authored-population,night-workers,reliability-snapshot-frame}.test.js game3d/ambient-life-pose.test.js

Actual-map coverage validates the three regions' current semantic assets and
safe footprints rather than pinning incidental object counts or coordinates.
Synthetic tests cover blocked routes/parking, time gating, partner interruption,
unchanged actor state, limited chatter and costume render bounds. The standard
game bundle compiles. No release deployment or live account data was used.
This layer does not change existing indoor customer behavior, quest-locked
NPCs, map files, or named characters. On a tiny/blocked/dark patch, a scene may
not happen at all. Existing foot paths, shops, authored crowds and waterfront
scenery remain intact.
