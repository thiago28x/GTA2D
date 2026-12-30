import { expect, test } from "bun:test";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { createGameServer } from "../index.js";
import { grantHeat } from "../db/heat.js";
import { buySeasonalCar } from "../db/seasonal-cars.js";
import { SEASONAL_CAR_OFFERS, SEASONAL_CARS_ENDS_AT, SEASONAL_CARS_STARTS_AT } from "../../shared/seasonal-car-offers.js";
import { publicSeasonalCars } from "../services/seasonal-cars.js";
import { isPremiumVehicle } from "../../shared/vehicle-catalog.js";
import { listProperties } from "../../shared/property-catalog.js";
import { buildEconomyDashboard } from "../services/economy-dashboard.js";

const IN_WINDOW=Date.parse("2026-12-23T08:00:00.000Z");
const [countash,skyline,lowrider,wagon]=SEASONAL_CAR_OFFERS;

test("seasonal offers are HEAT only and UTC-bound, not dev-gated; admin reports same prices",()=>{
  expect(SEASONAL_CAR_OFFERS.map(x=>x.heatPrice)).toEqual([2800,1200,800,500]);
  expect(SEASONAL_CAR_OFFERS.every(x=>isPremiumVehicle(x.id))).toBe(true);
  expect(SEASONAL_CAR_OFFERS.every(x=>!("cashPrice" in x))).toBe(true);
  expect(publicSeasonalCars({storageReady:true,now:Date.parse(SEASONAL_CARS_STARTS_AT),paused:false}).every(x=>x.available)).toBe(true);
  expect(publicSeasonalCars({storageReady:true,now:Date.parse(SEASONAL_CARS_ENDS_AT)-1,paused:false}).every(x=>x.available)).toBe(true);
  expect(publicSeasonalCars({storageReady:true,now:Date.parse(SEASONAL_CARS_ENDS_AT),paused:false}).every(x=>x.unavailable==="SEASON_ENDED")).toBe(true);
  expect(publicSeasonalCars({storageReady:true,now:IN_WINDOW,paused:true}).every(x=>x.unavailable==="SALES_PAUSED")).toBe(true);
  expect(publicSeasonalCars({storageReady:false,now:IN_WINDOW,paused:false}).every(x=>x.unavailable==="POSTGRES_REQUIRED")).toBe(true);
});

