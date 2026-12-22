import { expect,test } from "bun:test";
import { createPropertyRoutes,housingPlaytestFlags } from "../http/property-routes.js";
import { createStore } from "../db/store.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { loadRegionMap } from "../world/map-loader.js";

test("housing is on by default in dev, including remote dev, but stays off in production",()=>{
  const cfg={host:"127.0.0.1",trustProxy:false,devMode:true,databaseUrl:"postgresql://localhost:5432/game"};
  const flags=(over={},env={},sql={},version={})=>housingPlaytestFlags({...cfg,...over},{sql},env,version);
  expect(flags()).toEqual({purchaseEnabled:true,premiumEnabled:true});
  expect(flags({host:"0.0.0.0",trustProxy:true,databaseUrl:"postgresql://db.example/game"})).toEqual({purchaseEnabled:true,premiumEnabled:true});
  expect(flags({},{STRIPE_SECRET_KEY:"sk_test_fixture"}).premiumEnabled).toBe(true);
  expect(flags({},{STRIPE_SECRET_KEY:"sk_live_fixture"})).toEqual({purchaseEnabled:true,premiumEnabled:false});
  expect(flags({devMode:false})).toEqual({purchaseEnabled:false,premiumEnabled:false});
  expect(flags({},{NODE_ENV:"production"}).purchaseEnabled).toBe(false);
  expect(flags({},{},null).purchaseEnabled).toBe(false);
  expect(flags({},{},{},{release:"v12"}).purchaseEnabled).toBe(false);
});

test("property routes authenticate, ignore client prices and reconcile awarded deeds across regions",async()=>{
  const pg=await startDisposablePostgres(),store=createStore({databaseUrl:pg.databaseUrl});
  try {
    await store.init();
    const sql=store.sql;
    await sql`INSERT INTO players(id,username,money) VALUES('test','testbuyer',100000)`;
    let moneySyncs=0;
    const handler=createPropertyRoutes({auth:{authenticate:async token=>token==="real"?{id:"test"}:token==="as"?{id:"test",isImpersonation:true}:null},
      store, readMap:loadRegionMap, syncMoney:()=>{moneySyncs++}});
    const req=async(path,{token="real",body,local=true}={})=>{
      const url=new URL(path,"http://localhost");
      const r=await handler(new Request(url,{method:body===undefined?"GET":"POST",headers:{authorization:"Bearer "+token},
        ...(body===undefined?{}:{body:JSON.stringify(body)})}),url,{},local);
      return {status:r.status,body:await r.json(),cache:r.headers.get("cache-control")};
    };
    const list="/api/properties",buy="/api/properties/buy";
    expect((await req(list,{token:"expired"})).status).toBe(401);
    expect((await req(list,{token:"as"})).body.purchaseEnabled).toBe(false);
    expect((await req(buy,{token:"as",body:{}})).status).toBe(403);
    expect((await req(list+"?regionId=constructor")).status).toBe(404);
    const off=await req(list);
    expect(off.body.purchaseEnabled).toBe(false);
    expect(off.cache).toContain("no-store");
    expect((await req(buy,{body:{}})).status).toBe(403);
    store.housingPlaytest=store.housingPremiumPlaytest=true;
    expect((await req(list,{token:"as"})).body.purchaseEnabled).toBe(true);
    expect((await req(buy,{body:{},local:false})).status).toBe(400);
    const other="/api/properties?regionId=mangrove-bay-2";
    const before=await req(other);
    expect(before.body).toMatchObject({properties:[],deeds:[],totalCapacity:4,publicCapacity:4});
    await store.saveMissionProgress("test","pay_redban","succeeded",{homeId:"vk-lot-15"});
    const granted=await req(other);
    expect(granted.body.totalCapacity).toBe(5);
    expect(granted.body.deeds[0]).toMatchObject({regionId:"vice-key-1",source:"story",used:0,capacity:1});
    expect((await req(other)).body.deeds.length).toBe(1);
    const fill=off.body.properties.find(x=>x.cashPrice>0 && x.heatPrice===0);
    const order={regionId:fill.regionId,propertyId:fill.id,quoteVersion:fill.quoteVersion,idempotencyKey:"valid-fixture-key"};
    expect((await req(buy,{body:{...order,regionId:{toString:3}}})).status).toBe(400);
    expect((await req(buy,{body:{...order,propertyId:"travis"}})).status).toBe(404);
    expect((await req(buy,{body:{...order,quoteVersion:"old"}})).status).toBe(409);
    expect((await req(buy,{body:{...order,idempotencyKey:""}})).status).toBe(400);
    const result=await req(buy,{token:"as",body:{...order,cashPrice:0,capacity:100,heatPrice:0},local:false});
    expect(result.body).toMatchObject({ok:true,money:100000-fill.cashPrice,deed:{capacity:fill.capacity,cashPaid:fill.cashPrice}});
    expect((await req(buy,{body:order})).body).toMatchObject({ok:true,idempotentReplay:true});
    expect(moneySyncs).toBe(2);
    expect((await req(other)).body.totalCapacity).toBe(5+fill.capacity);
    store.housingPremiumPlaytest=false;
    const lux=off.body.properties.find(x=>x.heatPrice>0);
    expect((await req(buy,{body:{...order,propertyId:lux.id,quoteVersion:lux.quoteVersion}})).body.error).toBe("PREMIUM_DISABLED");
  } finally {await store.close();await pg.stop()}
},30000);
