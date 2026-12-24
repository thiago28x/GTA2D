import {expect,test} from "bun:test";
import {createRoadPath} from "../../shared/road-network.js";
import {createCollectibleRoadGuard} from "../../shared/collectible-road-guard.js";
import {createFruitDrops} from "../../shared/fruit-drops.js";
import {createWorldCollectibles,BEACH_ROTATION_MS} from "../../shared/beach-collectibles.js";
import {flamingoYardHabitats} from "../../shared/flamingo-yards.js";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";
import {normalizeIslandMap} from "../../shared/island-map-schema.js";
import {createStore} from "../db/store.js";
import {soloEconomy} from "../../game3d/solo-economy.js";
import {handlePickupClaim} from "../../shared/room-pickups.js";
import {PLAYER_MODE} from "../../shared/protocol.js";
import {readFileSync} from "node:fs";
import {pointInParts,resolveMapGround} from "../../shared/ground-resolver.js";

test("collectibles reject entire roadway, median, curve, intersection and turnaround; fruit redirects",()=>{
 const map={regionId:"vice-key-1",terrain:{polygon:[[-120,-100],[120,-100],[120,100],[-120,100]]},objects:[],roads:{paths:[
   createRoadPath({id:"curve",type:"parkway",median:"grass_wide",points:[[-70,0],[0,0],[35,18]],smooth:true,culDeSacEnd:true}),
   createRoadPath({id:"t",type:"suburb",points:[[0,-40],[0,0]],smooth:false}),
 ]}};
 const guard=createCollectibleRoadGuard(map);
 expect(guard(-30,0)).toBe(true); // planted median, not asphalt
 expect(guard(0,0)).toBe(true);
 expect(guard(24,12)).toBe(true);
 expect(guard(42,22)).toBe(true); // past turned road endpoint
 expect(guard(-30,40)).toBe(false);
 const drops=createFruitDrops({canLand:(x,z)=>!guard(x,z)});
 const released=drops.release({x:-40,z:11,fruit:"mango"},3,0,3);
 expect(released).toHaveLength(3);
 expect(released.every(p=>!guard(p.x,p.z))).toBe(true);
});

test("only actual family/rich yards host the shared smaller collectible, without legacy placement duplication",()=>{
 const map=normalizeIslandMap(JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url),"utf8")),"vice-key-1");
 const {colliders,buildingAnchors}=buildIslandStaticLayout({map});
 const slots=flamingoYardHabitats(map,colliders,buildingAnchors);
 const ground=resolveMapGround(map),guard=createCollectibleRoadGuard(map);
 expect(slots.length).toBeGreaterThan(6);
 for(const candidates of slots)for(const path of candidates){
  const p=path[0],home=ground.owners.find(o=>"collectible:"+o.id+":back"===path.rewardFlag);
  expect(["family","rich"]).toContain(home.fp.recipe.category);
  expect(pointInParts(p.x,p.z,home.lot)).toBe(true);
  expect(guard(p.x,p.z)).toBe(false);
 }
 const stock=createWorldCollectibles([],{lawn:slots},()=>.4).snapshot();
 expect(stock).toHaveLength(6);
 expect(stock.every(d=>d.itemId==="goldenFlamingo")).toBe(true);
});

test("exclusive rotating flamingo grant preserves old flags and one-time milestones, and full bag does not consume stock",async()=>{
 const store=createStore();await store.init();
 const players=new Map();
 for(const id of ["a","b"]){
  const row=await store.loadOrCreatePlayer({id,username:id,spawn:{x:0,z:0,heading:0}});
  players.set(id,{id,mode:PLAYER_MODE.ON_FOOT,x:0,z:0,money:row.money,collected:new Set(),sendFn(){}});
 }
 const path=[{x:0,z:0,d:0}];path.rewardFlag="collectible:middle-class-home:back";
 const beachFinds=createWorldCollectibles([],{lawn:[[path]]},()=>.4),room={store,players,beachFinds,combat:{time:0}};
 // An existing old map reward counts towards the new milestone, not reset.
 for(let i=0;i<4;i++)await store.claimCollectible("a","collectible:old-"+i);
 const drop=beachFinds.snapshot()[0];
 const results=await Promise.all(["a","b"].map(id=>handlePickupClaim(room,id,drop.id)));
 expect(results.filter(r=>r.ok)).toHaveLength(1);
 expect(results[0].amount).toBe(350); // $100 + fifth milestone $250
 expect(await store.getInventory("a")).toEqual([{itemId:"goldenFlamingo",quantity:1}]);
 expect(await store.getPlayerFlags("a","collectible:")).toHaveLength(5);
 expect((await store.claimYardFlamingo("b",drop.id,path.rewardFlag)).ok).toBe(false); // global ledger replay
 beachFinds.advance(BEACH_ROTATION_MS,[]);
 const next=beachFinds.snapshot()[0];
 room.combat.time=BEACH_ROTATION_MS;
 const repeat=await handlePickupClaim(room,"a",next.id);
 expect(repeat.ok).toBe(true);expect(repeat.amount).toBe(0);
 expect(await store.getInventory("a")).toEqual([{itemId:"goldenFlamingo",quantity:2}]);
 expect(await store.getPlayerFlags("a","collectible:")).toHaveLength(5);
 // Fill all slots with unrelated fruit; no money/flag/item granted and the
 // other person can still claim the very same shared ornament.
 await store.applyEconomyTx({playerId:"b",idempotencyKey:"fill",itemId:"mango",deltaQty:120});
 beachFinds.advance(2*BEACH_ROTATION_MS,[]);room.combat.time=2*BEACH_ROTATION_MS;
 const third=beachFinds.snapshot()[0];
 expect((await handlePickupClaim(room,"b",third.id)).code).toBe("BAG_FULL");
 expect(await store.getPlayerFlags("b","collectible:")).toEqual([]);
 expect(beachFinds.snapshot().some(d=>d.id===third.id)).toBe(true);
 expect((await handlePickupClaim(room,"a",third.id)).amount).toBe(0);
});

test("solo mode preserves previous home reward without double-credit, while adding the physical ornament",async()=>{
 const store=soloEconomy();
 const flag="collectible:house:back";
 await store.claimCollectible("solo",flag);
 const once=await store.claimYardFlamingo("solo","wildfind:one",flag);
 expect(once.amount).toBe(0);
 expect((await store.claimYardFlamingo("solo","wildfind:one",flag)).itemQuantity).toBe(1);
 const two=await store.claimYardFlamingo("solo","wildfind:two","collectible:another:back");
 expect(two.amount).toBe(100);expect(two.itemQuantity).toBe(2);
});