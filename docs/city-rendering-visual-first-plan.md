# Turbo Vice: Map 1 performance handoff for Lenovo

**Scope: Map 1 (Vice Key, `vice-key-1`) only.** Work on `dev`; do not change
production, player defaults, or another map. The goal is smooth driving on
lower-spec hardware with the current art intact. Start by capturing and explaining
an actual slow frame on the Lenovo, not by cutting more draws on principle.

**Bottom line:** no large, visually equivalent performance win has been demonstrated
on Map 1 yet. The tests ruled out the obvious versions of the shadow cache,
normals cut, terrain partition and exact cross-building merge as default changes.
They did not rule out other bottlenecks or prove what limits the Lenovo. The
earlier report of stable 60 FPS on the Lenovo is useful context, not a trace of a
hitch or a measurement of headroom.

## What was already tested on Map 1

### Recent visual-first investigation

Measured at historical commit `a1040bf` (including the contact-shadow option),
in hardware-accelerated Chrome 159 / ANGLE Metal on an Apple M5 on AC. Matched
offline solo drives via `game.html`, Balanced, 2 px, 1440×810 viewport / 720×405
scene buffers, Sun shadows, Auto Graphics and Auto Draw Distance off. Matched
distance, camera route and haze within each pair. The 300 m test was a local
benchmark override of Max (normally 265 m), **not** a settings change.
Reported frame times are render-start intervals, a pacing proxy, not scanout.
CPU submission and GPU are separate overlapping workloads; do not add them.

**Shadow cache:** padded world-anchored static sun map plus a smaller directional
map for nearby moving actors. The primary 135 m cohort was three alternating-order
30 s pairs, with 17/17 waypoints, no damage, and at most 6 cm checkpoint drift.
Other distances were single pairs. Times below are stock → candidate, in ms.

| Distance / cohort | Frame p95 | Frame p99 | Median CPU submit | Median GPU |
| --- | ---: | ---: | ---: | ---: |
| 95 m | 17.3 → 17.3 | 17.7 → 17.6 | 4.9 → 4.8 | 4.99 → 4.96 |
| 135 m | 17.4 → 17.8 | 17.7 → 18.0 | 6.2 → 5.9 | 5.37 → 5.31 |
| 300 m stress | 18.2 → 18.3 | 18.6 → 18.6 | 9.7 → 9.3 | 6.47 → 6.99 |
| 135 m, traffic and moving sun | 18.0 → 18.1 | 18.6 → 18.5 | 6.8 → 6.5 | 7.08 → 7.43 |

- At 135 m it cut roughly **620 draws/frame** (2,110 → 1,489), yet two of three
  pairs had worse p95. One candidate frame took 100.7 ms around a cell crossing.
  Only 1.1 ms was inside the logged shadow update; the root cause is unproven.
  At 300 m even a 91.3% cache hit rate did not improve driving frame times.
- Contact-only actors lost long directional shadows. The dual-map variant still
  showed boundary shadow shifts and higher first-use cost in several cohorts.
  CPU throttling raised p99 from 33.6 to 35.6 ms; the mobile-viewport pair was
  negligible. Neither was a physical low-end-device test. **Do not ship this cache.**

| Other experiment | Map 1 result and disposition |
| --- | --- |
| Normals / outlines | Clipping the normal pass to 52 m cut 206 average draws in two 15 s driving pairs; median GPU was **5.85 → 5.94 ms**. Existing normal edges already fade to zero by 82 m. Global depth-only removed internal player and foliage edges. Don't shorten the pass or use depth-only as the default on this evidence. |
| Exact opaque terrain in 64 m chunks | In a matched 135 m drive, submitted triangles fell **1.09M → 633k**, but GPU only **5.41 → 5.33 ms** (about 0.07 ms unrounded), CPU **6.0 → 6.3 ms**, and p95 **17.9 → 18.2 ms**. The Map 1 fixed view saved 0.53 ms GPU but added 159 draws. Runtime construction also has a cost. Don't prioritize terrain chunking for Map 1 without new device evidence. |
| Exact cross-building batch | One eligible set remained in the densest sampled 40 m cell; it saved **one color draw** at 300 m, with no pixel changes. This very narrow exact merge is not worth pursuing. Far roof/wall shells were not tested; revisit only if a measured far archetype actually dominates and can be simplified invisibly. |

A representative 11:00 fixed 135 m street frame had **1,089 color, 479 normal,
and 788 shadow submissions**, plus post/copy and lettering. The shore frame
had just **102 color and 64 normal**, but **583 shadow** submissions. These are
scene-specific snapshots, not proof of the binding cost.

### Earlier measurements

- **Optional Contact shadows:** two paired 135 m drives showed about **2.6 ms
  less median whole-frame GPU time** (about 2,220 → 1,400 draws, no measured FPS
  gain there). It removes directional scenery shadows, so keep it opt-in.
  Half-res 1024 at the same sun coverage did not reliably pay off; tighter
  coverage cut draws but saved only about 0.3 ms GPU. These are not Lenovo data.
- **Existing tree batching:** matched drive **2,241 → 2,077 draws, 6.3 → 5.8 ms
  CPU submit**; FPS stayed at 60 and GPU time did not consistently improve.
  Keep it; do not treat another broad tree pass as the first lead.
- **Remote vehicle interpolation:** separately fixed speed pulsing in controlled
  network-tick traces. That was not a local-driving FPS fix. If the car or camera
  jerks while frame delivery is even, investigate motion rather than rendering.

