# Server, Accounts, Persistence, and Multiplayer Plan

## Purpose and project fit

This document defines the server foundation for Vice Key as it grows from the current small-room driving prototype into a persistent online game. It expands the original `docs/architecture.md` boundary, which reserved networking/auth for a later phase: browser rendering stays separate from authoritative simulation, while networking, identity, persistence, and online features live in `server/` and `shared/`.

The existing implementation is Bun + JavaScript, WebSockets, `GameRoom`, a 20 Hz authoritative movement loop, nearby-player snapshots, PostgreSQL with a development memory fallback, and a nominal 25-player room cap. Continue that stack. Start with one room; keep room cap configurable and measure before increasing it. PostgreSQL is durable truth. Redis is a later coordination/cache option only when multiple processes need it. Do not write movement every frame; checkpoint or save meaningful events. Durable rewards and commerce must fail closed if PostgreSQL is unavailable.

The repo also contains missions, crime, weapons, NPC/traffic simulation, and on-foot/vehicle work in progress. Multiplayer contracts for each subsystem must define authority, ownership, persistence, and replication before those features become networked. Keep deterministic/fixed-step simulation independent of Three.js and renderer objects. Use project-original names and content.

## Product and security decisions

- Accounts are global; a player profile and durable inventory/progression belong to an account. A live character/entity belongs to one room at a time.
- Initial login is email + password. Design provider identities so Google OAuth/OIDC can be added later without changing player IDs or merging accounts implicitly.
- Never store plaintext passwords. Store a versioned Argon2id password hash, normalize email consistently, verify email before valuable account actions, and use generic login errors to reduce account enumeration.
- Use short-lived access credentials and rotating, revocable refresh sessions. Store only a hash of refresh tokens. Require TLS in production, secure HttpOnly/SameSite cookies for browser refresh flows, CSRF protection where cookies authorize state changes, rate limits, and audit security events. Password reset and email verification use single-use, expiring hashed tokens. Secrets are environment-managed, never committed.
- The server derives identity from a verified session/token, never from a client-supplied player ID. WebSocket authentication occurs during upgrade or a bounded auth handshake; reject anonymous access to account or persistent actions.
- Treat every client payload as an intent. Validate shape, bounds, rate, ownership, proximity, state transitions, and replay/idempotency on the server.
- Currency is integer credits with a configured maximum and no negative balance. Valuable changes use one database transaction and immutable, auditable, retry-safe ledger entries. The existing `players.money` remains a compatibility/cache field initially; economy accounts and ledger become canonical as the economy foundation is implemented.
- A leaderboard exposes an explicit public projection only. Never leak email, sessions, inventory, private profile fields, or exact location.
- Define retention/export/deletion policy for personal data, account recovery and moderation workflows before launch. Record consent/policy versions where required by product and applicable law.

## Runtime layout and responsibilities

| Area | Owns |
|---|---|
| `server/index.js` | HTTP health/ready endpoints, WebSocket upgrade, lifecycle, graceful shutdown |
| `server/config.js` | Validated env config, limits, feature flags; no secrets in logs |
| `server/auth/` | Credential verification, token/session lifecycle, email verification/reset, future OAuth provider adapters |
| `server/http/` | Auth/account/profile/leaderboard/lobby REST endpoints and request validation |
| `server/realtime/` | WebSocket auth, versioned message dispatch, rate limits, command acknowledgements |
| `server/world/` | Room lifecycle, authoritative state, entity ownership, interest management, reconnect/disconnect policy |
| `server/services/` | Domain rules for player profile, inventory, missions, economy, leaderboard, `room-registry.js`, `system-monitor.js` |
| `server/db/` | PostgreSQL pool, migrations, transactions, repositories, development-only MemoryStore parity |
| `server/jobs/` | Retryable outbox, leaderboard snapshots, cleanup and reconciliation jobs |
| `shared/` | Versioned protocol, 10-island region registry (`shared/regions.js`), deterministic pure simulation utilities |
| `data/` | Server-owned catalogs and mission/config content; clients may display but cannot authoritatively grant |

Transport handlers stay thin: authenticate, validate, call a domain service, return a bounded response. Domain services own business rules; repositories own SQL. The room owns transient movement, not durable balances or asset ownership. Keep modules near the existing 200–300 line guidance where practical.

## Database plan

