# Turbo Vice city rendering performance plan

See the [implementation, benchmark commands, and validation results](city-rendering-rollout.md). The original device targets below still require physical-device measurements.

**Goal** — Make traffic and pedestrians look smooth while driving through Vice Key at longer draw distances. Start with distant buildings. Keep the skyline, street-level detail, collision geometry and simulation unchanged.

**First milestone** — On the Lenovo at 2181 × 766, aim for at least 50 FPS over a repeatable drive at fixed Low (95 m), with fewer frames longer than 33.3 ms. Then try to sustain that result at Medium (135 m). Use Max (265 m) as a stress test. The longer-term target is 60 FPS, or 16.7 ms per frame. These are proposed targets.

## Why buildings come first

The local Chrome test used the Lenovo's RTX 2050, Vice Key in solo mode, 2× pixel scale and automatic distance disabled. The [profiler](../game3d/render-profile.js) compared a complete render with a second render of the same view, omitting one category. Each street result below is the median of 12 paired differences.

| Work omitted in the street view | Max time saved | Low time saved | Max draws avoided |
| --- | ---: | ---: | ---: |
| Whole buildings and foliage group | 20.02 ms (72%) | 6.15 ms (53%) | 3,300 |
| Buildings alone | 13.76 ms (49%) | 4.34 ms (35%) | 1,939 |
| Shadow map refresh | 2.57 ms (9%) | 1.54 ms (12%) | 1,127 |
| Trees and grass | 1.92 ms (7%) | 1.09 ms (9%) | 783 |
| Fences and props | 2.00 ms (7%) | Inconclusive | 410 |
| Control, two complete renders | −1.31 ms | −0.60 ms | 0 |

Removing buildings helped in all 12 pairs at both distances. The rows overlap because buildings also cast shadows and belong to the larger scenery group. **Do not add the percentages or budget the full removal savings as achievable gains.** The control shows how much timing can vary even with identical renders.

Land, clouds and water showed no consistent street-view savings. At the shoreline, removing water saved about 2 ms in a longer test, with a noisy control and a complete view already rendering in roughly 5–7 ms. Revisit the water shader if a coastal route misses its frame budget. Leave terrain, clouds, networking and NPC simulation outside this effort.

## 0. Establish a repeatable baseline

- [ ] Run `bun run dev` and open `/game.html?offline=1&debug=1&regionId=vice-key-1` on the printed local URL. Use a separate test profile. Keep Chrome at 2181 × 766, DevTools undocked, 2× pixel scale, 11 AM and auto-adjust off. Record the commit, GPU, browser and power mode.
- [ ] Reproduce the street view on foot with the snippet below. Return focus to the game during the delay. The client throttles drawing when blurred. Repeat at Low, Medium and Max, then use Near (65 m) as a regression check.

```js
const qa = window.__TV_DEBUG__;
qa.teleport(172.6, 65.94);
qa.renderer.azimuth = Math.PI / 4;
await new Promise(resolve => setTimeout(resolve, 3000));
await qa.profileRender(12);
```

- [ ] For the shoreline comparison use `qa.teleport(172.6, 92)` and `qa.renderer.azimuth = Math.PI`. Repeat noisy rows with 36 rounds. If timer queries are unavailable, record draw counts and ordinary frame times separately and mark GPU timing unavailable.
- [ ] Record a separate driving benchmark. The profiler submits extra renders, so leave it off. Start a red hatchback at the street coordinates, heading −2.36 radians. Record a 30-second input sequence with a straight, a turn and a return past the same buildings. Save the inputs and position checkpoints. Flag runs diverted by traffic or collisions.
- [ ] Warm up the route, then alternate three baseline and three candidate runs per preset. Record average FPS, median and 95th-percentile frame intervals, frames over 33.3 ms, draw calls and triangles across all passes. Capture CPU time spent submitting renders separately from GPU time. Never add CPU and GPU durations, which can overlap.

Use the same route and resolution for every phase. Compare each candidate with the last accepted version. Keep changes independently switchable in local tests so a single optimization can be rolled back.

## 1. Simplify distant buildings

**First experiment** — Rank visible buildings by draws per archetype and distance band in the street view. Count color, normal, shadow and sign draws separately. Select the most expensive common archetype for a pilot and capture reference images.

- [ ] Follow the [building pipeline](buildings3d-onboarding.md). Keep the existing building root, stable ID, placement and foundation. Group removable trim, small rails, gutters, AC units and window frames beneath a dedicated detail child. Keep roofs, walls, major supports, door openings and recognizable shop fronts visible.
- [ ] Establish these groups after map edits and ground fitting in [world.js](../game3d/world.js), before `batchStaticCity`. Cover procedural lots, added assets and clones. Register detail groups as batch boundaries so merging cannot bake them into the permanent shell.
- [ ] Extend [culling.js](../game3d/culling.js) using the existing trailer pattern. Initially restore fine detail inside 32 m and hide it beyond 38 m. Between those distances, preserve the previous state to prevent flicker. Calibrate large buildings against distance to their footprint so a nearby façade stays detailed.
- [ ] If the remaining shell is still expensive, test a simplified roof and wall model beyond 80 m, restoring the original inside 70 m. Keep the building's existing draw cutoff. Prepare geometry during loading and switch visibility without allocating meshes while driving.
- [ ] Verify that overview retains every building footprint, returning to street view restores detail, and no switch changes colliders, walkable pads, doors, mission markers or navigation.

