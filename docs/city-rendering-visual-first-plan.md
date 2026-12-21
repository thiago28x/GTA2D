# Turbo Vice: visual-first rendering performance plan

**Goal:** improve sustained responsiveness on lower-spec hardware without making
Turbo Vice look worse. The decision metric is the time of the slow frames on a
repeatable drive, not draw-call count or benchmark FPS on hardware already at 60.
This is a follow-up to the [city rendering plan](city-rendering-performance-plan.md)
and [rollout notes](city-rendering-rollout.md), not a proposal to change engines.

## Art direction is a release gate

- Keep pixel scale at the player's chosen value, and fix it at 2 px in comparisons.
  Do not use reduced output resolution, harsher fog or a shorter visible range to
  claim a rendering win. Existing explicit fallback options remain available.
- Preserve close car and character silhouettes, rooflines, recognizable landmarks,
  cars' paint, crisp readable signs, road markings, nearby foliage and silhouettes
  against the sky. Keep daytime depth, sunset colors and streetlights at night.
- Preserve the effect of long sun shadows in the quality mode being compared.
  Contact-only shadows are already an optional fallback, not a like-for-like
  visual improvement. Don't switch existing players to it silently.
- No visible popping, shadow crawl/lag, far-LOD seams, exposed missing walls,
  flickering outlines, or additional hitches when a cell first loads. Map editor,
  overhead map, interiors, collision data, and placements must keep their behavior.
- Match screenshots before/after, then review a moving camera at street level.
  If a win noticeably worsens the look or trades smooth movement for cache spikes,
  redesign it or leave it off. A numeric image diff cannot replace visual review.

## What the evidence says

| Observation | What to do with it |
| --- | --- |
| At Medium (135 m), the recent matched Vice Key shadow experiment submitted about 2,220 draws per full frame with sun shadows and about 1,400 with actor contact shadows. Median whole-frame GPU time fell roughly 2.6 ms. | Shadow submission is a high-value target. Removal is a ceiling, not a prediction for an equivalent-looking cached version. |
| A 1024 shadow map at unchanged coverage did not reliably speed up that comparison. Reducing coverage cut draws but saved only about 0.3 ms GPU in the paired runs. | Don't bet on resolution or draw-call counts by themselves. |
| Tree batching removed about 7% of whole-frame draws on its paired route and improved CPU submission, but did not reliably improve GPU time. A garage pilot reduced one building from 48 meshes to 16 close without changing close triangles. | Look for dense architecture that still submits many compatible parts, but verify overdraw, total triangles, and frame times. |
| The older Rust Harbor test still submitted around 2.14 million triangles in a fixed view after the Vice Key building changes. | Re-measure its geometry by category and pass. Do not infer that trees or the entire city are the bottleneck. |

These are prior, setup-specific measurements, not FPS forecasts for phones or
low-end PCs. Raw workload and scene composition can change on newer dev commits.
Record the tested commit, browser, actual GPU, viewport, render-buffer size,
power mode, and graphics settings. A mobile viewport is not mobile hardware;
software rendering is a stress test, not a prediction.

## Phase 0: Pin the baseline and separate the passes

1. Start on latest `dev`, retaining any local commits. Use the existing
   [benchmark](../scripts/city-render-benchmark.mjs) through the real game entry
   point in local solo mode. Inspect
   [renderer.js](../game3d/renderer.js) and
   [render-profile.js](../game3d/render-profile.js) before adding diagnostics.
2. Capture actual color, normal/outline, directional shadow-refresh and post timing
   or submission deltas. Keep counts by pass rather than guessing from total draws.
   Also check CPU submission, total submitted triangles, GPU time where the timer
   is valid, delivered frame p50/p95/p99, counts above 16.7/33.3 ms, worst hitches,
   and load/first-use cost. CPU and GPU work overlap; don't sum their timings.
