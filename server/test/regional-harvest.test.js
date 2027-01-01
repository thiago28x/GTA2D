import { expect, test } from "bun:test";
import { createFruitTrees } from "../../shared/fruit-trees.js";
import { fruitChoices, TREE_REFILL_MS } from "../../shared/fruit-tree-config.js";
import { honeyFindSources } from "../../shared/honey-finds.js";
import { collectingGrantAllowed } from "../../shared/collecting-bag.js";
import { collectionProgressState, planCollectionDelivery } from "../../shared/collection-delivery.js";

const tree = assetType => ({ id:assetType, source:"added", category:"foliage", assetType, pos:[0,0,0], scale:1 });
const grove = objects => ({objects, terrain:{polygon:[[-40,-40],[40,-40],[40,40],[-40,40]]}, roads:{paths:[]}});

test("regional crops follow species across regions and honor explicit exclusions", () => {
  for (const [type,fruit] of Object.entries({
    "mangrove-tree":"keyLime", "bay-black-mangrove":"guava", "bay-buttonwood":"papaya",
    "bay-hibiscus":"hibiscusFlower", "bay-sea-grape":"guava", "bay-gumbo-limbo":"mango", "rust-shore-pine":"pineNuts",
    "rust-black-spruce":"pineNuts", "rust-blue-spruce":"wildBerries", "rust-balsam-fir":"wildBerries",
  })) {
    const entry = tree(type);
    expect(fruitChoices(entry)).toEqual([fruit]);
    const map = grove([entry, {...entry,id:"off",fruit:"none"}, {...entry,id:"gone",deleted:true}]);
    for (const regionId of ["vice-key-1","rust-harbor-3"]) {
      const crops = createFruitTrees({...map,regionId});
      expect([...crops.entries.keys()]).toEqual([type]);
      const hit = crops.hit(type,"fists",0);
      expect(hit.drops.map(d=>d.itemId)).toEqual([fruit,fruit]);
      expect(collectingGrantAllowed([],fruit,1,"pickup_fruit")).toBe(true);
      expect(crops.hit(type,"bat",TREE_REFILL_MS).remaining).toBe(3);
    }
  }
});

test("wild hives attach to eligible regional trees without duplicating fruit", () => {
  for (const type of ["bay-cypress","rust-oak","rust-tamarack"]) {
    const map=grove([tree(type)]);
    expect(honeyFindSources(map).map(s=>s.sourceKind)).toEqual(["treeHive"]);
    expect(createFruitTrees(map).entries.size).toBe(0);
  }
});

test("forest finds support sales, gifts and two-unit recipes", () => {
  const state=collectionProgressState({},0);
  for (const [itemId,sink,output] of [["pineNuts","cook","snack"],["wildBerries","juice","juice"]]) {
    const plan=(sinkId,action,qty)=>planCollectionDelivery({
      playerId:"forager",nonce:"forest-find",itemId,sinkId,action,qty,
    },state,0,2);
    expect(plan("grocer","sale",1).money).toBe(3);
    expect(plan("researcher","donation",1)).toMatchObject({money:0,itemQuantity:1});
    expect(plan(sink,"recipe",1).ok).toBe(false);
    const result=plan(sink,"recipe",2);
    expect(result).toMatchObject({itemQuantity:0,receipt:{output}});
    expect(result.receipt.heal).toBeGreaterThan(0);
  }
});
