import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {createWaifuRoutes} from "../http/waifu-routes.js";
import {createWaifuPush} from "../services/waifu-push.js";

const A="waifu-smoke-a", B="waifu-smoke-b", kandy="companion:kandy", peaches="companion:peaches";
const base="http://127.0.0.1/api/waifus/";
test("Waifu trial, earned contact privacy, restart, subscription and push isolation",async()=>{
  const pg=await startDisposablePostgres();
  let store,route;
  try {
    store=createStore({databaseUrl:pg.databaseUrl});await store.init();
    let sql=store.sql;
    await sql`INSERT INTO players(id,username) VALUES (${A},'Alice'),(${B},'Bea')`;
    // Exercise the actual gameplay store write, not hand-authored JSONB.
    const ride=npcId=>({npcId,flags:{companionRide:true},memories:["First ride"]});
    await store.saveNpcState(A,ride(kandy));
    await store.saveNpcState(B,{npcId:peaches,flags:{companionRide:false}});
    const [real]=await sql`SELECT jsonb_typeof(state) AS kind,state->'flags'->'companionRide' AS ride FROM npc_relationships WHERE player_id=${A} AND npc_id=${kandy}`;
    expect(real).toEqual({kind:"object",ride:true});
    // Exact older Bun SQL binding (no ::text::jsonb) creates a JSONB string.
    await sql`INSERT INTO npc_relationships(player_id,npc_id,state,updated_at)
      VALUES (${A},${peaches},${JSON.stringify(ride(peaches))},'2026-12-01T00:00:00Z'),
      (${A},'corrupt-legacy',to_jsonb('not-json'::text),'2026-12-01T00:00:00Z')`;
    const [legacy]=await sql`SELECT jsonb_typeof(state) AS kind FROM npc_relationships WHERE player_id=${A} AND npc_id=${peaches}`;
    expect(legacy.kind).toBe("string");
    expect((await store.getNpcStates(A)).map(s=>s.npcId).sort()).toEqual([kandy,peaches].sort());
    let generated=0, slow=false, resolver;
    const generate=async()=>{generated++;if(slow)await new Promise(r=>{resolver=r});return "Mocked, short reply.";};
    let sub=null, session=null, providerCalls=0, webhookEvent=null;
    const stripe={
      prices:{retrieve:async id=>{providerCalls++;return {id,active:true,livemode:false,currency:"usd",unit_amount:399,recurring:{interval:"month",interval_count:1,usage_type:"licensed"},billing_scheme:"per_unit"}}},
      customers:{create:async ()=>({id:"cus_fixture"})},
      subscriptions:{list:async function*(){providerCalls++;if(sub)yield sub;}},
      checkout:{sessions:{
        retrieve:async ()=>session,
        list:async ()=>({data:session?[session]:[]}),
        create:async ()=>session={id:"cs_fixture",customer:"cus_fixture",mode:"subscription",metadata:{product:"turbovice_waifu"},status:"open",url:"https://checkout.stripe.com/c/pay/test-fixture"},
      }},
      billingPortal:{sessions:{create:async ()=>({url:"https://billing.stripe.com/p/session/test-fixture"})}},
      webhooks:{constructEventAsync:async (_,sig)=>{if(sig!=="mock-valid")throw Error();return webhookEvent;}}
    };
    const opts={auth:{authenticate:async token=>token===A?{id:A}:token===B?{id:B}:token==="as"?{id:A,isImpersonation:true}:null},
      env:{WAIFU_ENABLED:"1"},overrides:{ai:{budgetMicros:500000},generate,billing:{stripe,secret:"fixture",price:"price_fixture",portalConfig:"bpc_fixture",live:false,origin:"http://127.0.0.1"},push:{subject:"mailto:test@example.test",publicKey:"A".repeat(87),privateKey:"B".repeat(43)},deliver:async()=>{}}};
    const boot=()=>createWaifuRoutes({...opts,store});
    route=boot();
    const call=async(action,token=A,body,extra={})=>{
      const url=new URL(base+action),res=await route.handle(new Request(url,{method:body===undefined?"GET":"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json",...extra},...(body===undefined?{}:{body:JSON.stringify(body)})}),url,{});
      return {status:res.status,...await res.json()};
    };
    const send=(npc=kandy,id=crypto.randomUUID(),token=A)=>call("send",token,{npc,id,text:"Hi",locale:"en"});
    expect((await call("status",A)).threads.map(t=>t.id)).toEqual(expect.arrayContaining([kandy,peaches]));
    expect((await call("status",B)).threads).toEqual([]);
    expect((await call("history?npc="+encodeURIComponent(kandy),B)).error).toBe("WAIFU_CONTACT_LOCKED");
    expect((await send(kandy,crypto.randomUUID(),B)).error).toBe("WAIFU_CONSENT_REQUIRED");
    const as=await call("status","as");
    expect(as).toMatchObject({status:200,billingReady:false,pushKey:null});
    expect(as.threads.map(t=>t.id)).toEqual(expect.arrayContaining([kandy,peaches]));
    for(const action of ["checkout","portal","push/on","push/off"])
      expect((await call(action,"as",{})).status).toBe(403);
    expect((await call("checkout",A,{})).error).toBe("WAIFU_CONSENT_REQUIRED");
    expect((await call("settings",A,{consent:true})).ok).toBe(true);
    expect((await call("settings",B,{consent:true})).ok).toBe(true);
    expect((await send(kandy,crypto.randomUUID(),B)).error).toBe("WAIFU_CONTACT_LOCKED");
    expect((await call("checkout",B,{})).error).toBe("WAIFU_CONTACT_LOCKED");
    expect((await call("settings",A,{proactive:true})).error).toBe("WAIFU_PAID_REQUIRED");
    // The rate cap is intentional; space out historical request timestamps to
    // model separate minutes without sleeping or touching the wall clock.
    for(let i=0;i<9;i++){
      expect((await send(i%2?kandy:peaches,crypto.randomUUID(),i===0?"as":A)).ok).toBe(true);
      await sql`UPDATE waifu_requests SET created_at=now()-INTERVAL '2 minutes' WHERE player_id=${A}`;
    }
    expect((await call("status",A)).remaining).toBe(1);
    slow=true;const finalId=crypto.randomUUID(),final=send(kandy,finalId);
    while(!resolver)await Bun.sleep(5);
    const racing=await send(peaches);
    expect(racing.error).toBe("WAIFU_DEMO_USED");
    expect((await send(kandy,finalId)).error).toBe("WAIFU_PENDING");
    resolver();expect((await final).ok).toBe(true);slow=false;
    expect((await call("status",A)).remaining).toBe(0);
    expect((await send(peaches)).error).toBe("WAIFU_DEMO_USED");
    expect(generated).toBe(10);
    expect((await send(kandy,finalId)).replay).toBe(true);
    route.stop();await store.close();
    store=createStore({databaseUrl:pg.databaseUrl});await store.init();sql=store.sql;route=boot();
    const [repaired]=await sql`SELECT state, jsonb_typeof(state) AS kind,updated_at FROM npc_relationships WHERE player_id=${A} AND npc_id=${peaches}`;
    expect(repaired.kind).toBe("object");
    expect(repaired.state).toEqual(ride(peaches));
    expect(new Date(repaired.updated_at).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    const [corrupt]=await sql`SELECT state FROM npc_relationships WHERE player_id=${A} AND npc_id='corrupt-legacy'`;
    expect(corrupt.state).toBe("not-json");
    await store.init(); // Entire migration sequence reruns without changing history/quota.
    expect((await store.getNpcStates(A)).map(s=>s.npcId).sort()).toEqual([kandy,peaches].sort());
    expect((await call("status",A)).remaining).toBe(0);
    expect((await send(kandy,finalId)).replay).toBe(true);
    expect(generated).toBe(10);
    expect((await call("history?npc="+encodeURIComponent(kandy),A)).messages.length).toBe(10);
    expect((await call("history?npc="+encodeURIComponent(kandy),B)).status).toBe(403);
    const checkout=await call("checkout",A,{});
    expect(checkout.url).toContain("checkout.stripe.com");
    expect((await call("checkout",A,{})).url).toBe(checkout.url);
    expect((await call("status?billing=1",A)).paid).toBe(false);
    expect((await send(peaches)).error).toBe("WAIFU_DEMO_USED");
    sub={id:"sub_fixture",customer:"cus_fixture",livemode:false,status:"active",metadata:{product:"wrong",player:A},
      items:{data:[{price:{id:"price_fixture"},quantity:1,current_period_end:Math.floor(Date.now()/1000)+3600}]},latest_invoice:{status:"paid"}};
    webhookEvent={id:"evt_wrong",type:"customer.subscription.updated",livemode:false,data:{object:{customer:"cus_fixture"}}};
    expect((await call("webhook","none",{},{"stripe-signature":"invalid"})).error).toBe("WAIFU_BAD_SIGNATURE");
    expect((await call("webhook","none",{},{"stripe-signature":"mock-valid"})).ok).toBe(true);
    expect((await call("status",A)).paid).toBe(false);
    sub.metadata.product="turbovice_waifu";webhookEvent.id="evt_paid";const before=providerCalls;
    expect((await call("webhook","none",{},{"stripe-signature":"mock-valid"})).ok).toBe(true);
    const after=providerCalls;expect(after).toBeGreaterThan(before);
    expect((await call("webhook","none",{},{"stripe-signature":"mock-valid"})).ok).toBe(true);
    expect(providerCalls).toBe(after);
    expect((await call("status",A)).paid).toBe(true);
    expect((await call("checkout",A,{})).error).toBe("WAIFU_USE_PORTAL");
    expect((await send(peaches)).ok).toBe(true);
    expect((await call("settings",A,{proactive:true})).ok).toBe(true);
    let delivered=0;
    const push=createWaifuPush({sql,config:opts.overrides.push,deliver:async()=>{delivered++}});
    const device={endpoint:"https://fcm.googleapis.com/fcm/send/mock-token",keys:{p256dh:"C".repeat(87),auth:"D".repeat(22)}};
    expect((await push.subscribe(A,device)).ok).toBe(true);
    await push.notify(A,kandy,"en");expect(delivered).toBe(1);
    await push.unsubscribe(B,{endpoint:device.endpoint});
    expect((await push.subscribe(B,{...device,keys:{p256dh:"E".repeat(87),auth:"F".repeat(22)}})).error).toBe("WAIFU_BAD_REQUEST");
    await push.notify(A,kandy,"en");expect(delivered).toBe(2);
    sub.status="canceled";webhookEvent.id="evt_cancel";
    expect((await call("webhook","none",{},{"stripe-signature":"mock-valid"})).ok).toBe(true);
    expect((await call("status",A)).paid).toBe(false);
    expect((await send(peaches)).error).toBe("WAIFU_DEMO_USED");
    await push.notify(A,kandy,"en");expect(delivered).toBe(2);
  }finally{route?.stop();await store?.close();await pg.stop();}
},30000);
