import { COLLECTING_ITEMS } from "../../shared/collecting-items.js";
import { ITEMS } from "../../shared/items-catalog.js";

export const ROTATION_MS = 60_000;
export const PLAYERS = Object.freeze(["A", "B"]);
export const REGIONS = Object.freeze([
  Object.freeze({ id: "beach", label: "Vice Key Beaches", limit: 3 }),
  Object.freeze({ id: "islet", label: "Small Islands", limit: 2 }),
  Object.freeze({ id: "grove", label: "Town Groves", limit: 1 }),
  Object.freeze({ id: "wetland", label: "Wetlands", limit: 2 }),
  Object.freeze({ id: "lawn", label: "Residential Lawns", limit: 1 }),
  Object.freeze({ id: "garage", label: "Garage District", limit: 1 }),
]);
export const STORAGE_TIERS = Object.freeze({ none: 0, trailer: 8, house: 20, estate: 40 });
export const BAG_SIZES = Object.freeze([3, 6, 12]);

// Deterministic weighted draws per window and region. Not a security token.
function hash(value) {
  let h = 2166136261;
  for (const c of String(value)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h ^ (h >>> 16)) >>> 0;
}

function windowTime(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$/.test(value)) return NaN;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return NaN;
  const full = new Date(ms).toISOString();
  return full.slice(0, value.length - 1) === value.slice(0, -1) ? ms : NaN;
}

function slots(inventory) {
  return [...inventory].reduce((count, [id, units]) => count + Math.ceil(units / ITEMS[id].inventory.max), 0);
}

function canAdd(inventory, id, units, capacity) {
  const stack = ITEMS[id].inventory.max;
  const previous = inventory.get(id) || 0;
  return slots(inventory) - Math.ceil(previous / stack) + Math.ceil((previous + units) / stack) <= capacity;
}

const error = code => ({ ok: false, code });

