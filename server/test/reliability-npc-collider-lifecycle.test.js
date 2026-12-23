import { test,expect } from "bun:test";
import { createGameServer } from "../index.js";
import { staticColliderCandidates } from "../../shared/static-collider-index.js";

test("authored server rooms register static arrays; mutable injection keeps linear collision behavior",async()=>{
  const authored=await createGameServer({port:0,databaseUrl:"",liveViceKeyStory:false,trafficCount:0});
  try{
    expect(authored.room.colliders.length).toBeGreaterThan(64);
    expect(staticColliderCandidates(authored.room.colliders,0,0,.42)).not.toBeNull();
    expect(authored.room.police.people.colliders).toBe(authored.room.colliders);
  }finally{await authored.stop();}
  const fixtures=Array.from({length:80},(_,i)=>({x:100+i,z:100,halfW:.4,halfD:.4}));
  const injected=await createGameServer({port:0,databaseUrl:"",liveViceKeyStory:false,trafficCount:0,colliders:fixtures,parkedVehicles:[]});
  try{
    expect(injected.room.colliders).toBe(fixtures);
    expect(staticColliderCandidates(fixtures,0,0,.42)).toBeNull();
  }finally{await injected.stop();}
},12000);
