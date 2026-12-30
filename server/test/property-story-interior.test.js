import { expect, test } from "bun:test";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { createGameServer } from "../index.js";
import { listPlayerDeeds } from "../db/properties.js";
import rawMap from "../../data/island-maps/vice-key-1.json" with {type:"json"};
import { COMPANION_VENUES } from "../../shared/companions.js";
import { listProperties } from "../../shared/property-catalog.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { createVisit } from "../../shared/interior-service.js";
import { deriveDoors } from "../../shared/interiors.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { GULFSTREAM_ENTRY as entry, GULFSTREAM_INTERIOR as room, GULFSTREAM_PRESET as type } from "../../shared/gulfstream-interior.js";
const REGION="vice-key-1";
const storyId="vk-lot-15";
test("Oyster Mill and the purchasable trailer use their own real side steps and one walkable cabin",()=>{
  const map=normalizeIslandMap(rawMap,REGION);
  const {buildingAnchors,colliders}=buildIslandStaticLayout({map});
  const doors=deriveDoors(buildingAnchors);
  for (const id of [storyId,"vk-lot-78"]) {
    const p=listProperties(map).find(p=>p.placementId===id), door=doors.find(d=>d.doorId===p.doorId);
    const anchor=buildingAnchors.find(a=>a.id===id);
    expect(door.type).toBe(type);
    expect(door.x).toBeCloseTo(p.x);
    expect(door.z).toBeCloseTo(p.z);
    const dx=door.x-anchor.x,dz=door.z-anchor.z,t=anchor.rotY;
    expect(dx*Math.cos(t)-dz*Math.sin(t)).toBeCloseTo(entry.x*anchor.scale);
    expect(dx*Math.sin(t)+dz*Math.cos(t)).toBeCloseTo(entry.approachZ*anchor.scale+1.15);
    expect(canPlayerMoveTo(door.x,door.z,colliders,[],undefined,undefined,{map})).toBe(true);
  }
  const {position,obstacles,cast}=createVisit(type,"door:"+storyId), step=.08;
  expect(cast).toHaveLength(0);
  const queue=[[0,0]],seen=new Set(["0,0"]), reached=new Set();
  while(queue.length) {
    const [i,j]=queue.pop(),x=position.x+i*step,z=position.z+j*step;
    expect(Math.abs(x)).toBeLessThan(room.width/2);
    expect(Math.abs(z)).toBeLessThan(room.depth/2);
    if(x< -2.8)reached.add("bedside");
    if(Math.abs(x)<.5 && z<.15)reached.add("galley");
    if(x>2.6)reached.add("entry bench");
    if(Math.hypot(x-room.exit.x,z-room.exit.z)<room.exit.radius)reached.add("exit");
    for(const [a,b] of [[0,1],[1,0],[0,-1],[-1,0]]) {
      const u=i+a,v=j+b,key=u+","+v;
      if(seen.has(key))continue;
      seen.add(key);
      if(canPlayerMoveTo(position.x+u*step,position.z+v*step,obstacles,[],undefined,undefined,{interior:true}))queue.push([u,v]);
    }
  }
  expect(reached).toEqual(new Set(["bedside","galley","entry bench","exit"]));
});

