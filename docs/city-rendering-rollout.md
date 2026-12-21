# City rendering: implementation and rollout

This is the implementation companion to [the city performance plan](city-rendering-performance-plan.md). Do not treat a software-rendered VM result as a GPU or phone result.

## What to try on a device

- In **Settings → Graphics**, start a touch/low-memory device on **Performance**, **Low** draw distance, **30 FPS** automatic tuning. Those are fresh-install defaults; existing explicit preferences are kept. Try Low graphics or Near scenery if the drive still feels uneven.
- **Pixel scale** defaults to **2 px**. Pick 1–3 px independently of graphics quality, draw distance, or the automatic FPS target. Try 3 px for less GPU pixel work. The former High preset had the same effects as Balanced and now maps to Balanced; choose 1 px separately for the old sharper look.
- Try **Balanced** and a **60 FPS** tuning target if the device has headroom. The target does **not** cap frame rate. Turn off the automatic toggles to hold a fixed configuration for comparisons.
- The room, vehicle handling, collisions and navigation do not depend on graphics settings. Lower profiles keep the silhouette outline and custom car appearances, but trade away the detailed normals pass, optional stock closeups and (on Low) the sun shadow map. Low releases the allocated shadow buffer when switched on.
- Scenery haze only builds near the culling cutoff. Open-ocean mist builds much farther out, independently of draw distance; surf, the map and interiors are unaffected. Shortening the view rolls haze in before culling, and lengthening restores buildings before clearing the haze. It does not change pixel scale.
- Reproduce any hitch twice (cold and warm) and separately in solo and multiplayer. Report the device, browser, settings, island, and whether the whole image paused or only another vehicle moved unevenly.

## Changes and rollback

| Workstream | Implementation / guardrails |
| --- | --- |
| Building detail | Runtime-only additive trim; leave the original roots, main window glass, doors, walls, roofs, collision data and signs in place. Keep detail inside 32 m of the façade and hide it past 38 m, using the last state between thresholds. Stock map editor and authoring studio do not apply gameplay LOD. |
| Static submissions | Batch compatible opaque Lambert pieces and equivalent solid Standard garage parts within a visibility group. Different textures/samplers or render state, custom shaders, separately lit windows and signs stay independent. Do not merge two buildings into one LOD or visibility root. |
| Foliage | Instance repeated whole-model palms. Pack small, opaque tree meshes with different shapes into 24 m cells by material state. Preserve transforms, vertex paint, shadow flags and exact per-placement distance visibility. Only changed cells upload index/matrix ranges. Nonmatching assets and editor selection keep their old paths. |
| Shadows | Non-structural trim stops casting beyond 26 m and restores inside 20 m. Main static casters and all actor shadows follow the selected graphics profile. Low can turn off sun shadows entirely. No persistent shadow cache is introduced. |
| Remote car pacing | Account for server tick spacing rather than treating a batch of low-frequency positions as if each was sampled at packet arrival. Prediction uses raw snapshot positions; the remote visual extrapolation cap remains 100 ms. This addresses motion pulses at steady render FPS, not low frame rate itself. |
| Optional experiments | No substitute shell, static-shadow cache or occlusion system is enabled merely because it was listed in the plan. These require a measured residual bottleneck, visual review and stronger evidence on actual GPUs. |

Use local **solo** debugging toggles (`?offline=1&debug=1`) to disable city changes independently: `cityLod=0`, `citySmallShadows=0`, and `cityMaterialBatching=0`. Automatic quality and distance can be toggled independently. To compare the original foliage path at identical quality, use `cityFoliageInstances=0&cityFoliageMerge=0`. Instancing small primitives before the existing per-tree merge added draws in some Harbor views, so that variant is not enabled.

## Reproduce the measurements

The benchmark serves a loopback-only fixture and launches an isolated Chromium profile. It records the loop, route checkpoints and possible collision diversions, delivered browser frame intervals (mean FPS, median/p95, slow-frame count), total submitted calls and triangles, and CPU submission time. GPU timer queries are optional and reported separately.

