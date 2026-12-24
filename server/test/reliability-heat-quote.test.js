import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {createShopRoutes} from "../http/shop-routes.js";
import {packs} from "../services/heat-payments.js";

test("HEAT stale displayed price rejects before any order/provider call and original receipt retry remains identical",async()=>{
  const pg=await startDisposablePostgres(),store=createStore({databaseUrl:pg.databaseUrl});
  try{
    await store.init();
    const player="heat-quote-fixture";
    await store.sql`INSERT INTO players(id,username) VALUES(${player},'Heat Quote Fixture')`;
    const pack=packs[0],key="price-fixture-key",sessions=new Map(),attempts=[];
    const provider={origin:"http://127.0.0.1",stripe:{checkout:{sessions:{create:async(body,opts)=>{
      attempts.push({body,key:opts.idempotencyKey});
      if(!sessions.has(opts.idempotencyKey))sessions.set(opts.idempotencyKey,{id:"cs_fixture_"+sessions.size,url:"https://checkout.stripe.com/test-fixture",livemode:false});
      return sessions.get(opts.idempotencyKey);
    }}}}};
    const routes=createShopRoutes({store,provider,auth:{authenticate:async()=>({id:player})}});
    const post=async body=>{
      const request=new Request("http://localhost/api/shop/checkout",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer fixture"},body:JSON.stringify({heat:pack.heat,idempotencyKey:key,...body})});
      const response=await routes(request,new URL(request.url),{},true);
      return {status:response.status,...await response.json()};
    };
    for(const expectedCents of [pack.cents-1,String(pack.cents),null]){
      expect(await post({expectedCents})).toMatchObject({status:409,error:"PRICE_CHANGED"});
    }
    expect(attempts).toHaveLength(0);
    expect((await store.sql`SELECT id FROM payment_orders WHERE player_id=${player}`)).toEqual([]);
    const paid=await post({expectedCents:pack.cents});
    expect(paid.status).toBe(200);
    expect(attempts[0].body.line_items[0].price_data.unit_amount).toBe(pack.cents);
    expect(await post({expectedCents:pack.cents+1})).toMatchObject({status:409,error:"PRICE_CHANGED"});
    expect(attempts).toHaveLength(1);
    const replay=await post({expectedCents:pack.cents});
    expect(replay.orderId).toBe(paid.orderId);
    const legacy=await post({});
    expect(legacy.orderId).toBe(paid.orderId);
    expect(sessions.size).toBe(1);expect(new Set(attempts.map(a=>a.key)).size).toBe(1);
    const rows=await store.sql`SELECT cents,heat FROM payment_orders WHERE player_id=${player}`;
    expect(rows).toEqual([{cents:pack.cents,heat:pack.heat}]);
  }finally{await store.close();await pg.stop();}
},15000);
