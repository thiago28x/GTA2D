# Test debt audit — 2026-12-23

Scope: dev, base `b033473`. Run with disposable data: `DATABASE_URL="" bun test server/test --timeout 120000`. No live payment providers or production DB.

## Repaired

- Outdated fixtures: use current hotel scale, garage colors and transform, rotated/current road and grocery frontage, authored bike/aircraft parking, original land-use districts, and a non-story region for the admin toggle. Keep strict collision and route checks. The full Travis→Redban test now follows meet, enter van, load and deliver, and checks the same single payout after reconnect.
- Population tests isolate automatic road/beach actors from newly placed map actors; the Club Bouncer now has its missing crowd registry/character-select entry.
- Actual map bug: Dockside delivery marker was inside the enlarged Laurel Bay Hotel. Move it from (20,56.31) to (30,57.5), beside Sundial Bait & Ice. Verified clear vehicle route from the adjacent road, dry target, no nearby parked vehicle, and complete Dockside flow and editor routes.
- Full run after first repair batch: **1,317 pass / 23 fail** (1,340 tests, 324 files, 737,696 assertions); second focused run corrected four additional old grocery/garage/marina assertions with the same physical thresholds. Exact full run on 724b4a5: **1,320 pass / 20 fail**, including a real-time night/day fixture flake. Shore follow-up: 45 pass / 2 historical map-count failures (47 tests); reconnected Sundial pier, restored four actors and pinned the day-only test to noon.

## Remaining — keep tests active

Do not skip, quarantine or delete failures to obtain a green number. Map-specific requirements need reconciliation with current art before changing authored content or removing a historical constraint.

| Scope | Evidence / next step |
| --- | --- |
| Traffic flow (3) | 3-minute simulation uses authored counts (Vice Key 58, Emerald Keys 13). Vice Key minimum separation 1.019m and Miami Core 0.728m during opposite-lane passing, Rust Harbor 0.402m between straight lanes on arterial-south-harrow and west-belt (their centerlines are ≈3.85m apart, narrower than the 8.3m combined road half widths). All three pass movement/stop/speed thresholds but not separation. No speed/collision thresholds relaxed. Investigate oncoming priority and graph junction overlap; benchmark CPU cost on low-end devices. |
| Districts/civic (3) | Vice Key premium paint has disconnected patches; Mangrove lacks a fire station; Emerald lacks civic buildings. Decide if these are now deliberate layout requirements rather than auto-adding buildings. |
| Streets/parking (5) | Coastal redesign tests assume zero parked road vehicles (now explicit authoring and story roadblocks), 9 shortcuts (now 3), universal sidewalk type, and historical apron layout. `vk-home-pad-789` raw rectangle overlaps road geometry, but the actual polygon is clipped by 4.326m²; all 50 actual apron polygons have zero road overlap. Keep old checks until new design contract and visual evidence are established. |
| Shores/activity (2) | Pier shore access and four visitors repaired. Historic decoration count expects >50 where 33 remain; parking list expects six guest lots where three remain. Both old counts are still asserted pending the design decision. |
| Salty Parrot / garage / marina (4) | Salty Parrot driveway samples remain blocked; Pay ’n Spray's apron and entry decal centers now touch road pavement; one marina neighbor extends off land; open-fence fraction is 66%, not the old 44–56%. Verify these against intended new designs. |
| Rust Harbor asset coverage (1) | Shared harbor asset catalog grew beyond the models on the map. Preserve the current test until a replacement test validates every catalog asset independently and current map placements. |

No production deployment. Existing authored map is unchanged except the Dockside pin and Sundial fishing pier’s 0.75m shoreward adjustment.
