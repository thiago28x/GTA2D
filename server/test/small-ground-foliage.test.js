import {expect,mock,test} from "bun:test";
import {TREE_CROP_SIZE} from "../../shared/fruit-tree-config.js";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {batchSmallGroundFoliage}=await import("../../game3d/foliage-instances.js");
const {createGroundBush,createGrassTuftCluster,createMangroveTree}=await import("../../game3d/foliage.js");
const {createPottedShrub}=await import("../../buildings3d/props.js");
const {DrawDistanceManager}=await import("../../game3d/culling.js");
const drawTriangles=root=>{
  let count=0;
  root.traverseVisible(o=>{
    if(!o.isMesh||!o.layers.mask)return;
    const g=o.geometry,n=g.index?.count??g.attributes.position.count;
    count+=Math.max(0,Math.min(n-g.drawRange.start,g.drawRange.count))/3*(o.isInstancedMesh?o.count:1);
  });
  return count;
};
test("small static grass, potted shrubs and generated bushes batch without changing per-placement visibility or triangles; other props excluded",()=>{
  const parent=new THREE.Group(),entries=[];
  let seed=27;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function add(obj,x,tier,id,name){
    obj.position.x=x;
    obj.userData.stableId=id;
    if(name)obj.name=name;
    parent.add(obj);
    const entry={obj,x,z:0,tier,originalTriangles:drawTriangles(obj)};
    entries.push(entry);
    return entry;
  }
  for(const [i,x] of [34,37,44].entries())add(createGrassTuftCluster(rnd),x,"grass","tuft-"+i);
  for(const [i,x] of [52,57,65].entries()){
    add(createPottedShrub({potColor:i%2?"#aa5533":"#9f603e"}),x,"prop","pot-"+i,"shrubPot");
    add(createGroundBush(1+i*.05,i%2===0),x,"prop","foliage-shrub-"+i);
  }
  const unrelated=add(new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial()),55,"prop","cone","trafficCone");
  const moving=add(createPottedShrub(),56,"prop","moving","shrubPot");
  moving.obj.userData.movable=true;
  const special=add(createPottedShrub(),56,"prop","special","shrubPot");
  for (const part of special.obj.children) part.material.onBeforeCompile=()=>{};
  const transparent=add(createPottedShrub(),57,"prop","transparent","shrubPot");
  for (const part of transparent.obj.children) part.material.transparent=true;
  const before=drawTriangles(parent);
  const map={objects:[...entries.filter(e=>e.obj.name==="shrubPot").map(e=>({id:e.obj.userData.stableId,assetType:"shrubPot"}))]};
  const batches=batchSmallGroundFoliage(parent,entries,{map});
  expect(batches.batches.length).toBeGreaterThan(0);
  expect(drawTriangles(parent)).toBe(before);
  expect(unrelated.obj.layers.mask).toBe(1);
  expect(moving.obj.children.length).toBe(2);
  expect(moving.setFoliageVisibility).toBeUndefined();
  expect(special.obj.children.length).toBe(2);
  expect(transparent.obj.children.length).toBe(2);
  expect(special.setFoliageVisibility).toBeUndefined();
  expect(transparent.setFoliageVisibility).toBeUndefined();
  for(const entry of entries)expect(entry.obj.parent).toBe(parent);
  const manager=new DrawDistanceManager(2);manager.addMany(entries);
  function update(x,options){
    manager.update(x,0,options);batches.flush();
    const expected=entries.reduce((n,e)=>n+(e.obj.visible?e.originalTriangles:0),0);
    expect(drawTriangles(parent)).toBe(expected);
  }
  update(0);update(80);update(-100);update(0,{isOverview:true});
  expect(drawTriangles(parent)).toBe(before);
  const generated=batches.batches;
  batches.dispose();batches.dispose();
  expect(generated.every(m=>!m.parent)).toBe(true);
});

test("mangroves expose repeatable local fruit anchors inside the tree bounds",()=>{
  for(const seed of [12,13,14]){
    const tree=createMangroveTree(seed);
    const bounds=new THREE.Box3().setFromObject(tree);
    const anchors=tree.userData.fruitPoints;
    expect(anchors).toHaveLength(TREE_CROP_SIZE);
    expect(anchors).toEqual(createMangroveTree(seed).userData.fruitPoints);
    for(const point of anchors){
      expect(bounds.containsPoint(new THREE.Vector3(...point))).toBe(true);
    }
  }
});

test("mixed foliage cells preserve patterned crowns and neutral bark without splitting the batch",async()=>{
  const {batchSeededFoliage}=await import("../../game3d/foliage-instances.js");
  const parent=new THREE.Group();
  const sources=[12,13,14].map(seed=>{
    const obj=createMangroveTree(seed);
    obj.position.x=seed;
    parent.add(obj);
    return {obj,entry:{obj}};
  });
  const parts=sources[0].obj.children;
  const crown=parts.find(m=>m.material.map);
  const bark=parts.find(m=>!m.material.map);
  crown.receiveShadow=bark.receiveShadow;
  const texture=crown.material.map;
  const triangles=drawTriangles(parent);
  const controller=batchSeededFoliage(parent,sources);
  expect(drawTriangles(parent)).toBe(triangles);
  const batch=controller.batches.find(m=>m.material.map===texture && m.receiveShadow===bark.receiveShadow);
  expect(batch).toBeDefined();
  const uv=batch.geometry.attributes.uv.array;
  expect(uv.slice(0,bark.geometry.attributes.position.count*2).every(n=>n===0)).toBe(true);
  expect(uv.some(n=>n!==0)).toBe(true);
  expect(Array.from(texture.image.data.slice(0,4))).toEqual([255,255,255,255]);
  controller.dispose();
});
