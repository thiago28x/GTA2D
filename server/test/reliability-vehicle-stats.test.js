import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {cleanStats} from "../../shared/player-stats.js";
import {soloEconomy} from "../../game3d/solo-economy.js";
import {createGarageRoutes} from "../http/garage-routes.js";
import {createResprayCheckout} from "../../shared/respray-checkout.js";
import {resprayGarage} from "../../shared/pay-n-spray-location.js";
import {TRAVIS_CAR_MISSION} from "../../shared/wake-up-broke.js";
import {PLAYER_MODE,VEHICLE_STATE} from "../../shared/protocol.js";
import {loadRegionMap} from "../world/map-loader.js";

const makePurchase=(playerId,overrides={})=>({
 playerId,modelId:"redHatchback",price:200,garageId:"fixture-garage",
 garageConfig:{enabled:true,capacity:5,allowedKinds:["car"]},clientKey:"vehicle-1",requestFingerprint:"fixture-vehicle",
 ...overrides
});
const statsOf=async(store,id)=>cleanStats(await store.getStats(id));
async function exercise(store,playerId,peer=store) {
 await store.loadOrCreatePlayer({id:playerId,username:"Fixture",vehicleModel:"redHatchback",spawn:{x:0,z:0,heading:0}});
 await store.applyEconomyTx({playerId,idempotencyKey:"fund-"+playerId,deltaMoney:1000,reason:"fixture"});
 const garage={playerId,garageId:"fixture-garage",price:100,clientKey:"garage-1",requestFingerprint:"garage"};
 const results=await Promise.all([store.buyGarageAccess(garage),peer.buyGarageAccess(garage)]);
 expect(results.every(r=>r.ok)).toBe(true);
 expect(results.filter(r=>!r.idempotentReplay).length).toBe(1);
 expect((await statsOf(store,playerId)).cashSpent).toBe(100);
 const buy=makePurchase(playerId);
 const purchases=await Promise.all([store.buyVehicle(buy),peer.buyVehicle(buy)]);
 expect(purchases.every(r=>r.ok)).toBe(true);
 expect(purchases.filter(r=>!r.idempotentReplay).length).toBe(1);
 const vehicleId=purchases[0].vehicle.id;
 expect(purchases[1].vehicle.id).toBe(vehicleId);
 expect((await statsOf(store,playerId))).toMatchObject({cashSpent:300,carsBought:1});
 expect(await store.buyVehicle({...buy,requestFingerprint:"changed"})).toMatchObject({ok:false,error:"IDEMPOTENCY_CONFLICT"});
 expect(await store.buyVehicle({...buy,clientKey:"unaffordable",price:1e7})).toMatchObject({ok:false,error:"INSUFFICIENT_FUNDS"});
 const upgrade={playerId,vehicleId,price:30,upgrade:{slot:"fixture",id:"fixture-upgrade"},clientKey:"upgrade-1",requestFingerprint:"upgrade"};
 expect((await store.installOwnedUpgrade(upgrade)).ok).toBe(true);
 expect((await peer.installOwnedUpgrade(upgrade)).idempotentReplay).toBe(true);
 expect((await store.installOwnedUpgrade({...upgrade,clientKey:"upgrade-repeat"})).error).toBe("UPGRADE_ALREADY_INSTALLED");
 const owned={playerId,vehicleId,price:40,color:"#123456",idempotencyKey:"owned-respray-"+playerId};
 const sprays=await Promise.all([store.applyOwnedResprayTx(owned),peer.applyOwnedResprayTx(owned)]);
 expect(sprays.filter(r=>!r.idempotentReplay&&r.statsCommitted).length).toBe(1);
 expect(sprays.every(r=>r.ok)).toBe(true);
 const generic={playerId,idempotencyKey:"road-respray-"+playerId,deltaMoney:-25,reason:"pay_n_spray"};
 expect(await store.applyEconomyTx(generic)).toMatchObject({ok:true,statsCommitted:true});
 expect((await peer.applyEconomyTx(generic)).idempotentReplay).toBe(true);
 expect(await store.applyOwnedResprayTx({...owned,idempotencyKey:"failed-respray-"+playerId,price:1e7})).toMatchObject({ok:false,error:"INSUFFICIENT_FUNDS"});
 expect(await statsOf(peer,playerId)).toMatchObject({cashSpent:395,carsBought:1,resprays:2,cashEarned:1000,biggestPayout:1000});
 expect((await peer.loadOrCreatePlayer({id:playerId,username:"Fixture",vehicleModel:"redHatchback",spawn:{x:0,z:0,heading:0}})).money).toBe(1105);
 expect((await store.listOwnedVehicles(playerId)).length).toBe(1);
 return buy;
}