Use PostgreSQL with ordered SQL migrations, applied once at startup/deploy by an explicit migration command, never ad hoc schema mutation per request. `server/db/schema.sql` is the fresh-install reference schema and migration source for this planning stage. Keep timestamps in UTC (`TIMESTAMPTZ`), stable opaque IDs, foreign keys, check constraints, unique constraints, and indexes for actual lookup paths. JSONB is for extensible metadata, not fields used for identity, uniqueness, or concurrency control.

### Current migration behavior: startup replays SQL files

The implementation in `PostgresStore.init()` runs the schema and every non-empty SQL migration at each server startup. It does **not** keep a record of applied migrations. The one-time migration runner described above is a design goal, not current behavior.

- Keep startup migrations safe to rerun. Do not put an unguarded rescale, balance adjustment, reset, or other one-time data rewrite here.
- For a new backfill, use an explicit, transactionally recorded one-time operation with a verified baseline. Test on disposable PostgreSQL: seed existing rows, start the store twice, and verify the second boot leaves them unchanged.
- Migration 014 formerly divided saved Crime Points by ten on each boot. It is now retired. There is no reliable per-database record of whether it ran or how many times. Before any score recovery, check backups and deployment history; do not blindly multiply or divide current scores.

### Identity and player records

- `players`: stable public player/profile ID; username, display preferences, lifecycle timestamps, existing money and position fields for compatibility. Add normalized unique username rules when product policy is decided. Email does not belong here.
- `auth_credentials`: one local email/password credential per account; normalized unique email, password hash + algorithm/version metadata, verification time, password-change time.
- `auth_identities`: provider + provider subject unique pair for future Google OIDC and other providers; links to the same player, with verified email metadata. Account linking requires an authenticated session and explicit confirmation; never auto-merge solely by matching email.
- `auth_sessions`: refresh-token hash, player, issue/expiry/revocation/rotation metadata, device label and coarse audit metadata. Never persist raw bearer tokens.
- `auth_action_tokens`: hashed, single-use verification/reset token, purpose, expiry, consumption metadata.
- `player_profiles`: optional public bio, avatar/cosmetic references, privacy settings, profile version. Keep private fields separate.
- `player_settings`: versioned preferences and accessibility/settings JSON with size bounds.
- `player_security_events`: append-only login, reset, verification, session revoke and suspicious-auth audit records with retention controls.

### Durable gameplay state

- `player_state`: saved safe location/checkpoint and selected character state; do not treat stale position as live authority. Future multi-character support adds `characters` and moves per-character state under a character ID.
- `inventory_items`: current non-unique stack quantities with nonnegative checks and catalog IDs.
- `item_instances`: optional unique/conditioned items when introduced; one owner and explicit active/escrow state.
- `mission_progress`: per-player/character mission status, step/progress JSON, completion timestamps and version; rewards must be separately idempotent.
- `player_flags` / `player_unlocks`: namespaced progression facts with unique keys and source event IDs.
- `owned_vehicles`: unique vehicle instance, owner, model/catalog ID, condition/customization, acquisition provenance, status (stored/active/escrow), timestamps. Enforce one active vehicle per character/room policy at service level and unique instance ownership at DB level.
- `owned_properties`: owner and property definition, permissions/configuration. Add only when property gameplay exists.

### Economy and leaderboard

- `economy_accounts`: player or system account per currency, integer balance, maximum and nonnegative constraints.
- `economy_transactions`: immutable header with unique idempotency key, actor, reason/source event, room, metadata and timestamp.
- `economy_entries`: immutable balanced debit/credit rows per transaction. Enforce sum-to-zero in service/transaction boundary; add reconciliation tooling. Existing `economy_ledger` is retained during compatibility migration then retired only after callers move.
- `leaderboard_snapshots`: versioned season/period/metric snapshot rows; immutable publication time and ranking value. Live queries may serve early leaderboards; snapshots support weekly/monthly boards and stable results.
- `leaderboard_events` or outbox messages: retryable source events for earned credits, mission score, races. Transfers do not count as earned credits.

### Multiplayer operations and future expansion

- `rooms` / `room_instances`: optional registry for process, region, capacity, health and assignment when more than one process/room is operated. A single room can remain config-only.
- `player_presence`: ephemeral presence is preferably memory/Redis; do not persist every heartbeat to PostgreSQL.
- `social_relationships`, `blocks`, `crews`, `crew_members`: later social features, with block checks applying to chat/invites.
- `market_listings`, `market_offers`, `auction_bids`, escrow references: later player trading only after transactional ownership, ledger, support and reconciliation are proven.
- `outbox_events`: committed DB event plus delivery status/attempts for notifications and asynchronous projections.
- Add report/moderation records with restricted access and audit trail before expanding chat or user-generated content.

