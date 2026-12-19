# Road Plots, Driveway Extensions & Building Variations

Summary of the map-editor and procedural-building improvements added on 2026-12-18.

## 1. Roadside Plot Preview & Populate (`game3d/road-plots.js`, `map-editor.html`)
- Added pure geometry helper `computeRoadPlots(road, options)` and `plotCorners(plot, inset)` in `game3d/road-plots.js`.
- Walks both sides of a road curve and slices empty spaces into oriented, tangent-aligned rectangles (`13m × 12m` default).
- Marks plots as `free`, `blocked` (`building`, `road`, `coastline`, `curve`, `reserved`, `noPool`), or `skipped` (`zoneMode`).
- Strictly **on-demand** in the Map Editor Road Inspector:
  - **Preview plots** (`chkRoadPlotPreview`): renders zone-colored outlines for free plots and red outlines for blocked spots, plus a summary count.
  - **Populate Plots (by Zone)** (`btnPopulatePlots`): fills only free plots using each plot's painted district zone, leaving existing/manual buildings untouched.
- Fixed `generateRoadBuildings` in `map-editor.html`:
  - Checks the **actual** lot center against `zoneAt()` instead of comparing against the estimated `setback + 4` point.
  - Only blocks corner overhang into explicitly `reserved` sites (not neighboring normal 8m district cells).
  - Cleans up rejected trial candidates via `discardTrialRecord()` so skipped lots no longer leak `autoFence: false` entries into `groundSettings.overrides`.
  - Reports skip-reason counts (`building`, `road`, `coastline`, `zone`, `reserved`) in the status bar.

## 2. Road-Alignment Snapping (`game3d/road-plots.js`, `map-editor.html`)
- Added `findNearestRoadFrame(x, z, roads, { maxDist })`.
- Added **Align to road** checkbox (`chkAlignRoad`, default on) in the Objects toolbar.
- Dragging a building rotates it (and its whole lot when **Whole lot (T)** is checked) to the nearest 90° multiple parallel to the closest road within `26m`. Hold `Alt` to bypass temporarily.

## 3. Driveway Extensions & Flared Parking Aprons (`game3d/road-plots.js`, `map-editor.html`, `buildings3d/shop-exterior.js`, `buildings3d/archetypes/parkingLot.js`, `game3d/ground-pads.js`)
- Added `computeDrivewayExtension(fl, fr, fx, fz, roads, options)` to extend `userData.isDriveway` strips straight into curved/angled sidewalk edges with zero grass wedge.
- Added `rebuildDrivewayExtensions()` and `samplePadColorHex()` in `map-editor.html` (handles canvas-textured driveways so extensions match their exact color).
- Added `createFlaredApron()` in `buildings3d/shop-exterior.js` (smooth quadratic Bezier curb-cut apron) and applied it to both integrated shop parking lots and standalone parking lots (`parkingLot.js`).
- Unified parking lot and flared apron asphalt to `#4d535e` (matching `game3d/island.js` road asphalt) with normalized UVs and `polygonOffset` on the apron.
- Lowered and recessed `curb` behind the front opening and skipped road-row wheel stops across the entrance mouth in `shop-exterior.js`.
- Updated `game3d/ground-pads.js` so `userData.parking` and `userData.parkingPart` meshes are clipped **only** against the coastline (`padTerrain(map)`) with `setback: 0`, preventing neighbor Voronoi bisectors or `roadReserve` from slicing parking lots diagonally or pulling them back from the road.

## 4. Auto-Fence Protection (`shared/ground-resolver.js`)
- `allowsAutoFence()` defaults to `false` for commercial storefronts with integrated parking (`footprint.recipe?.commercial?.parking`).
- `autoFenceMask` now subtracts `parkingPolygons` and every commercial building's integrated parking lot + shifted building body across all islands.

## 5. Seeded Building Variations & Sign Cleanup (`buildings3d/variations.js`, `buildings3d/recipes.js`, `buildings3d/house-details.js`, `buildings3d/archetypes/trailers.js`, `buildings3d/archetypes/commercialHall.js`, `buildings3d/archetypes/roadsideStand.js`, `shared/interiors.js`, `game3d/editor-assets.js`)
- Replaced the weak single-step LCG (`1664525`) with a `mulberry32` generator (`createVariationRng`) so sequential map seeds scatter uniformly instead of clustering on the same palette.
- Added `varyPaletteAccents()` for independent roof, awning, and door color mixes across homes and commercial buildings (keeping branded landmarks intact).
- Added `getTrailerVariation(seed, variant)` and updated `buildings3d/archetypes/trailers.js` so trailers/container homes sit mostly on grass with varied roofs, siding, skirts, accents, optional props, and path styles (`steppingStones`, `gravelPath`, `narrowDrive`, `grass`).
- Exported `hasEnterableSign(signText)` from `shared/interiors.js`. Non-enterable filler shops/stands (`DAYBOAT FISH`, `HARDWARE`, `FISH PACKING`, `ICE STORAGE`, `NET & LINE`, etc.) omit loud duplicate rooftop/gable signs.
- Added sign-name pools in `shared/interiors.js` (`GROCERY_SIGN_NAMES`, `DINER_SIGN_NAMES`, `BARBER_SIGN_NAMES`, `SURF_SIGN_NAMES`), registered in `SIGN_INTERIORS`, and wired them into `commercialHall.js` so duplicate shops get distinct names while remaining enterable.
- Added the **7 Eleven Convenience Store** preset (`PRESETS.sevenEleven`, `variant: "sevenEleven"`) in `recipes.js` and `commercialHall.js`, mapped to `"grocery"` in `PRESET_INTERIORS`, with branded colors locked in `editor-assets.js`.
