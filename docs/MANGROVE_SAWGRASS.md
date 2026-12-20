# Mangrove Bay: Sawgrass Cut

Three low marsh banks sit in the open water south of Dock Row and East Landing. The north passage goes by Egret Blind Landing, the main passage bends between the inner hook and Crooked Post Landing, and the east mouth links both to open water. An airboat is moored at the Egret berth in the current saved map's seeded pier layout. Sawgrass fans use one 60-triangle mesh each, with no new textures or shadow pass. Both wooden landings are walkable, and the reeds, piers, and props are ordinary Map Editor assets.

The wet bank is dressed with anchored rushes just offshore, with sparse floating leaves in quiet pockets. Both are non-solid and can be placed in open water from the Piers & Docks palette. The wilder waterline reads as wet silt instead of a continuous strip of beach sand; this changes the existing shoreline's color, not its shape. Gameplay combines the plants into 12 m static culling cells without a new render/shadow pass.

No roads, existing piers, launch ramps, zoning, or story bindings were moved. The Lowbank tint is unchanged. New water coloration is local to the marsh; the water has the usual game surface (Y = -0.74 m), with no simulated underwater depth or new bottom collisions. The low bank tops remain at Y = 0. The two cuts are approximately 7–12 m and 8–15 m wide between their banks where both sides overlap (cross-sections at 1 m intervals or less), excluding visual reeds. Boat physics still uses the existing shoreline and dock collision rules.

## Future mission staging (world X, Z; Z is Map Y in the editor)

| Spot | Coordinates | Use |
| --- | --- | --- |
| Egret Blind Landing | pier at (69.75, 65.6); dry apron at (70, 72) | Walkable transfer from an airboat to a dry handoff. Nose of the pier points toward the island's open southern bay, away from the inner cuts. |
| Sawgrass Hook | (84.4, 92.4) | Low, clear sand flat above the main cut. A future aerial drop can approach west–east from water at cruise height; recover from the waterline or divert to Egret. No landing in this cut. |
| East mouth | (104, 101) | Open-water recovery or turn point for a small boat; a future floating crate can go here instead of on a bank. |
| Crooked Post Landing | pier at (47.35, 110.4) | Secondary boat-accessible handoff. Its deck points out west rather than into the main through channel. |
| Open-water air lane | X -22 to 160, Z 122 to 146; centerline Z 134 | Keep clear of docks, future props and traffic. Test the usual seaplane takeoff and water landing in both directions; do not use the reed cuts as runways. |

The ship-ready part is the water and the approach, not the cargo gameplay. This map does not introduce a permanent seaplane, mission triggers, cargo entities, or alligators. Big trees, tall beacons, or permanent planes should not be added to the air lane or the two small handoff flats. If reshaping the shore later, run `bun test server/test/mangrove-sawgrass.test.js` again.
