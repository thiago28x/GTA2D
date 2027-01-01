import { honeyFindSources } from "../shared/honey-finds.js";
import { createFruitTrees } from "../shared/fruit-trees.js";
import { createFruitTreeEffects } from "./fruit-tree-effects.js";

// Bind stable map IDs to rendered foliage once. Only these exact roots are
// kept out of static foliage batches, so the visual can shake their matrices.
export function createWorldFruitTrees(scene, world, map, ground) {
  const state = createFruitTrees(map);
  const hosts = new Map(honeyFindSources(map, world.colliders)
    .filter(source => source.treeId).map(source => [source.treeId, source]));
  const roots = new Set();
  const trees = [];
  for (const { obj } of world.cullables) {
    const id = obj.userData.stableId;
    const target = state.entries.get(id);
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
  function shakeHive(item) {
    for (const host of hosts.values()) {
      if (host.root && Math.hypot(host.x-item.x, host.z-item.z) < .01) {
        effects.shakeHost(host.root, item);
        break;
      }
    }
  }
  return { ...effects, state, shakeHive, isHarvestRoot: obj => roots.has(obj) };
}