test("production-mode showroom buys actual cars atomically using HEAT, collects overflow and survives season shutdown",async()=>{
  const pg=await startDisposablePostgres();
  let srv;
  let now=IN_WINDOW;
  try {
    const boot=()=>createGameServer({
      databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,trustProxy:false,
      devMode:false,trafficCount:0,cpuSoftCapPct:101,cpuHardCapPct:101,
      seasonalClock:()=>now,
    });
    srv=await boot();
    const call=async(path,token,body)=>{
      const r=await fetch(srv.url+path,{method:body===undefined?"GET":"POST",
        headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
        ...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:r.status,value:await r.json(),headers:r.headers};
    };
    const signup=async username=>{
      const r=await call("/auth/signup",null,{email:username+"@test.dev",username,password:"Password123!"});
      expect(r.status).toBe(200);return r.value;
    };
    const a=await signup("seasonal_test_a"),b=await signup("seasonal_test_b");
    const player=a.user.id, other=b.user.id;
    const owned=async(token=a.token)=>(await call("/api/shop/seasonal/owned",token)).value;
    const buy=(offer,key,token=a.token,extra={})=>call("/api/shop/seasonal/buy",token,{sku:offer.id,quoteVersion:offer.quoteVersion,idempotencyKey:key,...extra});
    const claim=(offer,id,token=a.token)=>call("/api/shop/seasonal/claim",token,{sku:offer.id,garageId:id});
    let sql=srv.store.sql;
    const [{money:originalCash}]=await sql`SELECT money FROM players WHERE id=${player}`;
    expect((await owned()).balance).toBe(10);
    expect((await call("/api/shop/seasonal/owned",null)).status).toBe(401);
    expect((await buy(wagon,"anonymous-key",null)).status).toBe(401);
    expect((await buy(wagon,"no-heat-key")).value.error).toBe("INSUFFICIENT_HEAT");
    expect((await buy(wagon,"stale-quote-key",a.token,{quoteVersion:"obsolete"})).value.error).toBe("PRICE_CHANGED");
    expect((await call("/api/shop/buy",a.token,{itemId:wagon.id})).value.error).toBe("UNKNOWN_HEAT_ITEM");
    expect((await call("/api/shop/seasonal/buy",a.token,{sku:"xmas-velvet-kiss",idempotencyKey:"dress-key",quoteVersion:"fake"})).value.error).toBe("INVALID_SEASONAL_ITEM");
    const pub=await call("/api/shop/showroom");
    expect(pub.headers.get("Cache-Control")).toBe("no-store");
    expect(pub.value.seasonalCars.map(o=>o.id)).toEqual(SEASONAL_CAR_OFFERS.map(o=>o.id));
    expect(pub.value.seasonalCars.every(o=>o.available)).toBe(true);
    expect(pub.value).not.toHaveProperty("balance");
    const prices=buildEconomyDashboard({map:srv.room.map,hasWallet:true}).rows.filter(r=>r.group==="HEAT · seasonal cars");
    expect(prices.map(r=>r.heat)).toEqual([2800,1200,800,500]);

    await grantHeat(sql,player,player,5290,"seasonal-test-grant");
    expect((await owned()).balance).toBe(5300);
    const initial=(await owned()).garages;
    const garage=initial.find(g=>g.free===4);
    expect(garage).toBeTruthy();
    // Leave precisely one space, then race two distinct seasonal purchases.
    for(let i=0;i<3;i++)await sql`INSERT INTO owned_vehicles(owner_player_id,vehicle_model,kind,status,garage_id)
      VALUES (${player},'redHatchback','car','stored',${garage.id})`;
    const [first,duplicate,second]=await Promise.all([
      buy(wagon,"wagon-one"),buy(wagon,"wagon-two"),buy(lowrider,"lowrider-one"),
    ]);
    expect(first.status).toBe(200);
    expect(duplicate.status).toBe(200);
    expect(first.value.owned.vehicleId).toBe(duplicate.value.owned.vehicleId);
    expect(second.status).toBe(200);
    const state=await owned();
    expect(state.balance).toBe(4000);
    expect(state.owned).toHaveLength(2);
    expect(state.owned.filter(o=>o.garageId===garage.id)).toHaveLength(1);
    expect(state.owned.filter(o=>o.garageId===null)).toHaveLength(1);
    expect(state.garages.find(g=>g.id===garage.id).free).toBe(0);
    expect((await buy(countash,"wagon-one")).value.error).toBe("IDEMPOTENCY_CONFLICT");
    expect((await buy(countash,"wagon-two")).value.error).toBe("IDEMPOTENCY_CONFLICT");
    const pending=SEASONAL_CAR_OFFERS.find(o=>o.id===state.owned.find(x=>x.garageId===null).id);
    const pendingVehicle=state.owned.find(x=>x.id===pending.id);
    expect((await claim(pending,garage.id)).value.error).toBe("GARAGE_FULL");
    expect((await claim(pending,garage.id,b.token)).value.error).toBe("VEHICLE_NOT_FOUND");
    expect((await srv.store.checkoutOwnedVehicle({playerId:player,vehicleId:pendingVehicle.vehicleId,garageId:garage.id,
      connectionId:"conn_attack",roomId:"attack",serverInstanceId:"attack"})).error).toBe("GARAGE_CLAIM_REQUIRED");
    expect((await srv.store.installOwnedUpgrade({playerId:player,vehicleId:pendingVehicle.vehicleId,
      upgrade:{id:"engine:street",slot:"engine"},clientKey:"pending",requestFingerprint:"pending"})).error).toBe("GARAGE_CLAIM_REQUIRED");
    // Own a legitimate home driveway to claim the complimentary overflow.
    const home=listProperties(srv.room.map,"vice-key-1").find(p=>!p.storyOnly);
    expect(home).toBeTruthy();
    expect((await claim(pending,home.garageId)).value.error).toBe("GARAGE_NOT_OWNED");
    await sql`INSERT INTO owned_properties(owner_player_id,property_definition_id,region_id,housing_garage_id,housing_source,garage_capacity,cash_paid)
      VALUES (${player},${home.id},'vice-key-1',${home.garageId},'purchase',${home.capacity},5000)`;
    await sql`INSERT INTO player_garages(player_id,garage_id) VALUES (${player},${home.garageId})`;
    const claimed=await claim(pending,home.garageId);
    expect(claimed.status).toBe(200);
    expect(claimed.value.owned.vehicleId).toBe(pendingVehicle.vehicleId);
    expect(claimed.value.owned.garageId).toBe(home.garageId);
    expect((await claim(pending,home.garageId)).value.idempotentReplay).toBe(true);
    expect((await owned()).balance).toBe(4000);
    // No way to turn a collectible into another player's car, even via a
    // future direct ownership-transfer operation: the receipt FK is durable.
    // Await Bun's lazy SQL query inside a real promise so the update runs.
    const transfer=async()=>await sql`UPDATE owned_vehicles SET owner_player_id=${other} WHERE id=${pendingVehicle.vehicleId}::uuid`;
    await expect(transfer()).rejects.toThrow(/foreign key/i);
    // Artificial failure after debit but before owned/receipt commit. The
    // entire wallet transaction must roll back, including stats and ledger.
    await sql.unsafe(`CREATE FUNCTION fail_seasonal_car_test() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN
      IF NEW.vehicle_model='xmas-skyline-arctic' THEN RAISE EXCEPTION 'purchase failure test'; END IF; RETURN NEW; END;$$;
      CREATE TRIGGER fail_seasonal_car_test BEFORE INSERT ON owned_vehicles FOR EACH ROW EXECUTE FUNCTION fail_seasonal_car_test();`);
    await expect(buySeasonalCar(sql,player,srv.room.map,{sku:skyline.id,quoteVersion:skyline.quoteVersion,idempotencyKey:"rollback-key"},{clock:()=>now})).rejects.toThrow("purchase failure test");
    await sql.unsafe("DROP TRIGGER fail_seasonal_car_test ON owned_vehicles; DROP FUNCTION fail_seasonal_car_test();");
    expect((await owned()).balance).toBe(4000);
    const [before]=await sql`SELECT count(*)::int AS n FROM economy_transactions WHERE actor_player_id=${player} AND reason='seasonal_vehicle_purchase'`;
    expect(before.n).toBe(2);
    // The two remaining cars exactly exhaust 4,000 HEAT. Both must survive.
    const all=await Promise.all([buy(countash,"countash-yes"),buy(skyline,"rollback-key")]);
    expect(all.every(x=>x.status===200)).toBe(true);
    expect((await owned()).balance).toBe(0);
    const [{cars}]=await sql`SELECT (stats->>'carsBought')::int AS cars FROM players WHERE id=${player}`;
    expect(cars).toBe(4);
    const [{money}]=await sql`SELECT money FROM players WHERE id=${player}`;
    expect(money).toBe(originalCash);
    const [{units,charges}]=await sql`SELECT COALESCE(sum(-e.amount),0)::int AS units,count(*)::int AS charges
      FROM economy_entries e JOIN economy_transactions t ON t.id=e.transaction_id WHERE t.actor_player_id=${player} AND t.reason='seasonal_vehicle_purchase'`;
    expect(units).toBe(5300);expect(charges).toBe(4);
    await grantHeat(sql,other,other,2790,"seasonal-other-grant");
    now=Date.parse(SEASONAL_CARS_ENDS_AT);
    expect((await buy(countash,"expired-new",b.token)).value.error).toBe("SEASON_ENDED");
    expect((await owned(b.token)).balance).toBe(2800);
    expect((await call("/api/shop/seasonal")).value.seasonalCars.every(o=>!o.available)).toBe(true);

    const priorIds=(await owned()).owned.map(x=>x.vehicleId).sort();
    await srv.stop();srv=await boot();sql=srv.store.sql;
    const restored=await owned();
    expect(restored.owned.map(x=>x.vehicleId).sort()).toEqual(priorIds);
    expect((await buy(wagon,"wagon-one")).value.owned.vehicleId).toBe(first.value.owned.vehicleId);
    expect((await buy(wagon,"wagon-two")).value.owned.vehicleId).toBe(first.value.owned.vehicleId);
    expect((await claim(pending,home.garageId)).value.owned.vehicleId).toBe(pendingVehicle.vehicleId);
    expect((await owned()).balance).toBe(0);
  }finally{await srv?.stop();await pg.stop();}
},30000);

test("Play As sees the same inventory but seasonal spending requires isolated test funds",async()=>{
  const pg=await startDisposablePostgres();
  let srv;
  const adminEmail="seasonal_admin@test.dev";
  try {
    const boot=devMode=>createGameServer({
      databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,trustProxy:false,devMode,
      serverVersion:{release:null},adminEmails:[adminEmail],trafficCount:0,seasonalClock:()=>IN_WINDOW,
    });
    srv=await boot(true);
    const call=async(path,token,body)=>{
      const r=await fetch(srv.url+path,{method:body===undefined?"GET":"POST",
        headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
        ...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:r.status,value:await r.json()};
    };
    const signup=async(username,email)=>{
      const r=await call("/auth/signup",null,{email,username,password:"Password123!"});
      expect(r.status).toBe(200);return r.value;
    };
    const admin=await signup("seasonal_admin",adminEmail);
    const tester=await signup("seasonal_playas","seasonal_playas@test.local");
    const real=await signup("seasonal_real","seasonal_real@test.dev");
    const clean=await signup("seasonal_clean","seasonal_clean@test.local");
    const playAs=async profile=>{
      const r=await call("/admin/users/"+profile.user.id+"/login-as",admin.token,{});
      expect(r.status).toBe(200);expect(r.value.user.isImpersonation).toBe(true);return r.value.token;
    };
    expect(tester.user.isTest).toBe(true);
    expect(real.user.isTest).toBe(false);
    const testToken=await playAs(tester),realToken=await playAs(real),cleanToken=await playAs(clean);
    let sql=srv.store.sql;
    await grantHeat(sql,admin.user.id,tester.user.id,1290,"seasonal-playas-grant");
    const wallet=await call("/api/shop/wallet",testToken);
    expect(wallet.status).toBe(200);
    expect(wallet.value).toMatchObject({balance:1300,checkoutEnabled:false,dailyReward:null});
    expect((await call("/api/shop/seasonal/owned",testToken)).value.balance).toBe(1300);
    const buy=(offer,token,key)=>call("/api/shop/seasonal/buy",token,{sku:offer.id,quoteVersion:offer.quoteVersion,idempotencyKey:key});
    expect((await buy(wagon,testToken,"playas-buy-wagon")).value.balance).toBe(800);
    expect((await call("/api/shop/buy",testToken,{itemId:"vinyl:itasha-ember"})).value.error).toBe("IMPERSONATION_FORBIDDEN");
    expect((await call("/api/shop/checkout",testToken,{heat:500,idempotencyKey:"playas-checkout"})).value.error).toBe("IMPERSONATION_FORBIDDEN");
    expect((await buy(wagon,realToken,"playas-real-refused")).value.error).toBe("IMPERSONATION_FORBIDDEN");
    const regular=(await call("/api/shop/wallet",real.token)).value;
    expect((await call("/api/shop/wallet",realToken)).value).toMatchObject({
      balance:regular.balance,cash:regular.cash,owned:regular.owned,checkoutEnabled:false,dailyReward:null,
    });
    expect((await call("/api/shop/seasonal/owned",realToken)).value).toEqual((await call("/api/shop/seasonal/owned",real.token)).value);
    // Pending payments freeze test spending without hiding owned items.
    await sql`INSERT INTO payment_orders(player_id,client_key,heat,cents)
      VALUES (${tester.user.id},'pending-unknown',500,499)`;
    expect((await call("/api/shop/wallet",testToken)).value.balance).toBe(800);
    const inventory=(await call("/api/shop/seasonal/owned",testToken)).value;
    expect(inventory.owned).toHaveLength(1);
    const car=inventory.owned[0],garageId=car.garageId??inventory.garages.find(g=>g.free>0).id;
    const claim={sku:car.id,garageId};
    expect((await call("/api/shop/seasonal/claim",realToken,claim)).value.error).toBe("VEHICLE_NOT_FOUND");
    expect((await call("/api/shop/seasonal/claim",testToken,claim)).value.owned).toMatchObject({vehicleId:car.vehicleId,garageId});
    expect((await buy(lowrider,testToken,"playas-lowrider")).value.error).toBe("IMPERSONATION_FORBIDDEN");
    await sql`UPDATE payment_orders SET live_mode=true,paid_at=now() WHERE player_id=${tester.user.id} AND client_key='pending-unknown'`;
    expect((await buy(lowrider,testToken,"playas-lowrider")).status).toBe(403);
    // Production allows inventory access but never test spending.
    await srv.stop();srv=await boot(false);
    expect((await call("/api/shop/seasonal/owned",cleanToken)).status).toBe(200);
    expect((await call("/api/shop/wallet",cleanToken)).value).toMatchObject({checkoutEnabled:false,dailyReward:null});
    expect((await buy(wagon,cleanToken,"no-live-spend")).value.error).toBe("IMPERSONATION_FORBIDDEN");
  }finally{await srv?.stop();await pg.stop();}
},30000);
