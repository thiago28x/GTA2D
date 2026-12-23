# Turbo Vice reliability and editor handoff

## Which branch to use

- For the **complete manual test**, use [`overnight/integration-candidate`](integration-candidate.md). It adds the exact current development prototype and independent Waifu feature to the editor and runtime work.
- **`overnight/editor-responsiveness`** is the recommended manual review branch. It contains the integrated reliability foundation plus the editor Fast/Detail, exact drag and brush, authoring UI and local editor backend improvements.
- **`overnight/reliability-performance`** is the narrower base for a runtime-only review. It excludes standalone editor UI/gesture features. See [loading and reliability ledger](overnight-reliability-review.md).
- **`overnight/waifu-dates`** remains independent. The dated companionship, seating, personalities and private phone work are not implicitly included in either review branch.
- No production deployment or writes to `dev`, `main`, or authored island files were made. The latest independently checked `dev@81a93b0` includes a separate collecting/bag prototype; retain it and its `game3d/main.js` integration if you later merge. Do not flatten the isolated reviews into conflicting parallel merges.

## Ranked bug and reliability changes

| Priority | Fixed or protected | Verification scope |
| --- | --- | --- |
| Critical | Map switch could write the outgoing island's objects under the incoming island ID. Tab and exact source revisions now prevent both out-of-order reads/writes and a stale tab overriding a more recent file; conflict draft recovery does not automatically write. | Two actual local HTTP servers, two tab clients, deferred read/write and draft/corrupt-source fixtures. |
| Critical | Truncated or malformed maps no longer come up as a plausible but wrong playable island. Room admissions and stale tickets reject stale/invalid map revisions; atomic saves and direct-local recovery remain available. | All authored maps plus invalid-source startup/repair/health and room rejoin fixtures. |
| Critical | Concurrent reconnects could leave one account in two rooms or overwrite the newer actor/transport. Per-account join/remove work, fence, shutdown and save ordering enforce one authoritative session. | Actual overlapping loopback joins and delayed persistence/cleanup fixtures. |
| Critical | Cash pickup and permanent collectible claims could credit twice or mark a permanent reward before cash committed. Reservation and atomic reward receipts now tie each accepted effect to one claim. | Two-account races, rollback and real disposable Postgres tests. |
| High | Unverified password email is not independent proof for live moderation or implicit OAuth account linking. Profile visibility, logout/transport revocation, defensive payload validation and private no-store responses tightened. | Memory, Postgres and loopback fixtures; no live account/provider credentials used. |
| High | Missions, disconnect coordinates, virtual stakes, paid repairs and relationship states had out-of-order or partial writes. Transaction receipts and ownership-aware drains keep outcomes attached to the original action. | Fault/retry seams, durable actual DB and game/solo fixture parity; no paid provider calls. |
| High | Broken/stalled sockets and modules could keep an indefinite loader. Strict map errors, bounded handshake, same-island reconnect, and real-render gate replace the false ready/stall paths. | Fake time and actual local WebSocket admission/reconnect. |
| High | Exact-looking release URLs could still read newer files from a mutable checkout. Sealed release staging keeps current and retained predecessor assets in sync with the shell and server map. | Disposable committed releases and served bytes/headers. Opt-in deployment setting, not live. |
| High | Road/coast drags rebuilt entire terrain/roads per input sample; object tools could accidentally draw full-quality scenery throughout motion. Fast reduces visual work without replacing exact picking/authored coordinates and commits final geometry once. | Actual authored model/geometry census, deterministic gesture/cancel tests. |
| High | Slope moves sank selected objects, a clicked pole's visible marker detached, and another touch could disrupt a brush. Exact finishing, rollback and scoped pointer ownership keep real pose and history coherent. | Sloped movement, last-release, mouse/touch ownership and mode/map-switch tests. |
| High | Vehicle/LOD deformation, light rigs, rebuilt roads and editor worlds left native resources attached or unreleased. Private ownership and released previews no longer depend on scanning unrelated caches. | Actual Three objects and exactly-once disposal, no GPU timing claim. |
| Medium | Opening or scrolling large editor panels rebuilt thousands of rows, while simulated previews reloaded full graphs on typed digits. Windowing, lazy asset buttons, ordered input commits, and disabled-preview authoring preserve the controls without the background work. | Actual authored object/asset counts, fake DOM and data-parity tests. |
| Medium | Sidebars/hover/fence/parking markers, HUD and minimap repeatedly rewrote stable content. Scoped controllers and exact invalidation stop steady-state work without changing visuals, critical labels or hits. | Stable-frame counters and exact movement/localization cases. |
| Medium | Larger numbers of players repeated NPC/vehicle packing and lobby snapshots. Conservative order-preserving indexes and reuse keep exact private/public payloads. | Seeded authoritative state/wire digests, synthetic viewer/traffic workloads. |
| Medium | Studio preview, async checkout, board and account views could show a stale view, drop latest setup/draft, or submit redundant requests. Exact revision/identity and event-driven preview scheduling now fence those sessions. | Fixtures and browser-target bundles, no purchase or live write. |

