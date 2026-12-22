# Turbo Vice — Production Deployment & Operations

Live URL: `https://turbovice.online` (proxied through Cloudflare → Nginx → Bun on `127.0.0.1:3003`).

## Architecture on VPS
- **App directory:** `/var/www/turbovice` (branch `main`)
- **Runtime:** Bun (`systemd` unit `turbovice.service`, `MemoryMax=1500M`)
- **Port:** `127.0.0.1:3003` (ports `3000`–`3002` are used by other apps on this VPS)
- **Database:** PostgreSQL 12 (`vicekey` DB, `pgcrypto` extension enabled, `localhost:5432`)
- **Reverse Proxy:** Nginx (`/etc/nginx/sites-available/turbovice.online`) + Let's Encrypt SSL (`/etc/letsencrypt/live/turbovice.online/`)
- **Backups:** Daily `pg_dump` at `03:30 UTC` via `/etc/cron.d/turbovice-backup` → `/var/backups/turbovice/` (14-day retention)

## Common Operations

### Deploy `dev` to production

From a clean `dev` working tree, run this once the changes are ready:

```powershell
bun run deploy
```

The command fetches GitHub, prepares a temporary worktree from the latest `main`,
merges your local `dev` commit, installs locked test dependencies, runs the server tests, pushes the merge to
`main`, then pulls and restarts production. It checks the health endpoint before
reporting success. Your current worktree stays on `dev`. Commit or stash local
edits first. If local `dev` is missing commits from `origin/dev`, push or
reconcile it before deploying. SSH and GitHub authentication must already work.

Set `TURBOVICE_DEPLOY_HOST` in PowerShell to override the default SSH host.

### Deploy latest `main` changes manually

After the release has been pushed to GitHub `main`, connect to the VPS over
Tailscale using this Mac's authorized SSH key. That public key must already be
in `/root/.ssh/authorized_keys` on the VPS. Never request or paste a password or
private key. If SSH reports `Permission denied (publickey,password)`, stop and
ask Thiago to add this Mac's public key.

```bash
ssh root@209.145.62.86 "cd /var/www/turbovice && git pull origin main && bun install && systemctl restart turbovice"
```

Do not run `git reset` or `git clean` in the VPS checkout; it may contain local
changes. If `git pull` conflicts or fails, stop and report it without discarding
those changes.

Wait about 10 seconds for startup, then verify the service, health endpoint,
and public site:

```bash
ssh root@209.145.62.86 "systemctl is-active turbovice && curl -s http://127.0.0.1:3003/health"
curl -s -o /dev/null -w "%{http_code}\n" https://turbovice.online/
```

Expect `active`, `{"ok":true,...}`, and HTTP `200`. If health is still failing
after 30 seconds, inspect:

```bash
ssh root@209.145.62.86 "journalctl -u turbovice --no-pager -n 40"
```

> The live Nginx vhost is managed by Certbot (Let's Encrypt). Do **not** copy
> `deploy/turbovice.nginx.conf` over `/etc/nginx/sites-available/turbovice.online`;
> that would replace the Certbot-managed certificate paths and break HTTPS. Apply
> vhost changes directly to the live file and validate with `nginx -t` before
> `systemctl reload nginx`. In particular, both `/ws` and `/ws/lobby` need
> WebSocket `Upgrade` headers.

> Hosts running the lobby need `DEV_MODE=false`, `API_URL=https://turbovice.online`,
> `CORS_ORIGINS=https://turbovice.online,https://www.turbovice.online`, and
> `SERVE_STATIC=true` (Bun injects `window.__GAME_CONFIG__` into the HTML). Keep
> `PORT=3003` on this VPS; ports 3000-3002 are used by other apps.

### View live server logs
```bash
ssh root@209.145.62.86 "journalctl -u turbovice -f"
```

### Check service status & internal health
```bash
ssh root@209.145.62.86 "systemctl status turbovice --no-pager && curl -s http://127.0.0.1:3003/health"
```

### Run manual DB backup
```bash
ssh root@209.145.62.86 "/var/www/turbovice/deploy/backup-postgres.sh"
```

### Restore a DB backup
```bash
gunzip -c /var/backups/turbovice/vicekey_YYYYMMDDTHHMMSSZ.sql.gz | sudo -u postgres psql -d vicekey
```

## Cloudflare Settings
- **DNS:** `A @ -> 209.145.62.86` (Proxied), `A www -> 209.145.62.86` (Proxied)
- **SSL/TLS → Overview:** **Full (strict)**
- **Network → WebSockets:** **ON**
- **Speed → Optimization → Rocket Loader:** **OFF** (required for `<script type="importmap">`)
