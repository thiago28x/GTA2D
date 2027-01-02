# TODO-SYNC — active agent handoff

As of 2026-12-23 · Vice Key (Map 1)

**Protocol:** Pull dev first; read this file + recent commits. Add one line for your active task, scope/owner and blocker (if any). Update or remove it when handing off; include commit/test evidence. Merge other agents' notes, never overwrite them. Keep this under ~40 lines; move detail into docs. This is a coordination log, not authorization to deploy.

## Next / blockers
- [x] Dot added Catch of the Day route handles under Map Editor Story and a five-checkpoint Mission Studio-only boat draft. Two focused checks passed; no live missions or map source changed.
- [x] Dot added the existing Cottage as the one optional NPC Studio reference. Original room assets, common lighting, and the unchanged 778-triangle Diva3 verified through a Studio/Cottage round trip.
- [x] Dot unified all NPC Studio presets on one ceramic stage and soft lighting profile; refined only Diva3 (778 triangles), with a reference pose and palm-mounted tote. Four rendered presets inspected; three controls checks passed.
- [x] Dot added a standalone Diva3 Studio preset. Matched front/side/back renders inspected; 790 triangles versus Style C's 792, flat painted face, original presets unchanged.
- [x] Dot curated all seven bar/club interiors and the Nightclub Crowd paint mix with medium/long-haired clubwear, evening and cabana presets. Tagged outdoor nightlife looks match; staff, placements and schedules unchanged.
- [x] Dot tuned Bad Influence only: character key/rims, glossy floor, haze beams, pink stage and amber VIP. Matched before/after and three other Solo views checked; no hardware timing.
- [x] Dot added the loopback Solo Scene Director with the Blue Hawaiian protagonist and a recast Bad Influence skit. Director timeline and the real portrait preview verified. Capture casting, actual engine music and fixed-step export: docs/scene-director.md.
- [x] Codex conditional objectives, SMS and reactive dialogue. Dockside surprise verified with two focused tests and Chrome stationary delivery.
- [x] Codex Mission Studio dynamic vehicle cards and name token. Two workshop tests and Chrome van/bike preview plus token insertion passed.
- [x] Codex Mission Studio transcript icons and cast portraits. Chrome verified Marta and Nico portraits, SMS filter and edit field.
- [x] Codex Mission Studio overview, copy editing, optional playtest and motorhome parking fix. Two focused tests and Chrome Dockside delivery/return passed.
- [x] Gemini added `Style B · Goth Girl` (`npcs3d/goth-girl-style-b.js`, `#goth_girl_style_b`) matching reference #2 in `npcs3d/index.html` with 1px ceramic studio view. Syntax + 2 focused geometry/rig tests passed; owner visual review pending.
- [x] Dot calibrated the Style A mesh to the exact crop and added its own 1px ceramic studio view. Matched-angle 3D/reference comparison reviewed; browser render unverified.
- [x] Dot added Meadow Grass Brush with three densities, feathered round clumps and cell-instanced wind in gameplay. No map placements changed; in-game review pending.
- [x] Dot delayed the next mission offer and sound until 20s after Job Done closes. Three focused UI timing checks passed.
- [x] Codex added six Vice Key patrol zones. Navigation passed. Headless Solo received pirates on four routes, in camera on three, with warnings on North Passage and west. West timed out near destination. Owner balance review pending.
- [x] Lari unified arcade cabinets (bowling + neon bar + catalog = one `arcadeCabinet` furniture, 3 variants) and made the space variant playable: E to play, first-person screen camera, player hidden, Star Invaders minigame. Racer/fruit still attract mode. Owner in-game check pending.
- [x] Dot stocked all 30 Vice Key piers and added bounded free-roaming traffic, safe local passing and broader pirate zones. Map 1 offshore and pier checks recorded in docs/pier-boat-traffic.md.
- [x] Dot replaced spawn-on-attack pirates with persistent zone patrols. Vice Key starts 10 boats across 8 zones; pursuers return to patrol, losses refill offscreen. Three tests and local Solo render passed.
- [x] Dot restored ordinary boat coverage near occupied waterfronts and added safe routes on published maps without piers. Prior absence reproduced; owner gameplay check pending.
- [x] Codex added light impacts for flowers, berries and pine nuts. Hibiscus and coconut tests passed. Owner mix review pending.
- [x] Codex added a shared fruit landing sound. Two impact and pickup tests passed. Owner mix review pending.
- [x] Codex made hibiscus blooms harvestable. Three tests passed for drops, pickup and refill. Owner visual review pending.
- [x] Codex fixed wild hive melee drops and support. Three checks passed including geometry for 30 hosts across ten authored maps. Pelican Strip still rejects mansion_spanish. Owner visual review pending.
- [x] Codex added 4 m pickup of up to ten matching fruit. Three pickup tests passed including overlapping claims and partial capacity.
- [x] Codex added close tree melee assist and held harvest. Selection, combat priority and room validation passed. Owner control review pending.
- [x] Codex added local melee shakes to non-crop trees and cached harvest leaves. Three focused tests passed. Owner visual review pending.
- [x] Codex added canopy grain, lime contrast, stems and shared harvest effects. Anchor, mixed batch and release tests passed. Owner visual review pending.
- [x] Codex added camera-facing fruit glimmers. Three focused tests passed. Owner visual review pending.
- [x] Codex added wild hive falls, tree shakes and fruit bounce. Three focused tests passed. Owner visual review pending.
- [x] Codex added Luana to Wake Up Broke. Follow/boarding, reconnect and Travis-to-Redban flow passed. Owner visual review pending.
- [x] Codex Dockside chase. Chrome memory room drive, cargo loss/retry and $750 win, 4 kills, 39% cargo. Three focused checks passed. Check frame stalls and offline Solo on device.
- [x] Codex varied Map 2/3 vegetation, housing and industry. Fruit anchors, 1,003 mesh builds and map equivalence passed. Owner visual review pending.
- [x] Codex added Lowbank gallery cottages to Map 2. Mesh split, parking and pedestrian routes passed. Owner visual review pending.
- [x] Codex split Map 3 duplexes into Sawtooth, Saltbox and Twin Gable. Map equivalence, listing photos and parking passed.
- [x] Codex added regional crops, wild hive hosts, pine nuts and berries. Three harvest tests passed. Maps unchanged. Owner visual review pending.
- [x] Codex added ten regional tree brushes. Cross-map save validation and Chrome brush selection on Vice Key plus Esc passed. Maps unchanged.
- [x] Codex added eight optional Mangrove Bay plants. Editor mesh reuse and in-memory Map 2 round trip passed. Maps unchanged. Owner visual review pending.
- [x] Codex added five Rust Harbor conifers. Map 3 and mesh reuse passed. Registry test also fails on 9f375391 for Pelican Strip mansion_spanish. Owner visual review pending.
- [x] Codex fixed Model Editor furniture autosave for Definitely Yours, Dayboat, Aster Coast Museum and Laurel Bay Outfitters. Chrome drag, lost response, undo/redo and reload passed with isolated data. Bun save/collision test passed. Reload open games after edits.
- [x] Codex revised 39 exterior models through b3795ec6. 49 Chrome comparisons and 3 collision/sign tests passed. Street and hardware review pending.
- [x] Codex detailed ten Rust Harbor exteriors. Matched Chrome mesh renders and two sign tests passed. In-map review pending.
- [x] Codex centered shirt openings and added three tropical prints. Three pixel and saved-look checks passed. Owner visual review pending.
- [x] Codex refined all seven watercraft. Stock and custom mesh builds and disposal passed. Owner in-game review pending.
- [x] Codex narrowed helicopter foot collision to the airframe and cleared it overhead. Helipad crossing, movement and safe exit tests passed.
- [x] Codex cleaned up Caravan seams. Vice Key Solo pier views, metallic paint separation and propeller pivot checked.
- [x] Codex added island map stop for road vehicles in prediction and room simulation. Two movement-sync tests passed.
- [x] Codex added marked helipads. Vice Key Solo and editor toggle, serialization, undo and redo checked.
- [x] Codex detailed the Belle 206 airframe and both rotors. Checked four Vice Key Solo angles and mesh counts.
- [x] Codex added six beach pedestrian looks with stable colors. Vice Key spawns and bundle checked. 81 passed, bench height and diner date also fail on 54a4f95b.
- [x] Codex added night reflections at Club Marea and Midnight Bar. Solo visuals, RTX 2050 265/300 m, bundle and 25 tests checked.
- [x] Codex reused world clouds at noon inside Aqua Paradise. Midnight Chrome room preview, client bundle and 7 tests pass.
- [x] Codex added a localized interior exit arch at Aqua Paradise. Chrome both sides and 5 focused tests pass.
- [x] Codex fixed Tidal Wave seeded palette in game and preview. Map 1 mesh colors, options and links pass (9 tests). Original mall in buildings3d/backups.
- [x] Codex Dockside van rear doors: timed mission-only hinged presentation, reset/cleanup covered; 3 mission-world tests pass. Existing BAIT_SHOP clearance assertion still fails; visual playtest pending.
- [x] Codex Task 7 exact road assets and returning closeups. Chrome 36-car interest 19.6→7.4 ms, lifecycle test passed. First HD build and Map 1 street GPU validation pending.
- [x] Codex added localhost-only phone mission reset. Wake Up Broke step zero, production UI gate, bundle and 7 tests passed. Dockside van clearance fails at BAIT_SHOP.
- [x] Codex matched Dockside pickup to Travis. Both mission-world tests passed. Server playtest expects “Redban Marina” in concurrently edited offer.
- [x] Codex set outdoor walking to widest zoom, separate from vehicles. Matched previous zoom-out matrices exactly. 68 tests and bundle passed.
- [x] Codex enabled desktop and touch walking auto-follow in all directions. Held input stays straight. 57 tests and client bundle passed.
- [x] Codex added chat blocks, reports, moderation and friends only. 17 tests, Chromium UI and PGlite passed. Review Admin > Users > Chat reports regularly.
- [x] Codex disabled residential bloom in both graphics modes. 20 tests passed, Chrome home comparison and aquarium profile switch verified.
- [x] Codex separated Play As audit data from gameplay. Profile, mission deed/restart, messages, inventory, admin and daily HEAT checks passed (20 tests). Keep session checks out of gameplay.
- [x] Codex aligned Play As home access and invites with regular login, refreshed tours on purchase. Home/housing tests 36 pass, 3 layout failures reproduced on e1d97101. Pull blocked by concurrent edits.
- [x] Codex made lightweight decor passable across interiors and tightened chair footprints. Narrow aisle and casino simulations checked. 85 passed, same 16 failures as 37b4786d.
- [x] Codex bounded stale controls and ordered boarding/exit acknowledgements. Touch Chrome 2px delayed snapshots and real WS passed. 102 pass, 3 baseline failures (solo diner, wall escape, garage SERVER_BUSY). Verify on A25 with updated room and client.
- [x] Codex editor performance on dev. Chrome road click 7 ms, keyboard undo/redo 80–92 ms. Terrain, poles, road drawing and transforms batch detail work. Mixed edits matched history after idle.
- [ ] Map 1 route gap in rays_beach_rescue from vicekey.beach_rescue to vicekey.beach_checkpoint_4 on both committed and working maps (editor-story-routes.test.js). Verify authored access before release.

