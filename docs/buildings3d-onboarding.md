# `buildings3d/` onboarding — the procedural building pipeline

Read this before changing anything under `buildings3d/` or the code that imports it.

## Why this document exists

`README.md` lists the folder structure and `docs/architecture.md` is an early technical
handoff. That handoff describes a 2D-billboard approach ("construções ... são
sprites/billboards 2D"); the shipped implementation is **real 3D geometry generated in
code**. Nothing in the repo explains the current data flow, the tradeoffs, or the
sharp edges. This file fills that gap.

The single most important fact:

> `buildings3d/` is **not just a demo viewer**. It is the asset generator for the game,
> the map editor, and the island layout. A change to an archetype or palette changes
> every building in the game.

## Running the studio

```bash
bun install        # once
bun run dev        # launcher serves site + API + multiplayer on one port
```

Open `http://localhost:5173/models.html` (or the port the launcher printed).
On Windows you can double-click `dev-servers.bat` instead.

**Furniture** is the third tab in the Models Studio catalog. Search by item name,
category or room, then select an item to orbit its mesh and compare the authored
variants. The tab is derived from `shared/home-prop-catalog.js` and the actual
home and service room plans. It calls the same mesh builders as the game.
A link like `models.html#furniture:workbench` opens a particular item. Pieces
built into bespoke older shop/bar scenes still live in their room previews.

There is **no build step**, but there is also **no `file://` support**: the pages use
ES modules and an import map, so they must be served over HTTP. `server/index.js`
explicitly whitelists `buildings3d/` as a static directory.

Three.js is loaded at runtime from `https://unpkg.com/three@0.170.0/build/three.module.js`
via an import map in each HTML entry point (`buildings3d`, `cars3d`, `npcs3d`, `game`,
`map-editor`, `setup`). There is no vendored copy and no lockfile for it. Offline or a
CDN outage breaks every page, not just this viewer.

## Mental model

```
recipes.js          archetypes/*.js         generator.js          renderer.js
  PRESETS      ──►    buildBungalow(...)  ─►  { group,      ─►   low-res color pass
  PALETTES           buildStiltHouse(...)     dispose }          low-res normal pass
  seed → recipe      ... 9 builders                              depth/normal outline
                                                                → fullscreen composite
        ▲                                                              ▲
        │                                                              │
   viewer.js (UI: presets, seed, toggles, sliders)          index.html (canvas + panel)
```

A **recipe** is plain JSON. An **archetype builder** turns a recipe into a `THREE.Group`.
`buildProceduralHouse()` dispatches to the right builder and returns `{ group, dispose }`.
The renderer does not know what a house is; it just renders whatever group it is given.

Same call path is used by:

- `game3d/world.js` — populates the island blocks
- `game3d/editor-assets.js` — map editor placement
- `shared/island-layout.js` — fixed seeds for the ~30 lots in Vice Key
- `game3d/island.js`, `game3d/pier.js`, `game3d/foliage.js` — import shared textures and geometry helpers

## File map

| File | Role |
| --- | --- |
| `index.html` | Canvas + control panel. Loads `viewer.js` as a module. |
| `viewer.js` | UI wiring. Populates dropdowns, rebuilds on change, owns the current recipe. |
| `recipes.js` | `PALETTES`, `BUILDING_CATEGORIES`, `PRESETS`, `generateRecipeFromSeed()`. ~1040 lines. |
| `generator.js` | Archetype registry + `buildProceduralHouse()` + `dispose()`. Thin dispatcher. |
| `renderer.js` | `PixelBuildingRenderer`: orthographic iso camera, lights, render targets, outline shader, pointer controls. |
| `textures.js` | Procedural canvas textures (siding, shingles, corrugation, signs) with `NearestFilter`. |
| `geometry.js` | World-space UV boxes, gable/hip/lean-to roofs, stairs, railings. |
| `props.js` | Windows, doors, AC units, awnings, chimneys, signs, yard clutter. |
| `archetypes/` | One module per building type; each owns its own geometry. |

Archetype builders and their rough size:

| Archetype | Builder | Seed-generatable? |
| --- | --- | --- |
| `bungalow` | `bungalow.js` (260) | yes |
| `porchCottage` | `porchCottage.js` (239) | yes |
| `stiltHouse` | `stiltHouse.js` (356) | yes |
| `roadsideStand` | `roadsideStand.js` (187) | yes |
| `commercialHall` | `commercialHall.js` (263) | yes |
| `mobileHome` | `mobileHome.js` (114) | yes |
| `redbanMarina` | `redbanMarina.js` (648) | preset-only |
| `parkingLot` | `parkingLot.js` (109) | preset-only |
| `civicStation` | `civicStation.js` (220) | preset-only |

`generateRecipeFromSeed()` only knows the six seed-generatable archetypes; the other
three exist only as hand-authored presets. A new archetype must be added to
`ARCHETYPE_BUILDERS` in `generator.js` and to the seed generator if it should be randomizable.

## Recipe anatomy

Recipes are data, not classes. `PRESETS.ref6` is the canonical example:

```js
{
  archetype: "bungalow",
  category: "houses",
  label: "Ref #6 — Coastal Bungalow",
  seed: 606,
  palette: PALETTES.ref6Coastal,
  mainWing: { width, depth, wallHeight, roofHeight, ridgeAxis },
  sideWing: { enabled, width, depth, wallHeight, roofHeight, offsetZ },
  carport:  { enabled, width, depth, height },
  roofStyle: "shingles",          // or "corrugated"
  features: { doorAwning, shutteredBay, acUnit, skylight, chimney,
              roofVent, tvAntenna, waterTank, pottedShrubs, mailbox, yardBase },
}
```

Fields are convention, not a formal schema: each archetype reads the sub-object it
expects (`cottage`, `stilt`, `stand`, `commercial`, `mobile`, ...). There is no validator
beyond `server/test/buildings-and-parking.test.js`, which checks that presets exist and
are shaped correctly.

`generateRecipeFromSeed(seed, archetype)` is deterministic: same seed + archetype always
produces the same recipe. `island-layout.js` relies on this with hard-coded seeds.

## How the pixel look is achieved

`renderer.js` renders the scene twice into low-resolution `WebGLRenderTarget`s
(nearest-filtered, sized `canvas / pixelScale`):

1. **Color pass** — normal shaded scene, with a `DepthTexture` attached.
2. **Normal pass** — `scene.overrideMaterial = MeshNormalMaterial`, for crease edges.
3. **Composite pass** — a fullscreen quad runs a custom GLSL shader that converts linear
   to sRGB, samples depth/normal neighbours, and darkens edges toward an ink colour.

Camera is an `OrthographicCamera` at ~35.26° elevation / 45° azimuth (true isometric),
with snap-to-quadrant buttons. Lighting: hemisphere fill + one shadow-casting
directional "sun". `antialias: false` and `BasicShadowMap` are intentional.

The outline thresholds (`uDepthThreshold: 0.0045`, `uNormalThreshold: 0.65`) and the
one-texel neighbour offsets are hand-tuned for the default camera and pixel scale.
Changing those defaults requires re-checking the outline visually — there is no visual
regression test.

## Common tasks

**Add a preset:** add an entry to `PRESETS` in `recipes.js` with a `category` matching a
`BUILDING_CATEGORIES` id. It appears in the studio dropdown automatically.

**Add an archetype:** create `archetypes/<name>.js` exporting a builder that returns a
`THREE.Group` and pushes any textures it creates into the `textures` array it receives.
Register it in `ARCHETYPE_BUILDERS` (`generator.js`), add a branch in
`generateRecipeFromSeed()` if it should be random, and add its UI visibility rules in
`viewer.js` (see gotcha below).

**Change the look globally:** edit `renderer.js` (post-process, camera, lights) or
`textures.js`. This affects the studio *and* the game.

**Change one building type:** edit only its archetype module. Prefer the shared helpers
in `geometry.js` / `props.js` over duplicating box-and-roof code.

## Strengths

- Zero build step, zero binary assets — the whole art pipeline is reviewable text.
- Deterministic seeds give huge variety from tiny inputs and make designs reproducible.
- One source of truth: studio preview, game world, editor and island layout all call
  `buildProceduralHouse()`, so preview and shipped result cannot drift.
- The pixel aesthetic is enforced at the render layer, so all archetypes match visually
  even though their geometry differs.
- `dispose()` tears down geometries, materials and textures on every rebuild, which
  prevents GPU leaks while tweaking.
- Live sliders for pixel scale, outline strength and sun angle; "Copy Recipe JSON" for handoff.

## Tradeoffs and known sharp edges

These are the things to weigh before extending the system.

1. **No external model authoring.** There are no `.obj`/`.gltf` assets and no importer.
   You can only turn exposed knobs or write JS geometry. Adding an archetype means
   another 100–650-line module. An artist cannot open these buildings in Blender.

2. **CDN dependency.** Three.js is fetched from unpkg at runtime by every page. Vendor
   it or pin a local copy before relying on offline development.

3. **Full rebuild per tweak.** Every checkbox, palette or seed change disposes and
   regenerates the entire group plus its canvas textures (`viewer.js` `rebuildHouse()`).
   There is no incremental update path, so rapid changes can hitch.

4. **Hard-coded UI coupling.** Archetype-specific control visibility in `viewer.js`
   (`syncUIFromRecipe`, lines ~87–109) is a long `if/else` chain. Adding an archetype
   requires editing the viewer as well as the generator.

5. **Sign text is partially wired.** The sign section is shown for `roadsideStand`,
   `redbanMarina`, `commercialHall` and `civicStation`, but the `signTextInput` handler
   only writes back to `stand` and `marina`. Typing a sign for a commercial hall or
   civic station currently changes nothing. Fix this by handling `commercial` and
   `civic` too.

6. **Export only, no import.** "Copy Recipe JSON" copies to clipboard; there is no way
   to paste a recipe back in, no URL state, and no undo/history.

7. **Flat rendering model.** No PBR, AO or normal maps — hemisphere + one directional
   light and `BasicShadowMap`. Correct for the pixel style, limiting for anything else.

8. **Sparse test coverage.** Only preset/registration sanity is tested. A geometry edit
   can silently change every building in the game; verify in both the studio and the game.

9. **Draw calls are already mitigated — do not re-solve this.** The earlier concern that
   each house is many separate meshes is handled by `game3d/static-batches.js`
   (`batchStaticCity`, called from `game3d/main.js`), which merges static scenery by
   material while keeping the editor's individual pieces. See `docs/movement-and-rendering-audit.md`
   for measured results. Preserve that behaviour when adding new static props.

## Verification checklist

```bash
bun test server/test                      # all server + recipe sanity tests
bun test server/test/buildings-and-parking.test.js
```

When changing this pipeline:

- [ ] Open `/models.html`, cycle presets, toggle every feature, try all palettes.
- [ ] Confirm `Copy Recipe JSON` produces valid JSON.
- [ ] Load `game.html` and `map-editor.html` — same buildings must appear there.
- [ ] If you touched the render target or camera, check outlines at pixel scales 1 and 6
      and at both zoom extremes.
- [ ] If you added an archetype, register it in `generator.js`, the seed generator, and
      `viewer.js` visibility rules.

## Parking spots in the Buildings 3D studio

Open **Parking Spots** on the Buildings tab. The studio uses the map editor's same presets, categories, vehicle picker, and spot controls. You can click the preview ground to place the selected spot, or edit its local coordinates and heading directly. The car is a representative preview, not a random spawn result.

Drafts are separate for each preset and last until you reload the page. **Copy Recipe JSON** exports the effective spots as `defaultParkingSpots`; clearing all spots exports an empty array. The studio does not save changes to an island map.
