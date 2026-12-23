import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { GameRoom } from "../../shared/room.js";
import { totalXpForLevel } from "../../shared/crime-levels.js";
import { soloEconomy } from "../../game3d/solo-economy.js";

const spawn={x:0,z:0,heading:0},id="crime-fixture";
const account=(store, playerId=id)=>store.loadOrCreatePlayer({id:playerId,username:"CrimeFixture",spawn,vehicleModel:"redHatchback"});
const snapshot=(level,rewards=[])=>({points:totalXpForLevel(level),level,counters:{missions:level},levelRewards:rewards});

for(const postgres of [false,true])test(
 `room retries an earned new level with atomic points, cash and ledger after precommit failure and lost postcommit response (${postgres?"PG":"Memory"})`,
 async()=>{
  const pg=postgres?await startDisposablePostgres():null;
  const store=createStore({databaseUrl:pg?.databaseUrl??""});
  let room;
  try{
    await store.init();
    room=new GameRoom({store,trafficCount:0,colliders:[],parkedVehicles:[]});
    const {player}=await room.addPlayer({id,username:"CrimeFixture",sendFn:()=>{}});
    const original=store.saveCrimeStats.bind(store);
    const starting=player.money;
    const near2=totalXpForLevel(2)-1;
    player.crime.points=near2;
    await original(id,{points:near2,level:1,counters:player.crime.counters});
    let failBefore=true,failAfter=false;
    store.saveCrimeStats=async(pid,payload)=>{
      if(payload.levelRewards?.length&&failBefore){failBefore=false;throw Error("fixture precommit outage");}
      const result=await original(pid,payload);
      if(payload.levelRewards?.length&&failAfter){failAfter=false;throw Error("fixture postcommit response loss");}
      return result;
    };
    let unlocks=0;
    const analytics=store.recordAnalyticsEvent?.bind(store);
    store.recordAnalyticsEvent=async event=>{if(event.eventName==="island_unlocked")unlocks++;return analytics?.(event);};
    room.awardJob(player,false);
    expect(await player.levelUpPending).toBe(false);
    expect(player.pendingCrimeRewards.size).toBe(1);
    expect(player.crimeDirty).toBe(true);
    const before=await account(store);
    expect(before.crime.points).toBe(near2);
    expect(before.money).toBe(starting);
    expect(unlocks).toBe(0);
    // Checkpoint retry must not require another crime or new level event.
    await room.checkpointAll();
    await player.crimeSavePending;
    expect(player.pendingCrimeRewards.size).toBe(0);
    expect(player.crimeDirty).toBe(false);
    const first=await account(store);
    expect(first.crime.points).toBe(player.crime.points);
    expect(first.money).toBe(starting+200);
    expect(player.money).toBe(starting+200);
    expect(await store.getStats(id)).toMatchObject({cashEarned:200,biggestPayout:200});

    const near3=totalXpForLevel(3)-1;
    player.crime.points=near3;
    await original(id,{points:near3,level:2,counters:player.crime.counters});
    failAfter=true;
    room.awardJob(player,false);
    expect(await player.levelUpPending).toBe(false);
    const committed=await account(store);
    expect(committed.crime.points).toBe(player.crime.points);
    expect(committed.money).toBe(starting+500);
    expect(player.pendingCrimeRewards.size).toBe(1);
    expect(unlocks).toBe(0); // confirm the outcome, not just the attempted write
    // Final detach retries the same receipt; reconnect sees the latest
    // committed position/points/wallet, with no duplicate level cash.
    await room.removePlayer(id);
    await player.analyticsPending;
    expect(unlocks).toBe(1);
    expect(player.pendingCrimeRewards.size).toBe(0);
    const {player:reconnected}=await room.addPlayer({id,username:"CrimeFixture",sendFn:()=>{}});
    expect(reconnected.crime.points).toBe(committed.crime.points);
    expect(reconnected.money).toBe(starting+500);
    expect(await store.getStats(id)).toMatchObject({cashEarned:500,biggestPayout:300});
    if(postgres){
      const ledger=await store.sql`SELECT idempotency_key,delta_money FROM economy_ledger WHERE player_id=${id} AND reason='level_up_bonus' ORDER BY id`;
      expect(ledger.map(row=>[row.idempotency_key,Number(row.delta_money)])).toEqual([
        ["levelup:"+id+":2",200],["levelup:"+id+":3",300],
      ]);
    }else expect([...store.ledger.values()].filter(r=>r.reason==="level_up_bonus").length).toBe(2);
    await room.removePlayer(id);
  }finally{await store.close();await pg?.stop();}
 },30000
);

