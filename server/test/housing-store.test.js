// Focused domain contracts, exercising real locks and rollback in a disposable DB.
import { test,expect } from "bun:test";
import { createStore } from "../db/store.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { buyProperty, grantStoryProperty, listPlayerDeeds, ownsProperty, propertyQuote, readHousingAccount } from "../db/properties.js";
import { grantHeat } from "../db/heat.js";
import { reconcile } from "../services/heat-payments.js";

test("cash/HEAT deeds and story awards are durable, atomic and per-player",async()=>{
  const pg=await startDisposablePostgres();
  const store=createStore({databaseUrl:pg.databaseUrl});
  try {
    await store.init();
    const sql=store.sql;
    const mk=(id,cashPrice,heatPrice,capacity=1,storyOnly=false)=>({
      regionId:"vice-key-1",placementId:id,id:"vice-key-1:"+id,garageId:id,modelId:"test-model",
      name:id,cashPrice,heatPrice,capacity,storyOnly
    });
    const starter=mk("trailer",6000,0), prestige=mk("estate",8000,1200,2), story=mk("vk-lot-15",0,0,1,true);
    const buy=(who,p,key,quote=propertyQuote(p))=>buyProperty(sql,who,p,{idempotencyKey:key,quoteVersion:quote});
    for (const id of ["alice","bob","cara","dana"]) {
      await sql`INSERT INTO players(id,username,money) VALUES(${id},${id},20000)`;
    }
    const concurrent=await Promise.all([1,2].map(()=>buy("alice",starter,"start-001")));
    expect(concurrent.map(r=>r.ok)).toEqual([true,true]);
    expect(concurrent.filter(r=>r.idempotentReplay)).toHaveLength(1);
    expect((await readHousingAccount(sql,"alice")).money).toBe(14000);
    expect((await buy("alice",prestige,"start-001")).error).toBe("IDEMPOTENCY_CONFLICT");
    expect((await buy("alice",starter,"start-002")).error).toBe("PROPERTY_ALREADY_OWNED");
    expect((await buy("alice",prestige,"luxury-001","old-quote")).error).toBe("PRICE_CHANGED");
    expect((await buy("alice",prestige,"luxury-001")).error).toBe("INSUFFICIENT_HEAT");
    expect((await buy("alice",story,"story-001")).error).toBe("STORY_PROPERTY");
    expect((await grantStoryProperty(sql,"alice",story)).error).toBe("STORY_REWARD_NOT_EARNED");
    await store.saveMissionProgress("alice","pay_redban","succeeded",{homeId:"wrong"});
    expect((await grantStoryProperty(sql,"alice",story)).ok).toBe(false);
    await store.saveMissionProgress("alice","pay_redban","succeeded",{homeId:story.placementId,housingIneligible:true});
    expect((await grantStoryProperty(sql,"alice",story)).error).toBe("STORY_REWARD_NOT_EARNED");
    expect((await readHousingAccount(sql,"alice")).storyPlacementId).toBeNull();
    await store.saveMissionProgress("alice","pay_redban","succeeded",{homeId:story.placementId});
    const grants=await Promise.all([1,2].map(()=>grantStoryProperty(sql,"alice",story)));
    expect(grants.filter(r=>r.ok&&!r.idempotentReplay)).toHaveLength(1);
    await grantHeat(sql,"alice","alice",1200,"test-grant");
    const premium=await buy("alice",prestige,"luxury-001");
    expect(premium).toMatchObject({ok:true,money:6000,heat:0});
    expect((await buy("bob",starter,"start-001")).ok).toBe(true); // same physical address, different player
    expect(await ownsProperty(sql,"bob",prestige.id)).toBe(false);
    expect(await ownsProperty(sql,"alice",prestige.id)).toBe(true);
    expect((await sql`SELECT stats->>'cashSpent' AS spent FROM players WHERE id='alice'`)[0].spent).toBe("14000");
    expect((await sql`SELECT garage_id FROM player_garages WHERE player_id='alice'`).length).toBe(3);
    expect((await listPlayerDeeds(sql,"alice")).reduce((n,p)=>n+p.capacity,0)).toBe(4);
    expect((await sql`SELECT * FROM economy_ledger WHERE player_id='alice' AND reason='property_purchase'`).length).toBe(2);
    expect((await sql`SELECT * FROM economy_transactions WHERE actor_player_id='alice' AND reason='property_purchase'`).length).toBe(1);

    // Another connection attempts to spend the same remaining cash/HEAT.
    await sql`UPDATE players SET money=8000 WHERE id='cara'`;
    await grantHeat(sql,"cara","cara",1200,"test-grant");
    const race=await Promise.all([prestige,mk("estate2",8000,1200)].map((p,i)=>buy("cara",p,"race-buy-"+i)));
    expect(race.filter(r=>r.ok)).toHaveLength(1);
    expect(race.find(r=>!r.ok)?.error).toBe("INSUFFICIENT_FUNDS");
    expect((await readHousingAccount(sql,"cara")).heat).toBe(0);

    // A dealership and a home purchase share the same cash balance and lock.
    await sql`INSERT INTO players(id,username,money) VALUES('erin','erin',7000)`;
    const carAndHouse = await Promise.all([
      buy("erin",starter,"home-versus-car"),
      store.buyVehicle({playerId:"erin",modelId:"sedan",price:3000,garageId:"public",
        garageConfig:{enabled:true,buyable:false,capacity:4,allowedKinds:["car"]},clientKey:"car-versus-home",requestFingerprint:"test"}),
    ]);
    expect(carAndHouse.filter(r=>r.ok)).toHaveLength(1);
    expect(carAndHouse.find(r=>!r.ok)?.error).toBe("INSUFFICIENT_FUNDS");
    expect((await readHousingAccount(sql,"erin")).money).toBe(carAndHouse[0].ok?1000:4000);

    // Real or unclassified pack history never finances test deeds. Forgiven
    // shortfalls also block further premium buys, but cash assets stay usable.
    await grantHeat(sql,"dana","dana",3000,"test-grant");
    const [order]=await sql`INSERT INTO payment_orders(player_id,client_key,heat,cents,paid_at,live_mode,payment_intent)
      VALUES ('dana','test-paid',1200,999,now(),true,'test-intent') RETURNING id`;
    expect((await buy("dana",prestige,"blocked-live")).error).toBe("PREMIUM_DISABLED");
    await sql`UPDATE payment_orders SET live_mode=NULL WHERE id=${order.id}`;
    expect((await buy("dana",prestige,"blocked-legacy")).error).toBe("PREMIUM_DISABLED");
    await sql`UPDATE payment_orders SET live_mode=false WHERE id=${order.id}`;
    expect((await buy("dana",prestige,"allowed-test")).ok).toBe(true);
    await sql`UPDATE economy_accounts SET balance=5 WHERE owner_player_id='dana' AND currency_code='HEAT'`;
    await reconcile(sql,order.id,"test-refund",{kind:"refund",intent:"test-intent",cents:999});
    expect((await readHousingAccount(sql,"dana")).canPlaytestPremium).toBe(false);
    expect(await ownsProperty(sql,"dana",prestige.id)).toBe(true);
    expect((await buy("dana",mk("estate3",8000,1200),"stop-unrecovered")).error).toBe("PREMIUM_DISABLED");
    expect((await buy("dana",starter,"cash-0001")).ok).toBe(true);

    // A failure late in the transaction must undo the deed, garage access,
    // cash and HEAT entries; the client can retry the same logical purchase.
    await grantHeat(sql,"bob","bob",1300,"test-grant");
    await sql`ALTER TABLE housing_purchase_receipts ADD CONSTRAINT injected_failure CHECK(request_key <> 'fail-late-01')`;
    await expect(buy("bob",prestige,"fail-late-01")).rejects.toThrow();
    expect(await ownsProperty(sql,"bob",prestige.id)).toBe(false);
    expect((await sql`SELECT 1 FROM player_garages WHERE player_id='bob' AND garage_id=${prestige.garageId}`).length).toBe(0);
    expect(await readHousingAccount(sql,"bob")).toMatchObject({money:14000,heat:1300});
    await sql`ALTER TABLE housing_purchase_receipts DROP CONSTRAINT injected_failure`;
    expect((await buy("bob",prestige,"fail-late-01")).ok).toBe(true);
    await store.init();
    expect((await buy("bob",prestige,"fail-late-01")).idempotentReplay).toBe(true);
    expect((await listPlayerDeeds(sql,"bob")).length).toBe(2);
  } finally {await store.close(); await pg.stop();}
},30000);
