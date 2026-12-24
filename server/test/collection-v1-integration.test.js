import { expect,test } from "bun:test";
import { createStore } from "../db/store.js";
import { soloEconomy } from "../../game3d/solo-economy.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { collectionIds, upgrades, upgradeCost, MAX_RANK, collectionEffect, rotationId } from "../../shared/collection-progression.js";
import { initialCollection, recordFind, planCollectionGrant, spendCollection, collectionReplay } from "../../shared/collection-state.js";
import { bagCapacity, bagSlots } from "../../shared/collecting-bag.js";
import { COLLECTING_ITEMS } from "../../shared/collecting-items.js";
import { findPool } from "../../shared/beach-collectibles.js";
import { stepPlayerOnFoot, DEFAULT_PLAYER_SPEC } from "../../shared/player-physics.js";
import { stepVehicle, DEFAULT_VEHICLE_SPEC } from "../../shared/vehicle-physics.js";

const id="collector-v1";
const request=(state,fields)=>({requestId:crypto.randomUUID(),revision:state.revision,...fields});
const gather=(store,playerId,itemId,key=crypto.randomUUID())=>store.applyEconomyTx({playerId,idempotencyKey:key,itemId,deltaQty:1,reason:COLLECTING_ITEMS[itemId].subtype==="treeFruit"?"pickup_fruit":"pickup_collecting"});
const fill=(store,playerId,itemId,deltaQty)=>store.applyEconomyTx({playerId,idempotencyKey:crypto.randomUUID(),itemId,deltaQty});
const rows=inventory=>Object.entries(inventory).map(([itemId,quantity])=>({itemId,quantity}));

test("every playable material participates in a recipe and caps are feasible without a paid slot",()=>{
  const used=new Set();
  for(const [key,def] of Object.entries(upgrades)){
    expect(def.recipes.length).toBeGreaterThanOrEqual(2);
    for(let rank=0;rank<MAX_RANK;rank++){
      let freeRecipe=false;
      for(let variant=0;variant<def.recipes.length;variant++){
        const cost=upgradeCost(key,rank,variant);
        for(const material of Object.keys(cost)){used.add(material);expect(collectionIds).toContain(material);}
        expect(bagSlots(rows(cost))).toBeLessThanOrEqual(bagCapacity({capacity:MAX_RANK}));
        freeRecipe ||= bagSlots(rows(cost))<=bagCapacity({}) && !("goldenFlamingo" in cost) && !("vintageDress" in cost);
      }
      expect(freeRecipe).toBe(true);
    }
  }
  expect([...used].sort()).toEqual([...collectionIds].sort());
});

test("personal rare bonus respects the absolute window cap and the bag",()=>{
  const t=Date.UTC(2026,11,24,12),state={...initialCollection(),ranks:{luck:10}};
  const a=planCollectionGrant([],state,"rarePearl","pickup_collecting",t,()=>0);
  expect(a.quantity).toBe(2);expect(a.state.xp).toBe(25);
  const b=planCollectionGrant(rows({rarePearl:2}),a.state,"rarePearl","pickup_collecting",t,()=>0);
  expect(b.quantity).toBe(1);
  expect(planCollectionGrant([],b.state,"rarePearl","pickup_collecting",t,()=>0).error).toBe("WINDOW_LIMIT");
  expect(planCollectionGrant([],b.state,"rarePearl","pickup_collecting",t+21600000,()=>0).quantity).toBe(2);
  const full=planCollectionGrant(rows({mango:110,rarePearl:2}),state,"rarePearl","pickup_collecting",t,()=>0);
  expect(full.quantity).toBe(1);
  expect(planCollectionGrant([],state,"goldenFlamingo","pickup_collecting",t,()=>0).quantity).toBe(1);
  let flamingos=state;
  for(let i=0;i<4;i++)flamingos=recordFind(flamingos,"goldenFlamingo",t,{firstFlamingoMilestone:true});
  expect(flamingos.counts.goldenFlamingo).toBe(4);
  expect(recordFind(flamingos,"goldenFlamingo",t)).toBeNull();
});
test("six hour pools distinguish all habitats over a week and common fruit stays available",()=>{
  const start=rotationId(Date.UTC(2026,11,24));
  for(const habitat of ["beach","shore","garage","treasure","wetland","grove"]){
    const seen=new Set();
    const initial=new Set(findPool(habitat,start));
    for(let w=0;w<28;w++)for(const item of findPool(habitat,start+w))seen.add(item);
    expect(seen.size).toBeGreaterThan(initial.size);
    const expected=collectionIds.filter(id=>COLLECTING_ITEMS[id].worldSpawn===habitat);
    expect([...seen].sort()).toEqual(expected.sort());
  }
});
test("last copy confirmation, harvested honey, stale requests and malformed ranks",()=>{
  let state=initialCollection({honeycomb:5,mango:1});
  let action=request(state,{action:"convert",key:"mango",quantity:1});
  expect(spendCollection(state,{mango:1},action)).toBeNull();
  action.confirm=true;const spent=spendCollection(state,{mango:1},action);
  expect(spent.state.found).toContain("mango");expect(spent.state.xp-state.xp).toBe(5);
  expect(collectionReplay(spent.state,action)).toBe(true);
  expect(spendCollection(spent.state,{mango:1},action)).toBeNull();
  const vendor=spendCollection(state,{honeycomb:5},request(state,{action:"convert",key:"honeycomb",quantity:5}));
  expect(vendor.state.xp).toBe(state.xp);
  state=recordFind(state,"honeycomb");
  const physical=spendCollection(state,{honeycomb:6},request(state,{action:"convert",key:"honeycomb",quantity:6}));
  expect(physical.state.xp).toBe(state.xp+5);
  const bulk=spendCollection(state,{mango:9},request(state,{action:"convert",key:"mango",quantity:9,amount:8}));
  expect(bulk.inventory.mango).toBe(1);expect(bulk.state.xp).toBe(state.xp+40);
  expect(spendCollection(state,{mango:9},request(state,{action:"convert",key:"mango",quantity:9,amount:9}))).toBeNull();
  expect(collectionEffect({motorhead:Infinity},"motorhead")).toBe(0);
  expect(collectionEffect({motorhead:999},"motorhead")).toBeCloseTo(.2);
});

