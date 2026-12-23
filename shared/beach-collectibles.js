import { COLLECTING_ITEMS } from "./collecting-items.js";
import { COLLECTING_PICKUP_RADIUS } from "./collecting-bag.js";

export const BEACH_ROTATION_MS = 60_000;
export const MAX_BEACH_FINDS = 48;

const beachItemIds = Object.keys(COLLECTING_ITEMS).filter(id => COLLECTING_ITEMS[id].worldSpawn === "beach");

// Choose a few points on every usable beach before filling longer shores.
// Up to a bounded number of slots per room; short/remote beaches rotate in
// even when the map has more frontage than the stock limit.
export function beachFindSlots(routes) {
  const groups = routes.map(route => {
    const length = route.at(-1)?.distance ?? 0;
    const count = Math.max(1, Math.ceil(length / 16));
    return Array.from({ length: count }, (_, i) => {
      const start = length * i / count, end = length * (i + 1) / count;
      return route.filter(p => p.distance >= start && (i === count - 1 ? p.distance <= end : p.distance < end));
    }).filter(points => points.length);
  });
  const slots = [];
  for (let i = 0; groups.some(group => i < group.length); i++) {
    for (const group of groups) if (group[i]) slots.push(group[i]);
  }
  return slots;
}

export function createBeachCollectibles(routes, random = Math.random) {
  const slots = beachFindSlots(routes);
  let nextAt = 0, wave = 0;
  const stock = new Map();
  function advance(now) {
    if (!slots.length || now < nextAt) return false;
    wave++;
    nextAt = now + BEACH_ROTATION_MS;
    stock.clear();
    const count = Math.min(slots.length, MAX_BEACH_FINDS);
    const offset = ((wave - 1) * count) % slots.length;
    const colorOffset = Math.floor(random() * beachItemIds.length);
    for (let i = 0; i < count; i++) {
      const points = slots[(i + offset) % slots.length];
      const point = points[Math.min(points.length - 1, Math.floor(random() * points.length))];
      const drop = { id: "beach:" + crypto.randomUUID(), itemId: beachItemIds[(i + colorOffset + wave) % beachItemIds.length],
        x: point.x, z: point.z, heading: random() * Math.PI * 2 };
      stock.set(drop.id, drop);
    }
    return true;
  }
  function snapshot() {
    return [...stock.values()].map(({ id, itemId, x, z, heading }) => ({ id, itemId, x, z, heading }));
  }
  advance(0);
  return {
    advance, snapshot,
    reserve(id, player, now) {
      if (now >= nextAt) return null;
      const drop = stock.get(id);
      if (!drop || drop.pending || !Number.isFinite(player.x) || !Number.isFinite(player.z) ||
          Math.hypot(player.x - drop.x, player.z - drop.z) > COLLECTING_PICKUP_RADIUS + 0.35) return null;
      drop.pending = true;
      return drop;
    },
    finish(drop, granted) {
      if (granted) stock.delete(drop.id);
      else drop.pending = false;
    },
  };
}