Schema details are in `server/db/schema.sql`. Add changes as forward-only migrations; include explicit backfill and rollback/restore notes when introducing a canonical replacement for legacy fields.

## Authentication lifecycle

1. Signup validates email/password policy, normalizes email, hashes password, creates player + credential in a transaction, and sends a verification action through an email provider adapter. Response avoids exposing whether an email already exists.
2. Login rate-limits by account and network signals, verifies the hash using constant-time library behavior, records an auth event, and creates a refresh session. Access token claims are minimal (`sub`, session/version, issued/expiry, audience); signing keys rotate through key IDs.
3. Refresh rotates the token/session transactionally and revokes the prior token. Reuse of a rotated token revokes the token family and prompts re-authentication.
4. Logout revokes the current session; account-wide logout revokes all sessions. Password reset invalidates prior sessions and uses a one-time expiring token.
5. Email verification is required before account recovery and valuable economy actions. Google OIDC later adds/links `auth_identities` after state, nonce, issuer, audience, signature and redirect validation.
6. WebSocket reconnect uses authenticated session identity, then resumes the player in a room. The server resolves the player ID; clients cannot pick an existing identity. Define duplicate-session takeover and reconnect grace behavior.

## Multiplayer protocol and room plan

The existing shared protocol and room remain the starting point. Add a protocol version negotiation and strict envelope `{version, type, requestId, payload}` with bounded payloads and stable error codes. Separate client commands from server events. Inputs are sequence-numbered and rate-limited; snapshots carry authoritative tick/server time and only nearby entities. Use acknowledgements for durable commands. Never send private state to nearby peers.

Recommended initial behavior:

- One process, one configured room, 25-player cap; target 50 only after load measurement.
- 20 Hz fixed server simulation, current snapshot rate configurable (currently 15 Hz), interest radius/spatial grid, bounded input queue.
- Server validates movement limits and owns collision/vehicle outcomes. Client may predict local movement, then reconcile to server snapshots.
- Nearby replication includes stable entity IDs, entity type, owner, position/heading, and sequence/tick. Add NPC/traffic replication only after entity authority and bandwidth budget are specified.
- Room transitions are atomic from the client's perspective: reserve destination capacity, transfer authoritative state, then remove source membership. Redis/pub-sub is a later option if rooms split across processes.
- Disconnect grace: retain a reconnect reservation briefly, stop accepting input immediately, checkpoint safe state, and decide whether owned vehicles despawn or persist. On crash, rebuild from DB checkpoint; transient unsaved movement may be lost by policy.
- Chat has size/rate limits, sanitization, mute/block/report policy and moderation hooks. Do not expose auth identity in chat payloads.
- Version incompatibility, full room, expired auth and persistence outage return stable, actionable error codes.

## Leaderboards

Start only after server-authored scoring events are trustworthy. Define metric and time window before UI/API: lifetime credits earned (exclude transfers), mission score, race best time, or seasonal points. Do not use spendable balance as a proxy for skill. Stable tie-break: score, achievement timestamp, then opaque player ID. Query/snapshot in bounded pages with cursor pagination; return only public ID, display name, approved cosmetic and score. Apply privacy/hidden-profile policy, anti-cheat review, season boundaries in UTC, and cache invalidation/versioning. Corrections use an audited adjustment/rebuild, never silent edits. Later add friends/crew scopes and archived seasons.

## Operational and abuse controls

- Health and readiness are distinct; readiness checks DB and migration state. Avoid publishing secrets or detailed infrastructure on public health endpoints.
- Structured logs with request/session/room correlation IDs, no passwords/tokens/email in routine logs, retention and access rules.
- Rate limits for login, signup, token refresh, chat, inputs, and expensive queries; IP-based controls must account for shared NAT.
- DB pool sizing and query timeouts fit the 4 vCPU / ~6 GiB VPS; keep PostgreSQL and Bun resource use observable. Current VPS notes identify Ubuntu 20.04 as unsupported; upgrade OS before public launch.
- Automated backups stored off-host, periodic restore drills, schema migration health, disk/memory/CPU monitoring, DB connection and latency alerts.
- Reconciliation: account balance vs ledger entries, inventory/ownership uniqueness, mission reward idempotency, leaderboard inputs, session expiry, outbox retry backlog.
- MemoryStore is development-only, visibly labeled, and must mirror validation semantics. Disable purchases, rewards, trades and other durable actions when persistence is unavailable.
- Add support tooling and role-based admin access with immutable audit trail before user-facing commerce or high-value assets.