3. Run matched 30-second drives, ideally at least three A/B pairs in alternating
   order. Compare shared route checkpoints, collisions and damage; explain any
   divergence before quoting whole-run FPS. First isolate moving traffic, then
   repeat the winning change with normal traffic. Separate cold and warm runs.
4. At minimum, use Vice Key dense street and shoreline at 95 m and 135 m, plus
   an authored Rust Harbor view. Include noon, dusk and nighttime stills, and
   turns through blocks during a drive. If actual lower-spec hardware is
   unavailable, report it as open and use controlled emulation to rank options.

## Phase 1: Cheapest high-signal experiment: outline submission

**Hypothesis:** most of the distant city can keep its inked silhouette from the
existing depth buffer without being sent through a second geometry pass.

- Compare existing normals to existing depth-only at identical settings; this
  isolates the upper bound. Then keep normal detail on nearby actors and key
  objects, and omit distant scenery from the normals pass. The renderer already
  limits normal detail by distance; measure the work still sent before changing it.
- Avoid sharp rings where normal detail switches over. Verify car creases, roof
  lines, thin poles, foliage and shoreline horizon in movement and at night.
  Reject global depth-only as a default if it flattens the nearby art.
- Use a local/offline switch. Measure real draws/triangles for that pass and
  full-frame timing; report if the remaining upside is already small.

## Phase 2: Best supported larger bet: cache static sun shadow work

**Hypothesis:** unchanged buildings and trees can keep casting long shadows without
being resubmitted into a camera-following shadow map every frame.

- Start with a one-neighborhood prototype. Use world-anchored coverage and a
  predictable refresh policy. Separate static casters from moving actors. Test
  static-cache + contact actors, and compare to a small dynamic near contribution
  if losing a vehicle's directional shadow is visibly worse.
- Profile incremental invalidation when the sun moves, when cells stream in, and
  during fast camera motion. Check for baked or cached shadows on raised features,
  crossings at chunk borders, low-angle sunset, and nighttime lighting. Don't
  freeze the existing camera-following map as a final implementation: stale
  transforms, snapped coverage, or lagging sun can be obvious.
- Record temporary and steady memory, update frequency, cache hit rate, and both
  steady and refresh-frame cost. Keep the current shadow mode as the fallback.
  Use [Three.js shadow update controls](https://archive.threejs.org/docs/api/en/renderers/WebGLRenderer.html#shadowMap)
  as a primitive, not as a promise of correct caching under movement.

## Phase 3: Less work in the primary color scene

- Start with an exact, material-compatible batch on a dense hand-picked block,
  after existing per-building merges. Keep batches spatially small enough for
  useful frustum culling. Preserve independent emissives, signage, window
  materials, and moving geometry. Watch submitted triangle and memory growth.
- If a census shows that small detail geometry remains a major cost in the far
  band, test reversible runtime roof/wall shell LODs on a few dominant archetypes.
  Preserve silhouettes, skyline landmarks and distinctive colors. Keep transitions
  behind the existing narrow haze with hysteresis; if the switch is visible
  before the haze, keep the original.
- If Rust Harbor's load comes from large ground or landmark meshes instead,
  split and cull that category by view. Don't solve a terrain problem by touching
  more foliage. Do not deploy an island-wide merged mesh or baked single image.

## Decision and handoff

- Initial target for a meaningful win: at least 10% lower p95 delivered frame time
  or at least 1 ms repeatable render-time savings on a relevant bottleneck, while
  worst-frame spikes, cold load, and visuals stay within the baseline envelope.
  A vsync-limited run can demonstrate headroom but not a real FPS gain.
- Prioritize the fastest decisive probe, then investigate the strongest surviving
  candidate deeply. Return ranked hypotheses, raw benchmark evidence or exact
  reproduction commands, matched visuals, rejected paths and why, a suggested
  production approach, and the specific hardware validation still missing.
- Exploration first: local/offline diagnostic flags only. No gameplay/default
  changes just to win a chart, no main or production, no irreversible changes.
  Keep any worthwhile exploration diff reviewable and isolated from unrelated work.
