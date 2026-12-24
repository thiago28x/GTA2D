import { createFruitTrees } from "../shared/fruit-trees.js";
import { createFruitTreeEffects } from "./fruit-tree-effects.js";

// Bind stable map IDs to rendered foliage once. Only these exact roots are
// kept out of static foliage batches, so the visual can shake their matrices.
export function createWorldFruitTrees(scene, world, map, ground) {
  const state = createFruitTrees(map);
  const roots = new Set();
  const trees = [];
  for (const { obj } of world.cullables) {
    const id = obj.userData.stableId;
    const target = state.entries.get(id);
    if (!target || roots.has(obj)) continue;
    roots.add(obj);
    trees.push({ id, fruit: target.fruit, root: obj });
  }
  const effects = createFruitTreeEffects(scene, trees, { ground });
  return { ...effects, state, isFruitRoot: obj => roots.has(obj) };
}