export function createItemsLab({ now = Date.now, duration = ROTATION_MS, runId = crypto.randomUUID() } = {}) {
  const catalog = Object.keys(COLLECTING_ITEMS).map(id => ({ id, ...ITEMS[id] }));
  const policies = new Map(catalog.filter(item => item.spawn).map(item => [item.id, {
    enabled: item.spawn.enabled,
    from: item.spawn.window ? windowTime(item.spawn.window.startsAt) : -Infinity,
    to: item.spawn.window ? windowTime(item.spawn.window.endsAt) : Infinity,
  }]));
  const inventories = Object.fromEntries(PLAYERS.map(id => [id, {
    bag: new Map(), home: new Map(), seen: new Set(), slots: 12, tier: "none",
  }]));
  let offset = 0, latest = -Infinity, round = null, revision = 0;
  const clock = () => (latest = Math.max(latest, now() + offset));
  const active = (id, at) => {
    const p = policies.get(id);
    return p?.enabled && at >= p.from && at < p.to;
  };

  function stock(start) {
    return REGIONS.flatMap(({ id: region, limit }) => {
      const pool = catalog.filter(item => item.spawn?.regions.includes(region) && active(item.id, start));
      const result = [];
      for (let i = 0; i < limit && pool.length; i++) {
        let roll = hash([runId, start, region, i].join(":")) % pool.reduce((n, item) => n + item.spawn.weight, 0);
        const index = pool.findIndex(item => (roll -= item.spawn.weight) < 0);
        const [item] = pool.splice(index, 1);
        result.push({ dropId: [runId, start, region, i].join(":"), region, itemId: item.id, claimedBy: null });
      }
      return result;
    });
  }

  function sync(at) {
    const start = Math.floor(at / duration) * duration;
    if (round?.start !== start) {
      round = { start, end: start + duration, drops: stock(start) };
      revision++;
    }
    return round;
  }

  function view() {
    const serverTime = clock();
    const { start, end, drops } = sync(serverTime);
    const scheduled = (at, rows) => rows.map(row => ({ ...row, enabled: Boolean(active(row.itemId, at)) }));
    const players = Object.fromEntries(PLAYERS.map(id => {
      const p = inventories[id];
      const inventory = location => ({
        capacity: location === "bag" ? p.slots : STORAGE_TIERS[p.tier],
        used: slots(p[location]),
        contents: Array.from(p[location], ([itemId, quantity]) => ({ itemId, quantity })),
      });
      return [id, { tier: p.tier, bag: inventory("bag"), home: inventory("home"), seen: [...p.seen] }];
    }));
    return {
      runId, revision, serverTime, duration, clockOffset: offset,
      rotation: { start, end, drops: scheduled(serverTime, drops), next: scheduled(end, stock(end)) },
      catalog: catalog.map(item => {
        const p = policies.get(item.id);
        return { ...item, policy: p ? {
          enabled: p.enabled,
          startsAt: Number.isFinite(p.from) ? new Date(p.from).toISOString() : null,
          endsAt: Number.isFinite(p.to) ? new Date(p.to).toISOString() : null,
          state: !p.enabled ? "disabled" : serverTime < p.from ? "scheduled" : serverTime >= p.to ? "ended" : "eligible",
        } : null };
      }),
      regions: REGIONS, players, storageTiers: STORAGE_TIERS, bagSizes: BAG_SIZES,
    };
  }

  // Mutations are synchronous in this one in-memory lab. Claim and grant are
  // one operation; production will require a durable cross-server transaction.
  function mutate({ action, itemId, dropId, playerId, enabled, startsAt, endsAt, tier, capacity, from, quantity } = {}) {
    const at = clock();
    const { end, drops } = sync(at);
    const p = PLAYERS.includes(playerId) ? inventories[playerId] : null;
    if (action === "claim") {
      const drop = drops.find(row => row.dropId === dropId);
      if (!p) return error("PLAYER_UNKNOWN");
      if (!drop) return error("DROP_EXPIRED");
      if (drop.claimedBy) return { ...error("ALREADY_CLAIMED"), claimedBy: drop.claimedBy };
      if (!active(drop.itemId, at)) return error("SPAWN_DISABLED");
      if (!canAdd(p.bag, drop.itemId, 1, p.slots)) return error("BAG_FULL");
      p.bag.set(drop.itemId, (p.bag.get(drop.itemId) || 0) + 1);
      p.seen.add(drop.itemId);
      drop.claimedBy = playerId;
    } else if (action === "toggle") {
      const policy = policies.get(itemId);
      if (!policy || typeof enabled !== "boolean") return error("INVALID_SPAWN");
      policy.enabled = enabled;
    } else if (action === "window") {
      const policy = policies.get(itemId);
      if (!policy || !COLLECTING_ITEMS[itemId].spawn.window) return error("INVALID_SPAWN");
      const start = windowTime(startsAt), end = windowTime(endsAt);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return error("INVALID_WINDOW");
      Object.assign(policy, { from: start, to: end });
    } else if (action === "next") {
      offset = end - now();
      latest = end;
      sync(clock());
    } else if (action === "tier") {
      if (!p || !Object.hasOwn(STORAGE_TIERS, tier)) return error("INVALID_TIER");
      if (slots(p.home) > STORAGE_TIERS[tier]) return error("STORAGE_NOT_EMPTY");
      p.tier = tier;
    } else if (action === "bag") {
      if (!p || !BAG_SIZES.includes(capacity)) return error("INVALID_CAPACITY");
      if (slots(p.bag) > capacity) return error("BAG_NOT_EMPTY");
      p.slots = capacity;
    } else if (action === "move") {
      if (!p || !["bag", "home"].includes(from)) return error("INVALID_MOVE");
      const to = from === "bag" ? "home" : "bag";
      const held = p[from].get(itemId) || 0;
      const units = quantity === "all" ? held : quantity;
      if (!Number.isSafeInteger(units) || units < 1 || units > held) return error("ITEM_NOT_OWNED");
      const size = to === "bag" ? p.slots : STORAGE_TIERS[p.tier];
      if (!canAdd(p[to], itemId, units, size)) return error(to === "home" ? "HOME_FULL" : "BAG_FULL");
      if (held === units) p[from].delete(itemId);
      else p[from].set(itemId, held - units);
      p[to].set(itemId, (p[to].get(itemId) || 0) + units);
    } else {
      return error("UNKNOWN_ACTION");
    }
    revision++;
    return { ok: true, action };
  }

  return { view, mutate };
}
