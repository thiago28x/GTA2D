import {expect,test} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {vehicleRetailPrice,STREET_CASH_DAILY_CAP} from "../../shared/economy-balance.js";
import {DEALERSHIP_CATALOG} from "../../shared/vehicle-ownership.js";
import {VEHICLE_SPECS} from "../../shared/vehicle-catalog.js";
import {getOption} from "../../auto-shop/catalog.js";
import {readEconomyFlow,summarizeCashFlow} from "../services/economy-flow.js";
import {buildEconomyDashboard} from "../services/economy-dashboard.js";
import {listProperties} from "../../shared/property-catalog.js";
import map from "../../data/island-maps/vice-key-1.json" with {type:"json"};

test("price ladder preserves accessibility and scales continuously beyond current inventory",()=>{
  expect(DEALERSHIP_CATALOG.map(c=>c.price)).toEqual([400,3800,16500]);
  for(const c of DEALERSHIP_CATALOG)expect(c.price).toBe(vehicleRetailPrice(VEHICLE_SPECS[c.modelId].price));
  expect(vehicleRetailPrice(1_000_000)).toBe(100_000);
  expect(vehicleRetailPrice(3_000_000)).toBe(300_000);
  expect(vehicleRetailPrice(9_000_000)).toBe(900_000);
  expect(vehicleRetailPrice(null)).toBeNull();
  expect(vehicleRetailPrice(0)).toBeNull();
  const prices=Array.from({length:1000},(_,i)=>vehicleRetailPrice((i+1)*3001));
  expect(prices.every((p,i)=>!i||p>=prices[i-1])).toBe(true);
  for(const id of ["engine","turbo","brakes","armor","gearbox"]){
    const [a,b,c]=["street","sport","race"].map(t=>getOption(id,t).price);
    expect(a).toBeLessThan(b);expect(b).toBeLessThan(c);
    expect(a).toBeLessThanOrEqual(2000);
  }
  expect(getOption("engine","street").price).toBe(1000);
  expect(getOption("brakes","street").price).toBe(600);
  expect(getOption("turbo","street").price).toBe(2000);
  const report=buildEconomyDashboard({map});
  for(const p of report.rows.filter(r=>r.group==="Cars · future retail")){
    expect(p.state).toBe("Projection");expect(p.cash).toBe(vehicleRetailPrice(VEHICLE_SPECS[p.id].price));
  }
  const homes=listProperties(map);
  expect(homes.some(p=>!p.heatPrice&&!p.storyOnly&&p.capacity===2&&p.cashPrice===18000)).toBe(true);
});

