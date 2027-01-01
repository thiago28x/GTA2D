import { COLLECTING_ITEMS } from "./collecting-items.js";
import { COLLECTING_PICKUP_RADIUS } from "./collecting-bag.js";
import { worldFindMotion } from "./world-find-motion.js";
import { FLAMINGO_FIND_LIMIT } from "./flamingo-yards.js";
import { createHoneyFinds } from "./honey-finds.js";

export const BEACH_ROTATION_MS = 60_000;
export const BEACH_REFILL_RETRY_MS = 3_000;
export const MAX_BEACH_FINDS = 48;
export const BEACH_DRAW_RADIUS = 12;
export const RARE_COLLECTION_ROTATION_MS = 6 * 60 * 60 * 1000;
// Includes the entire scuttle lane and ample room for an approaching player
// between server ticks and delivery, including in a moving vehicle.
export const BEACH_PROTECTION_RADIUS = 30;

function idsFor(habitat, filter=()=>true) {
  const items=Object.entries(COLLECTING_ITEMS).filter(([,item])=>item.worldSpawn===habitat && item.spawn?.enabled && !item.previewOnly && !item.retired && !item.spawn.window && filter(item));
  const ids=[];
  // Interleave weights, keeping the smaller common/rare assortment varied
  // even when a room has a sparse habitat. Seasonal policies remain lab-only.
  for(let n=0;n<Math.max(0,...items.map(([,item])=>item.spawn.weight));n++)
    for(const [id,item] of items)if(n<item.spawn.weight)ids.push(id);
  return ids;
}
export const WILDLIFE_FIND_LIMITS = Object.freeze({ wetland: 16, grove: 20 });
export const GROUND_FIND_LIMITS=Object.freeze({shore:30,garage:10,treasure:6});

// Rare shells and valuables turn over in UTC windows; common stock refreshes
// at the existing safe short interval. The catalog order is stable.
export function rareCollectionPool(habitat, utcMs=Date.now()) {
  const ids=idsFor(habitat,item=>item.rarity==="rare");
  if(ids.length<=3)return ids;
  const unique=[...new Set(ids)];
  const window=Math.floor(utcMs/RARE_COLLECTION_ROTATION_MS);
  const start=((window*3)%unique.length+unique.length)%unique.length;
  return Array.from({length:Math.min(3,unique.length)},(_,i)=>unique[(start+i)%unique.length]);
}

// Choose a few points on every usable beach before filling longer shores.
export function beachFindSlots(routes,spacing=16) {
  const groups = routes.map(route => {
    const length = route.at(-1)?.distance ?? 0;
    const count = Math.max(1, Math.ceil(length / spacing));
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
  const slots = beachFindSlots(routes).map(points => points.map(candidate => laneFor(candidate)));
  return createRotatingFinds(slots, "beach", MAX_BEACH_FINDS, random);
}

export function createWorldCollectibles(routes, habitats, random = Math.random, nowUtc=Date.now) {
  const beach = createBeachCollectibles(routes,random);
  const wildlife = Object.entries(WILDLIFE_FIND_LIMITS).map(([habitat,limit]) =>
    createRotatingFinds(habitats[habitat]??[],habitat,limit,random,nowUtc));
  const shorelineSlots=beachFindSlots(routes,11).map(points=>
    points.map(({point:p})=>[{x:p.x,z:p.z,d:0}]));
  const ground=Object.entries(GROUND_FIND_LIMITS).map(([habitat,limit])=>
    createRotatingFinds(habitat==="shore"?shorelineSlots:habitats[habitat]??[],habitat,limit,random,nowUtc));
  const lawns=createRotatingFinds(habitats.lawn??[],"lawn",FLAMINGO_FIND_LIMIT,random);
  const honey = createHoneyFinds(habitats.honey ?? [], BEACH_PROTECTION_RADIUS);
  const registries = [beach,...wildlife,...ground,lawns,honey];
  return {
    honey,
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
function createRotatingFinds(slots, habitat, limit, random, nowUtc=Date.now) {
  const itemIds=idsFor(habitat);
  const rareHabitat=habitat==="shore"||habitat==="treasure";
  const commonIds=rareHabitat?idsFor(habitat,item=>item.rarity!=="rare"):itemIds;
  let nextWave = 0, nextCheck = 0, wave = 0, desired = [], colorOffset = 0;
  let chosen=new Map();
  const stock = new Map();
  const filled = new Set();

  const due=now=>slots.length>0 && itemIds.length>0 && (now>=nextCheck || now>=nextWave);
  function advance(now, players = []) {
    if (!due(now)) return false;
    nextCheck = now + BEACH_REFILL_RETRY_MS;
    if (now >= nextWave) {
      wave++;
      nextWave = now + BEACH_ROTATION_MS;
      filled.clear();
      const count = Math.min(slots.length, limit);
      const offset = ((wave - 1) * count) % slots.length;
      desired = Array.from({ length: count }, (_, i) => (i + offset) % slots.length);
      colorOffset = Math.floor(random() * Math.max(1,commonIds.length));
      // Spread common varieties along the coast. Rare finds have their own
      // low, fixed quota (not an equal-weight rare item in every slot).
      const rare=rareHabitat?rareCollectionPool(habitat,nowUtc()):[];
      const rareCount=rare.length?Math.min(count,commonIds.length?Math.max(1,Math.floor(count/12)):2):0;
      if(!commonIds.length)desired=desired.slice(0,rareCount);
      const rareSlots=new Set(Array.from({length:rareCount},(_,i)=>desired[(Math.floor(i*desired.length/rareCount)+wave+colorOffset)%desired.length]));
      let rareIndex=0;
      chosen=new Map(desired.map((slot,i)=>[slot, rareSlots.has(slot)?rare[(wave+rareIndex++)%rare.length]:commonIds[(i+colorOffset+wave)%commonIds.length]]));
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
      const itemId = chosen.get(slot);
      if (!Object.hasOwn(COLLECTING_ITEMS,itemId)) continue;
      const drop = { id: (habitat==="beach"?"beach:":"wildfind:") + crypto.randomUUID(), slot, wave,
        itemId,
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
      const item = drop && COLLECTING_ITEMS[drop.itemId];
      if (!drop || !item || item.observationOnly || item.retired || item.previewOnly || drop.pending || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return null;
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