Additional per-component reproduction and deferred ideas are in the [render](overnight-render-review.md), [server](overnight-server-reliability.md), [data](overnight-data-reliability.md), [editor](editor-responsiveness.md), and [editor backend](overnight-editor-backend-review.md) ledgers. This was a targeted repo-wide review, not a statement that every code path is bug-free.

## Measured before / after

Different rows have different workload definitions. These are controlled CPU, asset, draw-group or fixture resource counts, **not measured device FPS** or a sum of cumulative speedups.

| Workload | Before → after |
| --- | --- |
| Module source discovered before real game viewport, static authored graph | 137 / 1.29 MB → 4 / 10 KB |
| Eager original landing gallery images | 4 / 806,948 B → 1 / 109,092 B, plus 10,562 B in tiny previews |
| Negotiated WELCOME vehicle metadata, same room fixture | 13.64 KB → 2.72 KB; older clients retain the full graph |
| Static authoring idle scheduler | 240 idle simulated refresh intervals → zero scheduled editor frames |
| Rust Harbor full road edit vs live schematic | 769,968 triangles / 13,674 draw groups → 9,802 triangles / 1 group during schematic, with exact selected roads outside live drags |
| Rust Harbor live coastline preview | 23.6 → 1.3 ms coarse-vs-live-outline fixture; one final authored build unchanged |
| Rust Harbor actual static scene matrix traversal | 10.06 → 6.13 ms median CPU |
| 2,232-record Rust Harbor Find Object sidebar | 2,232 potential DOM rows → at most 24 visible/overscan rows plus one held keyboard focus |
| Rust Harbor exact undo fixture (80 edits) | 1,192 → 402 ms total; measured retained text 55.5M → .711M code units; not heap usage |
| Rust Harbor authored brush fixture, 24 small district updates | 551 → 33 ms CPU with exact tiled preview |
| Rust Harbor partial sculpt updates, 120 representative dabs | 170 → 3.97 MB in requested attribute ranges; not GPU time |
| Vice Key local foliage movement save | 372 → 96 ms median, authoritative validated file output |
| Two authored local rooms idle during editor session | 653 → 33 ms CPU per 2 s; player-joined and production rooms default unchanged |
| 30-player room simulation after pier shape reuse | Vice Key 11.622 → 1.289 ms, Rust Harbor 16.620 → 1.006 ms median tick; exact state/wire for 500 sampled ticks |
| Fresh inverse traffic shares fixture | 126.28 → 3.94 ms for 60 exact requested shares |
| Snapshot packing, packed exact grid keys | 18–28% faster median pack in sampled full-room runs; exact bytes. Tick time was noisy in that experiment, so no additional tick-speed claim. |

## Short manual check

1. Run the branch locally and open `/map-editor.html?editorPerf=1`; leave Auto-save off for checks. Try **Vice Key** and **Rust Harbor**. In the editor gear, A/B **Fast** and **Detail** with the same overview/zoom, window size, idle AI settings and 5–10 seconds of continuous middle-button pan. Use **Copy JSON** for real p95 frame and Three counts. See [exact capture controls](editor-performance-diagnostics.md).
2. Drag one selected building and parking marker; next, drag a road node, coastline vertex and pole. Selected content follows, cancel does not change saved geometry, and a finished move gives one undo action. Pan while optional traffic and people are off, then toggle each back and check authoring controls remain editable.
3. Sculpt, paint one district area, plant/erase one foliage stroke, and undo. Switch islands immediately after a permitted stroke; no old ghost, coordinate, draft or cursor should carry to the next one. Check saving only on a disposable local copy or an intended edit.
4. Independent optional gameplay passes: fresh entry/reconnect, map health, old-tab lazy styling, menu/Phone and optional dating. Real device smoothness and browser visuals remain for manual review. No routine browser playtest was run for this handoff.

