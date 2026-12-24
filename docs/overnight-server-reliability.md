# Overnight server reliability ledger

Review base: `cfb55e7e5fbfcbd7f36fa1f94acfd2368a22fce2` (isolated startup review checkpoint). Original findings cross-referenced to dev `5ebdddbcb12c613309e7787c7999aecff289d5d0`. The integration branch and production are not modified by this server worktree.

## Phase 1 — account lifecycle and durable checkpoint ordering

**Fixed, P1:** A superseded asynchronous JOIN could insert into its original room *after* the new socket had become active, because the old cleanup checked only whether any socket for the account existed. Same-room takeover could overwrite the successor's player or retain stale net-ID/grid entries. Per-account lifecycle ordering now covers adds and removals, preserving independent accounts' parallelism. Superseded insertions are removed by identity before the newest reservation can load; exceptions and shutdown release reservations.

**Fixed, P1:** Room shutdown previously relied on close-event timing while clearing socket maps immediately. Explicitly schedule all accepted and pending player cleanups, drain account lifecycle promises, then unregister vehicles/stop rooms/close the store. No new JOIN accepted once shutting down. Actual active mission/NPC/vehicle checkpoint detach uses the standard remove path.

**Fixed, P1/P2:** A delayed periodic checkpoint blindly cleared new dirty movement and could overwrite a later disconnect save. Coalesced batch promise, compare authoritative saved coordinates after persistence, wait the older batch before the final save, and flush a fresh shutdown checkpoint. Crime-point/counter snapshots chain per player (rather than out-of-order absolute writes); level-up writes ordered, failed stat deltas are returned to accumulator and retried at disconnect.

**Verified:** `bun test server/test/reliability-lifecycle.test.js` (4 tests / 30 assertions): real MemoryStore loopback WebSocket same-room and cross-room delayed JOIN supersession, final server-stop removal checkpoint, movement during delayed periodic batch and disconnect-write order, out-of-order crime snapshot prevention. No browser or production tests. Remaining: process-crash level durable outboxes and provider calls require separate design.

## Prioritized next issues

- P1: money pickup room claim awaiting DB before marking consumed; permanent collectible flag and reward separate writes.
- P1: unverified email-derived moderator role and auto-linking legacy password account to Google with old credentials. Do not silently unlink/disable existing legitimate accounts; secure account migration policy needed. Google-only players absent from admin list, memory OAuth password login throws.
- P1/P2: lobby queue can stall after capacity recovery without ticket expiry; strict friend-room requests can block whole region after room disappears; queued friend ticket requires fresh relationship/presence check.
- P2: concurrent mutual friend requests insert opposite ordered rows; friend caps not consistently enforced for both parties.
- P2: each lobby subscriber repeats full room stats (sort tick samples, scan vehicles); quadratic queue position recalculation. Measure before claiming performance.
- P2: scheduled Waifu check-ins should filter banned accounts, including reservation and settlement; no live provider calls.
- P2: chunked JSON request body buffered completely before checking bound.
- P2: analytics startup replays historical backfills, marking new onboarded-but-never-played players as having played; atomic play session start/end counters; migration runner should key by filename (duplicate 012/013 prefixes) and preserve previous data. Do not apply destructive retrospective repair.
- Higher-risk deferred: durable challenge cash escrow across process death/DB failure, cross-process ownership heartbeat lease fencing, verified account linking policy; require scoped architecture/legacy data decisions, not speculative fixes.

## Phase 2 — lobby, friend relationships and account visibility

**Fixed, P1/P2:** Periodic queue pump retries after temporary server overload even if no player leaves; a strict join-friend request no longer blocks another room in the same region. A moved/offline friend invalidates their queued/ticketed destination; friendship removal revokes related pending access. Changed intent invalidates old ticket and queue position; ordinary and friend-spawn tickets are not interchangeable. Queue position broadcasting is linear in entries instead of quadratic. Per-viewer lobby state uses lightweight occupancy, world time and last-tick metrics, not the admin-only full tick-sample sort and vehicle counts. No wall-clock speed/FPS claim; verified access to full telemetry is unnecessary.

**Fixed, P1:** Google-only accounts now appear in admin list and /me, with a single verified provider email (no duplicate rows/pagination). Memory OAuth-only password login returns ordinary invalid credentials instead of throwing. Provider subject collision during concurrent link cannot produce a session for an unbound account. Live password signup/login cannot promote simply by asserting an allowlisted email; Google automatic role grant needs authoritative verified email. Live feature-board moderation requires the independent verified operator cookie plus game role; the trusted direct-local dev workflow stays available. Existing account roles are not forcibly changed. **Deferred separately:** Unverified legacy password-to-Google auto-linking needs a verified account-link/recovery policy; no silent account migration or password reset.

**Fixed, P2:** Friend mutations serialize by consistent player row locks in PG; memory mutations are synchronous, so simultaneous mutual invites auto-accept once. Both participants' accepted limits apply to acceptance, existing reverse duplicates no longer hide accepted friendships, and touched reverse duplicates can collapse without discarding the relationship. No global destructive migration.

**Fixed, P3:** Feature list orders same-millisecond submissions by insertion chronology in MemoryStore and stable PG tie-breaker.

**Verification:** Real disposable PostgreSQL and memory direct tests in reliability-auth/friends (5 tests/48 assertions), including explicit store mode checks; 3 new lobby tests/17 assertions, and corrected two legacy level-only lobby test fixtures to explicitly disable the newer story gate (does not change gameplay). Existing feature, account, friends, lobby-capacity behavior passed on loopback with those fixtures. Remote moderation denial tested; live operator UI flow not browser-tested. No live secrets or provider requests.

## Phase 3 — atomic pickups and permanent rewards

**Fixed, P1:** Shared room money spawned on the ground could be claimed by two accounts before either async wallet receipt marked it taken. Reserve the room pickup before the first await, release on failed/throwing receipt, and start normal respawn only when committed. One in-flight pickup per player prevents overlapping claims; disconnect waits for it before final stats. Ordinary and collectible claims reject respawn/scene-frozen actors just as the existing restricted pickup path did.

**Fixed, P1:** Permanent golden flamingo flag, count/milestone reward, wallet, lifetime stats and idempotency receipt now commit atomically for Postgres with a player row lock, and synchronously in memory/Solo. A DB failure rolls back flag and balance, so a retry remains claimable; concurrent distinct claims cannot award a milestone twice or miss it. Already collected flags remain untouched. Historic flags that may have been written without a corresponding old payout receipt are not retrospectively paid without a reconciliation/legacy policy.

**Modularity:** Extracted event-driven room pickup behavior into `shared/room-pickups.js` (old public room method still delegates); `shared/room.js` loses over 200 lines. Focused durable persistence in `server/db/collectibles-store.js`, wired into the existing store mixins. Offline economy owns its session-only collectible flags and wallet together; removed duplicate flag adapter from Solo setup. No protocol change, new dependency, schema reset or migration.