async function verifyTransactions(store,playerId){
  await store.loadOrCreatePlayer({id:playerId,username:playerId,spawn:{x:0,z:0,heading:0},vehicleModel:"gulf"});
  const initial=await store.readCollection(playerId);
  const key=crypto.randomUUID(),one=await gather(store,playerId,"mango",key);
  expect(one.ok).toBe(true);expect(one.collection.xp).toBe(initial.xp+25);
  expect((await gather(store,playerId,"mango",key)).collection.xp).toBe(one.collection.xp);
  const other=await gather(store,playerId,"mango");expect(other.collection.xp).toBe(one.collection.xp);
  const convert=request(other.collection,{action:"convert",key:"mango",quantity:2});
  const [a,b]=await Promise.all([store.collectionAction(playerId,convert),store.collectionAction(playerId,convert)]);
  expect(a.ok&&b.ok).toBe(true);
  expect((await store.getInventory(playerId)).find(r=>r.itemId==="mango").quantity).toBe(1);
  const state=await store.readCollection(playerId);expect(state.xp).toBe(other.collection.xp+5);
  expect((await store.collectionAction(playerId,request(state,{action:"convert",key:"mango",quantity:1}))).ok).toBe(false);
  expect((await store.collectionAction(playerId,request(state,{action:"convert",key:"mango",quantity:1,confirm:true}))).ok).toBe(true);
  expect((await store.readCollection(playerId)).found).toContain("mango");
  await fill(store,playerId,"hubcap",3);await fill(store,playerId,"seaGlass",5);
  const before=await store.readCollection(playerId);
  const upgrade=request(before,{action:"upgrade",key:"capacity",rank:0,recipe:0});
  const [first,second]=await Promise.all([store.collectionAction(playerId,upgrade),store.collectionAction(playerId,{...upgrade,requestId:crypto.randomUUID()})]);
  expect([first,second].filter(r=>r.ok)).toHaveLength(1);
  expect((await store.readCollection(playerId)).ranks.capacity).toBe(1);
  expect((await store.getInventory(playerId)).some(r=>r.itemId==="hubcap"||r.itemId==="seaGlass")).toBe(false);
  await fill(store,playerId,"banana",120);
  expect((await gather(store,playerId,"keyLime")).ok).toBe(true);
  expect((await gather(store,playerId,"guava")).ok).toBe(true);
  expect((await gather(store,playerId,"papaya")).error).toBe("BAG_FULL");
  return await store.readCollection(playerId);
}
test("memory transactions: once-only discovery, atomic concurrent spend, last copy and expanded bag",async()=>{
  const store=createStore();await store.init();try{await verifyTransactions(store,id);}finally{await store.close();}
});
test("solo uses the same collection transactions",async()=>{await verifyTransactions(soloEconomy(),"solo");});

