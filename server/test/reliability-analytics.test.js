import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";

test("simultaneous schema initialization, replay-safe analytics and atomic play sessions",async()=>{
  const pg=await startDisposablePostgres();
  const a=createStore({databaseUrl:pg.databaseUrl}),b=createStore({databaseUrl:pg.databaseUrl});
  try {
    expect(a.mode).toBe("postgres");
    await Promise.all([a.init(),b.init()]);
    await a.sql`INSERT INTO players(id,username,onboarded) VALUES ('analytic-seed','Analytics',true)`;
    await Promise.all([a.init(),b.init()]);
    const [first]=await a.sql`SELECT first_play_at FROM players WHERE id='analytic-seed'`;
    expect(first.first_play_at).toBeNull();
    const u="analytic-seed";
    const ghost=await a.startPlaySession({playerId:u,isImpersonation:true});
    expect(ghost.firstPlay).toBe(false);
    expect(await a.endPlaySession(ghost)).toBe(true);
    const [afterGhost]=await a.sql`SELECT first_play_at,session_count FROM players WHERE id=${u}`;
    expect(afterGhost).toEqual({first_play_at:null,session_count:0});
    const starts=await Promise.all([a.startPlaySession({playerId:u}),b.startPlaySession({playerId:u})]);
    expect(starts.filter(r=>r.firstPlay)).toHaveLength(1);
    const [events]=await a.sql`SELECT count(*)::int AS n FROM analytics_events WHERE player_id=${u} AND event_name='first_play'`;
    expect(events.n).toBe(1);
    await a.sql`UPDATE play_sessions SET started_at=now()-INTERVAL '10 seconds' WHERE id=${starts[0].sessionId}::uuid`;
    await a.sql.unsafe("ALTER TABLE players ADD CONSTRAINT test_analytics_fail CHECK(total_play_seconds=0) NOT VALID");
    await expect(a.endPlaySession(starts[0])).rejects.toThrow();
    const [pending]=await a.sql`SELECT ended_at FROM play_sessions WHERE id=${starts[0].sessionId}::uuid`;
    expect(pending.ended_at).toBeNull();
    await a.sql.unsafe("ALTER TABLE players DROP CONSTRAINT test_analytics_fail");
    const ends=await Promise.all([a.endPlaySession(starts[0]),b.endPlaySession(starts[0])]);
    expect(ends.sort()).toEqual([false,true]);
    await a.endPlaySession(starts[1]);
    const [account]=await a.sql`SELECT first_play_at,session_count,total_play_seconds FROM players WHERE id=${u}`;
    const [sum]=await a.sql`SELECT sum(duration_seconds)::int AS seconds FROM play_sessions WHERE player_id=${u} AND NOT is_impersonation`;
    expect(account.session_count).toBe(2);
    expect(Number(account.total_play_seconds)).toBe(sum.seconds);
    expect(account.first_play_at).toBeTruthy();
    await a.init();
    const [persisted]=await a.sql`SELECT first_play_at,total_play_seconds FROM players WHERE id=${u}`;
    expect(persisted.first_play_at).toEqual(account.first_play_at);
    expect(persisted.total_play_seconds).toBe(account.total_play_seconds);
  }finally{await Promise.allSettled([a.close(),b.close()]);await pg.stop();}
},30000);