test("memory garage, car, upgrade, owned and street respray stats commit once with successful money",async()=>{
 const store=createStore({databaseUrl:""});await store.init();
 try{await exercise(store,"stats-memory");}finally{await store.close();}
});

test("disposable Postgres commits stats atomically across stores, retry after response loss and rollback",async()=>{
 const pg=await startDisposablePostgres();let store,peer;
 try{
  store=createStore({databaseUrl:pg.databaseUrl});await store.init();
  peer=createStore({databaseUrl:pg.databaseUrl});await peer.init();
  const playerId="stats-pg", buy=await exercise(store,playerId,peer);
  // Replay on a new store after the original connection has gone away.
  await store.close();store=null;
  const retry=await peer.buyVehicle(buy);
  expect(retry.idempotentReplay).toBe(true);
  expect(await statsOf(peer,playerId)).toMatchObject({cashSpent:395,carsBought:1,resprays:2});
  // Existing incompatible ledger key forces a real DB rollback after wallet
  // and stats update; no new vehicle or counters survive rollback.
  await peer.sql`INSERT INTO economy_ledger(player_id,idempotency_key,delta_money,reason)
    VALUES (${playerId},${"vehicle_buy:"+playerId+":collision"},0,'fixture')`;
  await expect(peer.buyVehicle({...buy,clientKey:"collision"})).rejects.toThrow();
  expect((await peer.loadOrCreatePlayer({id:playerId,username:"Fixture",vehicleModel:"redHatchback",spawn:{x:0,z:0,heading:0}})).money).toBe(1105);
  expect(await statsOf(peer,playerId)).toMatchObject({cashSpent:395,carsBought:1,resprays:2});
  expect((await peer.listOwnedVehicles(playerId)).length).toBe(1);
 }finally{await store?.close();await peer?.close();await pg.stop();}
},30000);

test("HTTP dealership wrapper has no second counter after durable purchase",async()=>{
 const store=createStore({databaseUrl:""});await store.init();
 const id="stats-http";await store.loadOrCreatePlayer({id,username:"Fixture",vehicleModel:"redHatchback",spawn:{x:0,z:0,heading:0}});
 const route=createGarageRoutes({auth:{authenticate:async()=>({id})},store,vehicleService:{buyFromDealership:()=>store.buyVehicle(makePurchase(id))}});
 const url=new URL("http://fixture/api/dealership/buy");
 try{
  for(let i=0;i<2;i++){
   const res=await route(new Request(url,{method:"POST",headers:{Authorization:"Bearer fixture","Content-Type":"application/json"},body:JSON.stringify({idempotencyKey:"vehicle-1"})}),url,{});
   expect(res.status).toBe(200);
   expect((await res.json()).idempotentReplay).toBe(i>0);
  }
  expect(await statsOf(store,id)).toMatchObject({cashSpent:200,carsBought:1});
 }finally{await store.close();}
});

