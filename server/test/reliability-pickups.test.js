import { expect,test } from "bun:test";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { soloEconomy } from "../../game3d/solo-economy.js";
const seed=(store,id)=>store.loadOrCreatePlayer({id,username:id,spawn:{x:0,z:0,heading:0},vehicleModel:"redHatchback"});

test("shared cash pickup reserves before a slow grant; failure releases the claim",async()=>{
  const store=createStore();
  const room=new GameRoom({store,trafficCount:0});
  const p1=(await room.addPlayer({id:"one",username:"One"})).player;
  const p2=(await room.addPlayer({id:"two",username:"Two"})).player;
  const cash={id:"pickup:test:money",type:"money",amount:50,x:1,z:1};
  room.pickupsById.set(cash.id,cash);
  for(const p of [p1,p2])Object.assign(p,{x:1,z:1});
  let release;
  const gate=new Promise(r=>release=r);
  const apply=store.applyEconomyTx.bind(store);
  store.applyEconomyTx=async tx=>{await gate;return apply(tx);};
  const first=room.handlePickupClaim("one",cash.id);
  const second=await room.handlePickupClaim("two",cash.id);
  expect(second.ok).toBe(false);
  expect(room.pickupState.get(cash.id).pending).toBe(true);
  release();
  expect((await first).ok).toBe(true);
  expect(p1.money).toBe(550);
  expect(p2.money).toBe(500);
  expect(room.pickupState.get(cash.id).pending).toBeUndefined();
  // A DB rejection must not consume the next pickup permanently or
  // produce an unhandled websocket promise rejection.
  const another={...cash,id:"pickup:test:another"};
  room.pickupsById.set(another.id,another);
  p2.lastPickupClaimAt=0;
  store.applyEconomyTx=async()=>{throw Error("injected transient failure");};
  expect((await room.handlePickupClaim("two",another.id)).code).toBe("TX_FAILED");
  expect(room.pickupState.has(another.id)).toBe(false);
  store.applyEconomyTx=apply;
  p2.lastPickupClaimAt=0;
  expect((await room.handlePickupClaim("two",another.id)).ok).toBe(true);
  expect(p2.money).toBe(550);
});

for(const postgres of [false,true])test("atomic collectible claim exactly once and milestone under concurrent grants "+(postgres?"Postgres":"Memory"),async()=>{
  const pg=postgres?await startDisposablePostgres():null;
  const store=createStore({databaseUrl:pg?.databaseUrl??""});
  try{
    await store.init();
    expect(store.mode).toBe(postgres?"postgres":"memory");
    await seed(store,"collector");
    const results=await Promise.all([...Array.from({length:5},(_,i)=>store.claimCollectible("collector","collectible:"+i)),store.claimCollectible("collector","collectible:2")]);
    expect(results.filter(x=>x.ok&&!x.alreadySet)).toHaveLength(5);
    expect(results.filter(x=>x.alreadySet)).toHaveLength(1);
    expect(results.reduce((n,r)=>n+(r.amount??0),0)).toBe(750);
    expect(await store.getPlayerFlags("collector","collectible:")).toHaveLength(5);
    expect((await seed(store,"collector")).money).toBe(1250);
    const stats=await store.getStats("collector");
    expect(Number(stats.flamingosCollected)).toBe(5);
    expect(Number(stats.cashEarned)).toBe(750);
    if(postgres){
      // Force a failure after the flag and wallet UPDATE have both happened.
      // The transaction must roll them back too.
      await store.sql.unsafe("ALTER TABLE economy_ledger ADD CONSTRAINT test_fail_collectible CHECK (reason <> 'collectible_flamingo') NOT VALID");
      await expect(store.claimCollectible("collector","collectible:retry")).rejects.toThrow();
      expect(await store.getPlayerFlags("collector","collectible:")).toHaveLength(5);
      expect((await seed(store,"collector")).money).toBe(1250);
      await store.sql.unsafe("ALTER TABLE economy_ledger DROP CONSTRAINT test_fail_collectible");
    }
    expect((await store.claimCollectible("collector","collectible:retry")).amount).toBe(100);
    expect((await seed(store,"collector")).money).toBe(1350);
  }finally{await store.close();await pg?.stop();}
},15000);

test("offline economy uses the same permanent flag and milestone semantics within a session",async()=>{
  const solo=soloEconomy();
  const results=await Promise.all([...Array.from({length:5},(_,i)=>solo.claimCollectible("solo","collectible:"+i)),
    solo.claimCollectible("solo","collectible:2")]);
  expect(results.filter(x=>x.alreadySet)).toHaveLength(1);
  expect(results.reduce((n,r)=>n+(r.amount??0),0)).toBe(750);
  expect(await solo.getPlayerFlags("solo","collectible:")).toHaveLength(5);
  expect(solo.players.get("solo").money).toBe(1250);
});
