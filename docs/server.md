## My recommendation

Start with **one game room capped at 25 active players**. Make that cap configurable, and treat **50 players as a target to measure**, not a promise. For a driving game, many moving cars need frequent updates; the practical limit depends on how many players are nearby, how often you send updates, and what the server is simulating. Show each client only nearby players and vehicles, rather than broadcasting the whole island to everyone.

A **room** should be one running copy of the game world. Later, you can run several rooms on different processes or servers. That gives you a straightforward way to add capacity without making one enormous shared world.

## Stack choice

- **Bun + plain JavaScript** for the game server. Keep the backend in JavaScript; TypeScript is optional and is not part of this stack.
- **WebSockets** for real-time connections and game updates. The browser sends player inputs; the server simulates and validates the resulting car state, then sends updates to relevant nearby clients.
- **PostgreSQL** for durable player data: accounts, inventory, money, mission progress, and other saved state.
- **Redis later**, when multiple game-server processes need coordination or cross-server messaging. It is not the durable database.

Your current project is a client-side game prototype with a Bun-powered development file server, rather than a multiplayer backend. Keep the browser renderer and add a Bun server that owns the shared world state. [dev-server.ts](C:/Users/thiag/Documents/2027/GTA2D/dev-server.ts)

## The important architecture choices

- **The server must decide what is true.** The client can predict its own car movement to make controls feel responsive, but the server should validate movement and decide outcomes that affect money, items, missions, or other players.
- **Keep fast-changing game state in memory.** Don’t write car positions to PostgreSQL every frame. Save meaningful changes—such as earning money, consuming an item, or completing a mission—and checkpoint state when needed.
- **Make money and inventory changes transactional and retry-safe.** For example, a purchase should deduct money and grant the item together, or do neither. Record economic changes so you can investigate bugs and prevent duplicate rewards.
- **Send updates only to players who need them.** Split the map into areas and send nearby entities to a player. This “nearby players only” rule will matter more as the room fills up.
- **Plan for graceful disconnects and crashes.** Decide what happens to a player’s car and unsaved progress if they disconnect or the server restarts.

PostgreSQL supports transactions for grouping related changes, and its documentation recommends regular database backups. Keep backups somewhere other than this VPS, and occasionally verify you can restore one. [PostgreSQL transactions](https://www.postgresql.org/docs/18/tutorial.html) · [PostgreSQL backup and restore](https://www.postgresql.org/docs/current/backup.html)

## What your VPS can reasonably do

Your 4 vCPUs and roughly 6 GB of RAM are enough to start with a small population and one or a few rooms, but they don’t establish a reliable player limit by themselves. The VPS also runs the OS and, if colocated, the database. With no swap and only about 3 GB currently available, watch memory closely and avoid adding several services just because they’re common in MMO diagrams.

Before opening the server publicly, address the OS: Ubuntu 20.04 reached the end of standard support on May 31, 2025. Upgrade to a supported LTS release, or use Ubuntu Pro to continue security maintenance. [Ubuntu 20.04 support status](https://ubuntu.com/20-04)

**Practical first target:** one room, 25 players, Bun and PostgreSQL on the same VPS, and no Redis initially. Once you have real load measurements, raise the cap or add more room processes. Keep each live room owned by one game-server process; use PostgreSQL for saved data and add Redis for cross-server coordination as needed.


server specs:
Contabo VPS tech specs (vmi2172493.contaboserver.net):

- CPU: AMD EPYC Processor (with IBPB) — 4 vCPUs single-core, 1 socket, ~2800 MHz  
- Virtualization: KVM, full virtualization  
- RAM: 5.8 GiB total (2.5 GiB used, 3.1 GiB available); no swap  
- Disk: 400G SSD (QEMU HARDDISK), 391G mounted on /, 40G used (11%)  
- OS: Ubuntu 20.04.6 LTS (Focal Fossa)  
- Kernel: 5.4.0-216-generic x86_64  
- Network: Primary IP 209.145.62.86/20; also Docker bridge (down) and Tailscale interface (100.80.176.58)  
- Uptime: ~7 weeks, 3 days