async function exercisePickupCap(store,id) {
  await store.loadOrCreatePlayer({id,username:id,spawn:{x:0,z:0,heading:0},vehicleModel:"redHatchback"});
  let index=0;
  const pickup=(pickupId,regionId="vice-key-1",amount=100)=>store.applyEconomyTx({
    playerId:id,idempotencyKey:"cash-test-"+id+"-"+(++index),deltaMoney:amount,reason:"pickup_money",meta:{pickupId,regionId}
  });
  const concurrent=await Promise.all([pickup("same"),pickup("same")]);
  expect(concurrent.filter(r=>r.ok)).toHaveLength(1);
  expect(concurrent.find(r=>!r.ok).error).toBe("PICKUP_COOLDOWN");
  // Identically named markers on distinct islands are separately valid, but
  // the budget is shared across all islands and across rooms.
  expect((await pickup("same","mangrove-bay-2")).ok).toBe(true);
  for(let i=2;i<STREET_CASH_DAILY_CAP/100;i++)expect((await pickup("other"+i)).ok).toBe(true);
  expect((await pickup("overflow","rust-harbor-3")).error).toBe("PICKUP_DAILY_LIMIT");
  const job=await store.applyEconomyTx({playerId:id,idempotencyKey:"job:"+id,deltaMoney:400,reason:"mission_reward"});
  expect(job.ok).toBe(true);expect(job.money).toBe(500+STREET_CASH_DAILY_CAP+400);
  return pickup;
}
test("pickup allowance is separate from legitimate repeatable jobs (memory)",async()=>{
  const store=createStore();await store.init();
  try{await exercisePickupCap(store,"memory-eco");}finally{await store.close();}
});
test("pickup allowance survives durable reconnects and admin telemetry separates actual sources/sinks",async()=>{
  const pg=await startDisposablePostgres();let store;
  try{
    store=createStore({databaseUrl:pg.databaseUrl});await store.init();
    await exercisePickupCap(store,"pg-eco");
    await store.applyEconomyTx({playerId:"pg-eco",idempotencyKey:"meal",deltaMoney:-20,reason:"interior_diner_meal"});
    await store.applyEconomyTx({playerId:"pg-eco",idempotencyKey:"stake",deltaMoney:-100,reason:"challenge_stake"});
    await store.applyEconomyTx({playerId:"pg-eco",idempotencyKey:"refund",deltaMoney:100,reason:"challenge_refund"});
    const flow=await readEconomyFlow(store.sql);
    expect(flow.created).toBe(STREET_CASH_DAILY_CAP+400);
    expect(flow.spent).toBe(20);expect(flow.transferNet).toBe(0);
    expect(flow.gameplayNet).toBe(STREET_CASH_DAILY_CAP+380);
    expect(flow).not.toHaveProperty("playerId");
    await store.close();store=createStore({databaseUrl:pg.databaseUrl});await store.init();
    const blocked=await store.applyEconomyTx({playerId:"pg-eco",idempotencyKey:"reconnect-overflow",deltaMoney:50,reason:"pickup_money",meta:{pickupId:"new",regionId:"vice-key-1"}});
    expect(blocked.error).toBe("PICKUP_DAILY_LIMIT");
    await store.sql`UPDATE economy_ledger SET created_at=now()-interval '25 hours' WHERE player_id='pg-eco' AND reason='pickup_money'`;
    expect((await store.applyEconomyTx({playerId:"pg-eco",idempotencyKey:"next-day",deltaMoney:100,reason:"pickup_money",meta:{pickupId:"new",regionId:"vice-key-1"}})).ok).toBe(true);
  }finally{await store?.close();await pg.stop();}
},30000);
test("escrow and other unclassified ledger flows never inflate the reported earned cash",()=>{
 const result=summarizeCashFlow([{reason:"mission_reward",incoming:400,outgoing:0,count:1},{reason:"challenge_refund",incoming:100,outgoing:0,count:1},{reason:"test_grant",incoming:500,outgoing:0,count:1}]);
 expect(result.created).toBe(400);expect(result.transferNet).toBe(100);expect(result.otherNet).toBe(500);
});

test("moderately active free player reaches trailer around session six even with an early upgrade",()=>{
  // Calibration scenario, not elapsed-session telemetry.
  const first=listProperties(map).find(p=>!p.storyOnly&&p.modelId==="trailer_gulfstream");
  const incomePerSession=4*400-20-100;
  const after=(sessions,fares=4)=>500-400+sessions*(fares*400-20-100)-getOption("engine","street").price-getOption("brakes","street").price;
  expect(after(4)).toBeLessThan(first.cashPrice);
  expect(after(6)).toBeGreaterThanOrEqual(first.cashPrice);
  expect(after(6,2)).toBeLessThan(first.cashPrice);
  expect(incomePerSession).toBe(1480);
});

test("the smallest paid HEAT pack or 20 free login days can unlock a complete cosmetic",async()=>{
  const {heatCatalog}=await import("../services/heat-catalog.js");
  const {packs}=await import("../services/heat-payments.js");
  expect(heatCatalog.get("decal:vice-flamingo")).toBe(200);
  expect(Math.min(...packs.map(p=>p.heat))).toBe(200);
  expect(heatCatalog.get("decal:salty-parrot")).toBe(300);
  expect(heatCatalog.get("vinyl:itasha-ember")).toBe(800);
});
