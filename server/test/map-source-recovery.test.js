import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createDefaultIslandMap } from "../../shared/island-map-schema.js";
import { roomAmbientHabitats } from "../../shared/ambient-life-habitats.js";
import { REGIONS } from "../../shared/regions.js";
import { C2S, PROTOCOL_VERSION, S2C, decodeMessage, encodeMessage } from "../../shared/protocol.js";
import { createRegionMapLoader, loadRegionMap } from "../world/map-loader.js";
import { writeIslandMapFile } from "../world/map-writer.js";
import { RoomRegistry } from "../services/room-registry.js";
import { createStore } from "../db/store.js";
import { createGameServer } from "../index.js";

const regionId = "vice-key-1";
const authenticMap = resolve(import.meta.dir,"../../data/island-maps/vice-key-1.json");
const generic = "This island's map is unavailable. Please try again later.";

test("strict canonical loading is exact for all ten maps, and malformed fixture never becomes a joinable default", () => {
  for (const { id } of REGIONS) expect(loadRegionMap(id,{strict:true}).regionId).toBe(id);
  const mapsDir = mkdtempSync(join(tmpdir(),"map-source-check-"));
  const file = join(mapsDir,`${regionId}.json`);
  const warnings=[];
  const source=createRegionMapLoader({mapsDir, warn:message=>warnings.push(message)});
  try {
    expect(() => source.load(regionId,{strict:true})).toThrow(/vice-key-1\.json.*missing/i);
    expect(source.load(regionId).objects).toEqual([]); // editor-only rescue
    expect(warnings.length).toBe(1);
    writeFileSync(file,"{ broken");
    expect(() => source.load(regionId,{strict:true})).toThrow(/vice-key-1\.json/i);
    expect(source.inspect(regionId).ok).toBe(false);
    expect(warnings.length).toBe(2);
    const map={...createDefaultIslandMap(regionId),name:"Last good"};
    writeIslandMapFile(file,map);
    const good=source.inspect(regionId);
    expect(good.ok).toBe(true);
    expect(source.load(regionId,{strict:true}).name).toBe("Last good");
    writeFileSync(file,'{"regionId":"mangrove-bay-2"}');
    expect(() => source.load(regionId,{strict:true})).toThrow(/Expected regionId/);
    expect(source.load(regionId).name).toBe("Last good");
    expect(source.inspect(regionId).revision).not.toBe(good.revision);
    writeIslandMapFile(file,{...map,name:"Repaired"});
    expect(source.load(regionId,{strict:true}).name).toBe("Repaired");
    expect(source.inspect(regionId).ok).toBe(true);
    expect(() => source.load("constructor",{strict:true})).toThrow(/unknown canonical region/i);
  } finally { rmSync(mapsDir,{recursive:true,force:true}); }
});

test("stale rooms and tickets are not eligible, failed pinned replacement retains the old room", async () => {
  let health={ok:true,revision:"first"};
  const registry=new RoomRegistry({store:null,config:{roomId:regionId},systemMonitor:{canAdmitPlayer:()=>({ok:true}),canSpinRoom:()=>({ok:true})},getRegionMapStatus:()=>health});
  let stopped=0;
  const old={regionId,pinned:true,mapRevision:"first",room:{roomId:regionId,players:new Map([["friend",{}]]),maxPlayers:10,async stop(){stopped++}}};
  registry.rooms.set(regionId,old);
  const ticket=registry.issueTicket({playerId:"waiting",roomId:regionId,regionId});
  health={ok:true,revision:"second"};
  expect(registry.canJoinRoomMap(old)).toBe(false);
  expect(registry.consumeTicket(ticket.ticketId,"waiting").code).toBe("MAP_UNAVAILABLE");
  expect(registry.findJoinableRoom(regionId)).toBeNull();
  expect(registry.rooms.get(regionId)).toBe(old); // an active player is not kicked
  const failed=registry.requestJoin({playerId:"waiting",regionId,preferredRoomId:regionId,strictPreferredRoom:true});
  expect(failed.ok).toBe(false);
  expect(failed.code).toBe("MAP_UNAVAILABLE");
  old.room.players.clear();
  health={ok:false,revision:"bad",reason:generic};
  expect(registry.refreshEmptyRoomsForRegion(regionId)).toBe(0);
  expect(registry.requestJoin({playerId:"waiting",regionId}).code).toBe("MAP_UNAVAILABLE");
  health={ok:true,revision:"second"};
  old.room.interactions={hasPendingWork:()=>true};
  expect(registry.refreshEmptyRoomsForRegion(regionId)).toBe(0);
  expect(registry.rooms.get(regionId)).toBe(old);
  old.room.interactions={hasPendingWork:()=>false};
  registry.createRoom=()=>{throw new Error("intentional fixture layout failure")};
  expect(registry.refreshEmptyRoomsForRegion(regionId)).toBe(0);
  expect(registry.rooms.get(regionId)).toBe(old);
  expect(stopped).toBe(0);
  const replacement={...old,mapRevision:"second",room:{...old.room,players:new Map()}};
  registry.createRoom=()=>{registry.rooms.set(regionId,replacement);return replacement;};
  expect(registry.refreshEmptyRoomsForRegion(regionId)).toBe(1);
  expect(registry.rooms.get(regionId)).toBe(replacement);
  expect(registry.canJoinRoomMap(replacement)).toBe(true);
  expect(stopped).toBe(1);
});