test("disposable database: atomic material debit, persistent rank and discovery after restart",async()=>{
  const pg=await startDisposablePostgres();
  let store=createStore({databaseUrl:pg.databaseUrl});
  try{
    await store.init();
    const pgId="1bdbb7c9-c49c-40bb-8561-25e0d3beec96";
    const saved=await verifyTransactions(store,pgId);
    const beforeRows=await store.getInventory(pgId);
    const convert=request(saved,{action:"convert",key:"banana",quantity:120,amount:10});
    await store.sql.unsafe(`CREATE FUNCTION test_collection_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced rollback'; END; $$;
      CREATE TRIGGER test_collection_failure BEFORE UPDATE ON inventory_items FOR EACH ROW EXECUTE FUNCTION test_collection_failure();`);
    try{await expect(store.collectionAction(pgId,convert)).rejects.toThrow("forced rollback");}
    finally{await store.sql.unsafe("DROP TRIGGER test_collection_failure ON inventory_items; DROP FUNCTION test_collection_failure();");}
    expect(await store.getInventory(pgId)).toEqual(beforeRows);
    expect((await store.readCollection(pgId)).xp).toBe(saved.xp);
    await store.close();store=createStore({databaseUrl:pg.databaseUrl});await store.init();
    const restored=await store.readCollection("1bdbb7c9-c49c-40bb-8561-25e0d3beec96");
    expect(restored.xp).toBe(saved.xp);expect(restored.ranks.capacity).toBe(1);expect(restored.found).toContain("mango");
    expect(restored.revision).toBe(saved.revision);
  }finally{await store.close();await pg.stop();}
},60000);

test("bounded movement bonuses improve sprint/swim and acceleration but not walking",()=>{
  const map={terrain:{polygon:[[-60,-40],[60,-40],[60,40],[-60,40]]},roads:{paths:[]},objects:[]};
  const foot=(ranks,sprint,x=0,z=0)=>{const p={x,z,vx:0,vz:0,heading:0,speed:0,animPhase:0};
    for(let i=0;i<50;i++)stepPlayerOnFoot(p,{up:true,sprint},.02,{azimuth:0,map,collectionRanks:ranks});return p;};
  expect(foot({endurance:10},true).speed).toBeCloseTo(DEFAULT_PLAYER_SPEC.runSpeed*1.3,2);
  expect(foot({endurance:10},false).speed).toBeCloseTo(foot({},false).speed,2);
  const swim=foot({swimming:10},true,0,-42),normal=foot({},true,0,-42);
  expect(swim.speed).toBeGreaterThan(normal.speed);
  const car=ranks=>{const v={x:0,z:0,heading:0,speed:0,bumpVx:0,bumpVz:0};for(let i=0;i<10;i++)stepVehicle(v,{up:true},.02,[],DEFAULT_VEHICLE_SPEC,map,ranks);return v;};
  expect(car({motorhead:10}).speed).toBeGreaterThan(car({}).speed);
});

