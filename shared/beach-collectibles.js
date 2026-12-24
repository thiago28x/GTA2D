import { rotationId } from "./collection-progression.js";
import { COLLECTING_ITEMS } from "./collecting-items.js";
import { COLLECTING_PICKUP_RADIUS } from "./collecting-bag.js";
import { worldFindMotion } from "./world-find-motion.js";
import { FLAMINGO_FIND_LIMIT } from "./flamingo-yards.js";

export const BEACH_ROTATION_MS = 60_000;
export const BEACH_REFILL_RETRY_MS = 3_000;
export const MAX_BEACH_FINDS = 48;
export const BEACH_DRAW_RADIUS = 12;
// Includes the entire scuttle lane and ample room for an approaching player
// between server ticks and delivery, including in a moving vehicle.
export const BEACH_PROTECTION_RADIUS = 30;

export function findPool(habitat, windowId) {
  const items=Object.entries(COLLECTING_ITEMS).filter(([,item])=>item.worldSpawn===habitat && item.spawn?.enabled && !item.previewOnly && !item.spawn.window);
  // Keep a common staple, then rotate the other ground finds. Each
  // consecutive pair of windows covers the pool even on sparse maps.
  if (items.length === 2 && Object.hasOwn(WILDLIFE_FIND_LIMITS,habitat)) {
    items.splice((windowId+1)%2,1);
  } else if (items.length >= 3 && (Object.hasOwn(GROUND_FIND_LIMITS, habitat)||habitat==="beach")) {
    const staple = items.findIndex(([,item]) => item.rarity === "common");
    if (staple > 0) items.unshift(...items.splice(staple, 1));
    const cycle = items.length - 1;
    const count = Math.ceil(cycle / 2);
    const start = (windowId * count) % cycle;
    const rotating = items.splice(1);
    for (let i = 0; i < count; i++) items.push(rotating[(start + i) % cycle]);
  }
  const ids=[];
  // Interleave weights, keeping the smaller common/rare assortment varied
  // even when a room has a sparse habitat. Seasonal policies remain lab-only.
  for(let n=0;n<Math.max(0,...items.map(([,item])=>item.spawn.weight));n++)
    for(const [id,item] of items)if(n<item.spawn.weight)ids.push(id);
  return ids;
}
export const WILDLIFE_FIND_LIMITS = Object.freeze({ wetland: 16, grove: 20 });
export const GROUND_FIND_LIMITS=Object.freeze({shore:18,garage:10,treasure:12,groveFind:4});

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

export function createBeachCollectibles(routes, random = Math.random, clock = Date.now) {
  const slots = beachFindSlots(routes).map(points => points.map(candidate => laneFor(candidate)));
  return createRotatingFinds(slots, "beach", MAX_BEACH_FINDS, random,clock);
}

export function createWorldCollectibles(routes, habitats, random = Math.random, clock = Date.now) {
  const beach = createBeachCollectibles(routes,random,clock);
  const wildlife = Object.entries(WILDLIFE_FIND_LIMITS).map(([habitat,limit]) =>
    createRotatingFinds(habitats[habitat]??[],habitat,limit,random,clock));
  const shorelineSlots=beachFindSlots(routes).map(points=>
    points.map(({point:p})=>[{x:p.x,z:p.z,d:0}]));
  const ground=Object.entries(GROUND_FIND_LIMITS).map(([habitat,limit])=>
    createRotatingFinds(habitat==="shore"?shorelineSlots:habitats[habitat]??[],habitat,limit,random,clock));
  const lawns=createRotatingFinds(habitats.lawn??[],"lawn",FLAMINGO_FIND_LIMIT,random,clock);
  const registries = [beach,...wildlife,...ground,lawns];
  return {
    advance(now,players=[]) {
      if(!registries.some(registry=>registry.due(now)))return false;
      const observers=[...players];
      let changed=false;
      for(const registry of registries) if(registry.advance(now,observers)) changed=true;
      return changed;
    },
    snapshot:()=>registries.flatMap(registry=>registry.snapshot()),
    reserve(id,player,now) {
      for(const registry of registries){
        const drop=registry.reserve(id,player,now);
        if(drop)return drop;
      }
      return null;
    },
    finish(drop,granted) {
      for(const registry of registries) if(registry.owns(drop)) {registry.finish(drop,granted);break;}
    },
  };
}

// One bounded rotation/pickup implementation for every small world find.
function createRotatingFinds(slots, habitat, limit, random, clock = Date.now) {
  let windowId = rotationId(clock());
  let itemIds = findPool(habitat, windowId);
  let nextWave = 0, nextCheck = 0, wave = 0, desired = [], colorOffset = 0;
  const stock = new Map();
  const filled = new Set();

  const due=now=>slots.length>0 && itemIds.length>0 && (now>=nextCheck || now>=nextWave);
  function advance(now, players = []) {
    if (!due(now)) return false;
    nextCheck = now + BEACH_REFILL_RETRY_MS;
    if (now >= nextWave) {
      const current = rotationId(clock());
      if (current !== windowId) {
        windowId = current;
        itemIds = findPool(habitat, windowId);
      }
      wave++;
      nextWave = now + BEACH_ROTATION_MS;
      filled.clear();
      const count = Math.min(slots.length, limit);
      const offset = ((wave - 1) * count) % slots.length;
      desired = Array.from({ length: count }, (_, i) => (i + offset) % slots.length);
      colorOffset = Math.floor(random() * itemIds.length);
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
      if (stock.size >= limit) break;
      if (occupied.has(slot) || filled.has(slot)) continue;
      const safe = slots[slot].filter(path => !protectedByPlayer(path[0]));
      if (!safe.length) continue; // Player lingering? Retry, don't force it.
      const path = safe[Math.min(safe.length - 1, Math.floor(random() * safe.length))];
      const point = path[0];
      const drop = { id: (habitat==="beach"?"beach:":"wildfind:") + crypto.randomUUID(), slot, wave,
        itemId: itemIds[(slot + colorOffset + wave) % itemIds.length],
        x: point.x, z: point.z, heading: random() * Math.PI * 2,
        rewardFlag:path.rewardFlag, path, speed: .68 + random() * .28, idle: .8 + random() * 1.4, phase: random() * 8 };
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
    advance, snapshot, due,
    reserve(id, player, now) {
      const drop = stock.get(id);
      if (!drop || drop.pending || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return null;
      const position = worldFindMotion(drop, now);
      if (Math.hypot(player.x - position.x, player.z - position.z) > COLLECTING_PICKUP_RADIUS + 0.35) return null;
      drop.pending = true;
      return drop;
    },
    owns:drop=>stock.get(drop.id)===drop,
    finish(drop, granted) {
      if (granted) stock.delete(drop.id);
      else drop.pending = false;
    },
  };
}