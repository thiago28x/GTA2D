# Task 09: 25→50 Player Load Test & Contabo VPS Ops Scripts

## Git Branch (Run First)
```bash
git checkout main && git checkout -b chore/loadtest-and-vps
```
- **Do NOT commit to `main`.**
- **Allowed files:** `server/tools/loadtest.js`, `deploy/systemd/vice-key.service`, `deploy/backup-postgres.sh`, `deploy/README.md`.

## Goal
Provide a headless Bun WebSocket bot benchmark to measure the 25-player cap and 50-player target from `docs/server.md`, plus production deployment/backup scripts for the Contabo VPS (4 vCPU, 5.8 GiB RAM, no swap, PostgreSQL colocated).

## Acceptance Criteria
- `server/tools/loadtest.js` spawns `N` simulated WebSocket clients (default `--players=25`, configurable `--players=50`, `--duration=15`, `--url=ws://127.0.0.1:3001/ws`), sends 20 Hz driving inputs, polls `/health` before/during/after, and prints a summary report:
  - Connected / rejected (`ROOM_FULL`) count
  - Snapshot messages/sec received, average/p95 ping RTT
  - Server `lastTickMs` and RSS `memoryMb`
- `deploy/systemd/vice-key.service` runs `bun server/index.js` cleanly with memory guardrails (`MemoryMax=1800M` to protect the ~3.1 GiB available RAM with no swap).
- `deploy/backup-postgres.sh` dumps `pg_dump` compressed backups with off-VPS sync hook (`rsync` / `scp`) and retention cleanup.
- `deploy/README.md` documents:
  1. Upgrading Ubuntu 20.04 LTS -> 22.04/24.04 LTS (or Ubuntu Pro) before public launch.
  2. PostgreSQL setup (`psql -f server/db/schema.sql`), systemd install, and backup restore test procedure.

## Verification
Start the server in one terminal and run a quick 10-player / 5-second smoke load test in another:
```bash
bun server/index.js
bun server/tools/loadtest.js --players=10 --duration=5
```