**Verification:** `bun test server/test/reliability-pickups.test.js server/test/interiors-pickups.test.js server/test/economy-balance.test.js` — 34 tests / 698 assertions. Includes two-account delayed shared cash race + failed grant rollback, memory + real disposable PostgreSQL duplicate/milestone checks and forced PG ledger write rejection after flag and wallet update (whole transaction rolled back, retry succeeded), offline wallet/flag parity, existing interior and pickup checks. No live accounts, payments, browser, or production tests.

## Phase 4 — session revocation and bounded network input

**Fixed, P1:** Revoking a token previously invalidated HTTP auth but existing lobby/game sockets remained usable until disconnect. Active transport registry binds authenticated socket to hashed session identity; single-token logout closes matching game/lobby only, while account-wide bans/logout close all and clear pending tickets/queue access. Recent revocation fences cover upgrades raced with logout or ban. Lightweight asynchronous one-minute revalidation also expires sessions revoked outside this process and does not kick players on transient DB outage. No raw tokens retained by transport bookkeeping.

**Fixed, P2:** Previously capped JSON and Waifu/webhook input was fully buffered before length checking. Shared streaming byte cap checks declared size first and aborts the actual stream at the limit, with correct multibyte UTF-8 handling. Stripe webhook keeps raw body semantics and uses bounded read before signature verification; no provider calls made.

**Verification:** Focused reliability HTTP-body, auth, lifecycle and remote-admin tests 12/154 assertions passed, including actual two-token game/lobby loopback logout and ban/ticket revocation; expired upgrade fencing; synthetic chunked cancellation, UTF-8 and exact accepted raw bytes. Existing remote-admin legacy-role fixture now explicitly provisions its role to verify the original impersonation-denial behavior. No production or browser requests.

## Phase 5 — startup race, analytics correctness and banned Waifu accounts

**Fixed, P1:** Concurrent server boots separately executed idempotent DDL; PostgreSQL CREATE TABLE IF NOT EXISTS is not concurrency-safe. A reserved session holds the same advisory lock over schema plus sorted migration files, released in finally; individual migration transaction boundaries retained to avoid holding every table lock until the end of a rolling restart. Prevents future simultaneous new-server instances creating duplicate relations (the reported waifu_accounts error). Existing schema/data preserved; no manual database edit.

**Fixed, P2:** Startup no longer infers gameplay from character setup. Analytics backfill of missing first_play_at uses actual non-impersonated play_sessions only, never overwrites already stored first-play times. Previously fabricated historical timestamps are not retroactively erased; their exact origin cannot be determined. Start-session row lock and transactional event+counter writes guarantee one first_play event; session end and cumulative duration commit together, and duplicate close remains idempotent. Explicit shutdown now ends sessions, including asynchronous start in flight. Legacy mission analytics fixture updated to simulate the current four-stage Dockside authority, not obsolete two-zone contract.

**Fixed, P2:** Paid proactive Waifu sweeps exclude banned accounts. The reserve and settle paths recheck account eligibility before provider reservation and before storing generated output, and push device lookup excludes banned accounts. An already-started provider call cannot be canceled by a subsequent ban but its reply will not be persisted or notified if banned at settlement. Existing consent/billing/rate/privacy semantics remain intact.

**Verification:** 11 focused analytics, lifecycle, Waifu backend and new real disposable PostgreSQL tests /147 assertions passed. Two independent PG connection pools initialized the schema concurrently, replayed startup after character setup, raced first-play starts and duplicate end, forced a mid-settlement counter failure to prove rollback, retried successfully, checked impersonation exclusion. Mocked provider/device test verifies no output/notification on ban, including ban during in-flight generation. After preserving per-file migration boundaries, the 3 relevant real PostgreSQL tests/87 assertions passed again. No historical metric rewrite, production DB, external provider or browser request. Long-term migration application ledger should be designed for versioned compatibility with already deployed replay-style databases; no false migration baselines introduced here.

## Phase 6 — garage and dealership transaction lifetime

**Fixed, P2:** Dealer, garage purchase, upgrade, store and retrieval captured a live player before asynchronous garage eligibility/read and owner-lock awaits, then operated against that stale actor. Recheck current actor object, room and connection identity, pending-respawn/busy state and the existing interaction radius immediately before committing the operation or reconciling an active car. A request accepted before movement can still fail naturally when its queued turn arrives; no new proximity restrictions, balance changes or reversal of already committed valid purchases. Dealer drive-away revalidates again after checkout; the existing rollback leaves a purchased car safely reserved in its garage on failed delivery.

**Fixed, P2/P3:** Malformed external UUIDs no longer throw a PostgreSQL UUID cast exception; invalid URI-encoded garage/vehicle route segments return normal not-found instead of 500. Invalid model types and non-finite positions reject normally.

**Verification:** 11 tests/195 assertions passed: deterministic delayed owner-lock and replaced connection races (no unintended debit), respawn denial, actual disposable PG malformed ID lookup, API malformed URI responses, existing entire memory WebSocket vehicle lifecycle, dealership and housing routes. No browser or production requests.

## Phase 7 — mission settlement, persistence module, receipt shape

**Fixed, P1/P2:** A completed mission could persist an abandoned checkpoint before its reward_pending receipt, leaving no recovery route if the process stopped between the two. Keep the last active checkpoint pending until durable reward settlement. Failed checkpoint clears leave the previous active marker true for retry. Disconnect waits for pending receipts before its final mission checkpoint. Unpaid debt settlement no longer grants successful mission analytics/job points before the debit, preventing repeated shortfall completions earning job rewards.

**Fixed, P2:** Final player cleanup now orders crime/stat/level-up persistence after mission settlement and waits for *all* final persistence operations even if another rejects; reconnect cannot start early because one branch raised. A story loaner is not spawned after the departing actor and its loaners were already removed; normal next join restores it from the mission receipt. Already recovered legacy reward_pending rows are settled but don't re-trigger potentially previously awarded completion points/analytics. Complete cross-process exactly-once effects still require a durable outbox; no speculative historical points repair.

**Fixed, P2:** Ordinary economy transaction replay now verifies original owner and action/item identity when available, preserving same-owner legacy generic `tx` receipts. Existing and new Pay 'n Spray receipt metadata returned as proper JSON objects, including older PostgreSQL JSONB string bindings (which otherwise spread character indices on durable replay). New mission progress and general economy ledger metadata bind explicitly via text→JSONB as objects, existing valid legacy strings remain readable. No rewrite/migration of historic receipt rows.

**Modularity:** Extracted stat accumulation/flush, crime ordering, periodic checkpoint and final disconnect persistence into `shared/room-persistence.js` while retaining room's existing public delegating methods. Over 100 lines of storage code removed from the simulation class.