- [ ] **P0 Waifus:** verify actual OpenRouter, Stripe test subscription/webhook/portal and browser push opt-in before enabling paid access. Providers were mocked in smoke. See `docs/hooker.md`; no live charges or credentials in repo.
- [ ] **P0 release:** manual Map 1 smoke on target PC/phone; check production-mode gates before deployment. Housing is enabled on dev, gated in production; do not silently enable paid deeds. Unmapped estates stay off the shop.
- [ ] **P1 Android v1.1 native Google Sign-In:** web GIS button is intentionally hidden on Capacitor Android for Play Store v1 (Email/Password only). After uploading v1 and enrolling in Play App Signing, copy the Play App Signing SHA-1 into Google Cloud Console (Android OAuth Client ID for `online.turbovice.game`) and wire Android Credential Manager (`androidx.credentials` + `googleid`) in `MainActivity.java` + `shared/landing-page.js` -> existing `POST /auth/google`.
- [ ] **P1 seasonal dresses** — pricing and checkout pending. Existing account unlocks work from home wardrobes. No relationship progress or seasonal home offers. See `docs/holiday-2026-purchase-plan.md`.
- [ ] **P1 economy:** time real starter sessions; first trailer target 4–6 substantial sessions is projected, not measured. Multiple homes stack bays. Keep prices/ledger/admin dashboard aligned; `docs/mmo-economy-balance.md`.
- [ ] **P1 load:** v21 live with load bundle (−53% desktop / −57% emulated mobile in matched QA); integrated candidate keeps viewport-first boot and bundling. Real phone test pending. `docs/game-load-performance.md`.
- [ ] **P1 performance:** Tasks 1-5 on dev (RTX 2050 shoreline GPU -26%, not city-wide FPS); Task 6 indoor CPU submission improved, 27 focused checks passed, frame tails mixed. Task 8 retained the original shader after two M5 runs, pixel match but mixed GPU and worse frame p95. Task 9 held after two M5 runs and one lifecycle test. Frame p95 improved, median GPU rose. Task 10 held after native profiling and three bundled cold/warm pairs on 2639272b. Cold first frames varied. Task 11 held after street, staged curbside and pose replay checks. One skippable idle per frame, no reliable gain. Tasks 12–20 unmeasured. Busy-street benchmarks at fixed settings, shoreline only for water; see `docs/performance-decisions.md`.
- [ ] **P1 Vice Key missions:** live cards now use real linked venue actions, beach rescue and curbside NPC handoffs; Phone Missions supports server-acknowledged resume/restart/retry; preserve mission version/receipts, parking and player control restoration. Manual full drive-through on target devices remains pending. See `docs/vice-key-mission-location-audit.md`.
- [ ] **P2 email:** SES sender adapter exists; auth/receipt integration not verified. Confirm before wiring or sending.