**Decision** — Expand to other archetypes only if the pilot reduces measured draws and frame time without visible gaps, flashing, or new spikes at transitions. Compare matched daytime and nighttime images from both sides of each threshold.

## 2. Reduce remaining building draw calls

[Static batching](../game3d/static-batches.js) already merges compatible geometry within visibility groups. [Vice Key's existing optimizations](../game3d/vice-key-static-render.js) compact repeated box materials and split large instance batches into smaller areas.

- [ ] Recount the remaining draws after phase 1. Identify the main reasons meshes stayed separate, including distinct material objects, texture maps, multi-material faces and independently lit windows.
- [ ] Start with equivalent, immutable opaque materials within one building and one detail level. Match textures, UV transforms, shading, layers, render order, depth settings and shadow flags. Preserve vertex colors, normals, winding and UVs.
- [ ] If repeated parts still dominate, compare instancing identical meshes with merging static parts. Keep batches small enough for camera and shadow culling. Avoid combining buildings that need independent visibility.
- [ ] Leave individually lit `WindowGlass`, neon, transparent surfaces, [sign lettering](../buildings3d/world-sign.js), animated parts and editable objects independent. Track ownership of any new buffers and dispose of them on rebuild.

**Decision** — Keep the approach with lower total frame time. Reject a draw-count win that increases triangle submission, stalls loading, grows memory across rebuilds or breaks night lighting.

## 3. Reduce shadow work

[The renderer](../game3d/renderer.js) already shares one shadow refresh across passes. Near and Low use a 1024² map with a 34 m half-extent. Larger presets use 2048² and 68 m. The sun follows the camera target and changes with game time.

- [ ] Reprofile after phases 1 and 2. First remove tiny distant shadow casters while retaining rooflines, structural walls and nearby moving shadows. Measure caster draw counts at noon, sunset and night.
- [ ] If refresh remains expensive, prototype separate cached static shadows and live dynamic shadows. Specify how both depth sources combine before implementing the cache. Include the extra texture, memory and sampling costs in the comparison.
- [ ] Invalidate cached coverage when the light direction, coverage area, caster geometry, LOD, map, preset or camera mode changes. Keep vehicles, pedestrians and animated props live every frame. Preserve the editor's explicit shadow refresh behavior.

**Decision** — Run stationary and fast-turn tests. Drop caching if camera motion forces frequent rebuilds, or if shadows swim, lag, disappear or remain after an object moves.

## 4. Test occlusion culling only if necessary

- [ ] Measure how many expensive buildings remain behind solid façades after distance and frustum culling. Compare dense blocks with open roads and waterfronts. Skip implementation if little hidden work remains.
- [ ] Prototype on distant static buildings only. Use conservative opaque wall volumes excluding windows, porches and gaps. Hide a candidate only when its entire projected bounds are covered by nearer solid geometry. Keep uncertain cases visible.
- [ ] Require repeated evidence before hiding and restore visibility immediately when uncertain. Reset on teleports, rapid camera changes and map transitions. Avoid synchronous GPU readbacks.
- [ ] Apply the result consistently to color, normals and lettering. A hidden building may still cast a visible shadow. Keep its shadow eligibility independent and bypass occlusion in overview and interiors.

**Decision** — Retain only if the full frame improves after including the visibility tests. Reject any missing silhouettes, floating letters, delayed reveals or slowdown in open areas.

## Validation and rollout

Run the focused checks after each phase and add tests for new visibility boundaries, material preservation, shadow invalidation and occlusion fallback as those features land.

```sh
bun test server/test/draw-distance.test.js server/test/trailer-lod.test.js server/test/vice-key-static-render.test.js server/test/world-signs.test.js server/test/ground-pads.test.js server/test/movement-sync.test.js
```

- [ ] Check the same route on Vice Key and a second island such as Rust Harbor. Include fast driving, camera orbit, night lights, map open/close, interior entry/exit, and a map editor rebuild.
- [ ] Re-enable automatic distance and record time spent at each preset. Confirm the saved cap survives reload. Report any improvement that depends on dropping to a lower preset separately.
- [ ] Confirm the MacBook M5 retains smooth motion and check a multiplayer drive for visible corrections. Keep solo and multiplayer results separate.
- [ ] Accept a phase when improvements exceed repeat-to-repeat variation, slow frames decrease on the target route and visual checks pass. If the target is met, reassess the value of each remaining phase before adding complexity.

### Results log

Use one row per build, route and preset. Link the raw timings, matching screenshots and any exceptions in the decision column.

| Commit / phase | Route / preset | FPS | p95 frame ms | Frames >33.3 ms | Draws / frame | GPU ms | Decision |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| VM baseline, city optimizations off | Vice Key controlled / Low distance, Balanced | 5.10 | 415.5 | 141 | 1,572 | — | SwiftShader; both runs reached 14 checkpoints with no contacts |
| VM candidate, city optimizations on | Vice Key controlled / Low distance, Balanced | 5.57 | 404.3 | 153 | 1,528 | — | About 91% above 33.3 ms in both; no hardware FPS conclusion |
| Physical Lenovo baseline | Vice Key drive / Low | — | — | — | — | — | Pending physical hardware route |