test("Pay Redban settlement, legacy backfill, restart and read-only same-address tours use the real deeds",async()=>{
  const pg=await startDisposablePostgres(); let server;
  const boot=()=>createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,devMode:true,
    serverVersion:{release:null},trustProxy:false,liveViceKeyStory:true,trafficCount:0,cpuSoftCapPct:101,cpuHardCapPct:101});
  const add=async (id,isImpersonation=false)=>{
    const r=await server.room.addPlayer({id,username:id,profile:{isImpersonation},sendFn:()=>{},closeFn:()=>{}});
    expect(r.ok).toBe(true);
    return server.room.players.get(id);
  };
  const receipt={cash:0,homeId:storyId,debtCash:2500,version:1};
  try {
    server=await boot(); const s=server.store;
    for(const who of ["newowner","legacy","visitor","preview"]) {
      await s.sql`INSERT INTO players (id,username,money) VALUES (${who},${who},3500)`;
    }
    await s.saveMissionProgress("legacy","pay_redban","succeeded",receipt);
    await s.saveMissionProgress("preview","pay_redban","succeeded",{...receipt,housingIneligible:true});
    // Settle through Play As, then verify the same deed and balance on regular login after restart.
    const old=await add("legacy"), owner=await add("newowner",true), visitor=await add("visitor");
    await add("preview");
    expect(old.missions.storyHome?.id).toBe(storyId);
    expect(await listPlayerDeeds(s.sql,"legacy")).toHaveLength(1);
    expect(await listPlayerDeeds(s.sql,"newowner")).toHaveLength(0);
    expect(await listPlayerDeeds(s.sql,"preview")).toHaveLength(0);
    owner.missions.pending.set("pay_redban",{progress:receipt,saved:false});
    // A disconnect/DB outage can land between the existing cash receipt and
    // the new deed transaction. Replaying must not charge a second $2,500.
    const service=server.room.missions, grant=service.grantStoryHome;
    service.grantStoryHome=async()=>{throw new Error("simulated housing outage")};
    try {
      await expect(service.persist(owner)).rejects.toThrow("simulated housing outage");
      expect(owner.money).toBe(1000);
      expect(owner.missions.pending.has("pay_redban")).toBe(true);
      expect((await s.getMissionProgress(owner.id)).find(p=>p.missionId==="pay_redban")?.status).toBe("succeeded");
      expect(await listPlayerDeeds(s.sql,owner.id)).toHaveLength(0);
    } finally {service.grantStoryHome=grant;}
    await service.flush(owner,false);
    expect(owner.missions.storyHome?.id).toBe(storyId);
    expect(owner.money).toBe(1000);
    const deeds=await listPlayerDeeds(s.sql,owner.id);
    expect(deeds).toHaveLength(1);
    expect(deeds[0]).toMatchObject({propertyId:REGION+":"+storyId,capacity:1,cashPaid:0,heatPaid:0,source:"story"});
    expect(await listPlayerDeeds(s.sql,visitor.id)).toHaveLength(0);
    const door=server.room.doorsById.get("door:"+storyId);
    for(const player of [owner,visitor]) {
      Object.assign(player,{x:door.x,z:door.z,elevY:0});
      expect(server.room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);
    }
    for(let i=0;i<60 && (!owner.interior.property || !visitor.interior.property);i++) await Bun.sleep(15);
    expect(owner.interior.property?.access).toBe("owner");
    expect(visitor.interior.property?.access).toBe("tour");
    expect(owner.interior.visitId).not.toBe(visitor.interior.visitId);
    expect(await server.room.handleInteriorTransact(visitor.id,{visitId:visitor.interior.visitId,action:"buy"}))
      .toMatchObject({ok:false,code:"PROPERTY_TOUR_READ_ONLY"});
    const expired=visitor.interior;
    expect(server.room.handleInteriorExit(visitor.id,expired.visitId).ok).toBe(true);
    expect(visitor.interior).toBeNull();
    // Date venues and NPC story houses are not commercial residences. Their
    // authored actors and interaction/ordering routes must stay untouched.
    for(const venue of Object.values(COMPANION_VENUES)) {
      const entrance = server.room.doorsById.get(venue.doorId);
      expect(entrance.type).toBe(venue.type);
      Object.assign(visitor,{x:entrance.x,z:entrance.z,elevY:0});
      expect(server.room.handleInteriorEnter(visitor.id,entrance.doorId).ok).toBe(true);
      expect(visitor.interior.propertyAccess).toBeUndefined();
      expect(visitor.interior.cast.some(person=>person.vendor)).toBe(true);
      expect(server.room.handleInteriorExit(visitor.id,visitor.interior.visitId).ok).toBe(true);
    }
    server.store.housingPlaytest=false;
    Object.assign(visitor,{x:door.x,z:door.z,elevY:0});
    expect(server.room.handleInteriorEnter(visitor.id,door.doorId).ok).toBe(true);
    expect(visitor.interior.propertyAccess).toBeUndefined();
    const oldResult=await server.room.handleInteriorTransact(visitor.id,{visitId:visitor.interior.visitId,action:"buy"});
    expect(oldResult.code).not.toBe("PROPERTY_TOUR_READ_ONLY");
    for(const id of ["legacy","newowner","visitor","preview"])await server.room.removePlayer(id);
    await server.stop(); server=null;
    server=await boot();
    for(const id of ["legacy","newowner"]) {
      const player=await add(id);
      expect(player.missions.storyHome?.id).toBe(storyId);
      expect(await listPlayerDeeds(server.store.sql,id)).toHaveLength(1);
      expect(player.money).toBe(id==="legacy"?3500:1000);
    }
  } finally {
    if(server)await server.stop();
    await pg.stop();
  }
},60000);