test("disposed PG pools pay a current aggregate level event once and roll back all points/cash/receipts on a conflicting key",async()=>{
  const pg=await startDisposablePostgres();let a,b;
  try{
    a=createStore({databaseUrl:pg.databaseUrl});await a.init();
    b=createStore({databaseUrl:pg.databaseUrl});await b.init();
    const old=await account(a);
    // Existing historical levels never trigger inferred/backfilled payouts.
    await a.saveCrimeStats(id,snapshot(5));
    expect((await account(b)).money).toBe(old.money);
    expect(await a.getStats(id)).toEqual({});
    const event=snapshot(7,[{level:7,cash:1300}]); // event crossed 6+7, legacy key is final level 7
    const pair=await Promise.all([a.saveCrimeStats(id,event),b.saveCrimeStats(id,event)]);
    expect(pair.map(row=>row.paid).sort((x,y)=>x-y)).toEqual([0,1300]);
    expect((await account(a)).money).toBe(old.money+1300);
    expect(await b.getStats(id)).toMatchObject({cashEarned:1300,biggestPayout:1300});
    await b.sql`INSERT INTO economy_ledger(idempotency_key,player_id,delta_money,reason)
      VALUES (${"levelup:"+id+":9"},${id},0,'fixture_conflict')`;
    // First planned receipt (level 8) must never survive when the second
    // key conflicts; points/cash/counters must not partially advance.
    await expect(a.saveCrimeStats(id,snapshot(9,[{level:8,cash:800},{level:9,cash:900}]))).rejects.toThrow("Level reward receipt conflict");
    const current=await account(b);
    expect(current.crime.points).toBe(totalXpForLevel(7));
    expect(current.money).toBe(old.money+1300);
    expect(await a.getStats(id)).toMatchObject({cashEarned:1300,biggestPayout:1300});
    expect((await b.sql`SELECT 1 FROM economy_ledger WHERE idempotency_key=${"levelup:"+id+":8"}`).length).toBe(0);
  }finally{await a?.close();await b?.close();await pg.stop();}
},30000);

test("solo uses same explicit aggregate level receipts without historical backfill",async()=>{
  const store=soloEconomy(500);
  await store.saveCrimeStats("solo",snapshot(5));
  expect((await account(store,"solo")).money).toBe(500);
  const event=snapshot(7,[{level:7,cash:1300}]);
  expect(await store.saveCrimeStats("solo",event)).toMatchObject({ok:true,money:1800,paid:1300});
  expect(await store.saveCrimeStats("solo",event)).toMatchObject({ok:true,money:1800,paid:0});
  expect((await account(store,"solo")).crime.points).toBe(totalXpForLevel(7));
  expect(store.players.get("solo").stats).toMatchObject({cashEarned:1300,biggestPayout:1300});
  expect(store.ledger.has("levelup:solo:6")).toBe(false);
});

for(const mode of ["memory","solo","postgres"])test(`new level reward respects exact safe wallet ceiling and replay (${mode})`,async()=>{
  const pg=mode==="postgres"?await startDisposablePostgres():null;
  const store=mode==="solo"?soloEconomy(500):createStore({databaseUrl:pg?.databaseUrl??""});
  const playerId=mode==="solo"?"solo":"level-edge-fixture";
  try{
    await store.init?.();
    const starting=await account(store,playerId);
    const edge=Number.MAX_SAFE_INTEGER-200;
    expect((await store.applyEconomyTx({playerId,idempotencyKey:"level-edge-credit",reason:"fixture",deltaMoney:edge-starting.money})).money).toBe(edge);
    const first=snapshot(2,[{level:2,cash:200}]);
    expect(await store.saveCrimeStats(playerId,first)).toMatchObject({ok:true,money:Number.MAX_SAFE_INTEGER,paid:200});
    expect(await store.saveCrimeStats(playerId,first)).toMatchObject({ok:true,money:Number.MAX_SAFE_INTEGER,paid:0});
    const stats=await (store.getStats?.(playerId)??{...store.players.get(playerId).stats});
    expect(await store.saveCrimeStats(playerId,snapshot(3,[{level:3,cash:300}]))).toMatchObject({ok:false,error:"INVALID_TRANSACTION"});
    const current=await account(store,playerId);
    expect(current.money).toBe(Number.MAX_SAFE_INTEGER);
    expect(current.crime.points).toBe(first.points);
    expect(await (store.getStats?.(playerId)??store.players.get(playerId).stats)).toEqual(stats);
    if(pg)expect((await store.sql`SELECT 1 FROM economy_ledger WHERE idempotency_key=${"levelup:"+playerId+":3"}`).length).toBe(0);
    else expect(store.ledger.has("levelup:"+playerId+":3")).toBe(false);
  }finally{await store.close?.();await pg?.stop();}
},20000);