test("real WebSocket action is account scoped, returns a private receipt and survives room rejoin",async()=>{
  const {createGameServer}=await import("../index.js");
  const {C2S,S2C,PROTOCOL_VERSION}=await import("../../shared/protocol.js");
  const server=await createGameServer({port:0,databaseUrl:"",devMode:true,trafficCount:0});
  const sockets=[];
  const register=async(name)=>{
    const post=(path,body,token)=>fetch(server.url+path,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
    const signup=await post("/auth/signup",{email:name+"@collection.test",password:"collection-test-password"});
    expect(signup.status).toBe(200);const {token,user}=await signup.json();
    const setup=await post("/me/setup",{playerMesh:"beach_surfer",username:name},token);expect(setup.status).toBe(200);
    return {token,id:user.id};
  };
  const packet=(ws,predicate,timeout=8000)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{ws.removeEventListener("message",listener);reject(Error("Missing WebSocket packet"));},timeout);
    const listener=({data})=>{const msg=JSON.parse(data);if(predicate(msg)){clearTimeout(timer);ws.removeEventListener("message",listener);resolve(msg);}};
    ws.addEventListener("message",listener);
  });
  const join=async(token)=>{
    const ws=new WebSocket(server.wsUrl+"?token="+encodeURIComponent(token));sockets.push(ws);
    const welcome=packet(ws,msg=>msg.type===S2C.WELCOME||msg.type===S2C.ERROR);
    await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
    ws.send(JSON.stringify({type:C2S.JOIN,protocol:PROTOCOL_VERSION,regionId:"vice-key-1"}));
    const msg=await welcome;expect(msg.type).toBe(S2C.WELCOME);return{ws,welcome:msg};
  };
  try{
    const a=await register("CollectorOne"),b=await register("CollectorTwo");
    await fill(server.store,a.id,"hubcap",3);await fill(server.store,a.id,"seaGlass",5);
    const A=await join(a.token),B=await join(b.token);
    expect(A.welcome.bagInventory).toHaveLength(2);expect(B.welcome.bagInventory).toEqual([]);
    let leaked=false;B.ws.addEventListener("message",({data})=>{const msg=JSON.parse(data);if(msg.pickupType==="progress")leaked=true;});
    const action=request(A.welcome.collection,{type:C2S.COLLECTION_ACTION,action:"upgrade",key:"capacity",rank:0,recipe:0,playerId:b.id});
    const receipt=packet(A.ws,msg=>msg.pickupType==="progress"&&msg.requestId===action.requestId);
    A.ws.send(JSON.stringify(action));
    const result=await receipt;expect(result.ok).toBe(true);expect(result.collection.ranks.capacity).toBe(1);expect(result.bagInventory).toEqual([]);
    expect((await server.store.readCollection(b.id)).ranks.capacity??0).toBe(0);expect(leaked).toBe(false);
    A.ws.close();await Bun.sleep(300);
    const rejoin=await join(a.token);expect(rejoin.welcome.collection.ranks.capacity).toBe(1);expect(rejoin.welcome.bagInventory).toEqual([]);
  }finally{for(const ws of sockets)ws.close();await server.stop();}
},60000);

test("current Vice Key supports every playable collectible over rotating pools; no window completes the book",async()=>{
  const {normalizeIslandMap}=await import("../../shared/island-map-schema.js");
  const {buildIslandStaticLayout}=await import("../../shared/island-layout.js");
  const {beachRoutes}=await import("../../shared/beach-routes.js");
  const {wildlifeFindHabitats}=await import("../../shared/wildlife-find-habitats.js");
  const {groundFindHabitats}=await import("../../shared/ground-find-habitats.js");
  const {flamingoYardHabitats}=await import("../../shared/flamingo-yards.js");
  const {createWorldCollectibles,BEACH_ROTATION_MS}=await import("../../shared/beach-collectibles.js");
  const {createFruitTrees}=await import("../../shared/fruit-trees.js");
  const {ROTATION_MS}=await import("../../shared/collection-progression.js");
  const map=normalizeIslandMap(await Bun.file(new URL("../../data/island-maps/vice-key-1.json",import.meta.url)).json(),"vice-key-1");
  const {colliders,buildingAnchors}=buildIslandStaticLayout({map});
  const wildlife=wildlifeFindHabitats(map,colliders),ground=groundFindHabitats(map,colliders,buildingAnchors,wildlife);
  const lawn=flamingoYardHabitats(map,colliders,buildingAnchors);
  const routes=beachRoutes(map,colliders),trees=createFruitTrees(map);
  const fruits=new Set();
  for(const tree of trees.entries.values()){
    if(fruits.has(tree.fruit))continue;
    const hit=trees.hit(tree.id,"fists",0);
    if(hit?.drops?.length)fruits.add(tree.fruit);
  }
  const global=new Set(fruits);
  for(let window=0;window<28;window++){
    let seed=12345;
    const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    const clock=()=>Date.UTC(2026,11,24)+window*ROTATION_MS;
    const world=createWorldCollectibles(routes,{...wildlife,...ground,lawn},random,clock);
    const seen=new Set(fruits);
    for(let minute=0;minute<20;minute++){
      world.advance(minute*BEACH_ROTATION_MS);
      for(const item of world.snapshot()){seen.add(item.itemId);global.add(item.itemId);}
    }
    expect(seen.size).toBeLessThan(collectionIds.length);
    // Even the starter bag can be upgraded in every window. No six-hour
    // dead ends: at least one of each skill's recipes uses present items.
    for(const definition of Object.values(upgrades)){
      expect(definition.recipes.some(recipe=>Object.keys(recipe).every(id=>seen.has(id)))).toBe(true);
    }
  }
  expect([...global].sort()).toEqual([...collectionIds].sort());
},30000);
