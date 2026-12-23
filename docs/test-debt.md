# Test debt audit — 2026-12-23

Scope: dev, base `b033473`. Run with disposable data: `DATABASE_URL="" bun test server/test --timeout 120000`. No live payment providers or production DB.

## Repaired

- Outdated fixtures: use current hotel scale, garage colors and transform, rotated/current road and grocery frontage, authored bike/aircraft parking, original land-use districts, and a non-story region for the admin toggle. Keep strict collision and route checks. The full Travis→Redban test now follows meet, enter van, load and deliver, and checks the same single payout after reconnect.
- Population tests isolate automatic road/beach actors from newly placed map actors; the Club Bouncer now has its missing crowd registry/character-select entry.
- Actual map bug: Dockside delivery marker was inside the enlarged Laurel Bay Hotel. Move it from (20,56.31) to (30,57.5), beside Sundial Bait & Ice. Verified clear vehicle route from the adjacent road, dry target, no nearby parked vehicle, and complete Dockside flow and editor routes.
- Full run after first repair batch: **1,317 pass / 23 fail** (1,340 tests, 324 files, 737,696 assertions); second focused run corrected four additional old grocery/garage/marina assertions with the same physical thresholds. Exact full run on 724b4a5: **1,320 pass / 20 fail**, including a real-time night/day fixture flake. Shore follow-up: 45 pass / 2 historical map-count failures (47 tests); reconnected Sundial pier, restored four actors and pinned the day-only test to noon.

## Current-map policy (Ana approved)

- Full run on `5e260ba`: **1,323 pass / 18 fail** (1,341 tests). The remaining map checks are now updated using authored semantic anchors, actual footprints and current geometry rather than obsolete counts, raw rectangles or fixed coordinates. No authored map changes for this last test batch. All previously red layout checks pass in targeted runs (20/20 final layout/frontage; six-file earlier run 34/36, both remaining failures resolved in the final run).
- The general layout policy lives in [AGENTS.md](../AGENTS.md). Maps can change without snapshot churn. Core gameplay and persistence/authorization tests remain strict. Keep real regressions visible.
- Examples: all 50 rendered home aprons have zero area intersecting road reserves or parking. All retained shortcut paths can be walked with the real player collider; all current guest parking bays, mission approaches and the Salty Parrot stalls have physically clear road access. Raw old paint can be clipped by the ground resolver, and exact decoration/fence counts are no longer regression requirements.
- The generated Salty Parrot driveway can terminate too close to the side wall, even though all current stalls are physically accessible from the road. This is a cosmetic driveway-generation issue, not a mission/parking blocker; revisit when doing lot design rather than forcing a map edit for a test.

## Final full suite (19183a1)

**1,338 pass / 3 fail**, 743,552 assertions, 1,341 tests across 324 files (183.61s). All three failing tests are the traffic cases below. No tests skipped.

## Remaining — traffic overlap (3 actual failures)

3-minute simulation uses authored counts (Vice Key 58, Emerald Keys 13). Vice Key minimum separation 1.019m and Miami Core 0.728m during opposite-lane passing; Rust Harbor 0.402m between straight lanes on arterial-south-harrow and west-belt (their centerlines are ≈3.85m apart, narrower than the 8.3m combined road half widths). All three pass movement/stop/speed thresholds but not separation. No speed/collision thresholds relaxed. An isolated experiment extending oncoming-traffic lookahead from 1.4s to at least 3.5s did not improve the two passing cases; not shipped. A second temporary opposing-traffic yield heuristic worsened minimum clearance (Vice Key 0.740m, Miami 0.688m); not shipped. Investigate dynamic cross-lane right-of-way and overlapping authored road geometry; benchmark CPU cost on low-end devices. Keep these failures active.

No production deployment. Existing authored map unchanged except the Dockside pin and Sundial fishing pier’s 0.75m shoreward adjustment from earlier repair commits.
