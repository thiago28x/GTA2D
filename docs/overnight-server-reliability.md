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
