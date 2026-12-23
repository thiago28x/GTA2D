import {test,expect} from "bun:test";
import {MissionService} from "../services/mission-service.js";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";

function missionFixture(){
  const mission={id:"pay_redban",version:1,reward:{cash:100,debtCash:500},steps:[{id:"settle"}]};
  const run={mission,status:"succeeded",stepIndex:1,elapsed:0};
  const records=[],analytics=[];
  let failure="INSUFFICIENT_FUNDS",failCheckpoint=false,calls=0;
  const store={
    saveMissionProgress:async(_,id,status,progress)=>{
      records.push({id,status,progress});
      if(failCheckpoint&&id==="vice_key_story_checkpoint")throw Error("injected checkpoint failure");
    },
    applyEconomyTx:async()=>failure?{ok:false,error:failure}:{ok:true,money:100},
    recordAnalyticsEvent:async event=>analytics.push(event),
    markActivated:async()=>{},
  };
  const service=new MissionService(store,"vice-key-1",{live:true,workshopAnchors:{OWNED_TRAILER:{buildingId:"home",x:0,z:0}}});
  service.publish=()=>{};
  service.onComplete=()=>calls++;
  const session={ready:true,story:true,runner:{run,catalog:[mission]},pending:new Map(),completed:new Set(),paidCash:new Map(),
    lastCheckpointWasActive:true,checkpoint:null,nextCheckpointAt:0,taxiShift:null};
  const player={id:"fixture",money:10,missions:session};
  return {service,session,player,run,records,analytics,ok:()=>failure=null,fail:()=>failure="TRANSIENT_ERROR",failCheckpoint:v=>{failCheckpoint=v;},get calls(){return calls;}};
}

test("an unpaid mission neither clears the recovery checkpoint nor awards job points",async()=>{
  const f=missionFixture();f.service.handleTransition(f.player);
  expect(f.calls).toBe(0);
  expect(await f.service.saveLiveCheckpoint(f.player)).toBe(false);
  expect(f.records).toHaveLength(0);
  await f.service.persist(f.player);
  expect(f.run.status).toBe("active");
  expect(f.calls).toBe(0);
  expect(f.analytics).toHaveLength(0);
  expect(f.session.lastCheckpointWasActive).toBe(true);
  expect(f.records.map(r=>r.status)).toEqual(["reward_pending","active"]);
  f.run.status="succeeded";f.ok();
  f.service.handleTransition(f.player);
  await f.service.persist(f.player);
  await f.player.analyticsPending;
  expect(f.calls).toBe(1);
  expect(f.analytics.map(x=>x.eventName)).toEqual(["mission_completed"]);
  // The abandoned checkpoint can be written only after the payout receipt.
  expect(await f.service.saveLiveCheckpoint(f.player)).toBe(true);
  expect(f.records.at(-2).status).toBe("succeeded");
  expect(f.records.at(-1).status).toBe("abandoned");
});

test("a failed checkpoint clear remains retryable; disconnect leaves pending reward recovery intact",async()=>{
  const f=missionFixture();f.failCheckpoint(true);
  expect(await f.service.saveLiveCheckpoint(f.player)).toBe(false);
  expect(f.session.lastCheckpointWasActive).toBe(true);
  f.failCheckpoint(false);
  expect(await f.service.saveLiveCheckpoint(f.player)).toBe(true);
  expect(f.session.lastCheckpointWasActive).toBe(false);

  const g=missionFixture();g.service.handleTransition(g.player);g.fail();
  await g.service.detach(g.player);
  expect(g.records.map(r=>r.status)).toEqual(["reward_pending"]);
  expect(g.session.pending.size).toBe(1);
  expect(g.calls).toBe(0);
  expect(g.session.lastCheckpointWasActive).toBe(true);
});

for(const postgres of [false,true])test("economy replay respects owner/action and preserves JSON receipt fields "+(postgres?"PG":"Memory"),async()=>{
  const pg=postgres?await startDisposablePostgres():null;
  const store=createStore({databaseUrl:pg?.databaseUrl??""});
  try{
    await store.init();
    expect(store.mode).toBe(postgres?"postgres":"memory");
    for(const id of ["one","two"])await store.loadOrCreatePlayer({id,username:id,spawn:{x:0,z:0,heading:0},vehicleModel:"redHatchback"});
    const meta={color:"#123456",finish:"metallic",price:50,paintId:"fixture",vehicleId:42};
    const charge={playerId:"one",idempotencyKey:"shared-key",reason:"pay_n_spray",deltaMoney:-50,meta};
    expect((await store.applyEconomyTx(charge)).ok).toBe(true);
    expect((await store.applyEconomyTx(charge)).idempotentReplay).toBe(true);
    expect((await store.applyEconomyTx({...charge,playerId:"two"})).error).toBe("IDEMPOTENCY_CONFLICT");
    expect((await store.applyEconomyTx({...charge,reason:"other"})).error).toBe("IDEMPOTENCY_CONFLICT");
    expect(await store.getResprayReceipt("one","shared-key")).toEqual(meta);
    expect(await store.getResprayReceipt("two","shared-key")).toBeNull();
    if(postgres){
      const [actual]=await store.sql`SELECT jsonb_typeof(meta) AS kind FROM economy_ledger WHERE idempotency_key='shared-key'`;
      expect(actual.kind).toBe("object");
      await store.sql`INSERT INTO economy_ledger(player_id,idempotency_key,reason,meta)
        VALUES('one','legacy-key','pay_n_spray',to_jsonb(${JSON.stringify(meta)}::text))`;
      expect(await store.getResprayReceipt("one","legacy-key")).toEqual(meta);
      const progress={version:1,cash:750};
      await store.saveMissionProgress("one","demo","succeeded",progress);
      const [shape]=await store.sql`SELECT jsonb_typeof(progress) AS kind FROM mission_progress WHERE player_id='one'`;
      expect(shape.kind).toBe("object");
      expect((await store.getMissionProgress("one"))[0].progress).toEqual(progress);
    }
  }finally{await store.close();await pg?.stop();}
},30000);
