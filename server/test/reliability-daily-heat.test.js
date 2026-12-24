import { test, expect } from "bun:test";
import { createStore } from "../db/store.js";
import { createAuthService, hashToken } from "../auth/auth-service.js";
import { dailyHeat, drainDailyHeat, isDailyRewardCurrent } from "../db/heat.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { createShopRoutes } from "../http/shop-routes.js";

test("daily heat freshness uses exact UTC boundaries and never crosses midnight", () => {
  const nextAt = Date.parse("2026-12-23T00:00:00Z");
  expect(isDailyRewardCurrent({nextAt},nextAt-86400001)).toBe(false);
  expect(isDailyRewardCurrent({nextAt},nextAt-86400000)).toBe(true);
  expect(isDailyRewardCurrent({nextAt},nextAt-1)).toBe(true);
  expect(isDailyRewardCurrent({nextAt},nextAt)).toBe(false);
  expect(isDailyRewardCurrent(null,nextAt)).toBe(false);
});

test("optional daily grant cannot block session issuance; concurrent recovery is exact once", async () => {
  const pg=await startDisposablePostgres();
  const a=createStore({databaseUrl:pg.databaseUrl}), b=createStore({databaseUrl:pg.databaseUrl});
  try {
    await a.init(); await b.init();
    expect(a.mode).toBe("postgres");
    const auth=createAuthService({store:a,devMode:false});
    // A genuinely failing reward statement rolls back wallet/receipt but must
    // not prevent creating or authenticating a session.
    await a.sql`ALTER TABLE economy_transactions ADD CONSTRAINT daily_fixture_failure CHECK (reason <> 'daily_login') NOT VALID`;
    const signup=await auth.signup({email:"reward@fixture.test",username:"RewardFixture",password:"fixturepassword"});
    expect(signup.ok).toBe(true);
    expect(signup.dailyReward).toBeUndefined();
    expect((await auth.authenticate(signup.token)).id).toBe(signup.user.id);
    await drainDailyHeat(a.sql);
    const p=signup.user.id, tokenHash=await hashToken(signup.token);
    const [{n}]=await a.sql`SELECT count(*)::int AS n FROM economy_transactions WHERE actor_player_id=${p} AND reason='daily_login'`;
    expect(n).toBe(0);
    await a.sql`ALTER TABLE economy_transactions DROP CONSTRAINT daily_fixture_failure`;
    const [reward,other]=await Promise.all([
      dailyHeat(a.sql,p,{tokenHash}),dailyHeat(b.sql,p,{tokenHash}),
      ...Array.from({length:5},()=>dailyHeat(a.sql,p,{tokenHash})),
    ]);
    expect(reward).toEqual(other);
    expect(reward.amount).toBe(10);
    const [{balance}]=await a.sql`SELECT balance FROM economy_accounts WHERE owner_player_id=${p} AND currency_code='HEAT'`;
    expect(Number(balance)).toBe(10);
    let operations=0;
    const counted={begin(fn){operations++;return a.sql.begin(fn);}};
    const cached=await dailyHeat(counted,p,{tokenHash});
    expect(cached).toEqual(reward);
    await Promise.all(Array.from({length:15},()=>dailyHeat(counted,p,{tokenHash})));
    expect(operations).toBe(1);
    const route=createShopRoutes({store:a,auth,provider:null});
    const req=new Request("http://localhost/api/shop/wallet",{headers:{Authorization:"Bearer "+signup.token}});
    const response=await route(req,new URL(req.url),{},true);
    expect(response.status).toBe(200);
    expect((await response.json()).balance).toBe(10);
  } finally {await a.close(); await b.close(); await pg.stop();}
},20000);

test("revoked, banned, impersonated and unknown sessions cannot mint a daily grant",async()=>{
  const pg=await startDisposablePostgres(); const store=createStore({databaseUrl:pg.databaseUrl});
  try {
    await store.init();
    const auth=createAuthService({store,devMode:false});
    // Fixture users have real auth sessions but no granted reward on this UTC day.
    await store.sql`ALTER TABLE economy_transactions ADD CONSTRAINT daily_fixture_failure CHECK (reason <> 'daily_login') NOT VALID`;
    const first=await auth.signup({email:"locked@fixture.test",username:"LockedFixture",password:"fixturepassword"});
    const second=await auth.signup({email:"banned@fixture.test",username:"BannedFixture",password:"fixturepassword"});
    await drainDailyHeat(store.sql);
    await store.sql`ALTER TABLE economy_transactions DROP CONSTRAINT daily_fixture_failure`;
    const tokenHash=await hashToken(first.token), bannedHash=await hashToken(second.token);
    await store.sql`UPDATE auth_sessions SET revoked_at=NOW() WHERE token_hash=${tokenHash}`;
    await store.sql`UPDATE players SET banned=true WHERE id=${second.user.id}`;
    const impersonation="a".repeat(64), valid="b".repeat(64);
    await store.createSession({playerId:first.user.id,tokenHash:impersonation,expiresAt:new Date(Date.now()+3600000),isImpersonation:true});
    await store.createSession({playerId:first.user.id,tokenHash:valid,expiresAt:new Date(Date.now()+3600000)});
    expect(await dailyHeat(store.sql,first.user.id,{tokenHash:impersonation})).toBeNull();
    expect(await dailyHeat(store.sql,first.user.id,{tokenHash:"c".repeat(64)})).toBeNull();
    expect(await dailyHeat(store.sql,second.user.id,{tokenHash:bannedHash})).toBeNull();
    const [revoked,retry]=await Promise.all([
      dailyHeat(store.sql,first.user.id,{tokenHash}),
      dailyHeat(store.sql,first.user.id,{tokenHash:valid}),
    ]);
    expect(revoked).toBeNull();
    expect(retry.amount).toBe(10);
    const rows=await store.sql`SELECT actor_player_id FROM economy_transactions WHERE reason='daily_login'`;
    expect(rows).toHaveLength(1);
    expect(rows[0].actor_player_id).toBe(first.user.id);
  } finally {await store.close(); await pg.stop();}
},20000);
