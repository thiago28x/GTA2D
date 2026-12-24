import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {createWaifuChat} from "../services/waifu-chat.js";
import {createWaifuPush} from "../services/waifu-push.js";

const npc="companion:kandy",id="waifu-consent-fixture";
function gate(){
  let enter,release;
  const started=new Promise(r=>enter=r),wait=new Promise(r=>release=r);
  return {started,release,generate:async()=>{enter();await wait;return "Fixture answer";}};
}
test("consent withdrawal, relationship removal, ban/unban and thread deletion cannot resurrect old AI replies",async()=>{
  const pg=await startDisposablePostgres(),store=createStore({databaseUrl:pg.databaseUrl});
  try{
    await store.init();const sql=store.sql;
    await sql`INSERT INTO players(id,username) VALUES(${id},'Waifu Cancellation Fixture')`;
    const ride=earned=>store.saveNpcState(id,{npcId:npc,flags:{companionRide:earned}});
    await ride(true);
    let current=gate(),generated=0;
    const chat=createWaifuChat({sql,ai:{budgetMicros:500000},generate:async()=>{generated++;return current.generate();}});
    await chat.preferences(id,{consent:true});
    const send=key=>chat.send(id,npc,key,"hello","en");
    let key=crypto.randomUUID(),pending=send(key);
    await current.started;
    await chat.preferences(id,{consent:false});
    await chat.preferences(id,{consent:true});
    current.release();
    expect((await pending).error).toBe("WAIFU_RETRY");
    expect((await send(key)).error).toBe("WAIFU_RETRY");
    expect((await chat.inbox(id)).remaining).toBe(10);
    expect((await chat.history(id,npc)).messages).toEqual([]);
    expect(generated).toBe(1);

    current=gate();key=crypto.randomUUID();pending=send(key);await current.started;
    await ride(false);current.release();
    expect((await pending).error).toBe("WAIFU_RETRY");
    await ride(true);
    expect((await chat.inbox(id)).remaining).toBe(10);
    current=gate();key=crypto.randomUUID();pending=send(key);await current.started;
    await store.setBan(id,true,"fixture");await store.setBan(id,false);
    current.release();
    expect((await pending).error).toBe("WAIFU_RETRY");
    expect((await chat.inbox(id)).remaining).toBe(10);

    current=gate();key=crypto.randomUUID();pending=send(key);await current.started;current.release();
    expect((await pending).ok).toBe(true);
    expect((await send(key)).replay).toBe(true);
    expect((await chat.inbox(id)).remaining).toBe(9);
    expect((await chat.history(id,npc)).messages).toHaveLength(2);
    await chat.threadAction(id,npc,{op:"delete"});
    expect((await send(key)).error).toBe("WAIFU_RETRY");
    expect((await chat.history(id,npc)).messages).toEqual([]);
    expect((await chat.inbox(id)).remaining).toBe(9);
    expect((await send({toString:null})).error).toBe("WAIFU_BAD_REQUEST");
    expect(generated).toBe(4);
    const [budget]=await sql`SELECT reserved_micros FROM waifu_spend_days`;
    // Canceled provider calls remain in budget; only stored replies use trial.
    expect(Number(budget.reserved_micros)).toBe(40000);
  }finally{await store.close();await pg.stop();}
},20000);

test("stale push delivery failure cannot delete the refreshed subscription",async()=>{
  const pg=await startDisposablePostgres(),store=createStore({databaseUrl:pg.databaseUrl});
  try{
    await store.init();const sql=store.sql;
    await sql`INSERT INTO players(id,username) VALUES(${id},'Waifu Push Fixture')`;
    await store.saveNpcState(id,{npcId:npc,flags:{companionRide:true}});
    await sql`INSERT INTO waifu_accounts(player_id,consent_at,proactive,billing_status,paid_until)
      VALUES(${id},now(),true,'active',now()+INTERVAL '1 day')`;
    await sql`INSERT INTO waifu_threads(player_id,npc_id) VALUES(${id},${npc})`;
    let started,failed;
    const sending=new Promise(r=>started=r);
    const push=createWaifuPush({sql,config:{subject:"mailto:fixture@example.test",publicKey:"A".repeat(87),privateKey:"B".repeat(43)},
      deliver:async()=>{started();await new Promise((_,reject)=>failed=()=>reject({statusCode:410}));}});
    const endpoint="https://fcm.googleapis.com/fcm/send/fixture";
    const before={endpoint,keys:{p256dh:"C".repeat(87),auth:"D".repeat(22)}};
    const after={endpoint,keys:{p256dh:"E".repeat(87),auth:"F".repeat(22)}};
    expect((await push.subscribe(id,before)).ok).toBe(true);
    const pending=push.notify(id,npc,"en");await sending;
    expect((await push.subscribe(id,after)).ok).toBe(true);
    failed();await pending;
    const rows=await sql`SELECT p256dh,auth FROM waifu_push_devices WHERE player_id=${id}`;
    expect(rows).toEqual([after.keys]);
    expect((await push.subscribe(id,{...before,keys:{p256dh:Array(87).fill("C"),auth:"D".repeat(22)}})).error).toBe("WAIFU_BAD_REQUEST");
  }finally{await store.close();await pg.stop();}
},20000);

test("turning off proactive messages or muting a thread invalidates the in-flight check-in",async()=>{
  const pg=await startDisposablePostgres(),store=createStore({databaseUrl:pg.databaseUrl});
  try{
    await store.init();const sql=store.sql;
    await sql`INSERT INTO players(id,username) VALUES(${id},'Waifu Proactive Fixture')`;
    await store.saveNpcState(id,{npcId:npc,flags:{companionRide:true}});
    const offset=((12-new Date().getUTCHours()+24)%24+12)%24-12;
    const zone=offset===0?"UTC":"Etc/GMT"+(offset<0?"+":"-")+Math.abs(offset);
    await sql`INSERT INTO waifu_accounts(player_id,consent_at,proactive,billing_status,paid_until,next_checkin,time_zone)
      VALUES(${id},now(),true,'active',now()+INTERVAL '1 day',now()-INTERVAL '1 hour',${zone})`;
    await sql`INSERT INTO waifu_threads(player_id,npc_id) VALUES(${id},${npc})`;
    await sql`INSERT INTO waifu_messages(player_id,npc_id,kind,body) VALUES(${id},${npc},'player','Fixture')`;
    let current=gate();
    const chat=createWaifuChat({sql,ai:{budgetMicros:500000},generate:()=>current.generate()});
    const send=()=>chat.send(id,npc,crypto.randomUUID(),null,"en",true);
    let pending=send();await current.started;
    expect((await chat.preferences(id,{proactive:false})).ok).toBe(true);
    expect((await chat.preferences(id,{proactive:true})).ok).toBe(true);
    current.release();expect((await pending).error).toBe("WAIFU_RETRY");
    await sql`UPDATE waifu_accounts SET next_checkin=now()-INTERVAL '1 hour' WHERE player_id=${id}`;
    current=gate();pending=send();await current.started;
    expect((await chat.threadAction(id,npc,{op:"mute",muted:true})).ok).toBe(true);
    expect((await chat.threadAction(id,npc,{op:"mute",muted:false})).ok).toBe(true);
    current.release();expect((await pending).error).toBe("WAIFU_RETRY");
    expect((await chat.history(id,npc)).messages.map(m=>m.kind)).toEqual(["player"]);
  }finally{await store.close();await pg.stop();}
},20000);