**Verification:** 18 focused mission, economy, analytics and new tests /443 assertions passed after preserving the generic legacy receipt fixture; 13 mission-receipt, lifecycle and normal Vice Key story tests /112 assertions passed after room persistence extraction. Includes forced unpaid debt and checkpoint failure, delayed story settlement/late level-up on disconnect, final checkpoint delayed while another branch rejects, real disposable PG legacy/new JSONB receipt shape, owner/action replay isolation, and ordinary two-account story isolation/reconnect. No browser, production, or provider requests.

## Phase 8A — transient challenge accounting, exact actors, shutdown

**Fixed, P1:** Challenge stake debit or refund can commit even if the DB response fails. The previous code deleted the in-memory challenge before async payout and sent success even for a failed refund. Retain the immutable stake key/funding transition and fixed settlement plan, retry using the same idempotency receipts, cease duel damage during settlement, and issue ending messages/win-loss stats only after confirmed payouts. Pending room work survives ordinary idle reaping and map refresh (the latter coordinated with the map audit branch). Same IDs on replacement actors do not qualify as the original participants. Disconnect waits for the current accounting attempt with other final writes.

**Fixed, P1/P2:** Graceful server stop freezes challenges and refunds unresolved matches before transport disconnection can incorrectly be interpreted as a player forfeit. A pre-existing fixed settlement remains idempotent. Existing free/staked rules, levels, ranges and prices unchanged.

**Verification:** 21 targeted challenge, lifecycle and lobby tests /173 assertions passed, including debit committed then response lost, dual-refund response lost, exact identity after replacement, no duplicate UI/end counter, normal shutdown refunded balances. Memory/current runtime transient guarantees only at this checkpoint. If a PostgreSQL process dies outright before settlement, the old design still lacks persisted escrow; Phase 8B will address new-match-only recovery if safe, preserving active other-process matches and never refunding historical stakes speculatively.

## Phase 8B — durable new-match-only escrow with actual session fencing

**Fixed, P1:** Paid challenges previously stored cash debits durably, but the only pot record lived in room memory. A real process/connection failure could strand both stakes. Add the independent, additive `022_challenge_escrow.sql` migration for **new** matches only; the deposit, original depositor, wallet/stat mutation and ledger receipt commit in one transaction. Both settlement payouts, fixed winner/draw, and receipts commit together. Replays report the same actual outcome even if retried with a different proposed winner; no second debit/refund/win. No scan or speculative repayment of historical ledger-only stakes.

**Ownership/fencing:** A dedicated PostgreSQL reserved session holds a server-instance advisory lock for the lifetime of paid challenges. Each owned transaction runs on that serialized session and verifies its backend PID, random session marker, actual `pg_locks` ownership and persisted escrow generation. A long process pause or stale heartbeat does **not** invalidate ownership or refund a live peer. A reconnected/lost session cannot regain authority to award an old winner. Another process can recover only by actually acquiring the same lock nonblocking in its transaction; then it refunds precisely the deposits originally made, no game rewards. Bounded keyset recovery (50 rows per pass, 15-second timer; startup pass too) prevents a held peer from starving later interrupted rows. Graceful stop attempts remaining owned refunds before releasing lease. Permanent DB outage delays recovery conservatively; it does not mint a payout. One reserved connection per PG server is the explicit cost; free matches and MemoryStore behavior remain unchanged.

**Wallet visibility:** Recovery updates same-process actors without overwriting newer local results. A bounded recent-interrupted-receipt query refreshes affected live wallets on other instances too (up to 100 IDs per batch, indexed, two-minute overlap, row shared lock). The balance is always authoritative in PostgreSQL; if connectivity is down, UI catches up on the next successful reconciliation/transaction/reconnect. No new player-facing text, payment provider, external calls or real money handling.

**Verification:** Real disposable PostgreSQL 3 new tests /45 assertions for live owner with deliberately five-minute-stale heartbeat (no refund), actual release/termination, a new generation reusing owner ID (cannot claim win), competing recovery pools, one-sided/both-sided deposits, old ledger-only stake unchanged, replay exact outcome, forced debit and second-recipient refund ledger failures (atomic rollback), closed session rejects new funding/late win, peer wallet refresh, actual createGameServer lease wiring and normal shutdown refund. Combined challenge and startup tests previously 14/128 passed before the final wallet refresh addition; final three durable tests passed after it. No production DB, browser, or provider use.

## Phase 9 — snapshot CPU and metadata lifetime

**Optimized, P2:** Repeatedly scanned entire NPC lists and rounded/packed the same public entities for each viewer of a synchronous frame. A frame-local cache now shares public player/vehicle/unit/pedestrian rows only within that broadcast. NPC selection uses a lazily built spatial grid when at least eight viewers warrant it, then the same strict distance and hidden/dispatch filter plus original list order. Personal police timers/crime state, observation cadence, interior exclusion and private story-owner filters remain per-viewer. Vehicle interest candidate lookup/filtering is a single pass. Permanently removed vehicle IDs release server metadata tracker entries without suppressing the normal removal packet or changing sleep/wake on interest-area transitions.

**Optimized, P2:** In dense observer groups (eight or more players within 40m), serialize shared public rows once to escaped JSON fragments and assemble arrays; all personal/future fields still use standard JSON serialization. Sparse/small views keep the ordinary encoder, since measurement showed row reuse only wins substantially when many recipients share content. JSON key order need not match, but decoded data, row order and wire byte count do; no protocol change.

**Measured:** Direct same-process authored Vice Key baseline versus adaptive pack+JSON path, 177 NPCs /125 vehicles, seven alternating blocks of 180 frames with all viewers due for police payload, static simulated state and no network/browser. Median per-frame wall time: 8 clustered observers 0.250→0.218 ms (~13% less); 24 clustered 1.116→0.546 ms (~51% less), hot vehicle packs 408→17; 24 dispersed 0.583→0.550 ms (~6% less), packs 252→59, ordinary sparse encoder used. Same bytes for each paired scenario (198,019/frame clustered 24, 116,793 dispersed 24). Two-player path intentionally unchanged; small timing variance is not a performance claim. These are isolated pack/encode measurements, not FPS, live network or overall server-load benchmarks.

**Verification:** 51 snapshot/interior/movement/core WebSocket targeted tests /1337 assertions passed before adaptive encoder; final 8 direct snapshot parity/core tests /77 assertions passed with dense selection and escaped fragment encoder. Includes ordered NPC tuple parity, hidden/dispatch/private player and story-car isolation, level/individual wallet state, sleeping-car cleanup/wake and permanent removal, Unicode escaping, optional-field omission and future fields. No browser or production traffic.

## Phase 10 — lobby reconnect/cancel race and shared overview

**Fixed, P1/P2:** Ordinary lobby socket loss previously deleted the queue immediately; status couldn't recover queue position, and an admission racing with Cancel could leave an active ticket that a reload then resumed. Preserve detached queue position for a bounded 30-second grace, renew it on reconnect/status polling, and replay the current queue position or valid unconsumed ticket immediately on attach. `GET /lobby/status` exposes additive `queue` state and existing `activeTicket` with private no-store headers. Explicit cancellation removes queue and/or only the unconsumed reservation, returns additive cancellation acknowledgement, and immediately pumps the next player. A consumed gameplay ticket/session is untouched. Invalid missing rooms/friend target tickets and malformed external lobby ID types are rejected normally. The frontend audit branch consumes these additive fields; no private other-player ticket or new UI copy exposed.

