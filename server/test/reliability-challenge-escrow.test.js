import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {createGameServer} from "../index.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";

const funding=(store,id,serverId,playerId,stake=100)=>store.fundChallengeEscrow({
  challengeId:id,serverId,fromId:"one",toId:"two",playerId,stake,
});
async function wallets(store){
  const rows=await store.sql`SELECT id,money FROM players WHERE id IN ('one','two') ORDER BY id`;
  return rows.map(r=>Number(r.money));
}
test("durable escrow atomic payout and real disconnected-session recovery; live paused peer is never refunded",async()=>{
  const pg=await startDisposablePostgres();
  const a=createStore({databaseUrl:pg.databaseUrl}),b=createStore({databaseUrl:pg.databaseUrl}),
    c=createStore({databaseUrl:pg.databaseUrl});
  let reopened;
  try{
    await Promise.all([a.init(),b.init(),c.init()]);
    expect(a.mode).toBe("postgres");
    for(const id of ["one","two"])await a.loadOrCreatePlayer({id,username:id,vehicleModel:"redHatchback",spawn:{x:0,z:0,heading:0}});
    await a.touchServerInstance("owner-a");await b.touchServerInstance("peer-b");
    await Promise.all([a.openChallengeLease("owner-a"),b.openChallengeLease("peer-b")]);
    expect((await funding(a,"win","owner-a","one")).ok).toBe(true);
    expect((await funding(a,"win","owner-a","one")).idempotentReplay).toBe(true);
    expect((await funding(a,"win","owner-a","two")).ok).toBe(true);
    expect(await wallets(a)).toEqual([400,400]);
    const won=await a.settleChallengeEscrow({challengeId:"win",serverId:"owner-a",winnerId:"two",reason:"finish"});
    expect(won).toMatchObject({ok:true,winnerId:"two",reason:"finish"});
    const replay=await a.settleChallengeEscrow({challengeId:"win",serverId:"owner-a",winnerId:"one",reason:"finish"});
    expect(replay).toMatchObject({ok:true,winnerId:"two",replay:true});
    expect(await wallets(b)).toEqual([400,600]);

    // Historical ledger-only deposits are not evidence of an unpaid match.
    await a.applyEconomyTx({playerId:"one",idempotencyKey:"old-unknown-stake",deltaMoney:-20,reason:"challenge_stake"});
    expect((await funding(a,"one-paid","owner-a","one",50)).ok).toBe(true);
    expect((await funding(a,"both-paid","owner-a","one")).ok).toBe(true);
    expect((await funding(a,"both-paid","owner-a","two")).ok).toBe(true);
    expect(await wallets(b)).toEqual([230,500]);
    // Simulate a server tick/heartbeat outage well beyond typical TTL but
    // leave its actual SQL owner connection alive. Recovery must skip it.
    await b.sql`UPDATE server_instances SET last_heartbeat=now()-INTERVAL '5 minutes' WHERE server_id='owner-a'`;
    expect(await b.recoverInterruptedChallenges()).toEqual([]);
    expect(await c.recoverInterruptedChallenges()).toEqual([]);
    expect(await wallets(b)).toEqual([230,500]);

    // Close the owner SQL process without graceful refund; same DB behavior
    // as process exit. Even re-opening an old ID gets a new generation and
    // is not allowed to award a winner on the previous generation's record.
    await a.close();
    reopened=createStore({databaseUrl:pg.databaseUrl});
    await reopened.openChallengeLease("owner-a");
    const stale=await reopened.settleChallengeEscrow({challengeId:"both-paid",serverId:"owner-a",winnerId:"one",reason:"finish"});
    expect(stale.ok).toBe(false);
    expect(await wallets(b)).toEqual([230,500]);
    await reopened.close();reopened=null;
    const recovered=(await Promise.all([b.recoverInterruptedChallenges(),c.recoverInterruptedChallenges()])).flat();
    expect(recovered).toHaveLength(2);
    expect(recovered.every(r=>r.reason==="interrupted"&&r.winnerId===null)).toBe(true);
    expect(await wallets(b)).toEqual([380,600]);
    const observed=new Map();
    await c.refreshRecoveredChallengeWallets(["one","two","absent"],(id,money)=>observed.set(id,money));
    expect([...observed.entries()]).toEqual([["one",380],["two",600]]);
    expect(await b.recoverInterruptedChallenges()).toEqual([]);
    const [counts]=await b.sql`SELECT count(*) FILTER(WHERE reason='challenge_refund')::int AS refunds,
      count(*) FILTER(WHERE reason='challenge_win')::int AS wins FROM economy_ledger`;
    expect(counts).toEqual({refunds:3,wins:1});
  }finally{await Promise.allSettled([a.close(),b.close(),c.close(),reopened?.close()]);await pg.stop();}
},30000);

