import { expect, test, mock } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { COLLECTING_ITEMS, getCollectionSinkOffer } from "../../shared/collecting-items.js";
import { rareCollectionPool, RARE_COLLECTION_ROTATION_MS } from "../../shared/beach-collectibles.js";
mock.module("three",()=>THREE);
const {createBeachCollectiblesView}=await import("../../game3d/beach-collectibles-view.js");

test("rare coastal variants rotate across UTC windows; clothes, observation-only wildlife and retired loot stay out of pickups",()=>{
  const all=Object.entries(COLLECTING_ITEMS);
  const rareShore=all.filter(([,item])=>item.rarity==="rare"&&item.worldSpawn==="shore"&&item.spawn?.enabled).map(([id])=>id);
  const seen=new Set();
  for(let i=0;i<rareShore.length;i++){
    const pool=rareCollectionPool("shore",i*RARE_COLLECTION_ROTATION_MS);
    expect(pool.length).toBeLessThanOrEqual(3);
    expect(rareCollectionPool("shore",(i+1)*RARE_COLLECTION_ROTATION_MS-1)).toEqual(pool);
    pool.forEach(id=>seen.add(id));
  }
  expect(seen).toEqual(new Set(rareShore));
  expect(all.filter(([,item])=>item.worldSpawn==="shore"&&item.family==="beach").length).toBeGreaterThanOrEqual(12);
  expect(all.filter(([,item])=>item.family==="treasure"&&["shore","treasure"].includes(item.worldSpawn)).length).toBeGreaterThanOrEqual(8);
  for(const [id,item] of all){
    if(item.family==="clothing")expect(item.spawn).toBeNull();
    if(item.worldSpawn==="storage"){expect(item.spawn).toBeNull();expect(getCollectionSinkOffer(id,"mechanic").xp).toBeGreaterThan(0);}
    if(item.observationOnly)expect(item.sinks).toHaveLength(0);
  }
  expect(getCollectionSinkOffer("goldWeddingRing","pawn").price).toBeGreaterThan(getCollectionSinkOffer("conch-blue","beachCollector").price);
  expect(getCollectionSinkOffer("conch-blue","museum")).toBeNull();
});

test("physical catalog meshes render safely and unknown welcome IDs never hide valid pickup targets",()=>{
  const scene=new THREE.Scene(), view=createBeachCollectiblesView(scene,()=>0);
  const entries=Object.entries(COLLECTING_ITEMS).filter(([,v])=>v.model&&["shore","garage","treasure","storage"].includes(v.worldSpawn));
  const items=entries.map(([itemId],i)=>({id:"find"+i,itemId,x:i*.25,z:0,heading:0}));
  view.sync(items,100);
  view.update({x:1,z:0},true);
  const models=scene.children[0].children;
  expect(models.length).toBe(entries.length);
  for(const model of models){
    const bounds=new THREE.Box3().setFromObject(model,true);
    expect([bounds.min.x,bounds.min.y,bounds.min.z,bounds.max.x,bounds.max.y,bounds.max.z].every(Number.isFinite)).toBe(true);
    expect(model.visible).toBe(true);
    expect(model.children.length).toBeGreaterThan(1);
  }
  // Mixed catalog versions on welcome must not prevent known finds from syncing.
  view.sync([{id:"unknown",itemId:"future-find",x:0,z:0}, {id:"missing",x:0,z:0},
    {id:"retired",itemId:"vintage45",x:0,z:0},
    {id:"crab",itemId:"crab-blue",x:0,z:0,heading:0,phase:0}],100);
  view.update({x:0,z:0},true);
  expect(scene.children[0].children).toHaveLength(1);
  expect(view.nearestPickup({x:0,z:0})?.itemId).toBe("crab-blue");
  view.sync([{id:"frog",itemId:"frog-green",x:0,z:0,heading:0,phase:0}],100);
  view.update({x:0,z:0},true);
  expect(view.nearestPickup({x:0,z:0})).toBeNull();
  view.dispose();
});