**Optimized, P2:** Lobby updates used one interval and repeated room/ticket/queue/VPS computation/serialization per connected viewer. Now one three-second broadcast computes an overview, counts tickets and pending reservations once, preserves per-viewer level/story eligibility, and reuses the encoded payload among matching eligibility inputs during that broadcast only. Explicit HTTP/WS refresh/initial join still reads fresh state; no admission decisions rely on a cached overview.

**Measured:** Synthetic direct CPU aggregation+JSON probe, 12 rooms/100 reservations/200 viewers in four unlock groups, 9 alternating blocks of 100 broadcasts. Conservative per-viewer overview path median 2.223 ms→shared 0.076 ms (~97% reduction); metrics reads 200→1, equal encoded payload sizes (1,222,150 bytes across viewers). Actual network fan-out unchanged. No gameplay FPS or live server load claim.

**Verification:** 16 targeted lobby/reconnect/security tests /156 assertions passed, including real two-account loopback disconnect/reattach, HTTP recovered queue/active ticket, cancellation after admission before consumption, malformed ID, expired detached queue, unaffected consumed ticket, strict friend queue and individualized story gate, existing capacity scaling/tests and session ban/logout. No browser, production or provider request.

## Phase 11 — retention denominator and analytics query cost

**Fixed, P2:** D7 numerator included returns on day 6–8 from immature cohorts that contributed no eligible denominator, allowing >100% retention. Both stores now gate numerator by the same maturity cutoff as denominator (D1 too). Memory cohort keys no longer collide when attribution fields contain delimiter characters; structured keys match PG grouping. Monotonic last-active timestamp prevents a delayed session start moving it backward.

**Optimized:** Memory analytics builds one identity set and one session aggregate per relevant cohort account; no account-by-account scan over all sessions or repeat identity array construction. PostgreSQL combines D1/D7/session counts and duration into one lateral per-account session aggregate instead of three correlated probes. Existing meanings preserved: unfinished session starts can count retention; only known durations count played time.

**Measured:** Synthetic MemoryStore 2,000 accounts/12,000 sessions, five alternating whole-summary calls, identical totals. Median 104.47→19.57 ms (~81% lower). No PostgreSQL wall-time claim; query structure consolidated.

**Verification:** 7 focused analytics tests /65 assertions passed, including identical real disposable PG and memory cohorts (immature recent D7 not counted, mature D7 and D1, impersonation exclusion, delimiter-separated attribution), concurrent startup/session rollback tests and existing funnel/mission activation. No historical metric rewrite, browser or production database.

## Phase 12 — friend projection and delayed join authorization

**Fixed, P1/P2:** Friend-target ticket could remain valid after relationship removal during an unrelated story eligibility or player-load await, including a removal on another server that did not invoke local registry cleanup. Resolve story access before checking the relationship, and revalidate the durable relationship plus live target membership after account load, immediately before sampling a private friend-spawn position. Invalidated friend join never emits WELCOME or inserts the actor; ordinary public joins unaffected. Friend API malformed ID types now return normal bad-request, private lists use no-store.

**Optimized:** Friend list did 1 friendship query + up to 100 full account-profile queries, fetching email/roles/analytics unnecessarily. One projected PG join returns only friend id/name/level/status/direction, continues legacy duplicate reconciliation and adds live presence from existing local room state. MemoryStore mirrors the projection. No public response fields changed.

**Measured:** Disposable local PostgreSQL 100 synthetic friendships, seven alternating query/projection blocks. Rows identical; median 1.970→0.480 ms (~76% less local query time), 101 queries→1. This is a local DB projection probe, not production latency or FPS.

**Verification:** 10 targeted friend/lifecycle tests /89 assertions passed, including Memory/real PG projected accepted/pending/legacy duplicate rows, ordinary successful friend join, malformed ID rejection, and a real two-account loopback JOIN paused during account load while durable relationship was removed without local revocation hook: INVALID_TICKET, no WELCOME, no inserted actor. No browser, provider or production database.

## Phase 13 — indexed/ batched session validation

**Optimized, P2:** Active WebSocket session expiry/revocation sweep previously issued one DB query per transport, including duplicate game/lobby use of the same token. Index transports by hashed session and player, query distinct active hashes in bounded batches of 128, and close all matching principals through the same revocation fence. Cross-process revocation now fences upgrades raced with the sweep as well. Never kick on failed/malformed batch response; verify registered sockets at closure, preserve explicitly separate tokens, no raw token logging.

**Measured:** Disposable local PG 256 synthetic token hashes including expired/revoked, nine alternating sweeps; exact equal active-token sets, 256 SQL statements→2, median 6.062→1.450ms (~76% less query time). This is once-minute validation workload, not live game FPS.

**Verification:** 13 targeted session/auth/lobby tests /154 assertions passed, including Memory and real PG batch expiry, bans, revocation, duplicate hashes and unknown tokens; same token on two transports closes both, other token unaffected, race-fenced upgrade registration and transient DB failure no disconnect.

## Measured but deliberately not adopted

- **Traffic planner obstacle spatial broad-phase:** Experimental ordered AABB candidates preserved exact seeded vehicle state over 400 ticks, but measured slower than current simple scanner (authored 58 cars/67 obstacles, 0.099→0.127ms step; synthetic 160 cars/492 obstacles, 2.175→2.311ms). Candidate grid/sort overhead not a genuine win. Removed experiment; traffic logic unchanged.
- **Migration digest shortcut:** Existing advisory-locked complete schema replay measured 23 nonempty SQL files/2,000 disposable PG players: fresh 112.42ms, nine identical repeats median 15.55ms (13.01–20.94). Some migrations still provide ongoing data repair (legacy credential-like vehicle checkout IDs, missing seasonal reservation request keys, JSONB NPC states, analytics/stat backfill), so skipping based solely on file hash or catalog fingerprint could suppress necessary repairs during mixed-version rolling restarts. Do not trade this correctness for the small measured local savings. Long-term separate versioned DDL application ledger and explicit recurring data-repair policy if remote roundtrip latency becomes measured material. Existing advisory lock remains.

## Phase 14 — optional daily HEAT must not block play