```sh
# Hardware Chrome; use your actual power mode. Lock software/hardware,
# resolution, map, time, and quality between matched runs.
node scripts/city-render-benchmark.mjs --headed --browser /path/to/chrome \
  --presets 1,2,4,0 --runs 3 --seconds 30 --prime-route --viewport 2181x766 --power-mode plugged-in \
  --baseline-query 'cityLod=0&citySmallShadows=0&cityMaterialBatching=0' --gpu > city-drive.json

# Visual/call census without extra timing passes during the route
node scripts/city-render-benchmark.mjs --browser /path/to/chrome \
  --profile census --hour 11 --presets 1,2,4 --runs 1 --screenshots /tmp/city-census \
  --baseline-query 'cityLod=0&citySmallShadows=0&cityMaterialBatching=0' > city-census.json
```

Use `--hour 19` or `23` for evening and night and `--region rust-harbor-3` for a second-island stationary comparison. For a controlled graphics comparison at the same draw distance, pass `--baseline-query cityLod=1 --baseline-quality balanced --candidate-quality low --clear-traffic`. Repeat with traffic enabled before attributing results to normal play. Use `--mobile --viewport 780x360 --dpr 2` to exercise touch and mobile layout; it still is not a phone GPU. Never add CPU render-submit duration and the GPU timer: the work overlaps.

## Evidence from the cloud computer

**Environment.** Linux VM, Chromium with ANGLE/SwiftShader. No hardware GPU or
phone. FPS and GPU timer results here are for this software renderer only.

**Building pilot.** The first static census ranked garages first at Low. The
new exact-state batch reduced one multi-bay garage from 48 meshes to 16
before distance culling, and to 14 once the small door details were out of
range. At close range the triangle count was unchanged. Windows, emissive
fixtures, door panels, roofs, and world signs remain independent as needed.
The initial pre-garage midnight experiment removed 7,180 triangles at Low and
14,840 at Max, but only 2 and 19 total submitted draws respectively. This is
why the next change targeted repeated garage PBR pieces rather than shipping
more aggressive proxy buildings. The final 11 AM Low census retained the
same 23 visible building roots and reduced all-pass draws from 1,817 to 1,720
and submitted triangles from 268,462 to 261,006. The two distant garages
dropped from 78 to 26 visible color submissions (and the same in normals).
The stationary evening and night pairs also cut calls, from 2,159 to 1,996
and from 1,921 to 1,767, respectively. The single scene submission and readiness
times varied and do not establish an FPS or loading-time gain.

**Second island.** Rust Harbor’s stationary Low comparison showed 925 → 908
calls with 57 visible building roots, but still submitted about 2.14 million
triangles. The Vice Key garage change does not solve Rust Harbor’s geometry
budget; profile the native Rust Harbor scene before choosing the next target.

**Remote motion.** In a controlled 20 Hz simulation / 15 Hz snapshot trace at
12 m/s and 0–40 ms network jitter, p95 apparent speed error fell from 5.88
to 1.61 m/s at 30 FPS. A steady turn and dropped samples are covered by
regression tests. This establishes a presentation improvement at fixed
frame rate, not an end-to-end multiplayer result.

**Initial normal-traffic drive.** An exploratory 30-second software run on
Vice Key at Low draw distance / Balanced graphics averaged about 6 FPS on both
variants. Draws fell 1,940 to 1,869, but both drives had contacts and different
intermediate positions. This is not evidence of a delivered FPS improvement.

**Controlled rendering drive.** With moving traffic cleared and Balanced
graphics at fixed Low distance, the final pair reached 14 checkpoints in both
runs with zero damage. Mean all-pass draws were 1,572 → 1,528, mean FPS
5.10 → 5.57 and p95 frame interval 415.5 → 404.3 ms. Both had roughly 91%
of intervals above 33.3 ms. The 12.74 m maximum intermediate checkpoint gap
and one software-rendered repetition make this a screening result, not a
frame-rate acceptance test.

