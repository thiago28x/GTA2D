import { expect,test } from "bun:test";
import { createGameServer } from "../index.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { grantHeat } from "../db/heat.js";
import { SHOWROOM_CAR_OFFERS, SHOWROOM_CAR_EDITION, SEASONAL_CAR_OFFERS,SEASONAL_CARS_ENDS_AT } from "../../shared/seasonal-car-offers.js";
import { publicShowroomCars, publicSeasonalCars } from "../services/seasonal-cars.js";
import { VEHICLE_SPECS,isPremiumVehicle } from "../../shared/vehicle-catalog.js";
import { DEALERSHIP_CATALOG } from "../../shared/vehicle-ownership.js";
import { listProperties } from "../../shared/property-catalog.js";
import { heatCatalog } from "../services/heat-catalog.js";

const S=Date.parse("2026-12-23T12:00:00Z"), E=Date.parse(SEASONAL_CARS_ENDS_AT)+60000;
test("Every featured and cash-dealer car has a positive permanent HEAT offer, independently paused and not seasonal stock",()=>{
  expect(SHOWROOM_CAR_OFFERS).toHaveLength(6);
  expect(SEASONAL_CAR_OFFERS).toHaveLength(4);
  for(const o of SHOWROOM_CAR_OFFERS){
    expect(o.edition).toBe(SHOWROOM_CAR_EDITION);
    expect(o.endsAt).toBeNull();expect(o.startsAt).toBeNull();
    expect(o.heatPrice).toBeGreaterThan(0);
    expect(isPremiumVehicle(o.id)).toBe(false);
    expect(o.name).toBe(VEHICLE_SPECS[o.id].name);
  }
  expect(DEALERSHIP_CATALOG.every(c=>SHOWROOM_CAR_OFFERS.some(o=>o.id===c.modelId))).toBe(true);
  expect(publicShowroomCars({now:E,storageReady:true,paused:false}).every(o=>o.available)).toBe(true);
  expect(publicShowroomCars({now:E,storageReady:true,paused:true}).every(o=>o.unavailable==="SALES_PAUSED")).toBe(true);
  expect(publicSeasonalCars({now:E,storageReady:true,paused:false}).every(o=>o.unavailable==="SEASON_ENDED")).toBe(true);
});
test("Regular showroom HEAT buys create real stock vehicles even after Christmas, preserve cash dealer and paint, and survive restart",async()=>{
  const pg=await startDisposablePostgres();let srv,now=S;
  try{
    const boot=()=>createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,trustProxy:false,
      devMode:false,trafficCount:0,seasonalClock:()=>now,cpuSoftCapPct:101,cpuHardCapPct:101});
    srv=await boot();
    const call=async(path,token,body)=>{
      const response=await fetch(srv.url+path,{method:body===undefined?"GET":"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:response.status,value:await response.json()};
    };
    const signup=async name=>(await call("/auth/signup",null,{email:name+"@test.dev",username:name,password:"Password123!"})).value;
    const a=await signup("stock_showroom_a"),b=await signup("stock_showroom_b");
    let sql=srv.store.sql;
    const player=a.user.id,other=b.user.id;
    const owned=async(token=a.token)=>(await call("/api/shop/seasonal/owned",token)).value;
    const buy=(offer,key,token=a.token,extra={})=>call("/api/shop/seasonal/buy",token,{sku:offer.id,quoteVersion:offer.quoteVersion,idempotencyKey:key,...extra});
    const claim=(offer,id,token=a.token)=>call("/api/shop/seasonal/claim",token,{sku:offer.id,garageId:id});
    const sum=SHOWROOM_CAR_OFFERS.reduce((n,o)=>n+o.heatPrice,0);
    const santa=SEASONAL_CAR_OFFERS.find(o=>o.id==="xmas-santas-getaway");
    await grantHeat(sql,player,player,sum+santa.heatPrice-10,"showroom-balance-fixture");
    const start=(await owned()).garages.find(g=>g.free===4);
    const [{money:originalCash}]=await sql`SELECT money FROM players WHERE id=${player}`;
    // Existing regular cash purchase is not silently converted or removed.
    const [cashCar]=await sql`INSERT INTO owned_vehicles(owner_player_id,vehicle_model,kind,status,garage_id,acquisition_type)
      VALUES (${player},'r34Skyline','car','stored',${start.id},'dealership') RETURNING id`;
    for(let i=0;i<2;i++)await sql`INSERT INTO owned_vehicles(owner_player_id,vehicle_model,kind,status,garage_id,acquisition_type)
      VALUES (${player},'redHatchback','car','stored',${start.id},'dealership')`;
    expect((await buy(santa,"seasonal-santa")).status).toBe(200);
    now=E;
    const publicCatalog=(await call("/api/shop/showroom")).value;
    expect(publicCatalog.cars).toHaveLength(6);
    expect(publicCatalog.seasonalCars.every(o=>!o.available)).toBe(true);
    for(const o of SHOWROOM_CAR_OFFERS){
      const c=publicCatalog.cars.find(c=>c.id===o.id);
      expect(c).toMatchObject({heatPrice:o.heatPrice,quoteVersion:o.quoteVersion,color:o.paint,available:true,edition:SHOWROOM_CAR_EDITION,endsAt:null});
      expect(c.cashPrice).toBe(DEALERSHIP_CATALOG.find(d=>d.modelId===o.id)?.price??null);
    }
    const r34=SHOWROOM_CAR_OFFERS.find(o=>o.id==="r34Skyline");
    expect((await buy(r34,"stale-stock-key",a.token,{quoteVersion:"stale"})).value.error).toBe("PRICE_CHANGED");
    expect((await call("/api/shop/buy",a.token,{itemId:r34.id})).value.error).toBe("UNKNOWN_HEAT_ITEM");
    const [first,duplicate]=await Promise.all([buy(r34,"stock-vehicle-first"),buy(r34,"stock-vehicle-duplicate")]);
    expect(first.status).toBe(200);expect(duplicate.status).toBe(200);
    expect(first.value.owned).toMatchObject({id:r34.id,garageId:null,edition:SHOWROOM_CAR_EDITION,heatPaid:r34.heatPrice});
    expect(first.value.owned.vehicleId).not.toBe(String(cashCar.id));
    expect(duplicate.value.owned.vehicleId).toBe(first.value.owned.vehicleId);
    expect((await buy(SHOWROOM_CAR_OFFERS[0],"stock-vehicle-duplicate")).value.error).toBe("IDEMPOTENCY_CONFLICT");
    // Buy remaining lineup while all garages are occupied, without a cash charge.
    for(const offer of SHOWROOM_CAR_OFFERS.filter(o=>o!==r34))expect((await buy(offer,"stock-"+offer.id)).status).toBe(200);
    const state=await owned();
    expect(state.balance).toBe(0);
    expect(state.owned.filter(o=>o.edition===SHOWROOM_CAR_EDITION)).toHaveLength(6);
    expect(state.owned.filter(o=>o.edition===SHOWROOM_CAR_EDITION).every(o=>o.garageId===null)).toBe(true);
    const cars=(await call("/api/vehicles?regionId=vice-key-1",a.token)).value.vehicles;
    expect(cars.find(c=>c.id===String(cashCar.id))).toMatchObject({acquisitionType:"dealership",garageId:start.id});
    expect(cars.find(c=>c.id===first.value.owned.vehicleId)).toMatchObject({acquisitionType:"showroom",garageId:null,modelId:r34.id});
    expect((await claim(r34,start.id)).value.error).toBe("GARAGE_FULL");
    expect((await claim(r34,start.id,b.token)).value.error).toBe("VEHICLE_NOT_FOUND");
    expect((await srv.store.checkoutOwnedVehicle({playerId:player,vehicleId:first.value.owned.vehicleId,garageId:start.id,
      connectionId:"conn_test",roomId:"test",serverInstanceId:"test"})).error).toBe("GARAGE_CLAIM_REQUIRED");
    const home=listProperties(srv.room.map,"vice-key-1").find(p=>!p.storyOnly);
    await sql`INSERT INTO owned_properties(owner_player_id,property_definition_id,region_id,housing_garage_id,housing_source,garage_capacity,cash_paid)
      VALUES (${player},${home.id},'vice-key-1',${home.garageId},'purchase',${home.capacity},5000)`;
    await sql`INSERT INTO player_garages(player_id,garage_id) VALUES (${player},${home.garageId})`;
    const assigned=await claim(r34,home.garageId);
    expect(assigned.value.owned.vehicleId).toBe(first.value.owned.vehicleId);
    expect(assigned.value.owned.garageId).toBe(home.garageId);
    const recolored=await srv.store.applyOwnedResprayTx({playerId:player,vehicleId:first.value.owned.vehicleId,
      price:100,color:"#123456",finish:"stock",idempotencyKey:"stock-respray"});
    expect(recolored).toMatchObject({ok:true,vehicle:{modelId:r34.id,paint:"#123456",acquisitionType:"showroom"}});
    const [{money}]=await sql`SELECT money FROM players WHERE id=${player}`;
    expect(Number(money)).toBe(Number(originalCash)-100);
    const [{amount,charges}]=await sql`SELECT COALESCE(sum(-e.amount),0)::int AS amount,count(*)::int AS charges FROM economy_entries e JOIN economy_transactions t ON t.id=e.transaction_id
      WHERE t.actor_player_id=${player} AND t.reason='showroom_vehicle_purchase'`;
    expect(amount).toBe(sum);expect(charges).toBe(6);
    const admin=(await call("/admin/economy")).value;
    expect(admin.seasonalSales.map(r=>r.id)).toEqual([santa.id]);
    expect(admin.showroomSales.reduce((n,r)=>n+r.sold,0)).toBe(6);
    expect(admin.showroomSales.reduce((n,r)=>n+r.heatSpent,0)).toBe(sum);
    expect(admin.showroomSales.reduce((n,r)=>n+r.pending,0)).toBe(5);
    expect(admin.rows.filter(r=>r.group==="HEAT · showroom cars")).toHaveLength(6);

    // Direct generic accessory buying accepts legacy calls but enforces a
    // submitted expected price before any HEAT ledger mutation.
    await grantHeat(sql,other,other,990,"cosmetic-price-fixture");
    const itemId="vinyl:itasha-ember",price=heatCatalog.get(itemId);
    expect(price).toBe(800);
    for(const expectedHeat of [1,"800",800.1,null]){
      const bad=await call("/api/shop/buy",b.token,{itemId,expectedHeat});
      expect(bad).toMatchObject({status:409,value:{error:"PRICE_CHANGED"}});
    }
    expect((await owned(b.token)).balance).toBe(1000);
    const exact=await call("/api/shop/buy",b.token,{itemId,expectedHeat:price});
    expect(exact).toMatchObject({status:200,value:{balance:200}});
    expect((await call("/api/shop/buy",b.token,{itemId})).value.balance).toBe(200);

    const savedIds=(await owned()).owned.map(o=>o.vehicleId).sort();
    await srv.stop();srv=await boot();sql=srv.store.sql;
    expect((await owned()).owned.map(o=>o.vehicleId).sort()).toEqual(savedIds);
    expect((await buy(r34,"stock-vehicle-first")).value.owned.vehicleId).toBe(first.value.owned.vehicleId);
    expect((await owned()).balance).toBe(0);
  }finally{await srv?.stop();await pg.stop();}
},30000);