- Login/session issuance and the gameplay WebSocket upgrade used to await a wallet write for every non-impersonated login/reconnect. A failed reward constraint/transaction could reject authentication or joining an otherwise healthy game. Session issuance now commits the authenticated session first, and a bounded asynchronous grant retries transient errors; wallet reads and HEAT purchases await/retry the grant before reporting balance or spending. No reward claim is added to login responses, and the 10 HEAT/day amount, payment processing, price and idempotency key remain unchanged.
- The DB still determines UTC day and grants through the existing idempotency key/atomic wallet ledger. A successful transaction is cached for its exact UTC interval, with at most 4096 retained per SQL pool; a burst beyond the cap falls back to DB idempotency. Concurrent same-account callers share in-flight work; a revoked session cannot poison a new valid session's attempt. Before minting, the DB locks/checks the player and non-impersonated, active session. Already confirmed daily grants require no new write. Normal housing listing and test-only impersonation paths remain non-granting. Graceful shutdown drains tracked jobs.
- Focused disposable PostgreSQL tests: deliberate CHECK failure proved session login and authentication succeed during reward failure, the ledger remains empty until recovery, concurrent independent pools grant only once, confirmed same-day repeated requests use one transaction, UTC boundary and revoked/unknown/impersonated/banned sessions are checked. Original mocked Heat ledger/checkout regression passed too; 4 tests, 98 assertions. No live provider requests. A full DB outage or process death cannot guarantee asynchronous delivery; the next authenticated game/wallet/purchase retries through the durable receipt.

## Phase 15 — malformed input must never turn into a server exception

- Password signup/login and setup coerced arbitrary JSON to strings. Numeric/array usernames could pass the regex then crash when stored, and an object with non-callable `toString`/ `valueOf` could throw before rate limiting. Require strings for identity/name inputs; attribution treats non-strings as absent, preserving valid textual values. Google ID-token parser rejects null/malformed header or payload, non-string signing-key IDs and non-finite expiry before reaching Google's key lookup. No provider calls added.
- Gameplay JOIN rejects invalid protocol/region/room scalar shapes before ticket consumption or account reservation, preserving valid numerical protocol strings for compatibility. Chat ignores non-string input, still normalizes legitimate text. Active dispatch checks this socket's current membership in its real room, no fallback to another room for stale connection state.
- Local loopback HTTP/WS and mock auth tests verified typed rejection, healthy subsequent JOIN/ping/chat, history only valid text, normal account/setup and Google mock linking. 7 tests / 118 assertions. No live provider requests or external test database.

## Phase 16 — cancel old Waifu replies and preserve refreshed devices

- Revoking chat consent invalidates all pending requests under the account lock, so re-enabling consent does not resurrect replies started under earlier consent. Turning off proactive texts or muting a thread similarly invalidates pending proactive messages, without discarding regular player-initiated conversations. Deleting history marks both pending and completed request receipts unusable; retries cannot report false success or recreate erased history, and previously used demo quota is not refunded.
- The reserve/settle transaction now checks an eligible player under a short row lock before the Waifu account; settlement rechecks the earned relationship before writing messages. Banning atomically updates the account, revokes sessions and cancels in-flight Waifu requests, including the rapid ban/unban case. Typed UUID and push subscription keys reject invalid shapes; a stale 404/410 push response deletes only the exact endpoint/owner/keys originally used, preserving a refreshed subscription. Canceled provider attempts still count towards the service budget, while only committed replies consume the 10-reply demo. No price, checkout or real-provider change.
- Disposable PostgreSQL + mocked generation/push tests explicitly held replies in flight through consent toggle, contact loss, ban/unban, proactive disable/re-enable and mute/unmute; all discarded without demo usage. Thread deletion retry and stale subscription delivery failure verified. Existing original backend quota, billing and privacy regression also passed (5 tests / 102 assertions total). Re-run the two new Waifu cancellation/ban tests and original waifu-backend test once integrating the separate overnight date branch.

## Deferred ownership protocol — vehicle lease fencing

Confirmed risk: `reclaimStaleServerVehicles`, `returnToReservedSlot`, and `checkoutOwnedVehicle` infer a peer's demise from a 15-second heartbeat cutoff. A prolonged event-loop pause or DB latency and a simultaneous second server can reclaim an owned car that is still physically active. Existing owner/session/room predicates stop some stale writes, but there is no durable instance generation protecting checkout and every owner-sensitive update; the challenge advisory-lock lease opens after the earlier vehicle startup reclaim and covers a different transaction domain.

Do not reuse a challenge lock naively or change legacy active ownership rows during this review. A new-instance protocol requires a distinct persisted server ownership token, actual reserved DB-session advisory lock and backend marker before allowing owned-car checkout, generation-fenced transactions including store/return/repaint/release, a short transaction-scoped recovery lock acquired only when the real session is gone, and fencing the old server's owned-car actors/clients when that session is lost. Unknown legacy owners should be reconciled conservatively rather than automatically duplicating or deleting a live vehicle. Verify with disposable multi-server tests for paused live process, DB-session loss/reconnect, graceful close, actual crash and checkout/reclaim interleavings before introducing this ownership migration. No production or historical car ownership changes were made.

## Phase 17 — relationship saves must reconcile, not reset

- A failed initial relationship read previously set `ready=true` with an empty map. A subsequent talk/ride could silently overwrite an existing saved relationship. Now a failed read remains not ready; room ticks retry with bounded 1/2/4/8-second backoff and only load new state after a complete successful read. Ordinary/story speech can still render without granting relationship progress while loading. Companion pickup temporarily uses existing localized busy feedback, rather than a misleading rejection. Partial older saved relationship objects fill missing numeric/default fields while retaining valid scores, flags and additional journal fields.
- New shared `npc-persistence.js` owns full-snapshot write serialization per NPC and retains the newest dirty snapshot on transient failure. Named and companion talks use the same queue. After a successful write, later queued snapshots drain in order; an ambiguous result may safely retry the same/latest absolute state without applying the reward twice. The first earned companion is only exposed as a saved phone contact after the DB write committed; `companionSaved` then triggers the existing phone refresh. Transient failed writes retry during active room updates and during bounded final disconnect flush, without sending late notifications to a disconnected actor. Persistent DB failure after all final retries is reported as failed, not falsely acknowledged; an unavailable DB/process crash cannot promise retention of changes that never reached durable storage.
- Focused disposable PG checks forced a real failed SELECT and real CHECK constraint failures on INSERT/UPDATE, preserved existing affection/trust and custom flags, verified no mutation while loading, coalesced successive ride/date and counted talks to exact latest states, recovered one saved-contact signal and reconnect persistence, and exercised transient disconnect retry in Memory. Existing real first-ride/diner flow and two named registry/contact tests passed (6 targeted tests / 84 assertions total).
- Separate overnight Waifu dates merge note: preserve that branch's expanded `recordCompanion` and `discoverCompanion` fields (venue, activities, personality, discoveries, notes and journal), but replace its old `queueCompanionState(player,profile,state,...)` save/retry body with `this.queueRelationship(player,state); this.publish(player);`. The new helper derives first-earned notification from actual committed state, not from an optimistic `earned` option. Keep the read gating, durable contact predicate, tick retry, guarded publish and detach from this change. Re-run companion-flow, relationship persistence, and the separate branch's date social/reentry/interruption coverage in merge rehearsal.

## Phase 18 — Google signing key cache singleflight and outage bounds