**Graphics-profile comparison (before the separate Pixel scale control).** Keeping the city code and 95 m distance
fixed, Low graphics averaged about 60% fewer calls across 15 shared route
stages than Balanced (1,588 → 639). In this software-rendered comparison
the p95 interval improved from 395 to 128 ms and average FPS from 5.26
to 16.13. The Low run went farther (all 17 checkpoints vs. 14, both with
zero damage), so the time series is directional, not a matched hardware
speedup or a stable 30 FPS result. The strongest measured lever was the
quality profile, rather than the building-only change.

**Automatic settings (before the separate Pixel scale control).** A 15-second mobile emulation run with both automatic
toggles and a 30 FPS target started at Low distance / Performance (3×).
It spent approximately 1.5 s there, 3.0 s at Near / Performance, and
10.5 s at Near / Low (4×). This verifies the two independent levers take
effect in-game without implying the VM met the target.

## Shadow choices

**Settings → Graphics → Shadows** is independent of pixel scale, distance and
the other quality settings. **Follow graphics quality** preserves the old
defaults. **Contact shadows** use one batched pass of small outdoor shadows under
vehicles and people in place of sun shadows; buildings and trees do not cast those
long shadows. Choose **Sun shadows** to keep them or **Off** to remove even the
contacts. Without a real low-spec device run, don't infer an FPS gain from GPU
timing or from a phone-sized desktop browser.

## Regression validation

Chrome software WebGL exercised desktop and touch settings, persisted manual
quality and the automatic target through reload, released Low’s unused render
targets, restored them at higher quality, orbited the camera, opened and
closed the island overview, and entered and exited a solo interior. The
map-editor rebuild check found a duplicate parking module declaration already
present in the base commit. The editor fix keeps the newer dialog, verifies
adding and removing a test bay, and switches from Vice Key to Rust Harbor.

The focused rendering/motion suites passed. The broad base and candidate
runs shared 63 failures (including existing layout, traffic and database
cases). The candidate run also hit a test/source mismatch while the overview
hysteresis fix was being edited and a five-second Coral Heights timeout. The
final overview regression passes in the focused run; the unchanged Coral
Heights test passes on both versions in isolation. This is not a claim that
the complete pre-existing suite is green.

## Foliage optimization follow-up

For a matched Vice Key drive with moving traffic removed:

```sh
node scripts/city-render-benchmark.mjs --browser /path/to/chromium \
  --presets 2 --runs 2 --seconds 25 --viewport 1280x720 --clear-traffic --gpu \
  --baseline-query 'cityFoliageInstances=0&cityFoliageMerge=0' > foliage-drive.json
```

Tests screened 16, 24, and 36 m cells, primitive-only instancing, and mesh merging.
Instancing small primitives fragmented existing per-tree batches, especially in
Rust Harbor. The combined approach keeps exact whole-model instances for the
repeated palms, and uses compact indices to merge varied small opaque models.
These cells preserve each source's distance visibility. Bounds of merged cells
shrink when only part of a cell is visible, and fixed views do not re-upload buffers.

At 24 m, a stationary Mac Chrome sweep at Low, Medium and Max on five poses
cut **51–229 draws** on Vice Key and **41–103** on Rust Harbor before the final
bounds tightening. Submitted triangles varied by less than **0.6%** across
those fixed views. These are whole-frame deltas, not speedup percentages.
Two 25-second Medium Vice Key drive pairs each finished all 17 waypoints with
no damage and averaged roughly **2,240 → 2,076 draws**. CPU submission medians
fell from **6.8–6.9 to 6.3–6.5 ms**; GPU timing was mixed and delivered FPS was
already near 60. No phone or low-end GPU FPS claim follows from these results.

## Remaining hardware acceptance

The Lenovo's fixed-95 m 50 FPS target, Safari/iOS and Android results, thermal and battery behavior, and a real multiplayer drive need measurements on those devices. Use a 30-second drive on a representative phone after warm-up, a cold first pass, and the same preset after reload. On the Lenovo compare Near, Low, Medium, and the Max stress run on its original hardware settings. Treat cross-device values and runs with different actual driving paths as non-comparable.
