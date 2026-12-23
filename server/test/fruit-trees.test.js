import { test, expect } from "bun:test";
import { createDefaultIslandMap, normalizeIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";
import { createFruitTrees, fruitForTree } from "../../shared/fruit-trees.js";
import { Combat } from "../../shared/combat.js";
import { readFileSync } from "node:fs";

const tree={id:"tree-fixture",source:"added",category:"foliage",assetType:"leafy",name:"Test tree",pos:[0,0,2],rotY:0,scale:1,fruit:"mango"};
const makeMap=(entry=tree)=>({...createDefaultIslandMap("vice-key-1"),objects:[entry]});

test("fruit overrides survive normalization and reject inappropriate assets or IDs",()=>{
  expect(normalizeIslandMap(makeMap()).objects[0].fruit).toBe("mango");
  expect(fruitForTree({...tree,fruit:"none"})).toBeNull();
  for(const entry of [{...tree,fruit:"not-an-item"},{...tree,assetType:"bush"},{...tree,assetType:"palm"}]){
    expect(validateIslandMap(makeMap(entry),"vice-key-1").errors.some(e=>e.includes("Invalid fruit selection"))).toBe(true);
  }
  const map=JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url),"utf8"));
  const auto=createFruitTrees(map).entries.size;
  expect(auto).toBeGreaterThan(5);
  expect(auto).toBeLessThan(100);
  console.log("Existing Vice Key fruit trees:",auto);
});

test("server melee contact emits bounded shared crop events but no rewards",()=>{
  const a=[],b=[],p={id:"a",x:0,z:0,sendFn:t=>a.push(JSON.parse(t))},other={id:"b",x:6,z:4,sendFn:t=>b.push(JSON.parse(t))};
  const room={map:makeMap(),players:new Map([["a",p],["b",other]]),
    police:{units:[],people:{npcs:[]},report(){}},vehicles:{vehicles:new Map()},colliders:[]};
  const combat=new Combat(room);
  expect(combat.attack(p,{weaponId:"fists",heading:Math.PI})).toBe(true);
  expect(a).toHaveLength(0);
  combat.time=500;
  expect(combat.attack(p,{weaponId:"fists",heading:0})).toBe(true);
  expect(a[0]).toMatchObject({event:"fruit_tree_hit",count:2,remaining:4,fruit:"mango"});
  expect(b[0]).toEqual(a[0]);
  combat.time=1200;
  combat.attack(p,{weaponId:"bat",heading:0});
  expect(a[1].remaining).toBe(1);
  combat.time=1900;combat.attack(p,{weaponId:"bat",heading:0});
  expect(a[2].count).toBe(1);
  combat.time=2600;combat.attack(p,{weaponId:"fists",heading:0});
  expect(a[3].count).toBe(0);
  combat.time=3300;combat.attack(p,{weaponId:"knife",heading:0});
  expect(a).toHaveLength(4);
  expect(combat.fruitTrees.snapshot(3300)[0].remaining).toBe(0);
  combat.time=46000;combat.attack(p,{weaponId:"fists",heading:0});
  expect(a[4].remaining).toBe(4);
  p.z=-20;combat.time=47000;combat.attack(p,{weaponId:"bat",heading:0});
  expect(a).toHaveLength(5);
});
