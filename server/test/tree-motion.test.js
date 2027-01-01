import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { WEAPONS_BY_ID } from "../../shared/weapons.js";
import { TREE_CROP_SIZE } from "../../shared/fruit-tree-config.js";
mock.module("three",()=>THREE);
const { createFruitTreeEffects } = await import("../../game3d/fruit-tree-effects.js");
const { createWorldFruitTrees } = await import("../../game3d/world-fruit-trees.js");
const { batchSeededFoliage, batchFoliageInstances } = await import("../../game3d/foliage-instances.js");
const { createLeafyTree } = await import("../../game3d/foliage.js");
const { batchStaticCity } = await import("../../game3d/static-batches.js");

for (const palm of [false,true]) test((palm?"instanced palm":"merged leafy tree")+" shakes on contact without leaves and returns to its batch",()=>{
  const scene=new THREE.Scene(), group=new THREE.Group();
  const shape=new THREE.BoxGeometry(.2,3,.2), material=new THREE.MeshLambertMaterial();
  const cullables=[0,5,10].map(x=>{
    const obj=palm ? new THREE.Mesh(shape,material) : createLeafyTree();
    if (palm) obj.userData.fruitAnchor={center:[0,3,0],radius:.3};
    obj.position.set(x,0,2);
    obj.userData.stableId="trunk-"+x;
    group.add(obj);
    return {obj,tier:"tree"};
  });
  const world={group,cullables};
  const dispose=batchStaticCity({group:new THREE.Group(),cullables:[]},world);
  const fx=createWorldFruitTrees(scene,world,{objects:[]},()=>0);
  const batch=(palm?batchFoliageInstances:batchSeededFoliage)(group,cullables.map(entry=>({entry,obj:entry.obj})));
  const root=cullables[0].obj;
  function triangles(){
    let n=0;
    group.traverseVisible(m=>{
      if (!m.isMesh || !m.layers.mask) return;
      const g=m.geometry;
      n+=Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)*(m.isInstancedMesh?m.count:1)/3;
    });
    return n;
  }
  const before=triangles();
  expect(batch.batches.length).toBeGreaterThan(0);
  const swing=heading=>fx.hitScenery({x:0,z:0},heading,WEAPONS_BY_ID.fists,[],[]);
  swing(Math.PI);
  fx.update(.04);
  expect(root.rotation.z).toBe(0);
  swing(0);
  fx.update(.04);
  batch.flush();
  expect(root.rotation.z).not.toBe(0);
  expect(cullables[1].obj.rotation.z).toBe(0);
  expect(triangles()).toBe(before);
  scene.traverseVisible(m=>expect(m.isMesh).toBeFalsy());
  for(let i=0;i<30;i++) fx.update(.05);
  batch.flush();
  expect(root.rotation.z).toBe(0);
  expect(triangles()).toBe(before);
  expect(root.matrixWorldAutoUpdate).toBe(false);
  fx.dispose();batch.dispose();dispose();
});

test("a last fruit releases the same leaf clip each time and empty hits only shake",()=>{
  const scene=new THREE.Scene(),root=new THREE.Group(),fruit="mango";
  const fx=createFruitTreeEffects(scene,[{id:"a",root,fruit}],{now:()=>0,random:()=>.5});
  function hit(count) {
    fx.trigger({treeId:"a",fruit,count,remaining:0,refillMs:null});
    fx.update(.05);
    const poses=[];
    scene.traverseVisible(m=>{
      // Empty fruit and stem slots have zero scale. Compare only visible
      // instance poses after the last fruit leaves the crown.
      if (!m.isInstancedMesh) return;
      const pose=new THREE.Matrix4();
      for(let i=0;i<m.count;i++) {
        m.getMatrixAt(i,pose);
        if (pose.determinant()!==0) poses.push(...pose.elements);
      }
    });
    return poses;
  }
  const first=hit(TREE_CROP_SIZE);
  expect(first.length).toBeGreaterThan(0);
  for(let i=0;i<35;i++) fx.update(.05);
  expect(hit(0)).toEqual([]);
  expect(root.rotation.z).not.toBe(0);
  fx.sync();
  expect(hit(TREE_CROP_SIZE)).toEqual(first);
  fx.dispose();
});

test("hibiscus blooms detach on impact, land as pickups and regrow after harvest",async()=>{
  const { createBayPlant } = await import("../../game3d/bay-foliage.js");
  const { createFruitTrees } = await import("../../shared/fruit-trees.js");
  const assetType="bay-hibiscus", id="shrub", root=createBayPlant(assetType);
  const state=createFruitTrees({objects:[{assetType,id,source:"added",category:"foliage",pos:[0,0,0]}]});
  const scene=new THREE.Scene(), fruit="hibiscusFlower";
  let now=0;
  const impacts=[];
  const fx=createFruitTreeEffects(scene,[{id,fruit,root}],{
    now:()=>now, random:()=>.5, onImpact:(_point,_player,light)=>impacts.push(light),
  });
  const player={x:0,z:0};
  const hit=state.hit(id,"fists",now);
  fx.trigger(hit);
  const falling=[];
  scene.traverse(m=>{if(m.isMesh && !m.isInstancedMesh && m.material.vertexColors) falling.push(m);});
  expect(falling).toHaveLength(hit.count);
  const start=falling[0].position.y;
  expect(fx.nearestPickup(player)).toBeNull();
  now=hit.drops[0].readyInMs;
  fx.update(.05);
  expect(impacts).toEqual(Array(hit.count).fill(true));
  expect(falling[0].position.y).toBeLessThan(start);
  expect(fx.nearestPickup(player)).toMatchObject({itemId:fruit,pickupCount:hit.count});
  for(const drop of hit.drops) fx.removePickup(drop.id);
  expect(fx.nearestPickup(player)).toBeNull();
  for(let i=0;i<TREE_CROP_SIZE && fx.hasFruit(id);i++){
    now+=1000;
    fx.trigger(state.hit(id,"bat",now));
  }
  expect(fx.hasFruit(id)).toBe(false);
  now=hit.refillMs+1;
  fx.update(.05);
  expect(fx.hasFruit(id)).toBe(true);
  fx.dispose();
});