## Next candidates, not enabled without data

- More isolated editor-side spatial visibility decisions can reduce CPU outdoors, but candidate broad phases already tested slower on some small/random scenarios. Keep low thresholds; don't optimize hot loops based on file size alone.
- Assess process-level contention for editor authoring only if multiple Windows processes actually edit the same checkout. Local same-process editor tabs are fenced; unrelated external programs do not take a server CAS lock.
- Measure browser Transfer/LCP and device p95 with the opt-in instrumentation. The static game graph after the actual viewport still contains most authored modules; current improvement moves work off the pre-auth wrapper rather than eliminating all transfers.
- Gameplay quality remains independent. Experimental gameplay terrain chunks stay opt-in, and picking broadphase/special sign work that did not clearly improve observed costs was not activated.

## Traceable fixes and boundaries

These source commit references are included in the final review, either as linked ancestors or as one isolated editor/UI transplant per part. Follow each component ledger for flags, fixtures and the exact workload.

| Severity / symptom | Representative source checkpoints |
| --- | --- |
| Critical: outgoing map writes to the new island; stale source overwrites another tab | `06af938` editor session; exact disk CAS and subsequent separate-draft fixes on `overnight/editor-responsiveness`. |
| Critical: bad map boots as a different, supposedly usable island | `5397290` strict canonical world; `0c48a0f` lazy local pinned refresh with exact next admission; backend head `05013f4`. |
| Critical: account takeover joins leave a second ghost actor or regress final location | `a1b1ab6` serialized joins, paired removals and writes; `e5c346d` checked parallel join preparation; `4c90478` revocable transports. |
| Critical: two players take one cash pickup, or a durable collectible flag has no reward | `fc4f10e` owned claim lifecycle and atomic reward. |
| High: failed level save, fine or appearance debit leaves counters/cash out of step | `ff1b05f`, `d751f05`, `e5cccec`, `e239169`. |
| High: a retry turns a cheaper paid meal into another dish without a correct receipt | `9222835` original debit/item semantics; the optional integrated feature retains seating/serving while checking that original receipt. |
| High: a completed date/contact or speech flags are lost to a failed relationship write | `3866ab3` durable read/write/retry; optional date-feature merge retains journal, discovered notes and compatibility. |
| High: malformed action can corrupt wallet, room, or input state | `39b5bcd` typed active room actions; `1bf6cd5` safe exact money/quantity ceiling; `e239169` earned level reward ceiling. |
| High: live email claims grant moderation without independent verification | `de0abc2` verified visibility/moderation boundary; `4c90478` stale socket and session handling. |
| High: a player vanishes from a strict friend queue, never joins or is sent to a stale room | `3bd63cc` reconnect/explicit cancel; `6b9ecb3` actual friendship/presence check; `85c9eb4` in-game queue intent lease and return to lobby. |
| High: slow or failed viewport startup spins infinitely; login/hero work starts too early | `cfb55e7`, `d432bbb`, `d879703`; confirmed held graph rather than an unavailable separate loading branch. |
| High: stale shell, CSS or entry script mismatch | `9c44dc6` sealed staging; `bcfbf7a` exact Admin/mascot; `6c9c47c` public entry shells and staged module graph compatibility. |
| High: dragged road or coast point rebuilds the whole scene; cancel can leave an old preview | `d3500c7`, `d6f6c97`, `b54aac5`, `afe9216`, with scoped editor brush, pointer and map-session owners. |
| High: road/lamp/vehicle resources leak or a guest's named marker survives its deleted mesh | `f6cef57` deformation/LOD/lights/nameplate; `47022a4`, `83ecf02`, `d3d8fc8` editor resources and explicit ownership. |
| High: private account rows/messages or staged billing callbacks replace another session's data | `8317a54`, `80ba712`, `38afb26`, `e4dcef2` Waifu/Friends/property frontend request ownership and preview fallback. |
| Medium: feature board loses filter/account/scroll ordering or concurrent votes | `1ff5d6b`, `fcd8f0f`, `af8682b` exact paginated board and vote transaction. |
| Medium: actor interest/snapshot CPU scales with every room entity/viewer | `e76c56f`, `075815f`, `4ddf767`, `6c158b0`, `7355919`, `0d05120`, `30bab74`; measured exact query, state and wire semantics. |
| Medium: editor sidebar creates thousands of rows or refreshes a whole map graph each digit | `3d2758f`, `402be7a`, `5306c10`, `8b58079`, `20eeb07` windowing, lazy assets and inert paused preview panels. |
| Medium: labels and map pins drift against old camera or duplicate UI work | `0f3fff7`, `f72d3b4`, `5558418`, `6a63161`, `77cf92d`, `e754225`; actual menu/marker clock owners. |
| Medium: studio renders while paused, stale price/traffic writes win | `3cbc5df`, `fd5088f`, `05013f4`, `fa4858d`, `bcdc05e`, `fc94930`; fixture-only rendering and guarded local writes. |

