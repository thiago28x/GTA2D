import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {createWaifuChat} from "../services/waifu-chat.js";
import {createWaifuPush} from "../services/waifu-push.js";

test("banned Waifu accounts cannot reserve, settle or receive proactive notifications",async()=>{
  const pg=await startDisposablePostgres();
  const store=createStore({databaseUrl:pg.databaseUrl});
  try{
    await store.init();
    const sql=store.sql,id="waifu-ban",npc="companion:kandy";
    await sql`INSERT INTO players(id,username) VALUES (${id},'Waifu Ban Fixture')`;
    await store.saveNpcState(id,{npcId:npc,flags:{companionRide:true}});
    // UTC-offset zone with a noon test hour, independent of real wall clock.
    const offset=((12-new Date().getUTCHours()+24)%24+12)%24-12;
    const zone=offset===0?"UTC":"Etc/GMT"+(offset<0?"+":"-")+Math.abs(offset);
    await sql`INSERT INTO waifu_accounts(player_id,consent_at,proactive,billing_status,paid_until,next_checkin,time_zone)
      VALUES (${id},now(),TRUE,'active',now()+INTERVAL '1 day',now()-INTERVAL '1 hour',${zone})`;
    await sql`INSERT INTO waifu_threads(player_id,npc_id) VALUES(${id},${npc})`;
    await sql`INSERT INTO waifu_messages(player_id,npc_id,kind,body) VALUES(${id},${npc},'player','Fixture')`;
    let generated=0,release;
    const chat=createWaifuChat({sql,ai:{budgetMicros:10000000},generate:async()=>{
      generated++;await new Promise(r=>release=r);return "Fixture reply";
    }});
    let delivered=0;
    const push=createWaifuPush({sql,config:{subject:"mailto:test@example.test",publicKey:"A".repeat(87),privateKey:"B".repeat(43)},deliver:async()=>delivered++});
    await push.subscribe(id,{endpoint:"https://fcm.googleapis.com/fcm/send/fixture",keys:{p256dh:"C".repeat(87),auth:"D".repeat(22)}});
    await sql`UPDATE players SET banned=TRUE WHERE id=${id}`;
    await chat.checkins();
    expect(generated).toBe(0);
    expect((await chat.send(id,npc,crypto.randomUUID(),"hey","en")).error).toBe("WAIFU_UNAVAILABLE");
    await push.notify(id,npc,"en");expect(delivered).toBe(0);
    await sql`UPDATE players SET banned=FALSE WHERE id=${id}`;
    await push.notify(id,npc,"en");expect(delivered).toBe(1);
    const answer=chat.send(id,npc,crypto.randomUUID(),"hey","en");
    for(let i=0;i<100&&!release;i++)await new Promise(r=>setTimeout(r,10));
    expect(generated).toBe(1);
    await sql`UPDATE players SET banned=TRUE WHERE id=${id}`;
    release();
    expect((await answer).error).toBe("WAIFU_RETRY");
    const [messages]=await sql`SELECT count(*)::int AS n FROM waifu_messages WHERE player_id=${id}`;
    expect(messages.n).toBe(1);
    await push.notify(id,npc,"en");expect(delivered).toBe(1);
  }finally{await store.close();await pg.stop();}
},30000);
