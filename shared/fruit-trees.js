import { resolveFruitAssignments, TREE_CROP_SIZE, TREE_HIT_INTERVAL_MS, TREE_REFILL_MS } from "./fruit-tree-config.js";

import { isOccludedByBlocker, meleeContact } from "./weapons.js";
import { createFruitDrops } from "./fruit-drops.js";
import { createCollectibleRoadGuard } from "./collectible-road-guard.js";
import { onCustomLand, isOnLandOrBridge } from "./island-math.js";

export const FRUIT_TREE_EVENT = "fruit_tree_hit";

const CELL_SIZE = 8;
const TARGET_RADIUS = 7;
const FRUIT_PER_HIT = Object.freeze({ fists: 2, bat: 3 });

export function canShakeTree(weaponId) {
  return Object.hasOwn(FRUIT_PER_HIT, weaponId);
}

export function trunkRadius(scale = 1, roots = false) {
  return Math.max(.35, (roots ? .95 : .55) * scale);
}

export function closeTreeHeading(player, tree, blockers) {
  const dx = tree.x-player.x, dz = tree.z-player.z;
  const distance = Math.hypot(dx,dz);
  if (distance > 1.5 || isOccludedByBlocker(player,tree,distance,blockers)) return null;
  return Math.atan2(dx,dz);
}

// Keep the original strike when the player aimed at a combat target.
// Assisted swings must never redirect damage onto a bystander.
export function aimedMeleeContact(player, heading, weapon, targets) {
  const origin = {x:player.x+.35*Math.sin(heading), z:player.z+.35*Math.cos(heading)};
  return targets.some(t => !t.blocker && t.type !== "collider" && t.type !== "fruitTree" &&
    !t.dead && !t.inactive && meleeContact(origin,heading,weapon,t,targets));
}

// Used by the authoritative room, local solo, and the isolated preview.
// Null refill is only for the preview, which refills when manually reset.
export function createFruitTreeCrop({ refillMs = TREE_REFILL_MS, hitIntervalMs = TREE_HIT_INTERVAL_MS } = {}) {
  let remaining = TREE_CROP_SIZE;
  let lastHit = -Infinity;
  let refillAt = Infinity;

  return {
    hit(weaponId, now) {
      if (!canShakeTree(weaponId) || (now < refillAt && now - lastHit < hitIntervalMs)) return null;
      if (now >= refillAt) remaining = TREE_CROP_SIZE;
      if (remaining === TREE_CROP_SIZE) refillAt = refillMs === null ? Infinity : now + refillMs;
      const count = Math.min(remaining, FRUIT_PER_HIT[weaponId]);
      remaining -= count;
      lastHit = now;
      return { count, remaining, refillMs: refillMs === null ? null : refillAt - now };
    },
    snapshot(now) {
      if (remaining === TREE_CROP_SIZE || now >= refillAt) return null;
      return { remaining, refillMs: refillMs === null ? null : refillAt - now };
    },
  };
}

export function createFruitTrees(map) {
  const cells = new Map();
  const entries = new Map();
  const crops = new Map();
  const road=createCollectibleRoadGuard(map);
  const drops=createFruitDrops({canLand:(x,z)=>!map?.terrain || (!road(x,z) &&
    (map.terrain.polygon?.length ? onCustomLand(x,z,.4,map.terrain) : isOnLandOrBridge(x,z,.4,map)))});
  const key = (x, z) => Math.floor(x / CELL_SIZE) + ":" + Math.floor(z / CELL_SIZE);

  const assignments=resolveFruitAssignments(map?.objects);
  for (const entry of map?.objects ?? []) {
    const fruit = assignments.get(entry.id);
    if (!fruit) continue;
    const [x, , z] = entry.pos;
    const tree = { id: entry.id, type: "fruitTree", fruit, x, z, radius: trunkRadius(entry.scale, entry.assetType === "mangrove-tree" || entry.assetType === "bay-black-mangrove") };
    tree.ref = tree; // Normal melee target contract.
    entries.set(tree.id, tree);
    const cell = key(x, z);
    if (!cells.has(cell)) cells.set(cell, []);
    cells.get(cell).push(tree);
  }

  return {
    entries,
    drops,
    snapshot(now) {
      const active = [];
      for (const [treeId, crop] of crops) {
        const state = crop.snapshot(now);
        if (state) active.push({ treeId, ...state });
      }
      return active;
    },
    near(x, z) {
      const found = [];
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          for (const tree of cells.get(key(x + dx * CELL_SIZE, z + dz * CELL_SIZE)) ?? []) {
            if (Math.hypot(tree.x - x, tree.z - z) < TARGET_RADIUS) found.push(tree);
          }
        }
      }
      return found;
    },
    hit(id, weaponId, now) {
      const tree = entries.get(id);
      if (!tree || !canShakeTree(weaponId)) return null;
      if (!crops.has(id)) crops.set(id, createFruitTreeCrop());
      const crop = crops.get(id).hit(weaponId, now);
      if (!crop) return null;
      return {
        event: FRUIT_TREE_EVENT,
        treeId: id,
        fruit: tree.fruit,
        ...crop,
        drops: drops.release(tree, crop.count, now, crop.remaining),
        x: tree.x,
        z: tree.z,
      };
    },
  };
}