## Verified / regression traps

- Codex game driving — ee20ba05 handbrake drift and sample SFX, plus Road Assist (desktop opt-in, mobile 100% default, keyboard turn and reload verified). Bundled Chrome touch, gas through S-bends, replay, bikes, jet ski and mute verified. Wall escape fixed. Chrome taxi rear bump verified with both right tires lifting 0.52 m. fb521b5b scales 94 cars equally, e06353d4 enables passing. NPC spacing tests on Vice Key, Rust Harbor and Miami Core also fail identically on 16f8ae10.

- Authored interaction range stays unchanged; green interior mission cues point to the actual NPC, with small ground cues reserved for non-NPC targets. Positive mission and interaction UI uses Vice Green, not the warning/selection palette.

- Interior staff use street NPC scale and paint; named room residents are staged in place of mission clones (Bob's counter remains the same collection point). Diner and surf mission shifts use their author-assigned counter slots.

- Bob's Garage is full-size (8.2 x 7 m) at its existing `vk-lot-90` pose; preserve the site-bound door, drive/foot approaches and mission/parts-counter links. Bank and neighbors are unchanged. 16 focused mission/collection/interior checks pass.

- Ambient watercraft choose random navigable piers, reroute around blockers and preserve player boats. `4266591a` raised the random pier watercraft / new Boat Berth spawn chance to 90% (`PIER_BOAT_SPAWN_CHANCE`), leaving explicit authored berth chances and seaplane berths unchanged; 41 focused tests pass, 47 client bundles built. See `docs/pier-boat-traffic.md`.

- Grounded collection v2 replaces the rejected menu-XP branch: real museum/pawn/clothing/fish/garage/grocery recipients, rare deliveries XP, physical stockroom CATs, fruit juice, 18 photo birds and 15 fish. No conversion or street clothes. Unknown catalog IDs from mixed-version welcome packets must not abort world sync; crabs sell at fish markets without XP. Fishing now has held rod, bite meter/ripples, overhead catch pose and themed Bag/Compendium/venue UI. See `docs/collection-venues.md`; keep the old feature branch unmerged.

- Home visits stay in the party until **Send her home**. Routines, owned dresses and re-entry verified on dev with 56 focused tests and 324 visits. See `docs/home-guests.md` for migration 024 and controls.
- Residential garages: all ten enclosed interior pockets widened independently of exterior lots and bay counts; actual parked cars use matching oriented client/server collisions. Social areas and tight corridors subsequently widened in ten enclosed-garage homes; compact homes and exterior meshes unchanged. See docs/interiors.md.

- `00f2944`: real ride → contact → diner date; Waifu quota/retry/billing/push ownership; 21 targeted tests pass. Housing/parking and seasonal garage delivery included. Migrations must be restart-safe: crime points 014; NPC JSONB 020. See `docs/server.md`.
- Showroom photo art: real Map 1 sunrise/sunset/midnight scenes; bold paint matches delivered color. Vice Rosa always Miami pink; seasonal liveries unchanged. 38 fitted customization photos cover all 21 HEAT cosmetics + 17 cash paint presets. See `docs/showroom-photography.md`.
- Showroom: six permanent HEAT cars (200–2,800), four Christmas cars, direct cosmetics and available homes; verified Chrome/PG purchase, receipt, claim, navigation and admin sales; no prototype cards. Existing cash dealers unchanged.
- Christmas cars: HEAT only, signed-in purchase; permanent ownership, offer ends 2027-01-01 00:00 UTC; full garage = owned, awaiting bay. Never double-charge retries. Guest CTA “Sign in”; paid CTA “Get [item]”.
- Fast regression: `bun test server/test/{companion-flow,waifu-backend,housing-flow,night-workers}.test.js`; browser scripts `scripts/check-{waifu-smoke,seasonal-car-purchase,seasonal-car-gameplay,showroom-navigation}.mjs`. Use disposable DB/mocked payments; two legacy building-art assertions previously failed independently.
- Keep pixel scale 1–3 independent of graphics presets; no visual degradation for speed. Map 2 only if explicitly requested.

- Test debt: full suite 1,338 pass / 3 fail (traffic overlaps only); dynamic layout policy in AGENTS.md; `docs/test-debt.md`.

- Pelican Federal Bank: linked exterior/interior assets in Commercial and Interiors catalogs; no map placement, cast or mission logic. See `docs/interiors.md`.

- Middle-class interiors: nine renovated layouts, shared wardrobe/outfit saving and storage-room geometry; future collectible storage remains pending. Small home plans and exterior garage bays unchanged. See `docs/interiors.md`.

- Casa del Azulejo: unplaced, model-linked ground-floor mesh only on `feat/azulejo-interior`; Studio and disposable front-door entry/exit verified, 20 focused tests pass. See `docs/azulejo-interior.md`.

## In progress / claims
- Codex — editor bell lists missing required buildings on the active map. Three focused checks passed. The current Vice Key map has all required services.
- Codex — moved Vice Key Auto Sales to the new Almost New Auto lot. Three focused approach, purchase and delivery tests passed. Owner in-game review pending.
- [x] OpenCode — cars.html sidebar category click now focuses/pans camera on that lot, hides other lots (vehicles, outlines, badges) and collapses other categories; click again/Esc/All vehicles restores lineup. `node --check` + showroom-layout tests pass. Uncommitted; owner visual review pending.
- [x] OpenCode — cars.html restores the last focused category on load (`cars3d.lastLot`); All/Esc clears it, picking a car saves that car's group. Syntax check passes. Uncommitted; owner review pending.
- Codex — shortened salt-marsh reeds for player visibility. Browser-target syntax build passed; mesh check blocked by missing three dependency. Owner in-game review pending.
- Codex — room cutaways extended to 14 fixed homes. Campers unchanged. Three focused tests passed and five Solo layouts reviewed.
- Codex — interior backgrounds default to off-black; Aqua Paradise retains its sky. Gun shop uses indoor lighting and its countertop no longer self-glows. Seven outdoor-scene checks and browser bundle pass; owner in-game review pending. Pull blocked by concurrent edits.
- Codex — cars studio overview hides the test track and clears the driving camera before drawing; render-state tests pass. Visual review and hardware timing pending.
- Codex — Impaled low-poly body, glazing and grille rebuilt. Browser bundle passed; owner in-game review pending. Hardware performance unmeasured.
- Codex — cars.html all-vehicles overview hides test track, scenery and crash wall; explicit track view and selected vehicles retain them. Syntax and diff checks pass; visual review pending.
- Codex — teardrop sleeper interior linked. Map doors, cabin routes and browser mesh lifecycle passed. Owner visual review pending.
- Codex — Magnolia interior door surround and trim fixed. Mesh ray test passed.
- Codex — Magnolia Landing exterior steps, door elevation and garden collision fixed. Rear pool and its collision removed. Porch and footprint tests passed.
- [x] Codex furnished Maravilla, Tidelens and Aurelia. Room cutaways also cover Magnolia. Three connectivity tests passed and four Solo interiors checked. Map placement unchanged.
- Codex — animated teardrop fire tips and embers. Solo day/night and 3 fixture tests passed.
- Codex — Magnolia Landing walkable ground floor linked to its Vice Key exterior. Chrome Solo entry, rooms and exit reviewed. Three focused tests passed.
- Codex — removed five legacy low-poly mansion presets/mesh builder; retained all other mansions and named estates. Three focused catalog/listing tests pass. In-game capture blocked: browser automation host unavailable.
- Codex — repaired teardrop camper and night fire (9e4e93b4). Isolated angles, Vice Key Solo noon/midnight and 3 fixture tests passed.
- Codex ? grouped Cottage, Farmhouse and Coastal Bungalow under Small Homes in building, editor and interior catalogs; catalog check passed. Browser verification blocked by missing `three` dependency; pull blocked by concurrent edits.
- Codex — navigation routes hide within 8 m or the objective radius; manual waypoints clear on arrival. Four focused navigation/map checks pass; in-game check pending.
- Codex — local admin user deletion handles PostgreSQL owned records and preserves ledger entries; direct local development only. Disposable PostgreSQL, account, mobile and remote-admin tests: 9 pass; no production deployment.
- Codex ? tree brushes allow overlapping crowns with 2 m trunk clearance; drag dabs retry open ground. Editor foliage and coastal tests: 16 pass; browser check pending.
- Codex — car social reactions end after one encounter, including speed changes; pedestrians resume routines. Night-worker and NPC manager tests: 28 pass. Pull blocked by concurrent unstaged edits; uncommitted on dev.
- Codex — hid exterior car/race markers, mission props, police cars and vehicle effects in interiors; 39 focused checks pass.
- Codex — setup gender filter defaults to male; saved looks remain selected in wardrobe. Setup preview tests: 3 pass.
- [x] OpenCode — setup page skin options limited to first 4 tones (`#8d5636`, `#5e3824` removed from swatches + tap-cycle in `setup.js` only); shared `SKIN_TONES` untouched so existing looks still decode. `node --check setup.js` + inline decode check pass; uncommitted (concurrent edits in tree), owner in-game review pending.
- [x] OpenCode — random NPC skin limited to first 4 tones (`RANDOM_SKIN_TONES` in `npcs3d/presets.js`, used by `generateRandomNpcConfig` + `beachPedestrianLook` only); authored presets (Boardwalk DJ, Dockworker, Police Sergeant, etc.) keep literal `#8d5636`/`#5e3824`. Seed-loop check (2000 random + beach variants) passes; `fashion-presets.test.js` 3 pass. Uncommitted; owner review pending.
- [x] OpenCode — npcs3d studio MMB grab-pan (`_panBy` in `npcs3d/renderer.js`; content follows cursor, speed scales with zoom frustum, sun target follows, browser autoscroll suppressed) + HUD hint in `index.html`/`viewer.js`. `renderer-controls.test.js` 2 pass. Uncommitted (concurrent viewer.js edits in tree); owner in-browser review pending.
- [x] OpenCode — npcs3d studio Mesh View modes (`setViewMode` in `npcs3d/renderer.js`): Solid / Faces (flat normal-shaded) / Edges (30° feature-edge overlay) / Vertices (point overlay), buttons in `index.html` + handler in `viewer.js`; overlays inherit mesh transforms, re-sync on rebuild, hidden in the outline normal pass. `view-mode.test.js` 2 pass (+ controls 2 pass). Uncommitted; owner in-browser review pending.
- [x] OpenCode — npcs3d studio split panels (`npcs3d/index.html` only): flush-attached full-height left panel (`panel-left`, `--left-panel-width: 300px`, 252px under 1150px) holds header + Modo de Visualização/Cidadãos/Corpo & Pele/Animação/Emotes; floating right panel keeps Roupas/Acessórios/Luz & Câmera/Malha. Canvas is offset by the left panel width (narrower on ultrawide) and HUD/json bars shift with it; viewer.js unchanged (IDs/order-independent). Markup counts verified (2 asides, 9 sections, IDs unique). Uncommitted; owner in-browser review pending.
- Codex — sevenEleven konbini uses grocery gameplay. Chrome Map 1 door and models.html#sevenEleven offline entry verified. 71 pass, same 10 failures as e1d97101.
- Codex — sevenEleven storefront, lit Japanese drink machines and rooftop detail. Chrome day/night mesh previews and 20 building/lighting tests passed on dev.

- Codex phone navigation: compact Apps/back/title/close header; three-column launcher replaces persistent tabs; gallery storage details expand on demand. Chrome portrait/landscape + Spanish navigation/gallery checks and 5 mission/property tests pass; dev only.

- Codex Phone Gallery: latest 60 camera JPEGs/profile (cars/scenery/birds) in device-only IndexedDB; no upload/download. Camera preview/photos hide the local player and contact shadow, restoring normal visibility on exit (Chrome verified). Phone and O shortcut allow camera use in any location/movement state (indoors/driving/swimming/airborne verified); ordinary shots save without museum requests; bird credit is separate. Browser car-shot/reload/mobile/limits/errors checks + 8 wildlife/delivery tests pass; dev only. See docs/collection-venues.md.

- Overnight candidate integration: preserve exact user collecting prototype on dev only; DO NOT deploy collecting without explicit approval. Game/editor runtime and Waifu work merged with load optimizations; see docs/overnight-integration-dev.md. No production promotion.

- Local test tools on normal dev port 5173: `/missions.html` has a read-only map snapshot and disposable story runtime; `/items.html` simulates rotations and storage in memory. Neither has a production endpoint. See `docs/mission-studio.md` and `docs/items-lab.md`.

- Population editor: shared exact placements + two paint layers, replaces road/beach spawn sites only, bounded decorative wildlife. See `docs/population-editor.md`. No authored map additions or production rollout.

- Beach water music (OpenCode): `assets/music/beach/*` streamed in `game3d/music-controller.js` when navigating on water in a water-capable vehicle; two tracks rotate with crossfade in/out. `50b1d3b`; 8 focused tests pass. Committed on local `dev` only (not pushed; concurrent edits/behind origin).

- Home safehouse music (OpenCode): `assets/music/safehouse/Safehouse-Lounge.m4a` fades in whenever the player enters any home interior view. Fixed a keydown-unlock path that restarted the beach track while driving on water (missing `onWater` argument). `1be0b9db`; 9 focused tests pass. Not pushed; other agents' edits uncommitted.

- Music rotation sync (OpenCode): added the tracks present on disk but missing from `MUSIC_TRACKS` in `game3d/music-controller.js` — morning `neon-skyline.m4a` (Neon Skyline), night `MagentaDuskRoam.m4a` + `NeonDrift.m4a`, beach `Island Breezes.m4a` + `Seaside Drift.m4a`, casino `casino1.m4a` (casino interior type `luckyTideCasino`, two-track rotation). Uncommitted (other agents' edits in tree); 8 focused music tests pass. Still outside rotation: `interior/saltyparrot/VelvetTropic.m4a` + `SaltyParrot.m4a` (tikiBar station is single-track, needs array support to rotate).

- Seaplane descent braking (OpenCode): `shared/seaplane-physics.js` airborne braking now uses full `brakeDecel` in takeoff/cruise/landing, Space brake works airborne, landing coast-down and braking sink rate strengthened; takeoff/landing thresholds and 8 m/s touchdown floor unchanged. 36 focused plane tests pass (seaplane/small-planes/mangrove-sawgrass/offshore-limit/ambient/helicopter).

- Android APK / Play Store v1 & Phase 5–6 (Gemini): fixed 38% bundled AAB map-load CORS failure (`GET /api/region-map/:id` + local bundled map fallback on CORS/404/schema mismatch + bundled `assets/music/sfx/`), added release-build error telemetry (`POST /api/client-errors`, `GET /admin/client-errors`, `admin.html` Client errors card, on-screen diagnostic code + Retry/Lobby buttons), plus Phase 5 FCM Push wired locally (`turbovice-54c7c`, gitignored). **Pending:** rebuild & upload bumped AAB (`versionCode 3` / `1.0.2`), deploy `dev` -> `main` for `/api/client-errors` & `/api/region-map/:id`, real-device FCM smoke test, production `WAIFU_FCM_*` env vars, and Play Console `POST_NOTIFICATIONS` declaration.

- Editor semantic search (OpenCode): `3a2f0b0d` added a small curated `assetType`-keyed tag table in `shared/asset-search-tags.js` for 12 uniquely named venues (e.g. barber/hair/salon, mod shop/tuning); wired into both asset palette and Find Object with tokenized matching + generic-label row meta, no map renames. 35 editor tests pass, 0 fail. Committed on local `dev` (not pushed).

- Codex - aircraft exits, seaplane reboarding, helicopter wrecks and water sinking. Three room regressions passed. Owner visual review pending.
- Codex polished 13 Poors exteriors. All built with finite geometry. Owner visual review pending. Concurrent map edits blocked pull and push.
- Codex shared party follower and stairs. Stair and Luana tests pass. companion-flow bar entry fails at line 168 on baseline too. Owner visual review pending.
- Codex party travel: swimming, mixed vehicle transfers, passenger doors and rider visibility. Three party-travel regressions passed. Owner visual review pending.
- Codex party followers match player speed and run pose. Speed, stair and Luana tests passed. Owner visual review pending.
- [x] OpenCode — cars.html split Boats & Aircraft lot into Watercraft (7) and Planes & Helicopters (9); performance filter split to match, hood-deformation exclusion updated. `showroom-layout.test.js` 2 pass. Uncommitted; owner visual review pending.
- [x] OpenCode — vehicle HUD DMG inverted: label is now damage taken (pristine DMG 0%, full bar), fill green ≤20% DMG, yellow >20%, red >80% (text severity follows same thresholds; burning still ON FIRE). `frame-hud.test.js` 3 pass. Uncommitted; owner in-game review pending.
- Codex passenger boarding sprint and quicker seating including Dockside. Three party travel tests passed. Owner visual review pending.
- [x] Gemini — widened sidewalks (1.6 m/side standard, 2.2 m wide), raised ~8.5 cm curbs with ribbon-aligned slab/curb/border texture (no diagonal UV seams), crosswalk curb ramps + full-width stripes, unpaved concrete aprons, and poles/planters moved off walking lanes. 11 bun + 2 static-layout tests pass; owner in-game review pending.

- Codex indoor party following and Luana room transitions. Three tests passed. Owner visual review pending.