test("strict startup refuses broken map before registering a server instance or opening its store", async () => {
  const mapsDir=mkdtempSync(join(tmpdir(),"map-strict-start-"));
  const source=createRegionMapLoader({mapsDir,warn:()=>{}});
  let initialized=false;
  try {
    writeFileSync(source.path(regionId),"{ bad");
    await expect(createGameServer({port:0,host:"127.0.0.1",mapSource:source,store:{async init(){initialized=true;}},devMode:false})).rejects.toThrow(/vice-key-1\.json/i);
    expect(initialized).toBe(false);
  } finally {rmSync(mapsDir,{recursive:true,force:true});}
});

async function joinSocket(server,token) {
  const ws=new WebSocket(server.wsUrl+`?token=${encodeURIComponent(token)}&regionId=${regionId}`);
  const result= await new Promise((res,rej)=>{
    const timer=setTimeout(()=>rej(new Error("join timed out")),5000);
    ws.addEventListener("open",()=>ws.send(encodeMessage({type:C2S.JOIN,protocol:PROTOCOL_VERSION})));
    ws.addEventListener("message",({data})=>{const message=decodeMessage(data);if([S2C.ERROR,S2C.WELCOME].includes(message?.type)){clearTimeout(timer);res(message);}});
    ws.addEventListener("error",()=>{clearTimeout(timer);rej(new Error("socket error"));});
  });
  ws.close();
  return result;
}

