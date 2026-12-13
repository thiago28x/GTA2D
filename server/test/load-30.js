// Load test: 30 accounts, 30 s of 20 Hz input. Run: bun run loadtest [clients] [seconds]
import { createGameServer } from "../index.js";

const N = Number(process.argv[2]) || 30;
const SECONDS = Number(process.argv[3]) || 30;
const srv = await createGameServer({ port: 0, databaseUrl: "", maxPlayers: N });

const pursuits = process.argv.includes("--police");
const stats = { wanted:new Set(), snaps: 0, bytes: 0, lat: [] };
const clients = [];
for (let i = 0; i < N; i++) {
  const r = await fetch(`${srv.url}/auth/signup`, {
    method: "POST",
    body: JSON.stringify({ email: `load${i}@test.dev`, password: "password123" }),
  });
  const { token } = await r.json();
  const ws = new WebSocket(`${srv.wsUrl}?token=${token}`);
  await new Promise((res) => ws.addEventListener("open", res, { once: true }));
  ws.send(JSON.stringify({ type: "join", protocol: 2 }));
  const c = { ws, seq: 0, pending: new Map() };
  ws.addEventListener("message", (ev) => {
    const raw = String(ev.data);
    stats.bytes += raw.length;
    const m = JSON.parse(raw);
    if (m.type === "snapshot") {
      stats.snaps++;
      if (m.police?.stars) stats.wanted.add(i);
      const sent = c.pending.get(m.self.lastSeq);
      if (sent) { stats.lat.push(performance.now() - sent); c.pending.delete(m.self.lastSeq); }
    }
  });
  clients.push(c);
}
console.log(`${N} clients connected, players in room: ${srv.room.players.size}`);

const timers = clients.map((c, i) =>
  setInterval(() => {
    c.seq++;
    if (pursuits && c.seq%8===1) {
      c.ws.send(JSON.stringify({type:"attack",weaponId:"pistol",heading:i}));
    }
    c.pending.set(c.seq, performance.now());
    if (c.pending.size > 200) c.pending.delete(c.pending.keys().next().value);
    c.ws.send(JSON.stringify({ type: "input", seq: c.seq, dt: 0.05, up: true, left: (c.seq + i) % 80 < 10 }));
  }, 50)
);

await new Promise((r) => setTimeout(r, SECONDS * 1000));
timers.forEach(clearInterval);
const health = await (await fetch(`${srv.url}/health`)).json();
stats.lat.sort((a, b) => a - b);
const p = (q) => stats.lat[Math.floor(stats.lat.length * q)]?.toFixed(1);
console.log({
  players: health.players,
  wantedClients: stats.wanted.size,
  snapshotsPerSecTotal: Math.round(stats.snaps / SECONDS),
  kbPerSecTotal: Math.round(stats.bytes / 1024 / SECONDS),
  inputToSnapshotMs: { avg: (stats.lat.reduce((a, b) => a + b, 0) / (stats.lat.length || 1)).toFixed(1), p95: p(0.95) },
  lastTickMs: health.lastTickMs,
  serverRssMb: health.memoryMb,
});
clients.forEach((c) => c.ws.close());
await srv.stop();
process.exit(0);
