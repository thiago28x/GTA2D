# Mangrove Bay: street infill and Chapter 2 space

This is the authored Map 2 pass in `data/island-maps/mangrove-bay-2.json`. The original buildings, shoreline, roads, three public walks, piers and boat launch are intact. Road Fill is not the source for this town: it doesn't select Mangrove Bay's native catalog and can use unrelated buildings at unpainted sites.

## What was built

- **Main Street:** fish shack and juice stand on the working west side; porch and veranda homes east of the bridge. Keep bridgeheads open.
- **Cove Ridge Avenue and Cove Loop:** Wash House plus small shop approaches, pots and a side picnic spot. Heronbank Close stays a shared court rather than turning the road head into a building lot.
- **Lowbank Road / Avenue and Dock Row:** two inland homes, one cottage-side path, and a few working-yard details inland of the launch. No buildings over the netwalk or the reed edge. The existing co-op, bait shop and outboard shed remain the working frontage.
- **East Row and Bay Laurel Mews:** mostly the existing houses, with modest porch/verge planting. Buttonwood Run keeps its turnaround and open end.
- **Bayfront Loop, Quietwater Close and Gullhaven Court:** retain the distinct Tideglass/Waterline pocket and the public East Landing approach. Add a side forecourt and small residential details rather than a second signed frontage. Keep the quieter east-side gaps legible as yards and water views.

Seven new building lots, two short footpaths and nineteen small finishing objects. New buildings have explicit empty parking lists to avoid perturbing ambient boat spawns, and no auto-generated fences. No new freestanding signs or new lights. The existing civic plots remain reserved; this pass doesn't pick or place full-size civic buildings. The new audited records have `zone-infill-` or `mb2-east-/mb2-west-` IDs; do not regenerate the old `mb-` dressing to edit them.

## Second pass: build out the empty blocks

The first pass was a start, not the target density. This pass increases enclosed buildings from **44 to 84**. It adds 14 commercial buildings to the western high street and its courts, 10 smaller Lowbank homes, 14 buildings across Hammock and Bayfront, and two civic buildings: Lowbank Police Post and Mangrove Bay Clinic. There are seven new public footpaths or shared courts; the road network is unchanged.

- Cove/Main gets compact, sign-free craft bays in repeated rows rather than generic shops with oversized parking. The Net Mender, Cove Sailcloth and Reed & Paper models are narrow working storefronts with goods on view instead of more signboards.
- Lowbank gets a mix of full cottages, pocket cottages, a trailer and stilt homes, with a few individual gravel entries instead of oversized car pads. Bayfront Heron Walk and Shell Hammock use shared car-free entries.
- The mature groves, water access, turning heads and unbuildable shoreline remain open on purpose. The small channel-side civic reserve is not a dry fire station site; the new police and clinic have physical entrances, but no new dispatch mechanics.
- Empty parking remains explicit on new buildings. Original vehicle and boat positions, existing driveways, dock approaches and the Chapter 2 clearance checks still pass.

## Chapter 2: planning reservations, not gameplay triggers

Coordinates, clear radii and map-object references live in [`data/mangrove-mission-sites.json`](../data/mangrove-mission-sites.json). They do not create NPC spawns, unlocks, mission triggers or payouts. Future missions should bind stable anchors when authored. Do not move an existing mission or NPC on the strength of this file.

| Beat | Place to keep clear |
| --- | --- |
| Carl’s radio | Crooked Post’s quiet dry apron. Keep any eventual radio equipment low, out of the active air lane, with room to walk off the deck. |
| Kai’s fishing and boat tutorial | East Landing public deck and walk up to it. Don’t put a permanent boat in the deck approach. |
| Travis’s loading handoff | Existing Lowbank working yard, using a handcarry route to the public dock. No assumption that a truck fits down the footpath. |
| Mrs. Alvarez’s market stop | Ebb Tide’s porch-side clearing. Do not make it a taxi chapter or block the shop entrance. |
| Ramon’s optional handoff | Daytime street-side meeting near the donut shop. A future bowling mission may choose a different anchor. |
| Redban’s cargo work | Egret Blind handoff, Sawgrass Hook drop flat, East Mouth water recovery and the existing open-water air lane. No seaplane or permanent cargo spawned by this pass. |

Crooked Post, Egret and Sawgrass Hook have separate protected no-build cells; Travis uses the already protected working yard. The public pier and shop clearings retain their current zoning and are checked as clearances rather than painting a protect rectangle across neighboring frontage. Boat/flight safeguards: [Sawgrass Cut](MANGROVE_SAWGRASS.md).

## Regression checks

`bun test server/test/mangrove-town-infill.test.js server/test/mangrove-sawgrass.test.js server/test/story-crossing.test.js server/test/ground-pads.test.js`

The new tests cover building connectors, unchanged seeded parked vehicles, planning-site clearances and dry approach paths. The Sawgrass tests cover the two channels, an accessible Egret airboat, both directions of seaplane takeoff and landing, and the clear cargo drop pass.
