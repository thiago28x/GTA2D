import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {NpcService} from "../../shared/npc-service.js";
import {defaultNpcState,TALK_COOLDOWN_MS} from "../../shared/npc-relationship.js";
import {companionProfile} from "../../shared/companions.js";

const npcId="luana-caminos",companion=companionProfile("companion:kandy"),id="npc-persist-fixture";
const actor=(sent=[])=>({id,x:0,z:0,sendFn:raw=>sent.push(JSON.parse(raw))});
const svc=store=>new NpcService(store,"vice-key-1",null,{[npcId]:{x:0,z:0}});
const settle=player=>Promise.all([...player.npcs.companionWrites.values()]);

test("failed relationship reads do not overwrite old hearts; retry loads authoritative contact history",async()=>{
  const pg=await startDisposablePostgres(),store=createStore({databaseUrl:pg.databaseUrl});
  try{
    await store.init();
    await store.sql`INSERT INTO players(id,username) VALUES(${id},'NPC Load Fixture')`;
    const stored={...defaultNpcState(npcId),affection:65,trust:35,talkCount:8,flags:{custom:true},memories:["Old memory"]};
    const existing={...defaultNpcState(companion.id),affection:20,trust:30,talkCount:3,flags:{companionRide:true,companionMemory:"old_ride",extraNote:"keep"}};
    await store.saveNpcState(id,stored);await store.saveNpcState(id,existing);
    let reads=0;
    const persistence={getNpcStates:async playerId=>{
      if(++reads===1)await store.sql`SELECT missing_column_fixture FROM npc_relationships WHERE player_id=${playerId}`;
      return store.getNpcStates(playerId);
    },saveNpcState:(...args)=>store.saveNpcState(...args)};
    const service=svc(persistence),sent=[],player=actor(sent);
    await service.attach(player);
    expect(service.view(player)).toEqual({ready:false,contacts:[]});
    service.talk(player,npcId,{line:"Story remains available"});
    expect(sent.at(-1).talk).toMatchObject({ok:true,counted:false,relationshipPending:true,line:"Story remains available"});
    expect(service.recordCompanion(player,companion,"ride-new","first_ride",3,8)).toBeNull();
    expect((await store.getNpcStates(id)).find(s=>s.npcId===npcId)).toEqual(stored);
    await service.maintain(player,Date.now()+2000);
    expect(service.view(player).ready).toBe(true);
    expect(service.stateFor(player,npcId)).toEqual(stored);
    expect(service.view(player).contacts.find(c=>c.id===companion.id).trust).toBe(30);
    service.talk(player,npcId);await settle(player);
    expect((await store.getNpcStates(id)).find(s=>s.npcId===npcId)).toMatchObject({affection:66,talkCount:9,flags:{custom:true},memories:["Old memory"]});
    await service.detach(player);
  }finally{await store.close();await pg.stop();}
},20000);

test("failed real DB writes retain newest ride/date snapshot, publish contact only on commit, and drain named talks",async()=>{
  const pg=await startDisposablePostgres(),store=createStore({databaseUrl:pg.databaseUrl});
  try{
    await store.init();
    await store.sql`INSERT INTO players(id,username) VALUES(${id},'NPC Write Fixture')`;
    const service=svc(store),sent=[],player=actor(sent);await service.attach(player);
    await store.sql`ALTER TABLE npc_relationships ADD CONSTRAINT npc_fixture_failure CHECK(false) NOT VALID`;
    expect(service.recordCompanion(player,companion,"ride-1","first_ride",3,8)).toEqual({affection:3,trust:8});
    service.recordCompanion(player,companion,"date-2","diner_date",5,4);
    expect(service.recordCompanion(player,companion,"date-2","diner_date",5,4)).toBeNull();
    service.talk(player,npcId);
    // Count a legitimate later conversation without sleeping a real minute.
    service.stateFor(player,npcId).lastTalkedAt=Date.now()-TALK_COOLDOWN_MS-1;
    service.talk(player,npcId);
    await settle(player);
    expect(player.npcs.dirty.size).toBe(2);
    expect(service.view(player).contacts.some(c=>c.id===companion.id)).toBe(false);
    expect(sent.some(p=>p.companionSaved)).toBe(false);
    expect(await store.getNpcStates(id)).toEqual([]);
    await store.sql`ALTER TABLE npc_relationships DROP CONSTRAINT npc_fixture_failure`;
    await service.maintain(player,Date.now()+2000);
    await settle(player);
    expect(player.npcs.dirty.size).toBe(0);
    const persisted=await store.getNpcStates(id);
    expect(persisted.find(s=>s.npcId===companion.id)).toMatchObject({affection:8,trust:12,talkCount:2,flags:{companionRide:true,companionMemory:"diner_date",companionLastOuting:"date-2"}});
    expect(persisted.find(s=>s.npcId===npcId)).toMatchObject({affection:8,trust:4,talkCount:2});
    expect(sent.filter(p=>p.companionSaved===companion.id)).toHaveLength(1);
    expect(sent.find(p=>p.companionSaved===companion.id).contacts.some(c=>c.id===companion.id)).toBe(true);
    await service.detach(player);
    const replacement=actor();await service.attach(replacement);
    expect(service.stateFor(replacement,companion.id)).toEqual(persisted.find(s=>s.npcId===companion.id));
    expect(service.recordCompanion(replacement,companion,"date-2","diner_date",5,4)).toBeNull();
  }finally{await store.close();await pg.stop();}
},20000);

test("detach waits for newest queued snapshots, retries transient failure, and does not send late saved notifications",async()=>{
  const store=createStore({databaseUrl:""}),sent=[];
  try{
    await store.init();
    let entered,release,calls=0;
    const started=new Promise(r=>entered=r);
    const persistence={getNpcStates:id=>store.getNpcStates(id),saveNpcState:async(id,state)=>{
      calls++;
      if(calls===1){entered();await new Promise(r=>release=r);throw Error("transient");}
      return store.saveNpcState(id,state);
    }};
    const service=svc(persistence),player=actor(sent);await service.attach(player);
    service.recordCompanion(player,companion,"ride-a","first_ride",3,8);await started;
    service.recordCompanion(player,companion,"date-b","diner_date",5,4);
    const detaching=service.detach(player);
    release();await detaching;
    expect(calls).toBe(2);
    expect(sent.some(p=>p.companionSaved)).toBe(false);
    const next=actor();await service.attach(next);
    expect(service.stateFor(next,companion.id)).toMatchObject({affection:8,trust:12,talkCount:2,flags:{companionRide:true,companionLastOuting:"date-b"}});
    expect(service.view(next).contacts.some(c=>c.id===companion.id)).toBe(true);
  }finally{await store.close();}
});
