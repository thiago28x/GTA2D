import {expect,test} from "bun:test";
import {NpcService} from "../../shared/npc-service.js";
import {companionProfile} from "../../shared/companions.js";
import {companionHistory,companionNotes,discoverCompanionNote} from "../../shared/companion-journal.js";

test("transient saves serialize after the latest note and preserve valid older profiles",async()=>{
  const account={id:"test-owner",sendFn(){throw Error("already disconnected");}};
  const saved=new Map(),writes=[];
  const service=new NpcService({
    async getNpcStates(){return [...saved.values()]},
    async saveNpcState(_id,state){
      if(writes.length===0){writes.push("transient error");throw Error("temporary local store error");}
      writes.push(state.flags.companionMemory);saved.set(state.npcId,structuredClone(state));
    },
  });
  const npc=companionProfile("companion:kandy");
  await service.attach(account);
  expect(service.recordCompanion(account,npc,"ride","first_ride",3,8)).toEqual({affection:3,trust:8});
  expect(service.discoverCompanion(account,npc,"food")).toBe(true);
  expect(service.discoverCompanion(account,npc,"food")).toBe(false);
  for(let i=0;i<4;i++)service.recordCompanion(account,npc,"d"+i,"diner_date",4,4,
    {venue:"diner",activity:"coffee",warm:true,discovered:["pastime"]});
  expect(service.recordCompanion(account,npc,"d2","diner_date",4,4,{venue:"diner",activity:"coffee"})).toBe(null);
  await service.detach(account);
  const state=saved.get(npc.id);
  expect(writes[0]).toBe("transient error");
  expect(state.affection).toBe(19);
  expect(companionHistory(state.flags).map(e=>e.id)).toEqual(["d3","d2","d1"]);
  expect(companionNotes(npc,state.flags)).toEqual({food:"coffee",pastime:"day"});
  expect(companionHistory({companionHistory:[null,{id:"bad",venue:"bad",activity:"coffee",at:1}]})).toEqual([]);
  expect(discoverCompanionNote({}, "__proto__")).toBe(null);
  const reopened={id:account.id,sendFn(){}};
  await service.attach(reopened);
  expect(service.view(reopened).contacts.find(c=>c.id===npc.id).companion.journal).toHaveLength(3);
});
