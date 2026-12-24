import { expect, test } from "bun:test";
import { wildlifeFindHabitats } from "../../shared/wildlife-find-habitats.js";
import { createWorldCollectibles, findPool, BEACH_ROTATION_MS, BEACH_PROTECTION_RADIUS, WILDLIFE_FIND_LIMITS } from "../../shared/beach-collectibles.js";
import { worldFindMotion } from "../../shared/world-find-motion.js";
import { onCustomLand } from "../../shared/island-math.js";
import { COLLECTING_ITEMS } from "../../shared/collecting-items.js";
import { createStore } from "../db/store.js";
import { handlePickupClaim } from "../../shared/room-pickups.js";
import { PLAYER_MODE } from "../../shared/protocol.js";

const terrain={
  polygon:[[-65,-55],[65,-55],[65,55],[-65,55]],
  holes:[[[-14,-12],[14,-12],[14,12],[-14,12]]],
  beachStrokes:[{radius:7,points:[-55,54,55,54]}],
  marshTint:[-30,-40,30,16],
};
const map={terrain,roads:{paths:[]},objects:[
  {category:"foliage",pos:[30,0,4],scale:1},
  {category:"foliage",pos:[38,0,-22],scale:1},
  {category:"foliage",pos:[-38,0,28],scale:1},
  {category:"foliage",pos:[16,0,34],scale:1},
]};
const colliders=[{x:23,z:0,halfW:2,halfD:3}];

test("habitats match wet banks and dry groves; walking and hopping paths stay on land",()=>{
  const habitats=wildlifeFindHabitats(map,colliders);
  expect(habitats.wetland.length).toBeGreaterThan(1);
  expect(habitats.grove.length).toBeGreaterThan(1);
  const stock=createWorldCollectibles([],habitats,()=>.4,()=>0).snapshot();
  const frogs=stock.filter(s=>COLLECTING_ITEMS[s.itemId].model==="frog");
  const lizards=stock.filter(s=>COLLECTING_ITEMS[s.itemId].model==="lizard");
  expect(frogs.length).toBeLessThanOrEqual(WILDLIFE_FIND_LIMITS.wetland);
  expect(lizards.length).toBeLessThanOrEqual(WILDLIFE_FIND_LIMITS.grove);
  expect(new Set(frogs.map(s=>s.itemId))).toEqual(new Set(findPool("wetland",0)));
  expect(new Set(lizards.map(s=>s.itemId))).toEqual(new Set(findPool("grove",0)));
  for(const drop of stock){
    const item=COLLECTING_ITEMS[drop.itemId];
    const poses=Array.from({length:60},(_,i)=>worldFindMotion(drop,i*100));
    expect(poses.some(p=>p.gait>0)).toBe(true);
    expect(poses.some(p=>p.gait===0)).toBe(true);
    expect(poses.some(p=>p.hop>.7)).toBe(item.model==="frog");
    for(const pose of poses){
      if(!onCustomLand(pose.x,pose.z,1,terrain) ||
         (Math.abs(pose.x-23)<3 && Math.abs(pose.z)<4))throw new Error("Unsafe lane");
      if(item.model==="frog" && onCustomLand(pose.x,pose.z,8,terrain))throw new Error("Frog away from water");
      if(item.model==="lizard" && !onCustomLand(pose.x,pose.z,4,terrain))throw new Error("Lizard on water margin");
    }
    expect(Object.values(item.labels).every(Boolean)).toBe(true);
  }
});

test("actual pickup dispatcher awards animated wildlife once and retains nearby stock at rollover",async()=>{
  const store=createStore();await store.init();
  const beachFinds=createWorldCollectibles([],wildlifeFindHabitats(map,colliders),()=>.4);
  const initial=beachFinds.snapshot();
  const frog=initial.find(drop=>drop.itemId.startsWith("frog"));
  const lizard=initial.find(drop=>drop.itemId.startsWith("lizard"));
  const now=1700, pos=worldFindMotion(frog,now);
  const players=new Map();
  for(const id of ["a","b"]){
    await store.loadOrCreatePlayer({id,username:id,spawn:{x:pos.x,z:pos.z,heading:0}});
    players.set(id,{id,mode:PLAYER_MODE.ON_FOOT,x:pos.x,z:pos.z,sendFn(){}});
  }
  const room={store,players,beachFinds,combat:{time:now}};
  const result=await Promise.all(["a","b"].map(id=>handlePickupClaim(room,id,frog.id)));
  expect(result.filter(r=>r.ok)).toHaveLength(1);
  expect(await store.getInventory("a")).toEqual([{itemId:frog.itemId,quantity:1}]);
  expect(await store.getInventory("b")).toEqual([]);
  const observer={x:lizard.x,z:lizard.z};
  beachFinds.advance(BEACH_ROTATION_MS,[observer]);
  const after=beachFinds.snapshot();
  expect(after.some(d=>d.id===lizard.id)).toBe(true);
  expect(after.filter(d=>!initial.some(old=>old.id===d.id)).every(d=>
    Math.hypot(d.x-observer.x,d.z-observer.z)>BEACH_PROTECTION_RADIUS)).toBe(true);
  Object.assign(players.get("b"),worldFindMotion(lizard,now));
  expect((await handlePickupClaim(room,"b",lizard.id)).ok).toBe(true);
  expect(await store.getInventory("b")).toEqual([{itemId:lizard.itemId,quantity:1}]);
});