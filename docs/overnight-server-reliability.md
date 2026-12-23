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
