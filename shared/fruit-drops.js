// Shared room-local fruit drops. The ID is unique for the lifetime of a crop
// release, and the inventory ledger uses it as its idempotency key.
import { COLLECTING_PICKUP_RADIUS } from "./collecting-bag.js";
export const FRUIT_DROP_TTL_MS = 22_000;
const READY_MS = 1_100;

export function createFruitDrops() {
  const drops = new Map();
  function prune(now) {
    for (const [id, drop] of drops) if (drop.expiresAt <= now && !drop.pending) drops.delete(id);
  }
  function wire(drop, now) {
    return { id: drop.id, itemId: drop.itemId, x: drop.x, z: drop.z,
      readyInMs: Math.max(0, drop.readyAt - now), ttlMs: Math.max(0, drop.expiresAt - now) };
  }
  return {
    release(tree, count, now, remaining) {
      prune(now);
      const result = [];
      for (let i = 0; i < count; i++) {
        const angle = (remaining + i) * Math.PI / 3 + 0.16;
        const radius = 1.15 + (i % 2) * 0.35;
        const drop = { id: "fruit:" + crypto.randomUUID(), itemId: tree.fruit,
          x: tree.x + Math.cos(angle) * radius, z: tree.z + Math.sin(angle) * radius,
          readyAt: now + READY_MS, expiresAt: now + FRUIT_DROP_TTL_MS, pending: false };
        drops.set(drop.id, drop);
        result.push(wire(drop, now));
      }
      return result;
    },
    snapshot(now) {
      prune(now);
      return [...drops.values()].filter(drop => drop.expiresAt > now).map(drop => wire(drop, now));
    },
    reserve(id, player, now) {
      prune(now);
      const drop = drops.get(id);
      if (!drop || drop.pending || drop.expiresAt <= now) return null;
      if (now < drop.readyAt || Math.hypot(player.x - drop.x, player.z - drop.z) > COLLECTING_PICKUP_RADIUS + 0.35) return null;
      drop.pending = true;
      return drop;
    },
    finish(drop, ok) {
      if (ok) drops.delete(drop.id);
      else drop.pending = false;
    },
  };
}