## Phased delivery and exit gates

| Phase | Deliverables | Exit gate |
|---|---|---|
| 0. Contracts and schema | migrations, schema, protocol envelope, error codes, config boundaries | fresh DB setup and legacy compatibility documented |
| 1. Account/auth | email/password, verification/reset, session rotation/revocation, rate limits | auth abuse/replay/session lifecycle reviewed; secrets/TLS configured |
| 2. Persistent player | profile/settings, checkpoint, inventory/progress repository and versioning | restart/reconnect restores correct player; no client-selected identity |
| 3. Multiplayer hardening | authenticated WebSockets, command limits, reconnect, nearby snapshots, room metrics | measured 25-player room and crash/disconnect behavior acceptable |
| 4. Economy trust foundation | account ledger, atomic/idempotent commands, audit and persistence guard | concurrent retry/restart/reconciliation and backup restore proven |
| 5. Leaderboards | public metrics, privacy, pagination, season snapshots | definitions documented; transfers/exploits excluded; stable ties |
| 6. Missions/rewards/social | authoritative mission events, reward-once, block/report/moderation | duplicate/reconnect reward claims fail safely |
| 7. Multiple rooms/processes | room registry, matchmaking, cross-room presence/events; Redis only if measured | room migration and ownership coordination tested under failure |
| 8. Expansion | owned cars/properties, market, crews/events, Google OIDC | each domain has migration, audit, support and abuse controls |

## File map

Existing modules stay in place. Planned modules below are intentionally comment-only placeholders for later implementation; schema is concrete SQL because the database contract is requested now.

```text
server/
  index.js                         existing HTTP/WebSocket composition root
  config.js                        existing runtime config; expand with validated auth/db/feature settings
  auth/
    auth-service.js                signup/login/logout/password reset/session rules
    password-hasher.js             Argon2id hash/verify boundary and hash upgrades
    token-service.js               access signing, refresh rotation, key IDs
    email-service.js               verification/reset delivery adapter
    providers/google-oidc.js       future Google identity verification/linking
  http/
    auth-routes.js                 auth endpoints and request validation
    account-routes.js              private account/profile/settings endpoints
    leaderboard-routes.js          bounded public leaderboard reads
  realtime/
    websocket-auth.js              authenticate upgrade and bind principal to socket
    message-router.js              versioned dispatch, validation and stable errors
    rate-limiter.js                per-session/IP command budgets
  services/
    player-service.js              profile/settings/checkpoint domain rules
    inventory-service.js           inventory reads and atomic item changes
    mission-service.js             mission progress and reward idempotency
    economy-service.js             ledger transactions and persistence guard
    leaderboard-service.js         metric queries and season snapshots
    room-registry.js               future room allocation/process coordination
  db/
    schema.sql                     concrete reference schema for requested initial domains
    migrations/                    ordered production schema changes
    repositories/                  SQL operations by domain; no transport logic
    transaction.js                 transaction boundary and retry policy
  jobs/
    outbox-worker.js               retry committed asynchronous events
    leaderboard-snapshot-job.js    UTC period snapshot generation
    reconciliation-job.js          balance/asset/progress integrity reports
shared/
  protocol.js                      existing protocol; evolve to versioned command/event DTOs
  contracts/                       shared message and public response shapes
```

## Explicitly deferred decisions

Before implementation of the corresponding phase, decide password policy and lockout behavior, email provider, token signing/key storage, verification enforcement, profile name policy, data retention/deletion, reconnect grace, duplicate login behavior, exact leaderboard metrics/seasons/privacy, multi-character support, and whether/when rooms need Redis. Google auth is provider-linking later; do not make it a dependency for the email/password MVP.

## Implementation status (accounts MVP, branch feat/mmo-accounts-auth)