test("locally boot a corrupted disposable map, deny gameplay, repair through the editor route, and rebuild health",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"map-server-rescue-"));
  const source=createRegionMapLoader({mapsDir:dir,warn:()=>{}});
  const file=source.path(regionId);
  writeFileSync(file,"{ invalid authored JSON");
  let server;
  const store=createStore({databaseUrl:""});
  try {
    server=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",store,mapSource:source,
      liveViceKeyStory:true,devMode:true,trustProxy:false,googleClientId:"",adminEmails:[],trafficCount:0,
      cpuSoftCapPct:101,cpuHardCapPct:101,localDev:{checkout:{branch:"map-fixture"},reload:{inject:html=>html}}});
    // Other audit tasks share this machine; capacity is unrelated to map integrity.
    server.systemMonitor.setOverrideMetrics({rssMb:100,cpuPct:0,eventLoopLagMs:0,maxTickMs:0});
    const rescue=server.roomRegistry.getRoomEntry(regionId);
    expect(rescue.mapError).toMatch(/vice-key-1\.json/i);
    expect((await fetch(server.url+"/health")).status).toBe(503);
    const diagnostics=await (await fetch(server.url+"/__editor-errors")).json();
    expect(diagnostics.some(s=>s.includes("vice-key-1.json"))).toBe(true);
    const signup=await fetch(server.url+"/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:"map-repair@test.local",username:"MapRepair",password:"fixturePassword123"})});
    expect(signup.status).toBe(200);
    const {token}=await signup.json();
    const badJoin=await fetch(server.url+"/lobby/join",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({regionId})});
    expect(badJoin.status).toBe(503);
    expect((await badJoin.json()).error).toBe("MAP_UNAVAILABLE");
    expect((await joinSocket(server,token)).code).toBe("MAP_UNAVAILABLE");
    expect(rescue.room.players.size).toBe(0);
    // Read canonical authored bytes, but write ONLY into the injected temp source.
    const repaired=await fetch(server.url+`/__save-map/${regionId}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:readFileSync(authenticMap,"utf8")});
    const response=await repaired.text();
    expect(repaired.status,response).toBe(200);
    expect(source.load(regionId,{strict:true}).objects.length).toBeGreaterThan(1000);
    expect(server.roomRegistry.getRoomEntry(regionId)).not.toBe(rescue);
    expect(server.roomRegistry.canJoinRoomMap(server.roomRegistry.getRoomEntry(regionId))).toBe(true);
    expect((await fetch(server.url+"/health")).status).toBe(200);
    expect(await (await fetch(server.url+"/__editor-errors")).json()).toEqual([]);
    const goodJoin=await fetch(server.url+"/lobby/join",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({regionId})});
    expect(goodJoin.status).toBe(200);
    expect((await goodJoin.json()).status).toBe("admitted");
  } finally { if(server) await server.stop();else await store.close();rmSync(dir,{recursive:true,force:true}); }
},30000);

test("a real editor save replaces shared ambient geometry but never shares live room state",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"ambient-map-revision-"));
  const source=createRegionMapLoader({mapsDir:dir,warn:()=>{}});
  const map=JSON.parse(readFileSync(authenticMap,"utf8"));
  writeIslandMapFile(source.path(regionId),map);
  let server;
  const store=createStore({databaseUrl:""});
  const habitats=room=>roomAmbientHabitats({
    map:room.map,colliders:room.colliders,buildingAnchors:room.buildingAnchors,doors:room.doors,
    beaches:room.police.people.beachFindRoutes, population:room.police.people.authoredPopulation,
    authoredPeople:room.police.people.authoredPlan.people,
  },room.reuseAmbientGeometry);
  try {
    server=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",store,mapSource:source,
      liveViceKeyStory:true,devMode:true,trustProxy:false,googleClientId:"",trafficCount:0,
      localDev:{checkout:{branch:"ambient-fixture"},reload:{inject:html=>html}}});
    const registry=server.roomRegistry, first=registry.getRoomEntry(regionId);
    const second=registry.createRoom(regionId);
    expect(first.mapRevision).toBe(second.mapRevision);
    expect(first.room.map).toBe(second.room.map);
    expect(first.room.colliders).toBe(second.room.colliders);
    expect(first.room.doors).not.toBe(second.room.doors);
    expect(first.room.police.people.ambientLife).not.toBe(second.room.police.people.ambientLife);
    const firstNpc=first.room.police.people.npcs[0], secondNpc=second.room.police.people.npcs[0];
    expect(firstNpc).not.toBe(secondNpc);
    const firstVehicle=first.room.vehicles.vehicles.values().next().value;
    const secondVehicle=second.room.vehicles.get(firstVehicle.netId);
    firstVehicle.speed=7.5;
    expect(secondVehicle.speed).toBe(0);
    firstVehicle.speed=0;
    const before=habitats(first.room);
    expect(habitats(second.room)).toBe(before);
    const site=before.sites.find(s=>s.kind==="towel");
    expect(site).toBeTruthy();
    const edited={...map,objects:map.objects.map(o=>o.id===site.towel.id?{...o,deleted:true}:o)};
    const saved=await fetch(server.url+"/__save-map/"+regionId,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(edited)});
    expect(saved.status,await saved.text()).toBe(200);
    // Retired or waiting rooms keep their original compiled geometry until
    // the registry admits someone to the fresh revision.
    expect(habitats(first.room)).toBe(before);
    expect(registry.canJoinRoomMap(first)).toBe(false);
    const third=registry.createRoom(regionId);
    expect(third.mapRevision).not.toBe(first.mapRevision);
    expect(third.room.colliders).not.toBe(first.room.colliders);
    expect(habitats(third.room).sites.some(s=>s.id===site.id)).toBe(false);
    expect(before.sites.some(s=>s.id===site.id)).toBe(true);
  } finally {
    if(server)await server.stop();
    else await store.close();
    rmSync(dir,{recursive:true,force:true});
  }
},30000);