The [original Codex investigation](codex://threads/6b297b1b-8e9c-83e8-b1ee-347c2b8dc02b?hostId=durable)
has the full report and prototype details. Its raw JSON, pass counts, route
checks, stills and reproduction scripts were in the source checkout's ignored
`logs/visual-a1040bf/`; they will **not** arrive via Git. This handoff has the
relevant results, and the standard benchmark below does not require that folder.

## Lenovo: do this next, in order

1. **Reproduce first.** On current `dev`, play offline on Map 1 with the actual
   settings where the hitch occurs. Record commit, Windows/browser versions, active
   GPU and driver (check Chrome's GPU diagnostics, not just the CPU badge),
   refresh rate, plugged/battery state, viewport and actual scene buffer size.
   Run the same route with fixed Balanced, **2 px**, Sun and both automatic
   graphics controls off as a control. Use 135 m as the first comparison and
   95 m as a separate cohort; keep each cohort's haze and lighting unchanged.
   Test a first traversal and the same traversal after warming it. Start on
   the dense street, then include a turn into a new block and a shoreline
   pass. If parked, moving, and traffic-heavy cases differ, keep them separate.
2. **Capture the hitch in an actual trace.** Use an ordinary headed Chrome
   session for a short Performance trace with a few seconds on either side of
   the event. Separately collect low-overhead repeated runs without DevTools
   recording. Record per-frame render-start intervals, p50/p95/p99, worst
   interval, counts above 16.7 and 33.3 ms, CPU submission, and valid GPU
   timer samples where available. Derive p99/threshold counts from raw
   `results[].frames[].interval`; do not assume the CLI summary includes them.
   In the trace, align the frame interval with **what ran before the miss**.
   Report if GPU timings are unavailable, disjoint, or too sparse. Keep the
   measurement from becoming the hitch: no per-frame logging, forced GPU sync
   or screenshot capture during a timed run.
3. **Follow the measured signature, not the draw count.**
   - **Only cold blocks or first encounters hitch:** first look at
     `WorldVehiclesManager.updateInterest` and newly built traffic meshes,
     chunk/asset initialization, shader compilation and buffer uploads.
     Correlate timings with spawn/cell/first-use events. Try moving evidenced
     work out of the critical frame (prewarm, reuse, or limit work per frame);
     measure load time and memory so the hitch isn't merely moved.
   - **Warm traffic or dense scenes saturate the main thread:** compare clear
     traffic to normal traffic on the same route, and attribute time to
     traffic/NPC simulation, collision/physics, visibility work, GC, and CPU
     render submission separately. Same visuals and simulation behavior for
     a candidate; disabling traffic is a diagnostic, not a fix.
   - **GPU-bound on warm runs:** use brief matching Sun versus Contact/Off
     diagnostics and pass timing (color, normals, sun, post) to establish a
     ceiling. Retest only a pass shown to matter on this GPU. Do not claim an
     equivalent visual win from lowering pixel scale, changing haze, or
     reducing view distance. The 300 m stress comparison is already done
     on the previous GPU; it is not the first Lenovo test.
   - **Frame delivery is even but the car jumps:** inspect local physics tick
     to frame interpolation, chase-camera smoothing, and frame-by-frame car
     displacement. Check solo first; isolate remote traffic and multiplayer
     later. If stable 60 holds throughout, report that result and the frame
     headroom instead of presenting a synthetic stress case as a real hitch.
4. **Prove the fix before recommending it.** Run at least three matched 30 s
   A/B pairs in alternating order, compare the same waypoints (route drift,
   damage, stopped tail), and retest with normal traffic. Keep first-use and
   warm results separate. Initial gate: **≥10% better p95** where delivery
   actually misses its target, or **≥1 ms repeatable saving on the proven
   bottleneck** without worse p99, worst hitches, startup, or an obvious
   memory tradeoff. At capped 60, report savings as headroom, not FPS gains.
   Verify stills and turns in daylight, dusk and night: retain silhouettes,
   outlines, readable signs, player-selected pixel scale, haze, directional
   shadows and the absence of popping. Report CPU/GPU evidence, raw artifact
   locations and a short recommendation; phone performance is still unverified.

### Repeatable baseline (PowerShell, at repo root)

Node 22+ and a local Chrome install. Set the actual path if Chrome isn't there;
choose a viewport that fits the display, then hold it constant. The harness
launches its own temporary profile and uses the Map 1 offline route. The first
command leaves normal traffic on. Do not pass `--software` or `--mobile` for
the physical Lenovo baseline. Verify effective settings and hardware rendering.

```powershell
$chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
Test-Path $chrome
node scripts/city-render-benchmark.mjs --browser "$chrome" --headed --gpu --region vice-key-1 --presets 2 --runs 3 --seconds 30 --viewport 1440x810 --quality balanced --power-mode plugged-in > lenovo-map1-135-traffic.json
node scripts/city-render-benchmark.mjs --browser "$chrome" --headed --gpu --region vice-key-1 --presets 2 --runs 3 --seconds 30 --viewport 1440x810 --quality balanced --power-mode plugged-in --clear-traffic --prime-route > lenovo-map1-135-clear-warm.json
```

The two example files are **not** an A/B pair (traffic and warmup both differ).
For a traffic A/B, use identical priming on both; for a warm/cold A/B, leave
traffic fixed. Use preset `1` for 95 m. Also explicitly verify 2 px and Sun;
the CLI does not expose a pixel-scale or manual-shadow selector. If a fresh
benchmark profile diverges from those settings, pin them in local benchmark
instrumentation only and log the effective values. If the script cannot launch
Chrome on Windows, capture the real headed game first rather than block on
harness portability.

References: [city benchmark](../scripts/city-render-benchmark.mjs),
[game loop](../game3d/main.js), [world vehicles](../game3d/world-vehicles.js),
[renderer](../game3d/renderer.js), [render profiles](../game3d/render-profile.js),
[original city plan](city-rendering-performance-plan.md),
[rollout notes](city-rendering-rollout.md).