Implemented: email+password signup/login (Argon2id via Bun.password), opaque revocable 7-day sessions (SHA-256 hashed in `auth_sessions`), `/me`, per-IP/email rate limits, auto-assigned profile (username, level, avatar, NPC `player_mesh`), token-authenticated WebSocket (one live connection per account, ban/kick close codes 4001/4002), admin REST API + `admin.html` (role via `ADMIN_EMAILS`), 30-player default cap, `bun run loadtest` (30 clients: ~3 MB/s total, p95 input-to-snapshot ~87 ms, ~49 MB RSS locally).

Still deferred: email verification/reset, refresh-token rotation, Google OIDC, outbox/jobs, leaderboards. Dev memory store loses accounts on restart; set `DATABASE_URL` for PostgreSQL (schema applies on startup).

## Lobby, Multi-Room Auto-Queue, Live VPS Telemetry & 10-Island Regions

Implemented in `shared/regions.js`, `server/services/system-monitor.js`, `server/services/room-registry.js`, `server/http/lobby-routes.js`, `server/index.js`, `lobby.html`, and `lobby.js`:

- **10-Island Region Registry (`shared/regions.js`):** Defines 10 progression islands (`vice-key-1` at Lv 1+ through `miami-core-10` at Lv 46+, unlocking every 5 levels). Level gating is unlock-based (`minLevel` only). Each island maps to isolated `GameRoom` instances (`regionId`, <=30 players each) so simulation ticks and 15 Hz interest-radius snapshots remain O(30) per room.
- **Live VPS Telemetry (`server/services/system-monitor.js`):** Samples CPU %, process RSS MB, system free RAM, event-loop lag, and max room tick duration (`getMaxTickMs()`). Soft caps (`MEMORY_SOFT_CAP_MB`, `CPU_SOFT_CAP_PCT`, `MAX_ROOMS`) prevent spinning new rooms under load; hard caps (`MEMORY_HARD_CAP_MB`, `CPU_HARD_CAP_PCT`) pause new player admissions (`healthy`, `elevated`, `saturated`, `critical`).
- **Multi-Room Registry, Reserved Tickets & FIFO Queue (`server/services/room-registry.js`):** Lazy-spins `GameRoom` instances per `regionId`, consolidates players into non-full rooms, issues short-lived join tickets (`TICKET_TTL_MS`, default 30s) that reserve slots against unqueued direct `/ws` joins, runs a FIFO auto-queue (`requestJoin` / `processQueue`), and reaps non-pinned empty rooms after `EMPTY_ROOM_TTL_MS` (default 180s).
- **Lobby Endpoints & Client Flow:**
  - `GET /lobby/status`, `POST /lobby/join`, `POST /lobby/leave-queue` (Bearer-authenticated).
  - `/ws/lobby?token=...` pushes real-time `lobby_state`, `lobby_queue_update`, and `lobby_admitted` events.
  - `landing.html` and `setup.js` route authenticated players into `lobby.html`; `lobby.js` redirects admitted players to `game.html?ticket=...&roomId=...&regionId=...`; `game3d/net.js` redirects back to `lobby.html` on `ROOM_FULL`, `SERVER_BUSY`, `INVALID_TICKET`, or `LEVEL_LOCKED`.



## Verify the running release

Open [the live server version](https://turbovice.online/version), or check the badge in `admin.html`, for the loaded release (v1, v2, v3...), commit, and UTC start time. Each normal deployment with changed tracked content records the next number on production main. Restarting or retrying that same release keeps its number. The uncached endpoint takes a startup snapshot; a Git pull alone cannot change it. Before the first numbered deploy, the release is null; a source archive without Git also reports a null commit.

### Companion relationship JSONB / Waifu eligibility

The companion ride-to-Waifu integration reads `npc_relationships.state` in SQL. Bun's SQL binding of a JSON-stringified value without an explicit text-to-jsonb cast can store a JSONB **string**, so the old game reader could load relationships while SQL-based contact eligibility silently failed. Migration 020 safely unwraps valid legacy objects, preserves timestamps, and is idempotent; the compatibility function also handles old-server writes during rolling upgrades. Always save actual JSONB objects. Regression: `bun test server/test/companion-flow.test.js server/test/waifu-backend.test.js` earns a real ride/contact, orders a date and exercises private chat quota, concurrency, legacy persistence and mocked billing. `bun scripts/check-waifu-smoke.mjs` tests the actual phone UI in an isolated browser with providers mocked. No production provider or payment charge is exercised by these tests.
