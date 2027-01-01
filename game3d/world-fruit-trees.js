import { honeyFindSources } from "../shared/honey-finds.js";
import { meleeContact } from "../shared/weapons.js";
import { enterTreeMotion, exitTreeMotion } from "./foliage-instances.js";
import { createFruitTrees, canShakeTree, closeTreeHeading, aimedMeleeContact, trunkRadius } from "../shared/fruit-trees.js";
import { createFruitTreeEffects } from "./fruit-tree-effects.js";

// Bind stable map IDs to rendered foliage once. Only these exact roots are
// kept out of static foliage batches, so the visual can shake their matrices.
export function createWorldFruitTrees(scene, world, map, ground, medians = []) {
  const state = createFruitTrees(map);
  const hosts = new Map(honeyFindSources(map, world.colliders)
    .filter(source => source.treeId).map(source => [source.treeId, source]));
  const roots = new Set();
  const trees = [];
  // Local cosmetic contacts are separate from the authoritative crop and
  // damage targets. Index actual trunk positions, including cluster offsets.
  const cells = new Map();
  const key = (x,z) => Math.floor(x/8) + ":" + Math.floor(z/8);
  function indexTrunk(entry, root, cropId) {
    const { fruitPoints, fruitAnchor, treeTrunk } = root.userData;
    if (!fruitPoints && !fruitAnchor && !treeTrunk && !cropId) return;
    entry.shakeable = true;
    root.updateWorldMatrix(true,false);
    const m = root.matrixWorld.elements;
    const x = m[12], z = m[14];
    const cell = key(x,z);
    if (!cells.has(cell)) cells.set(cell,[]);
    cells.get(cell).push({root,entry,cropId,x,z,radius:trunkRadius(Math.hypot(m[0],m[1],m[2]),root.userData.exposedRoots)});
  }
  for (const entry of medians) indexTrunk(entry,entry.obj);
  for (const entry of world.cullables) {
    const { obj } = entry;
    const id = obj.userData.stableId;
    const target = state.entries.get(id);
    if (entry.tier === "tree" && obj.parent && !obj.userData.deletedByMap) {
      if (obj.userData.treeCluster) {
        for (const child of obj.children) indexTrunk(entry,child);
      } else indexTrunk(entry,obj,target?.id);
    }
    const host = hosts.get(id);
    if (host) {
      roots.add(obj);
      host.root = obj;
    }
    if (!target || roots.has(obj)) continue;
    roots.add(obj);
    trees.push({ id, fruit: target.fruit, root: obj });
  }
  const effects = createFruitTreeEffects(scene, trees, { ground });
  function* nearby(origin) {
    for (let dx=-8;dx<=8;dx+=8) for (let dz=-8;dz<=8;dz+=8) {
      const cell = cells.get(key(origin.x+dx,origin.z+dz));
      if (cell) for (const trunk of cell) if (trunk.entry.obj.visible) yield trunk;
    }
  }

  function chooseTree(player, heading, weapon, targets, locked = null) {
    let best = null, score = Infinity;
    for (const trunk of nearby(player)) {
      if (locked && trunk !== locked) continue;
      const loaded = effects.hasFruit(trunk.cropId);
      if (locked && !loaded) return null;
      const angle = closeTreeHeading(player,trunk,targets);
      if (angle === null) continue;
      const rank = Math.hypot(player.x-trunk.x,player.z-trunk.z) - (loaded ? .35 : 0);
      if (rank >= score) continue;
      score = rank;
      best = {trunk, heading:angle, repeat:loaded && canShakeTree(weapon.id)};
    }
    return best && !aimedMeleeContact(player,heading,weapon,targets) ? best : null;
  }

  function shakeTrunk({root,entry,cropId}) {
    effects.shakeTree({ root, cropId,
      enterMotion:()=>enterTreeMotion(entry), exitMotion:()=>exitTreeMotion(entry) });
  }

  function hitScenery(origin, heading, weapon, blockers, hits, selected = null) {
    if (selected) {
      shakeTrunk(selected);
      return;
    }
    // A swing can connect during the crop cooldown. Only a confirmed
    // release can start leaves or create a pickup.
    for (const hit of hits) {
      if (hit.targetType === "fruitTree") effects.shakeCrop(hit.targetId);
    }
    const slots = (weapon.maxMeleeHits || 1) - hits.length;
    if (slots <= 0) return;
    const contacts = [];
    for (const trunk of nearby(origin)) {
      if (trunk.cropId && canShakeTree(weapon.id)) continue;
      const info = meleeContact(origin,heading,weapon,trunk,blockers);
      if (info) contacts.push({ trunk, distance:info.surfaceDist });
    }
    contacts.sort((a,b)=>a.distance-b.distance);
    for (let i=0;i<Math.min(slots,contacts.length);i++) {
      shakeTrunk(contacts[i].trunk);
    }
  }
  function shakeHive(item) {
    for (const host of hosts.values()) {
      if (host.root && Math.hypot(host.x-item.x, host.z-item.z) < .01) {
        effects.shakeHost(host.root, item);
        break;
      }
    }
  }
  return { ...effects, state, chooseTree, hitScenery, shakeHive, isHarvestRoot: obj => roots.has(obj) };
}