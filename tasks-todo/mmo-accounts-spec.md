# MMO accounts + auth + admin — implementation spec (for Muse)

Branch: `feat/mmo-accounts-auth`. Dev/localhost only. Target: 30 concurrent users on a Contabo VPS (4 vCPU / ~6 GiB).
Read `docs/server.md` for the full plan; THIS file overrides it where they differ (MVP scope, keep it simple).
Stack: Bun + JavaScript (ESM). Game server `server/index.js` (port 3001, `/ws`, `/health`). Static dev server `dev-server.ts` (port 5173).
Entry point of the product: `http://localhost:5173/landing.html` (has login/signup modal placeholder, no backend wired).

## Rules
- Do NOT run `git commit`/`git checkout`/`git push`. The orchestrator commits. Do not touch files outside your ownership list.
- Use `Bun.password.hash/verify` (argon2id) for passwords. No new npm dependencies unless unavoidable.
- Keep modules small (~200-300 lines). Existing tests: `bun test server/test` must keep passing; add tests for new code in `server/test/`.
- MemoryStore (dev fallback in `server/db/store.js`) must support everything the PG store supports (same semantics).

## Data model (add to `server/db/schema.sql` + a forward migration `server/db/migrations/001_accounts_profile.sql`, and the memory store)
`players` gets: `username` (unique, case-insensitive, 3-20 chars `[A-Za-z0-9_]`), `level INT NOT NULL DEFAULT 1`, `avatar TEXT` (profile picture URL/path), `player_mesh TEXT` (NPC preset id chosen from `npcs3d/presets.js`), `role TEXT NOT NULL DEFAULT 'player'` ('player'|'admin'), `banned BOOLEAN DEFAULT false`, `ban_reason TEXT`, `banned_at TIMESTAMPTZ`, `last_login_at TIMESTAMPTZ`.
Email lives in `auth_credentials` (normalized lowercase, unique). Public projection of a user = `{id, username, level, avatar, playerMesh}`; never expose email/hash to other players.
On signup, auto-assign: username (from request, else derived from email local-part + uniqueness suffix), level 1, avatar = deterministic default (e.g. `/assets/avatars/default-N.svg` — create 6 simple SVGs, N picked by hash of id), player_mesh = random preset id from the NPC presets list (put a server-side copy of valid ids in `data/player-meshes.js`; validate against it). Customization UI comes later.

## HTTP API (served by the game server on port 3001, JSON, CORS allowed for `http://localhost:5173` with credentials; `Authorization: Bearer <token>`)
Simple session model for MVP: opaque random session token (32 bytes), store only SHA-256 hash in `auth_sessions`, 7-day expiry, revocable. (No refresh rotation for MVP; email verification is NOT enforced in dev — add `DEV_MODE` flag; log verification link to console.)
- `POST /auth/signup` {email, password, username?} -> 200 {token, user}. Password min 8 chars. Generic error on duplicate email.
- `POST /auth/login` {email, password} -> {token, user}. Generic "invalid credentials". Rate limit per IP+email (e.g. 10/min). Banned -> 403 {error:"banned", reason}.
- `POST /auth/logout` (bearer) revokes the session.
- `GET /me` (bearer) -> {user (incl. email, role)}. 401 if invalid/expired.
- Admin (bearer + role=admin, else 403): `GET /admin/users?q=&limit=&offset=`, `GET /admin/users/:id`, `PATCH /admin/users/:id` (username, level, avatar, playerMesh, money, role), `POST /admin/users/:id/ban` {reason}, `POST /admin/users/:id/unban`, `POST /admin/users/:id/kick` (disconnect live socket), `POST /admin/users/:id/logout` (revoke sessions). Banning also revokes sessions and kicks.
- First admin: env `ADMIN_EMAILS` (comma list); a user whose email is listed becomes role=admin at signup/login. Document in `.env.example`.
- Validate all input, bounded body size (16 KB), stable error JSON `{error: "code", message}`.
- `/health` stays public and minimal.

## WebSocket
- Client connects `ws://localhost:3001/ws?token=<token>` (browser can't set headers). Server verifies on upgrade; reject (401/close code 4001) if missing/invalid/expired/banned. Identity (player id, username, mesh, level, avatar) comes from the account — never from client messages. Remove/ignore any client-supplied player id/name in the join message.
- One live connection per account: new login takes over (old socket closed with code 4002).
- Snapshots of other players include public projection (`username, level, avatar, playerMesh`) so remote players can render the chosen NPC mesh + name tag.
- Per-socket message rate limit and max payload size. Room cap from `MAX_PLAYERS` env: set default to 30 (and `.env.example`).
- Ban/kick closes sockets immediately.

## Frontend
- `landing.html`: wire the existing login/signup modal to the API (API base from `window.__GAME_CONFIG__.apiUrl`, injected by `dev-server.ts`, default `http://localhost:3001`). Store token in `localStorage` (`vk_token`). Show errors in the existing `#authMsg`. When logged in, show username/avatar and a "Play" button to `game.html`, plus Log out. Play button when logged out opens the login modal.
- `game.html` / `game3d/main.js`: an auth gate at the very top, before anything loads: if no token or `GET /me` fails -> `location.replace('landing.html')`. Do not start the game/ws without a valid account. `game3d/net.js` connects with the token; on close code 4001/4002/ban -> clear token (4001) and redirect to landing with a message. Use the player's `playerMesh` (NPC preset) for the local player model and for remote players (`game3d/remote-players.js`, `game3d/player.js`, `npcs3d/`), plus a username name tag.
- `admin.html` (+ tiny `admin.js`, no frameworks): super simple. Requires login as admin (reuse `vk_token`; non-admin -> redirect to landing). One table of users (id, username, email, level, role, banned, last login) with search box; inline edit of username/level/avatar/playerMesh/money; Ban (prompt for reason)/Unban/Kick/Logout buttons; online count from `/health`. Plain, functional styling.
- `dev-server.ts`: inject `apiUrl` into `__GAME_CONFIG__` (env `API_URL`), nothing else. (It already serves any html file.)

## Load / quality
- `server/test/load-30.js` (script, not part of `bun test`): spawns 30 signup+login+ws clients sending movement at 20 Hz for 30 s against a local server with memory store; prints msg rate, avg/p95 snapshot latency, server RSS from `/health`. Add `bun run loadtest` to package.json.
- Tests (bun test): signup/login/logout, duplicate email, banned login, expired session, ws reject without token, ws accepts valid token, admin authz (403 for player), admin ban kicks socket, field validation.
- Update `docs/server.md` briefly: mark what is implemented (MVP accounts) vs still deferred. Update `README.md` with how to run (`bun run server`, `bun run dev`, ADMIN_EMAILS).