test("failed refund rolls back both wallets; terminated SQL owner cannot claim a late win",async()=>{
  const pg=await startDisposablePostgres();
  const a=createStore({databaseUrl:pg.databaseUrl}),b=createStore({databaseUrl:pg.databaseUrl});
  try{
    await Promise.all([a.init(),b.init()]);
    for(const id of ["one","two"])await a.loadOrCreatePlayer({id,username:id,vehicleModel:"redHatchback",spawn:{x:0,z:0,heading:0}});
    await a.touchServerInstance("owner-a");await a.openChallengeLease("owner-a");
    await b.sql.unsafe("ALTER TABLE economy_ledger ADD CONSTRAINT fixture_debit_fail CHECK (reason <> 'challenge_stake') NOT VALID");
    await expect(funding(a,"lost","owner-a","one")).rejects.toThrow();
    expect(await wallets(b)).toEqual([500,500]);
    expect(await b.sql`SELECT id FROM challenge_escrows WHERE id='lost'`).toEqual([]);
    await b.sql.unsafe("ALTER TABLE economy_ledger DROP CONSTRAINT fixture_debit_fail");
    expect((await funding(a,"lost","owner-a","one")).ok).toBe(true);
    expect((await funding(a,"lost","owner-a","two")).ok).toBe(true);
    await b.sql.unsafe("ALTER TABLE economy_ledger ADD CONSTRAINT fixture_refund_fail CHECK (reason <> 'challenge_refund' OR player_id <> 'two') NOT VALID");
    await expect(a.settleChallengeEscrow({challengeId:"lost",serverId:"owner-a",winnerId:null,reason:"cancelled"})).rejects.toThrow();
    expect(await wallets(b)).toEqual([400,400]);
    const [pending]=await b.sql`SELECT settled_at FROM challenge_escrows WHERE id='lost'`;
    expect(pending.settled_at).toBeNull();
    await b.sql.unsafe("ALTER TABLE economy_ledger DROP CONSTRAINT fixture_refund_fail");
    // The owner heartbeat is deliberately still fresh, but its dedicated
    // actual session has been terminated by disposable PostgreSQL.
    await b.sql`SELECT pg_terminate_backend(${a.challengeLease.pid})`;
    let recovered=[];
    for(let i=0;i<15&&!recovered.length;i++){
      recovered=await b.recoverInterruptedChallenges();
      if(!recovered.length)await Bun.sleep(20);
    }
    expect(recovered).toHaveLength(1);
    expect(await wallets(b)).toEqual([500,500]);
    const late=await a.settleChallengeEscrow({challengeId:"lost",serverId:"owner-a",winnerId:"one",reason:"knockout"});
    expect(late).toMatchObject({ok:true,winnerId:null,reason:"interrupted",replay:true});
    expect(a.canFundChallengeEscrow("owner-a")).toBe(false);
    expect((await funding(a,"after-loss","owner-a","one")).ok).toBe(false);
    expect(await wallets(b)).toEqual([500,500]);
    const [counts]=await b.sql`SELECT count(*) FILTER(WHERE reason='challenge_refund')::int AS refunds,
      count(*) FILTER(WHERE reason='challenge_win')::int AS wins FROM economy_ledger`;
    expect(counts).toEqual({refunds:2,wins:0});
  }finally{await Promise.allSettled([a.close(),b.close()]);await pg.stop();}
},30000);

test("live server wires its durable challenge lease into room scope and refunds on stop",async()=>{
  const pg=await startDisposablePostgres();
  let srv;
  try{
    srv=await createGameServer({port:0,databaseUrl:pg.databaseUrl,trafficCount:0,devMode:true});
    expect(srv.store.canFundChallengeEscrow(srv.serverInstanceId)).toBe(true);
    expect(srv.room.serverInstanceId).toBe(srv.serverInstanceId);
    for(const id of ["one","two"]){
      const {player}=await srv.room.addPlayer({id,username:id});
      player.level=3;player.x=id==="one"?0:3;player.z=0;
    }
    const created=await srv.room.interactions.handleAction("one",{action:"challenge",kind:"race",targetId:"two",stake:100});
    expect(created.ok).toBe(true);
    expect((await srv.room.interactions.handleAction("two",{action:"respond",challengeId:created.challengeId,accept:true})).ok).toBe(true);
    expect(await wallets(srv.store)).toEqual([400,400]);
    await srv.stop();srv=null;
    const db=createStore({databaseUrl:pg.databaseUrl});
    try{
      expect(await wallets(db)).toEqual([500,500]);
      const [row]=await db.sql`SELECT winner_id,outcome FROM challenge_escrows WHERE id=${created.challengeId}`;
      expect(row).toMatchObject({winner_id:null,outcome:"cancelled"});
    }finally{await db.close();}
  }finally{await srv?.stop();await pg.stop();}
},30000);