### Module extraction and scope

| Coordinator | Initial `dev@5ebdddb` lines → final editor/review lines | Moved responsibilities |
| --- | ---: | --- |
| `game3d/main.js` | 6,074 → 5,430 | viewport/bootstrap, endpoint/rejoin, HUD & minimap, audio, shared renderer controls, menu routing, pin catalog/layout, door transition. |
| `map-editor.html` | 9,248 → 9,023 | stylesheet, input sampling and scheduler, camera, history/drafts, performance presets, exact sampling and grade work, selection indexes, object/asset browsers, parking/road/terrain previews, optional capture. New editor features are authored separately even though the main coordinator is still large. |
| `shared/room.js` | 1,676 → 1,495 | join preparation, room persistence and reward receipts, accepted action tracking, pickups, snapshot assembly/cache. |
| `server/index.js` | 1,494 → 1,475 | static release routing, realtime action boundary, session transports, local authoring handlers. |
| `landing.html` | 2,312 → 1,800 | gallery and lazy identities/tickets. |

The final editor source builds as 401 browser-target modules with the opt-in diagnostics in a separate chunk. The startup graph has **no static import cycles**; four modules / 9,988 raw bytes precede its viewport decision, versus the prior 137 / 1.29 MB. This is not a reduction of the entire game graph: the final runtime static graph is 491 files / ~6.16 MB uncompressed, which now loads after the viewport decision. Production staging remains opt-in. Source/destination CSS and local editor controls were checked without launching a browser.

### Known tradeoffs and remaining risks

- **Visual and memory tradeoffs:** Fast intentionally removes or substitutes optional detail; Detail restores it. Rust Harbor's measured geometry-centered static batching reduces submitted triangles while increasing close-view draw groups (on sampled poses); dirty district tiles also add static draw groups to reduce brush rebuild work. Locked scenery has a small one-time matrix setup cost. These are measured CPU/geometry directions, not displayed frame rate wins.
- **Unadopted optimizations:** Traffic obstacle grid was slower in comparable seeded benchmarks; dynamic picking broad phase and native sign traversal pruning did not justify adoption. Gameplay terrain chunks remain opt-in debug. Require real device measurements before changing default quality further.
- **Legacy account linking:** Existing password/Google links weren't silently migrated or credentials disabled. Broader linking/recovery for older unverified accounts requires explicit verified migration policy.
- **Vehicle ownership across processes:** Exact receipts and same-process ownership guards are improved; a dedicated durable vehicle lease/generation protocol for paused or reconnected legacy ownership is still deferred. Paid challenge escrow uses its own session lock; it is not a general vehicle fencing solution.
- **External authoring:** Same-server tabs and queued requests compare a source revision. A separate process that ignores the protocol can still write after the final comparison and before atomic rename. Keep the tracked file under one authoring server during edits. Competing browser drafts remain available through their separate recovery options; no automatic reconciliation replaces a file.
- **Live scope:** The synthetic PG providers and local WebSockets were isolated. No real payment/update, OpenRouter usage, production traffic, cloud browser or physical-device measurements. Release snapshot disks need retention capacity. Manual Fast vs Detail, live signed-in flow and gameplay visual checks are the next decision gates, not completed checks.
