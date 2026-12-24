import {expect,test} from "bun:test";
import {COLLECTING_ITEMS} from "../../shared/collecting-items.js";
import {groundFindHabitats} from "../../shared/ground-find-habitats.js";
import {beachRoutes} from "../../shared/beach-routes.js";
import {createWorldCollectibles,GROUND_FIND_LIMITS,BEACH_ROTATION_MS,BEACH_PROTECTION_RADIUS} from "../../shared/beach-collectibles.js";
import {worldFindMotion} from "../../shared/world-find-motion.js";
import {onCustomLand} from "../../shared/island-math.js";
import {createStore} from "../db/store.js";
import {handlePickupClaim} from "../../shared/room-pickups.js";
import {PLAYER_MODE} from "../../shared/protocol.js";

const map={
 terrain:{polygon:[[-65,-45],[65,-45],[65,45],[-65,45]],beachStrokes:[{radius:7,points:[-55,44,55,44]}]},
 roads:{paths:[]},
 objects:[{id:"trash",name:"Dumpster",category:"prop",assetType:"trash",pos:[-25,0,5]}],
};
const colliders=[{x:25,z:5,halfW:3,halfD:3}];
const anchors=[{id:"garage",assetType:"house:autoDealership",category:"commercial",x:25,z:5,radiusX:3,radiusZ:3,rotY:0}];
const wildlife={grove:[[[{x:-12,z:-14,d:0},{x:-11.4,z:-14,d:.6}]]]};
function registry(clock = Date.now){
 const habitats=groundFindHabitats(map,colliders,anchors,wildlife);
 return createWorldCollectibles(beachRoutes(map,colliders,{minFrontage:3}),habitats,()=>.4,clock);
}
test("physical catalog finds use safe habitat slots and rotate across all nonseasonal variants",()=>{
 let time=0;
 const stock=registry(()=>time), seen=new Set();
 for(let wave=0;wave<30;wave++){
  time=wave*6*3600000;
  stock.advance(wave*BEACH_ROTATION_MS);
  const drops=stock.snapshot();
  for(const [habitat,limit] of Object.entries(GROUND_FIND_LIMITS)){
   const matching=drops.filter(d=>COLLECTING_ITEMS[d.itemId].worldSpawn===habitat);
   expect(matching.length).toBeGreaterThan(0);
   expect(matching.length).toBeLessThanOrEqual(limit);
   for(const d of matching){
    seen.add(d.itemId);
    if(!onCustomLand(d.x,d.z,1,map.terrain))throw Error("Find on water");
    if(habitat==="garage"&&Math.hypot(d.x-25,d.z-5)>10)throw Error("Part away from garage");
    if(habitat==="treasure"&&Math.hypot(d.x+25,d.z-5)>6)throw Error("Treasure away from dumpster");
    expect(d.path).toHaveLength(1);
    const pose=worldFindMotion(d,123456);
    expect([pose.x,pose.z]).toEqual([d.x,d.z]);
   }
  }
 }
 expect(seen).toEqual(new Set(Object.keys(COLLECTING_ITEMS).filter(id=>Object.hasOwn(GROUND_FIND_LIMITS,COLLECTING_ITEMS[id].worldSpawn))));
});
test("ordinary grounded finds use exclusive authoritative claims and protected rotation",async()=>{
 const beachFinds=registry(),initial=beachFinds.snapshot();
 const item=initial.find(d=>COLLECTING_ITEMS[d.itemId].worldSpawn==="garage");
 const players=new Map(),store=createStore();await store.init();
 for(const id of ["a","b"]){
  await store.loadOrCreatePlayer({id,username:id,spawn:{x:item.x,z:item.z,heading:0}});
  players.set(id,{id,x:item.x,z:item.z,mode:PLAYER_MODE.ON_FOOT,sendFn(){}});
 }
 beachFinds.advance(BEACH_ROTATION_MS,players.values());
 const next=beachFinds.snapshot();
 expect(next.some(d=>d.id===item.id)).toBe(true);
 expect(next.filter(d=>!initial.some(old=>old.id===d.id)).every(d=>Math.hypot(d.x-item.x,d.z-item.z)>BEACH_PROTECTION_RADIUS)).toBe(true);
 const room={store,players,combat:{time:BEACH_ROTATION_MS},beachFinds};
 const results=await Promise.all(["a","b"].map(id=>handlePickupClaim(room,id,item.id)));
 expect(results.filter(r=>r.ok)).toHaveLength(1);
 expect(await store.getInventory("a")).toEqual([{itemId:item.itemId,quantity:1}]);
 expect(await store.getInventory("b")).toEqual([]);
});
import {findPool} from "../../shared/beach-collectibles.js";
test("ground pools vary across six-hour windows with complete coverage for a week",()=>{
 for(const habitat of ["shore","garage","treasure"]){
  const all = Object.keys(COLLECTING_ITEMS).filter(id=>COLLECTING_ITEMS[id].worldSpawn===habitat);
  for(let window=0;window<28;window++){
   const pool=findPool(habitat,window);
   expect(new Set(pool).size).toBeLessThan(all.length);
   expect(new Set([...pool,...findPool(habitat,window+1)])).toEqual(new Set(all));
  }
 }
});
