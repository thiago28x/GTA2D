import { FRUIT_PICKUP_RADIUS } from "./fruit-drops.js";
import { trunkRadius } from "./fruit-trees.js";
import { BEEHIVE_PROP } from "./beehive-prop.js";
import { clearanceTest } from "./beach-routes.js";
import { COLLECTING_PICKUP_RADIUS } from "./collecting-bag.js";
import { COLLECTING_ITEMS } from "./collecting-items.js";
import { createCollectibleRoadGuard } from "./collectible-road-guard.js";
import { resolveFruitAssignments } from "./fruit-tree-config.js";
import { landHeight, onCustomLand } from "./island-math.js";

export const HIVE_FALL_MS = 900;
export const HIVE_FALL_EVENT = "tree_hive_fall";
export const HIVE_OFFSET = .59;
export const HONEY_REFILL_MS = 60_000;
export const MAX_NATURAL_HIVES = 6;
const MIN_TREE_GAP = 30;
const REFILL_RETRY_MS = 3000;
const hiveHosts = new Set(["leafy", "poinciana", "bay-cypress", "rust-oak", "rust-tamarack"]);

function hashId(id) {
  let hash = 2166136261;
  for (const ch of id) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function honeyFindSources(map, colliders = []) {
  if (!COLLECTING_ITEMS.honeycomb.spawn?.enabled || !map?.terrain?.polygon?.length) return [];
  const objects = (map.objects ?? []).filter(o => o.source === "added" && !o.deleted && typeof o.id === "string" &&
    Array.isArray(o.pos) && o.pos.length >= 3 && o.pos.slice(0,3).every(Number.isFinite));
  const fruitAssignments=resolveFruitAssignments(map.objects);
  const trees = objects.filter(o => hiveHosts.has(o.assetType) && !fruitAssignments.has(o.id))
    .sort((a,b) => hashId(a.id) - hashId(b.id) || a.id.localeCompare(b.id));
  const boxes = objects.filter(o => o.assetType === BEEHIVE_PROP.type);
  if (!trees.length && !boxes.length) return [];
  const sources = [];
  const clear = clearanceTest(map, colliders);
  const paved = createCollectibleRoadGuard(map);
  function isSafe(x,z) {
    return onCustomLand(x,z,1.25,map.terrain) && !paved(x,z);
  }
  for (const tree of trees) {
    if (sources.length >= MAX_NATURAL_HIVES) break;
    const [tx,dy,tz] = tree.pos, scale = tree.scale ?? 1;
    if (scale < .65 || scale > 1.8 || !isSafe(tx,tz) ||
        sources.some(p => Math.hypot(tx-p.x,tz-p.z) < MIN_TREE_GAP)) continue;
    const offset = hashId(tree.id) % 8;
    for (let i=0; i<8; i++) {
      const heading = ((offset+i)%8) * Math.PI / 4;
      const dx = Math.sin(heading), dz = Math.cos(heading);
      // Anchor the hive stem under the actual leafy canopy. Pick the open
      // side of the trunk, where the player can stand to harvest it.
      const x = tx + dx * HIVE_OFFSET * scale, z = tz + dz * HIVE_OFFSET * scale;
      const approach = HIVE_OFFSET * scale + 1.3;
      if (!isSafe(x,z) || !clear(tx+dx*approach,tz+dz*approach)) continue;
      // The hive stem reaches about .8 m above its base.
      const height = tree.assetType === "bay-cypress" ? 2.1 : tree.assetType === "rust-tamarack" ? 1.19 : 1.02;
      const y = landHeight(tx,tz,map) + dy + height * scale;
      sources.push({ x,y,z,heading,scale,treeId:tree.id,radius:trunkRadius(scale,tree.assetType==="bay-cypress"),sourceKind:"treeHive" });
      break;
    }
  }
  for (const box of boxes) {
    const [bx,dy,bz] = box.pos, scale = box.scale ?? 1, heading = box.rotY ?? 0;
    if (!(scale > 0) || !Number.isFinite(scale) || !Number.isFinite(heading) || !isSafe(bx,bz)) continue;
    const front = (BEEHIVE_PROP.d/2 + .1) * scale;
    const x = bx + Math.sin(heading)*front, z = bz + Math.cos(heading)*front;
    if (!isSafe(x,z) || colliders.some(c => c.ownerId !== box.id &&
      Math.abs(x-c.x) < c.halfW+.35 && Math.abs(z-c.z) < c.halfD+.35)) continue;
    // Authored hives may be inside fenced private yards. The owner's
    // auto-fence is not an exclusion (unlike random ground loot).
    const y = landHeight(bx,bz,map) + dy + .82 * scale;
    sources.push({ x,y,z,heading,scale,sourceKind:"apiary" });
  }
  return sources;
}

// Keep the source reserved while depleted. Each harvest cycle gets
// a fresh ledger ID, but simultaneous claims share exactly one reservation.
export function createHoneyFinds(sources, protectionRadius) {
  const stock = new Map(), depleted = new Set();
  const targets = new Map();
  let nextCheck = Infinity;
  const add = source => {
    const drop = { ...source, id: "wildfind:" + crypto.randomUUID(), itemId: "honeycomb" };
    stock.set(drop.id,drop);
    if (source.treeId) {
      const {treeId,heading,scale,x,z,radius} = source;
      targets.set(treeId, {id:treeId,type:"fruitTree",hive:true,drop,
        x:x-Math.sin(heading)*HIVE_OFFSET*scale, z:z-Math.cos(heading)*HIVE_OFFSET*scale, radius});
    }
    return drop;
  };
  for (const source of sources) add(source);
  const due = now => now >= nextCheck;
  return {
    due, targets,
    knock(treeId, now) {
      const target = targets.get(treeId);
      if (!target || target.inactive || target.drop.pending) return null;
      target.inactive = true;
      target.drop.fallen = true;
      target.drop.readyAt = now + HIVE_FALL_MS;
      return {event:HIVE_FALL_EVENT, pickupId:target.drop.id};
    },
    advance(now, players) {
      if (!due(now)) return false;
      let changed = false;
      nextCheck = Infinity;
      for (const drop of depleted) {
        if (now < drop.refillAt) {
          nextCheck = Math.min(nextCheck,drop.refillAt);
          continue;
        }
        if (players.some(p => !p.interior && Math.hypot(p.x-drop.x,p.z-drop.z) <= protectionRadius)) {
          nextCheck = Math.min(nextCheck,now+REFILL_RETRY_MS);
          continue;
        }
        const {x,y,z,heading,scale,sourceKind,treeId,radius} = drop;
        stock.delete(drop.id);
        depleted.delete(drop);
        add({x,y,z,heading,scale,sourceKind,treeId,radius});
        changed = true;
      }
      return changed;
    },
    snapshot: () => [...stock.values()].map(({id,itemId,x,y,z,heading,scale,sourceKind,treeId,fallen,refillAt}) =>
      ({id,itemId,x,y,z,heading,scale,sourceKind,treeId,fallen,available:refillAt===undefined})),
    reserve(id,player,now) {
      const drop = stock.get(id);
      if (!drop || drop.pending || now < drop.readyAt || depleted.has(drop) || !Number.isFinite(player.x) || !Number.isFinite(player.z) ||
          Math.hypot(player.x-drop.x,player.z-drop.z)>(drop.fallen ? FRUIT_PICKUP_RADIUS : COLLECTING_PICKUP_RADIUS)+.35) return null;
      drop.pending = true;
      drop.claimedAt = now;
      return drop;
    },
    owns: drop => stock.get(drop.id) === drop,
    finish(drop,granted) {
      drop.pending = false;
      if (!granted) return;
      if (drop.treeId) targets.get(drop.treeId).inactive = true;
      drop.refillAt = drop.claimedAt + HONEY_REFILL_MS;
      depleted.add(drop);
      nextCheck = Math.min(nextCheck,drop.refillAt);
    },
  };
}