- Concurrent cold Google sign-ins previously fetched the same public signing-key set repeatedly; an attacker-controlled unknown key ID forced a second fetch on every request regardless of cache freshness. A shared key source now coalesces cold/rotation fetches, respects the existing cache expiry, and bounds forced refresh to once per five seconds while keys are fresh. A newly rotated key can be retried after that short window. Failed refreshes have a one-second retry cooldown and eight-second request timeout; expired keys never authenticate as a stale fallback. The same parsed JWK also shares one imported public CryptoKey while that key object is cached. Signature, issuer, expiry and audience verification remain mandatory.
- Mock-only test using locally signed RSA JWTs: 24 simultaneous cold verifications perform exactly one fake fetch, 24 simultaneous unknown-key verifications after cooldown perform one refresh and all reject, rotated key succeeds at next interval, expired cache + provider failure fails closed and later recovers. Bad signature/audience/issuer/expiry remain rejected; malformed account and WebSocket input regression also passes (3 tests / 63 assertions). No live Google key requests or credentials.

## Phase 19 — parallel, fenced JOIN preparation

- Inventory/collectible flags are independent reads after the account load; mission and NPC attachments mutate separate player state and use independent storage domains. Two all-settled groups overlap those operations, while preserving story recovery, inventory/loadout and final WELCOME ordering. If one branch errors, preparation waits for its sibling and discards only already-started work; it never runs normal departure/mission checkpoint routines for an actor that did not join.
- The transport now passes its current reservation predicate into room preparation. Superseded/closed/shutdown JOINs stop before actor insertion, story loaner placement or WELCOME, including cancellation during a slow attachment. The friend ticket is revalidated against durable friendship and the exact target actor again immediately before synchronous installation; removal during a late NPC/mission read cannot leak the friend's position or install an unauthorized actor. In-process callers also recheck final room capacity and duplicate ID after async preparation.
- Existing local loopback same-account takeover and friend flows, deterministic overlapping-read/attach gates, late revoke, sibling failure drain and direct admission races: **12 tests / 96 assertions**, no browser. Prior durable receipt recovery during mission attachment remains idempotent, not a new mission reward.
- Disposable PostgreSQL synthetic benchmark (actual authored Vice Key layout, same 4 read methods and pre-change Room implementation, 20 alternating runs per case, warmed; add time only, not network or rendering): local native median **3.261 → 3.254 ms** (no meaningful difference); injected 12 ms per independent read **52.183 → 27.880 ms** (~47% lower); 30 ms injected **124.831 → 63.971 ms** (~49% lower). Exactly 40 calls per read method per case, no new normal-join queries. Friend join adds one final privacy check intentionally. These injected delays illustrate latency overlap, not measured production network timings.
- Merge with the main near-only WELCOME feature: retain both optional Room.addPlayer flags (`stillJoining` plus `nearbyVehicleWelcome`) and both caller arguments. No change needed to its WELCOME packing/projected vehicle metadata.

## Phase 20 — private API cache boundaries and projected player profiles

- Interaction-panel player profiles formerly queried the entire internal account record (including email/attribution), then sequential crime counters, lifetime stats and friendship. A dedicated Memory/PG projection fetches only public display/score fields and viewer-relative accepted friendship, with the same public response schema, banned target exclusion, current presence and character normalization. Malformed percent-encoding, NUL or oversized target IDs return existing not-found response instead of throwing or reaching SQL.
- Personalized account/auth/token, profile, garage, wallet/checkout/return, lobby/ticket, friend and feature-request responses explicitly send `private, no-store` and preserve existing Origin CORS variation with Authorization variation. Public auth config/showroom/seasonal and other static/public responses retain their existing behavior; anonymous feature list varies on Authorization because authenticated votes/ownership personalize it, while keeping its prior cache policy.
- Memory and disposable PG parity against original valid public profile, viewer A vs unrelated viewer vs target self, banned/malformed/unauthorized checks, mocked private response headers including tickets and redirect, existing feature request flow: 4 tests / 91 assertions. Disposable PG synthetic direct profile projection, 100 alternating fixture reads after warm-up, exact old/new public values: 4 sequential queries → 1, local median **0.1913 → 0.0553 ms** (~71% lower). No real account or provider data accessed; not a production latency claim.

## Phase 21 — match confirmed HEAT pack price before opening checkout

New clients send the displayed pack `expectedCents` with their existing HEAT amount/idempotency key. An explicitly supplied quote must be a safe integer equal to the current authoritative pack cents; stale/malformed values return existing localized `PRICE_CHANGED` (HTTP 409) before creating a database order or touching the payment provider. Legacy clients may omit it unchanged. Existing order fingerprint/Stripe idempotency still governs successful retries; a stale-price request never recreates or modifies an earlier order. No price, currency, quota or paid-provider behavior change.

Disposable PostgreSQL and mocked provider test verified stale/malformed values produce zero orders/provider calls, valid quote sends exact cents, mismatched retry doesn't call the provider, valid and legacy retries return the same order/provider idempotency key. Original mocked Heat ledger/checkout regression passed as well (2 tests / 88 assertions). Frontend quote sender coordinated with data review. No real checkout or payment was made.

## 22. Durable vehicle and garage economy statistics

Confirmed: dealership wallet debit/owned vehicle/ledger were atomic, but `carsBought` increment was a fire-and-forget HTTP callback after the transaction. A server failure after purchase, or an internal caller bypassing HTTP, lost the lifetime count; garage purchases, dealership purchases, installed vehicle upgrades and owned Pay 'n Spray transactions also omitted `cashSpent`. Non-story respray count was deferred to room checkpoint even though the paint receipt was already durable.

The existing wallet transaction now updates its appropriate lifetime counters under the same player/receipt locks; Memory and offline session wallet methods mirror that logic. HTTP no longer adds a duplicate `carsBought` callback. Both owned and generic street-car paid repaint transactions increment `resprays` exactly on new receipt; the room uses an internal confirmation flag to skip a second checkpoint increment, keeping fallback behavior for legacy/fixture stores that don't handle durable stats. Story-free Travis paint performs no wallet transaction or increment. Premium/seasonal HEAT vehicle counts already committed within their receipt and remain unchanged. No historical backfill, price, wallet amount, ownership, entitlement or migration change.

Tests: concurrent identical garage/vehicle/respray receipts across two real disposable PostgreSQL pools, repeat after original store closed, deliberate ledger uniqueness failure rolls back wallet/car/stats, insufficient money and fingerprint conflicts unchanged, direct Memory and Solo parity, HTTP wrapper no double count, paid/fallback/story-free room quote handling. Existing focused player stats and respray checkout tests also pass: **10 tests / 123 assertions**. When merging editor backend pending-work guard, preserve its stricter late actor/driver respray world-effect fence and apply only `!tx.statsCommitted` to the room counter line.

### Phase 23: Active socket scalar validation and action dispatch

