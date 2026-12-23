import { COLLECTING_ITEMS } from "./collecting-items.js";
import { COLLECTING_PICKUP_RADIUS } from "./collecting-bag.js";
import { beachCrabMotion } from "./beach-crab-motion.js";

export const BEACH_ROTATION_MS = 60_000;
export const BEACH_REFILL_RETRY_MS = 3_000;
export const MAX_BEACH_FINDS = 48;
export const BEACH_DRAW_RADIUS = 12;
// Includes the entire scuttle lane and ample room for an approaching player
// between server ticks and delivery, including in a moving vehicle.
export const BEACH_PROTECTION_RADIUS = 30;

const beachItemIds = Object.keys(COLLECTING_ITEMS).filter(id => COLLECTING_ITEMS[id].worldSpawn === "beach");

// Choose a few points on every usable beach before filling longer shores.
export function beachFindSlots(routes) {
  const groups = routes.map(route => {
    const length = route.at(-1)?.distance ?? 0;
    const count = Math.max(1, Math.ceil(length / 16));
    const candidates = route.map((point, index) => ({ point, route, index }));
    return Array.from({ length: count }, (_, i) => {
      const start = length * i / count, end = length * (i + 1) / count;
      return candidates.filter(({ point: p }) => p.distance >= start && (i === count - 1 ? p.distance <= end : p.distance < end));
    }).filter(points => points.length);
  });
  const slots = [];
  for (let i = 0; groups.some(group => i < group.length); i++) {
    for (const group of groups) if (group[i]) slots.push(group[i]);
  }
  return slots;
}

function laneFor({ route, index }) {
  // Use consecutive cleared route samples, not an arbitrary world offset.
  // Our route classifier's 1.25m land and 1.5m obstacle clearance exceed the
  // model radius + half the max segment length, keeping the entire lane safe.
  const start = Math.min(index, Math.max(0, route.length - 3));
  const path = [{ x: route[start].x, z: route[start].z, d: 0 }];
  for (let i = start + 1; i < route.length && i <= start + 3; i++) {
    const p = route[i], prev = path.at(-1);
    const d = prev.d + Math.hypot(p.x - prev.x, p.z - prev.z);
    if (d > 2.4 || d === prev.d) break;
    path.push({ x: p.x, z: p.z, d });
  }
  return path;
}

export function createBeachCollectibles(routes, random = Math.random) {
  const slots = beachFindSlots(routes).map(points => points.map(candidate => ({ ...candidate, path: laneFor(candidate) })));
  let nextWave = 0, nextCheck = 0, wave = 0, desired = [], colorOffset = 0;
  const stock = new Map();
  const filled = new Set();

  function advance(now, players = []) {
    if (!slots.length || (now < nextCheck && now < nextWave)) return false;
    nextCheck = now + BEACH_REFILL_RETRY_MS;
    if (now >= nextWave) {
      wave++;
      nextWave = now + BEACH_ROTATION_MS;
      filled.clear();
      const count = Math.min(slots.length, MAX_BEACH_FINDS);
      const offset = ((wave - 1) * count) % slots.length;
      desired = Array.from({ length: count }, (_, i) => (i + offset) % slots.length);
      colorOffset = Math.floor(random() * beachItemIds.length);
    }
    const observers = [...players].filter(p => !p.interior && Number.isFinite(p.x) && Number.isFinite(p.z));
    const protectedByPlayer = point => observers.some(p =>
      (p.x - point.x)**2 + (p.z - point.z)**2 <= BEACH_PROTECTION_RADIUS**2);
    let changed = false;
    // Retire old stock only when nobody can see it. Claims in flight survive
    // until the real bag transaction settles. Never replace a visible crab.
    for (const [id, drop] of stock) {
      if (drop.wave === wave || drop.pending || protectedByPlayer(drop)) continue;
      stock.delete(id);
      changed = true;
    }
    const occupied = new Set([...stock.values()].map(drop => drop.slot));
    for (const slot of desired) {
      if (stock.size >= MAX_BEACH_FINDS) break;
      if (occupied.has(slot) || filled.has(slot)) continue;
      const safe = slots[slot].filter(candidate => !protectedByPlayer(candidate.path[0]));
      if (!safe.length) continue; // Player lingering? Retry, don't force it.
      const candidate = safe[Math.min(safe.length - 1, Math.floor(random() * safe.length))];
      const point = candidate.path[0];
      const drop = { id: "beach:" + crypto.randomUUID(), slot, wave,
        itemId: beachItemIds[(slot + colorOffset + wave) % beachItemIds.length],
        x: point.x, z: point.z, heading: random() * Math.PI * 2,
        path: candidate.path, speed: .68 + random() * .28, idle: .8 + random() * 1.4, phase: random() * 8 };
      stock.set(drop.id, drop);
      filled.add(slot);
      changed = true;
    }
    return changed;
  }
  function snapshot() {
    return [...stock.values()].map(({ id, itemId, x, z, heading, path, speed, idle, phase }) =>
      ({ id, itemId, x, z, heading, path, speed, idle, phase }));
  }
  advance(0);
  return {
    advance, snapshot,
    reserve(id, player, now) {
      const drop = stock.get(id);
      if (!drop || drop.pending || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return null;
      const position = beachCrabMotion(drop, now);
      if (Math.hypot(player.x - position.x, player.z - position.z) > COLLECTING_PICKUP_RADIUS + 0.35) return null;
      drop.pending = true;
      return drop;
    },
    finish(drop, granted) {
      if (granted) stock.delete(drop.id);
      else drop.pending = false;
    },
  };
}