test("solo session tracks same counters without double counting in memory",async()=>{
 const s=soloEconomy(1000),id="solo";
 const bought=await s.buyVehicle(makePurchase(id));
 expect(bought.ok).toBe(true);
 expect((await s.buyVehicle(makePurchase(id))).idempotentReplay).toBe(true);
 const paint={playerId:id,vehicleId:bought.vehicle.id,price:40,color:"#123456",idempotencyKey:"owned-solo"};
 expect((await s.applyOwnedResprayTx(paint)).statsCommitted).toBe(true);
 expect((await s.applyOwnedResprayTx(paint)).idempotentReplay).toBe(true);
 const generic={playerId:id,idempotencyKey:"street-solo",deltaMoney:-25,reason:"pay_n_spray"};
 expect((await s.applyEconomyTx(generic)).statsCommitted).toBe(true);
 expect((await s.applyEconomyTx(generic)).idempotentReplay).toBe(true);
 expect(s.players.get(id).stats).toMatchObject({cashSpent:265,carsBought:1,resprays:2});
});

test("room paid paint does not double bump durable stats, fallback stores count once, story paint stays free",async()=>{
 const map=loadRegionMap("vice-key-1"),store=createStore({databaseUrl:""});await store.init();
 const id="checkout-stats",spawn={x:0,z:0,heading:0};
 await store.loadOrCreatePlayer({id,username:"Fixture",vehicleModel:"elCamino",spawn});
 const player={id,money:500,vehicleId:1,mode:PLAYER_MODE.IN_VEHICLE,knownVehicleNetIds:new Set(),parkedTicks:new Map()};
 const car={...resprayGarage(map).apron,netId:1,modelId:"elCamino",driverId:id,state:VEHICLE_STATE.DRIVEN,speed:0};
 let fallbackBumps=0,storyPublishes=0;
 const room={map,store,players:new Map([[id,player]]),vehicles:new Map([[1,car]]),tickCount:1,
  bumpStat(_player,key){if(key==="resprays")fallbackBumps++;},missions:{publish(){storyPublishes++;}}};
 const ordinary=createResprayCheckout(room);
 const q=await ordinary.handle(id,"quote");
 const first=await ordinary.handle(id,"confirm",{quoteId:q.quoteId,paintId:"gray"});
 expect(first).toMatchObject({ok:true,money:400});
 expect((await ordinary.handle(id,"confirm",{quoteId:q.quoteId,paintId:"gray"})).replay).toBe(true);
 expect(await statsOf(store,id)).toMatchObject({cashSpent:100,resprays:1});
 expect(fallbackBumps).toBe(0);
 const story={status:"active",mission:{id:TRAVIS_CAR_MISSION,steps:[{modifiers:{travisStage:"spray"}}]},stepIndex:0,travis:{vehicleId:1}};
 player.missions={runner:{run:story,anchors:{PAY_N_SPRAY:resprayGarage(map).apron}}};
 car.travisOpeningCar=true;car.travisOpeningOwner=id;
 const s=createResprayCheckout(room),sq=await s.handle(id,"quote");
 expect(sq).toMatchObject({ok:true,story:true,price:0});
 expect(await s.handle(id,"confirm",{quoteId:sq.quoteId,paintId:"pink"})).toMatchObject({ok:true,story:true,money:400,price:0});
 expect(storyPublishes).toBe(1);
 expect(await statsOf(store,id)).toMatchObject({cashSpent:100,resprays:1});
 expect(fallbackBumps).toBe(0);
 delete player.missions;delete car.travisOpeningCar;delete car.travisOpeningOwner;
 room.store={applyEconomyTx:async()=>({ok:true,money:300})};
 const legacy=createResprayCheckout(room),q2=await legacy.handle(id,"quote");
 expect((await legacy.handle(id,"confirm",{quoteId:q2.quoteId,paintId:"gray"})).ok).toBe(true);
 expect((await legacy.handle(id,"confirm",{quoteId:q2.quoteId,paintId:"gray"})).replay).toBe(true);
 expect(fallbackBumps).toBe(1);
 await store.close();
});
