import {expect,test} from "bun:test";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { createGameServer } from "../index.js";
import { grantHeat } from "../db/heat.js";
import { C2S, PROTOCOL_VERSION, S2C } from "../../shared/protocol.js";
import { extractDealershipsFromMap, DEALERSHIP_CATALOG } from "../../shared/vehicle-ownership.js";
import { VEHICLE_SPECS, isPremiumVehicle } from "../../shared/vehicle-catalog.js";

const REGION="vice-key-1";
function connect(srv,token) {
  const ws=new WebSocket(srv.wsUrl+"?token="+encodeURIComponent(token));
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{ws.close();reject(Error("WELCOME timeout"))},5000);
    ws.onopen=()=>ws.send(JSON.stringify({type:C2S.JOIN,protocol:PROTOCOL_VERSION,regionId:REGION}));
    ws.onmessage=({data})=>{const msg=JSON.parse(data);if(msg.type===S2C.WELCOME){clearTimeout(timer);resolve(ws)}else if(msg.type===S2C.ERROR){clearTimeout(timer);reject(Error(JSON.stringify(msg)))}};
    ws.onerror=e=>{clearTimeout(timer);reject(e)};
  });
}
test("collectors buy without a game session, retrieve exact car models, claim overflow and retain cars after expiry/restart",async()=>{
  const pg=await startDisposablePostgres();
  let srv,ws,other;
  let time=Date.parse("2026-12-23T03:00:00Z");
  const boot=()=>createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,serveStatic:true,devMode:true,
    trafficCount:0,cpuSoftCapPct:101,cpuHardCapPct:101,liveViceKeyStory:false,seasonalClock:()=>time});
  try {
    srv=await boot();
    const call=async(path,token,body)=>{
      const r=await fetch(srv.url+path,{method:body===undefined?"GET":"POST",headers:{...(token?{Authorization:"Bearer "+token}:{}),"Content-Type":"application/json"},
        ...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:r.status,value:await r.json()};
    };
    const signup=async name=>{
      const result=await call("/auth/signup",null,{email:name+"@test.dev",username:name,password:"Password123!"});
      expect(result.status).toBe(200);return result.value;
    };
    const a=await signup("seasonal_driver"),b=await signup("seasonal_visitor");
    const publicCatalog=await call("/api/shop/showroom");
    expect(publicCatalog.status).toBe(200);
    const offers=publicCatalog.value.seasonalCars;
    expect(offers).toHaveLength(4);
    expect(offers.every(o=>o.available&&isPremiumVehicle(o.id))).toBe(true);
    const own=async()=>(await call("/api/shop/seasonal/owned",a.token)).value;
    const garages=async token=>(await call("/api/vehicles?regionId="+REGION,token)).value;
    await grantHeat(srv.store.sql,a.user.id,a.user.id,6000,"seasonal-driver-fixture");
    const initial=(await own()).balance;
    const payload=(offer,key)=>({sku:offer.id,quoteVersion:offer.quoteVersion,idempotencyKey:key});
    const first=await call("/api/shop/seasonal/buy",a.token,payload(offers[0],"seasonal-first-car"));
    expect(first.status,JSON.stringify(first.value)).toBe(200);
    expect(first.value.owned.vehicleId).toBeTruthy();
    expect(first.value.owned.garageId).toBeTruthy();
    expect(srv.room.players.has(a.user.id)).toBe(false);

    // Fill one of four public spaces with an ordinary vehicle, then buy the
    // remainder of the Christmas collection. Fourth seasonal vehicle is owned
    // but awaiting delivery, not a fake fifth reserved public garage space.
    ws=await connect(srv,a.token);other=await connect(srv,b.token);
    await srv.store.applyEconomyTx({playerId:a.user.id,idempotencyKey:"seasonal-cash-fixture",deltaMoney:100000,reason:"test_grant"});
    const actor=srv.room.players.get(a.user.id);
    const garage=(await garages(a.token)).garages.find(g=>g.id===first.value.owned.garageId);
    expect(garage?.garage.capacity).toBe(4);
    const dealer=extractDealershipsFromMap(srv.room.map)[0];
    actor.x=dealer.x;actor.z=dealer.z;
    const regular=await call("/api/dealership/buy",a.token,{dealershipId:dealer.id,modelId:DEALERSHIP_CATALOG[0].modelId,garageId:garage.id,idempotencyKey:"seasonal-regular"});
    expect(regular.status,JSON.stringify(regular.value)).toBe(200);
    const moneyBefore=(await srv.store.sql`SELECT money FROM players WHERE id=${a.user.id}`)[0].money;
    // Ordinary dealer must not let a player bypass HEAT.
    const forbidden=await call("/api/dealership/buy",a.token,{dealershipId:dealer.id,modelId:offers[0].id,garageId:garage.id,idempotencyKey:"seasonal-bypass"});
    expect(forbidden.value.error).toBe("PREMIUM_VEHICLE_ONLY");
    const identities=[first.value.owned];
    for(let i=1;i<offers.length;i++){
      const result=await call("/api/shop/seasonal/buy",a.token,payload(offers[i],"seasonal-car-"+i));
      expect(result.status,JSON.stringify(result.value)).toBe(200);
      identities.push(result.value.owned);
    }
    expect(identities.filter(o=>o.garageId===garage.id)).toHaveLength(3);
    const pending=identities.find(o=>!o.garageId);
    expect(pending).toBeDefined();
    expect((await garages(a.token)).garages.find(g=>g.id===garage.id).free).toBe(0);
    expect(Number((await srv.store.sql`SELECT money FROM players WHERE id=${a.user.id}`)[0].money)).toBe(Number(moneyBefore));
    expect((await own()).balance).toBe(initial-offers.reduce((n,o)=>n+o.heatPrice,0));
    const admin=await call("/admin/economy");
    expect(admin.status).toBe(200);
    expect(admin.value.seasonalSales.reduce((n,r)=>n+r.sold,0)).toBe(4);
    expect(admin.value.seasonalSales.reduce((n,r)=>n+r.pending,0)).toBe(1);
    expect(admin.value.seasonalSales.reduce((n,r)=>n+r.heatSpent,0)).toBe(5300);
    const claimedFull=await call("/api/shop/seasonal/claim",a.token,{sku:pending.id,garageId:garage.id});
    expect(claimedFull.status).toBeGreaterThanOrEqual(400);
    actor.x=garage.x;actor.z=garage.z;
    const blocked=await call("/api/garages/"+encodeURIComponent(garage.id)+"/retrieve",a.token,{vehicleId:pending.vehicleId});
    expect(blocked.status).toBeGreaterThanOrEqual(400);
    const visitor=srv.room.players.get(b.user.id);
    visitor.x=garage.x;visitor.z=garage.z;
    const stolen=await call("/api/garages/"+encodeURIComponent(garage.id)+"/retrieve",b.token,{vehicleId:first.value.owned.vehicleId});
    expect(stolen.status).toBeGreaterThanOrEqual(400);
    visitor.x=0;visitor.z=0;
    async function retrieveAndStore(identity,location) {
      const player=srv.room.players.get(a.user.id);
      player.x=location.x;player.z=location.z;
      const path="/api/garages/"+encodeURIComponent(location.id);
      const result=await call(path+"/retrieve",a.token,{vehicleId:identity.vehicleId,recall:true});
      expect(result.status,JSON.stringify(result.value)).toBe(200);
      expect(result.value.vehicle.id).toBe(identity.vehicleId);
      const live=srv.room.getOwnedVehicleEntity(identity.vehicleId);
      expect(live?.modelId).toBe(identity.id);
      expect(live?.spec?.maxSpeed).toBe(VEHICLE_SPECS[identity.id].maxSpeed);
      srv.room.handleVehicleExit(a.user.id);
      live.x=location.x;live.z=location.z;
      player.x=location.x;player.z=location.z;
      const stored=await call(path+"/store",a.token,{vehicleId:identity.vehicleId});
      expect(stored.status,JSON.stringify(stored.value)).toBe(200);
      expect(stored.value.vehicle.id).toBe(identity.vehicleId);
    }
    for(const identity of identities.filter(o=>o.garageId))await retrieveAndStore(identity,garage);

    // A newly acquired ordinary home bay can receive the pending car. No second
    // HEAT charge; claim remains possible when the season has ended.
    const properties=(await call("/api/properties?regionId="+REGION,a.token)).value;
    const home=properties.properties.find(p=>!p.storyOnly&&p.heatPrice===0&&p.capacity>0);
    expect(home).toBeTruthy();
    const deed=await call("/api/properties/buy",a.token,{regionId:REGION,propertyId:home.id,quoteVersion:home.quoteVersion,idempotencyKey:"seasonal-home"});
    expect(deed.status,JSON.stringify(deed.value)).toBe(200);
    time=Date.parse("2027-01-01T00:00:00Z");
    const replay=await call("/api/shop/seasonal/buy",a.token,payload(offers[0],"seasonal-first-car"));
    expect(replay.status,JSON.stringify(replay.value)).toBe(200);
    expect(replay.value.owned.vehicleId).toBe(first.value.owned.vehicleId);
    const expired=await call("/api/shop/seasonal/buy",b.token,payload(offers[0],"seasonal-expired"));
    expect(expired.status).toBeGreaterThanOrEqual(400);
    const claim=await call("/api/shop/seasonal/claim",a.token,{sku:pending.id,garageId:home.garageId});
    expect(claim.status,JSON.stringify(claim.value)).toBe(200);
    const homeGarage=(await garages(a.token)).garages.find(g=>g.id===home.garageId);
    await retrieveAndStore({...pending,garageId:home.garageId},homeGarage);
    const final=await own();
    expect(final.balance).toBe(initial-offers.reduce((n,o)=>n+o.heatPrice,0));
    ws.close();ws=null;other.close();other=null;await srv.stop();srv=null;
    srv=await boot();ws=await connect(srv,a.token);
    const after=await own();
    expect(after.owned.map(o=>o.vehicleId).sort()).toEqual(identities.map(o=>o.vehicleId).sort());
    const restored=(await garages(a.token)).vehicles.filter(v=>isPremiumVehicle(v.modelId));
    expect(restored).toHaveLength(4);
    expect(after.balance).toBe(final.balance);
    const dest=(await garages(a.token)).garages.find(g=>g.id===home.garageId);
    await retrieveAndStore({...pending,garageId:home.garageId},dest);
  }finally{ws?.close();other?.close();if(srv)await srv.stop();await pg.stop()}
},45000);
