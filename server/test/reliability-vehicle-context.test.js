import {test,expect} from "bun:test";
import {createVehicleOwnershipService} from "../../shared/vehicle-ownership-service.js";
import {extractDealershipsFromMap,extractGaragesFromMap} from "../../shared/vehicle-ownership.js";
import {createGarageRoutes} from "../http/garage-routes.js";
import {loadRegionMap} from "../world/map-loader.js";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";

function fixture(){
  const map=loadRegionMap();
  const dealership=extractDealershipsFromMap(map)[0];
  const garage=extractGaragesFromMap(map).find(g=>!g.garage.buyable);
  const p={id:"p",x:dealership.x,z:dealership.z};
  const room={map,players:new Map([[p.id,p]]),syncPlayerMoney(){}};
  let live={roomId:"r",connectionId:"first",room};
  let calls=0;
  const store={getAccessibleGarageConfig:async(_,__,config)=>config,buyVehicle:async()=>{
    calls++;return{ok:true,money:100,vehicle:{id:crypto.randomUUID()}};
  }};
  const service=createVehicleOwnershipService({store,serverInstanceId:"server-fixture",getLiveSession:()=>live});
  return {p,room,garage,dealership,service,store,get calls(){return calls;},reconnect:()=>{live={...live,connectionId:"replacement"};},
    buy:clientKey=>service.buyFromDealership({playerId:p.id,dealershipId:dealership.id,garageId:garage.id,modelId:"redHatchback",clientKey})};
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};

test("queued vehicle purchase checks current actor and location after a delayed prior operation",async()=>{
  const f=fixture();
  const started=deferred(),release=deferred();
  const buy=f.store.buyVehicle;
  f.store.buyVehicle=async(...args)=>{started.resolve();await release.promise;return buy(...args);};
  const first=f.buy("first-buy");await started.promise;
  const waiting=f.buy("queued-buy");
  // Let the second request reach its owner lock before moving.
  await Promise.resolve();await Promise.resolve();
  f.p.x+=1000;
  release.resolve();
  expect((await first).ok).toBe(true);
  expect((await waiting).error).toBe("TOO_FAR");
  expect(f.calls).toBe(1);
});

test("a delayed purchase cannot apply to a replacement connection",async()=>{
  const f=fixture(),gate=deferred(),reading=deferred();
  const get=f.store.getAccessibleGarageConfig;
  f.store.getAccessibleGarageConfig=async(...args)=>{reading.resolve();await gate.promise;return get(...args);};
  const stale=f.buy("delayed-buy");await reading.promise;
  f.reconnect();gate.resolve();
  expect((await stale).error).toBe("SESSION_CLOSED");
  expect(f.calls).toBe(0);
  f.p.pendingRespawn=true;
  expect((await f.buy("respawn-buy")).error).toBe("PLAYER_BUSY");
});

test("malformed garage and owned vehicle identifiers produce safe not-found responses",async()=>{
  const f=fixture();
  const pg=await startDisposablePostgres();
  const db=createStore({databaseUrl:pg.databaseUrl});
  try{
    await db.init();
    expect(await db.getOwnedVehicle("not-a-uuid")).toBeNull();
    const handle=createGarageRoutes({auth:{authenticate:async()=>({id:f.p.id})},vehicleService:f.service,store:db});
    const request=async(path,body)=>{
      const url=new URL("https://example.invalid"+path);
      const r=await handle(new Request(url,{method:"POST",headers:{authorization:"Bearer synthetic"},body:JSON.stringify(body)}),url,{});
      return {status:r.status,...await r.json()};
    };
    expect(await request("/api/vehicles/%E0%A4%A/upgrade",{garageId:f.garage.id,idempotencyKey:"fixture-upgrade"}))
      .toMatchObject({status:404,error:"VEHICLE_NOT_FOUND"});
    expect(await request("/api/garages/%E0%A4%A/buy",{idempotencyKey:"fixture-garage"}))
      .toMatchObject({status:404,error:"GARAGE_NOT_FOUND"});
    expect(await request("/api/garages/"+f.garage.id+"/retrieve",{vehicleId:"not-a-uuid"}))
      .toMatchObject({status:404,error:"VEHICLE_NOT_FOUND"});
  }finally{await db.close();await pg.stop();}
},30000);