A decoded JSON object such as `{"toString":null,"valueOf":null}` caused
`Number(value)` / `String(value)` coercion to throw in movement, vehicle
entry, interior entry, pickup and challenge handlers. Arrays could also
silently become real IDs or movement flags; a non-boolean challenge response
could turn into a decline. Movement now rejects structured scalars before
consuming a sequence, and direct sanitization never invokes such coercion;
finite safe sequence numbers and intended numeric-string forms still work.
Vehicle registry entry uses the same scalar conversion, while authored
door/pickup/player/challenge IDs remain strings. Stakes keep numeric-string
and omitted-free behavior, and acceptance requires an actual boolean.
Malformed requests preserve existing error codes/messages and do not grant,
board, spend, move, or consume a pending challenge.

The active room action switch now lives in
`server/realtime/active-room-actions.js`; ordinary inputs still run
synchronously without an await, and synchronous throws and returned promise
rejections (including interior transactions, pickups, companion actions and
shops) are observed rather than leaking as unhandled rejections. No packet
bodies are logged. Transport chat/ping and JOIN ownership stay unchanged.
Merge note: preserve the combined branch's tracked pending room-action
promises, nearby WELCOME and stale interior exit state reply; this is the
transport boundary, not a replacement for room-side durability tracking.

Focused test: a real disposable two-client WS room sent structured malformed
gameplay messages, confirmed unchanged sequence/vehicle/interior/balance and
challenge state, then valid legacy movement, vehicle and free race action
succeeded. Malformed accept did not discard an invite; valid reject did.
Direct injected synchronous and asynchronous dispatch errors were observed
once. Input-shape and movement-sync fixtures: 23 tests, 965 assertions, all
passed, no browser or live service.

### Phase 24: Feature board pagination and verified moderation

The public board used to return at most 200 records, so older requests could
never be reached. Added opt-in `GET /features?limit=30&offset=0` with a bounded
limit (1–60) and offset (0–10000), returning
`{items, hasMore, canModerate}`. Existing no-limit/no-offset GET returns its
unchanged legacy array. Filters and popular/newest sorting retain their
semantics; explicit pages break same-date ties by stable descending ID in
both memory and PostgreSQL. SQL requests at most limit+1 features and fetches
comments only for those feature IDs rather than the legacy 200-row page.
The moderation flag is derived from the exact same verified admin-role,
non-banned, request-context check as PATCH/DELETE; it is not an authorization
bypass and bearer responses remain private/no-store. The coordinated UI
agent owns the page/filter/navigation and optimistic-action generation guards.

Disposable fixtures seeded 215 requests (tied dates, categories/status, votes,
comments), traversed every page, found all records beyond the old ceiling,
checked anonymous and personalized flags, bounded malformed paging, exact
moderation vs real route authorization, and unchanged legacy behavior.
Both actual PostgreSQL and memory passed, as did the existing feature HTTP
suite: 3 tests / 552 assertions. Offset pagination is deliberately simple;
new concurrent posts/votes can reorder the board between separate requests,
so the UI reloads the relevant list after a mutation.

### Phase 25: Serialized feature and comment votes

Confirmed in a disposable two-pool PostgreSQL repro: concurrent same-user
toggles could both observe no previous vote, then race INSERT; one valid
comment vote returned null (or both feature toggles left a single vote).
A second deterministic bug: DELETE of an existing comment vote did not
verify the comment belonged to the URL's feature, so a wrong-parent request
removed a legitimate vote and returned another feature.

All PostgreSQL feature mutations now lock the parent row, comment votes
then verify/lock the correctly scoped comment, and each toggle executes
DELETE-or-INSERT as one transaction. Parent changes (new comment, status
timestamp) and its returned shape are read in that same transaction;
the actual serialized write time is used for updated/comment dates rather
than the earlier waiting transaction's start time. Deletes naturally acquire
the same parent row lock. No global process mutex, migration, historical
update or moderation policy change. Memory behavior and response shapes
are unchanged; independent features can proceed independently.

Tests reproduced both pre-fix errors against real disposable PostgreSQL.
After the fix, 12 concurrent same-account feature/comment toggle pairs,
both initial vote states, different users, different feature IDs, wrong
parent, concurrent comment/status/vote, and delete/vote all passed in two
independent PostgreSQL pools and Memory. Combined feature route/pagination/
vote tests: 5 passed, 634 assertions. No live data or charges.

### Phase 26: Original paid date order and rain combo receipts

A date's stable debit key previously matched only player/reason/ledger
item ID (the companion menu item lived in metadata). When a checkout
committed but its response failed before the date stage advanced, retrying a
different menu button settled that second item even though only the first was
paid for. The local balance precheck could also prevent recovery after a
committed order. Generic economy transactions now optionally provide the
original committed amount and cloned metadata to internal callers; existing
callers and their public shapes are unchanged. Memory, durable PostgreSQL
and solo share the details contract (solo now retains ordinary receipt
metadata alongside owned-vehicle receipts). No new ledger schema or historical
change.

Companion checkout validates the original replay's door/companion/quantity/
menu and negative paid amount, then settles the actually paid item and price;
affordability remains authoritative inside the wallet transaction and no
second debit occurs. Public event only includes the settled item ID and price,
not raw receipt metadata. If the legacy receipt is malformed the existing
checkout feedback stays recoverable rather than inventing a new item.
Make-it-rain similarly returns original charged amount, combo, tier/label/
color/window on replay and never advances a newer streak or repeats the
client visual effect. If a newly committed same-visit receipt's response
was lost, repair its original combo timestamp without starting a new
window. Historical combo metadata without visit/timestamp is still read
exactly but never modifies current streak state.

Waifu branch rehearsal note: retain the existing reserved table, service/
escort, seating flow; derive servingKind/favoriteOrder and companion activity
from the validated settled `s.item`, not the retry button. Keep its richer
stage/event arguments and place paidItemId/paidPrice into its result shape.
Do not merge the separate Waifu branch into reliability automatically.

Actual disposable PostgreSQL date flow committed coffee then deliberately
lost response, retried meal with a stale zero actor balance, settled the
original coffee/price, confirmed correct coffee activity and one debit;
normal later date and durable relationship still passed. Memory, Solo and PG
rain tests checked exact older replay at a newer tier, lost postcommit
response recovery, legacy receipt and cloned metadata isolation. Combined
existing combo/date and new focused fixtures: 8 tests/171 assertions. No
OpenRouter, Stripe, live database or browser.

### Phase 27: Atomic explicitly earned level rewards and crime snapshot

Previously a level event submitted a separate level-up cash transaction
and independently persisted the new banked points. A temporary failed bonus
write was caught and discarded: a later successful level save permanently
lost earned cash on reconnect. Also, the island-unlock analytics outcome
could precede durable progression. Retain only explicit new event receipts
in a per-actor pending map. Preserve the current event's final-level key
(`levelup:player:level`), including one aggregate cash amount when an event
crosses multiple levels. Never derive/backfill bonuses from historical
stored points or levels.

The same existing saveCrimeStats API now accepts optional new reward events.
Actual PostgreSQL uses the player row lock, inserts existing-key idempotent
ledger receipts, updates cash/cashEarned/biggestPayout and the associated
crime snapshot in one transaction. If an existing key is already paid for
that account, don't pay it again even if reward balancing later changed.
An incompatible key aborts the entire transaction. Memory and solo use
the equivalent validated synchronous commit. Points-only saves remain the
original single UPDATE; no migration or extra per-tick database query.

Ordered room writes keep pending rewards and dirty state on failure. The
next ordinary room checkpoint retries them, and disconnect waits for pending
work and makes at most three final save attempts, still flushing unrelated
stats. After actual commit or confirmed replay only, update actor money,
remove pending keys, and record unlock analytics. A complete storage outage
can still prevent a session's latest points AND cash from saving; this
doesn't claim impossible recovery of never-durable state. It does prevent
a newly persisted level from silently losing the associated reward. No
historical automatic payouts and no change to reward amount/progression.

Tests: precommit error left points and wallet unchanged, active checkpoint
retried once; postcommit response loss retained key, detach/reconnect
recovered the exact amount and analytics once. Two actual disposable PG
pools raced an aggregate new event, paid once; a real constraint conflict
rolled back earlier receipt and snapshot together. Historical points-only
and solo parity passed. 4 new tests/62 assertions plus 5 filtered existing
crime/disconnect tests/21 assertions, all passed. Merge retain editor
backend's accepted-action drain and quiescence; update only the crime
section of final checkpoint, not unrelated lifecycle work.

### Phase 28: Count fines only when actual debit commits

The room previously incremented finesPaid before the wallet transaction,
so a failed/insufficient debit still appeared as paid. It also replaced
the previous `finePending` promise when a second fine occurred, risking
a stale balance/unfinished write during disconnect. Count the paid fine
with the actual negative `police_fine` economy receipt in PostgreSQL,
Memory and Solo, alongside existing cashSpent. A replay never counts it
twice, and a failed debit never increments it. No amount, capture, pricing,
or previous statistic is rewritten. The room serializes already-quoted
fine work per actor behind previous fine/level settlement, sets law.fine/
wallet only after success, and final stats flush waits for that chain.
An older custom store without committed-stat support retains a guarded
non-replay fallback.

Disposable Memory and PG room fixtures forced three failed attempts (no
balance/fine/stat change), lost a successful debit response and recovered
the receipt once, then delayed two fines through disconnect/reconnect.
A second actual PG pool replayed the paid key without double counting;
unaffordable debit left counters unchanged. Solo parity and existing
player-stats suite passed, 6 tests/46 assertions. No historical backfill.

### Phase 29: Reject inherited shop items and invalid wallet arithmetic before writes

Pre-fix reproduction: an outdoor shop request with itemId "constructor"
selected an inherited Object function as a truthy menu item, computed
undefined price / NaN debit, and both actual Memory and Solo returned
success while the actor wallet was NaN. Structured item values could also
throw before a result. Require a string own menu item and nonnegative
integer catalog price before any player cooldown/loadout/checkout change.
A zero price remains valid if present in the authored menu.

At the shared generic economy boundary, require nonempty string player/key/
reason and optional item/look, safe integer signed cash and quantity, valid
quantity cap (finite nonnegative integer or existing Infinity default), and
JSON-compatible receipt metadata before changing wallet/inventory/ledger.
Deny unsafe integer wallet sums and quantities outside the existing
nonnegative PostgreSQL INTEGER range; signed negative credits and existing
insufficient-funds/items/owned semantics remain unchanged. Original receipt
details and idempotent valid retries still return the committed result. The
metadata representation now agrees across actual PG, Memory and Solo;
circular metadata cannot partially mutate a session wallet. No catalog
prices, historical balances, item rules, or schema changed. Existing
accounting call sites and BIGINT/INTEGER columns use integer units; there
is no legitimate fractional currency to preserve.

Pre-fix actual Memory/Solo repro confirmed contaminated fixture wallets.
After fix, Memory/Solo/real disposable PG checked 28 structured/nonfinite/
overflow/malformed transactions and inherited/array/object shop IDs with
unchanged balance, inventory, ledger, stats, cooldown and loadout. Valid
coffee purchase, positive credit, negative debit, zero-cost item, consume,
inventory overflow and exact replay all passed: 3 tests/162 assertions.
Existing economy balance and original receipt fixtures also passed:
9 tests/354 assertions. No real player wallet touched.

### Phase 30: Bound detached HTTP/game queue intent and validate friend response

HTTP /lobby/join and /friends/join could create a waiting queue entry before
any lobby WebSocket existed, but the reconnect grace was assigned only when
a lobby socket disconnected. Abandoning that request (notably from the game)
could therefore leave an indefinite queue entry until capacity eventually
opened. Use the existing 30-second detached reconnect grace for HTTP/game
origin when no active lobby socket owns the queue. Authenticated status and
same-intent HTTP retry renew the lease without changing FIFO position,
enqueuedAt or strict friend target; live lobby socket attaches/replays and
clears the lease. Ordinary active game disconnect refreshes grace only if
no live lobby socket is already attached (normal transition race). Expired
intents are removed before ticket allocation; existing ticket TTL and
explicit cancel behavior remain unchanged. No API shape change.

Also require actual boolean `accept` in /friends/respond. A malformed
object/array/number had been interpreted as false and discarded a real
pending invitation. Return existing bad_request before mutation; genuine
true/false remain accept/reject.

Actual local disposable two-room WS fixtures verified full friend's target
queue from an active different room, game close→lobby resume and race with
lobby already attached, HTTP status and repeated POST renewal,
abandoned deadline, explicit cancel, and malformed/true/false friend
responses. HTTP-only abandonment could not become a ticket. Existing
reconnect tests passed, 3/56 assertions, and existing friend-ticket/fairness
tests passed separately, 7/57. This completes the requested server review
scope; preserve strict authored map-health gates in requestJoin/consume
during combined merge.

### Phase 31: Apply the same safe wallet bound to new level receipt transaction

Integration audit of phases 27/29 found the specialized level reward path
could bypass the generic integer wallet ceiling. Preflight the actual unpaid
event keys under the same PostgreSQL player lock (existing receipts still
suppress payment); guard the sum and next wallet balance before inserting
any new receipt or advancing the crime snapshot. Memory and Solo check the
same bound before mutation. A valid receipt replay when the balance is
exactly Number.MAX_SAFE_INTEGER remains valid; a newly earned amount that
would exceed it returns existing INVALID_TRANSACTION with no points, stats,
wallet, or receipt change. No changes to historical data or reward amounts;
no new level inferred from persisted points.

Actual Memory/Solo/disposable PostgreSQL fixtures credited to MAX_SAFE-200,
earned $200 exactly to MAX_SAFE, replayed the same event, then rejected a
new overflowing $300 event with unchanged points/cash/stats/ledger. Existing
atomic reward and generic economy guards also passed (10 tests / 248
assertions). Server review code now frozen for combined integration.
