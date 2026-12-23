import assert from "node:assert/strict";
import {createStore} from "../server/db/store.js";
import {loadRegionMap} from "../server/world/map-loader.js";
import {GameRoom} from "../shared/room.js";
import {buildIslandStaticLayout} from "../shared/island-layout.js";
import {registerStaticColliders} from "../shared/static-collider-index.js";
import {registerStaticCoastline} from "../shared/coastline-index.js";
import {getRandomRoadsideSpawn,registerStaticPierCollisionMap} from "../shared/island-math.js";
import {PLAYER_MODE,VEHICLE_STATE} from "../shared/protocol.js";
import {createHash} from "node:crypto";
import {SpatialGrid} from "../shared/spatial-grid.js";
const packedCellKey=SpatialGrid.prototype._cellKey;
const oldCellKey=function(cx,cz){return `${cx},${cz}`;};
const originalNow=Date.now,originalRandom=Math.random;
const percentile=(a,p)=>a.sort((x,y)=>x-y)[Math.floor((a.length-1)*p)];
async function run(id,registered,coastline=false,npcTraffic=false,packedGrid=true){
 SpatialGrid.prototype._cellKey=packedGrid?packedCellKey:oldCellKey;
 let random=12345,clock=1700000000000;Math.random=()=>((random=Math.imul(random,1664525)+1013904223>>>0)/2**32);
 Date.now=()=>clock;
 const map=structuredClone(loadRegionMap(id,{strict:true}));
 const store=createStore({databaseUrl:""});await store.init();
 if(coastline)registerStaticCoastline(map.terrain);
 if(registered)registerStaticPierCollisionMap(map);
 const layout=buildIslandStaticLayout({map});
 registerStaticColliders(layout.colliders);
 const room=new GameRoom({store,roomId:id,regionId:id,map,colliders:layout.colliders,buildingAnchors:layout.buildingAnchors,
  parkedVehicles:layout.initialParkedVehicles,trafficCount:32,worldClockOffsetSec:600-Date.now()/1000});
 const update=room.police.people.update.bind(room.police.people);
 room.police.people.update=(dt,options)=>update(dt,{...options,fixedTrafficPositions:npcTraffic});
 const ids=[],digest=createHash("sha256");
 for(let i=0;i<30;i++){
  const id="fixture-"+i,spawn=getRandomRoadsideSpawn(Math.random,map);
  const {player}=await room.addPlayer({id,username:id,spawnOverride:spawn,nearbyVehicleWelcome:true,sendFn(msg){
    // Snapshot wire content must stay exact; ignore other optional events that
    // can contain UUIDs from fixture setup.
    if(msg.includes('"type":"snapshot"'))digest.update(msg);
  }});
  ids.push(id);
  if(i%2===0){
   const v=room.vehicles.spawnVehicle({modelId:"redHatchback",x:spawn.x,z:spawn.z,heading:spawn.heading,state:VEHICLE_STATE.DRIVEN,driverId:id});
   v.driverId=id;player.vehicleId=v.netId;player.mode=PLAYER_MODE.IN_VEHICLE;
  }
 }
 const ticks=[],snap=[];
 for(let i=0;i<500;i++){
  clock+=50;
  for(let n=0;n<ids.length;n++)room.enqueueInput(ids[n],{seq:i+1,dt:.05,up:true,left:(i+n)%37<4,right:(i+n)%43<3,azimuth:n*Math.PI/6});
  const start=performance.now();room.step(.05);const elapsed=performance.now()-start;
  if(i>=100)ticks.push(elapsed);
  if(i%4!==3){const ts=performance.now();room.broadcastSnapshots();if(i>=100)snap.push(performance.now()-ts);}
  digest.update(JSON.stringify({
    players:[...room.players.values()].map(p=>[p.id,p.x,p.z,p.mode,p.vehicleId,p.law.hp,p.speed,p.heading,p.animState,p.elevY]),
    cars:[...room.vehicles.vehicles.values()].map(v=>[v.netId,v.modelId,v.x,v.z,v.heading,v.speed,v.state,v.damage,v.driverId,v.altitude]),
    npcs:room.police.people.npcs.map(n=>[n.id,n.x,n.z,n.heading,n.pose,n.dead,n.routineId,n.animPhase]),
  }));
 }
 await store.close();
 return {digest:digest.digest("hex"),players:room.players.size,npcs:room.police.people.npcs.length,vehicles:room.vehicles.vehicles.size,
  tickP50:percentile(ticks,.5),tickP95:percentile(ticks,.95),snapP50:percentile(snap,.5),snapP95:percentile(snap,.95),snapshotBytes:room.snapshotBytes};
}
try{
 for(const id of ["vice-key-1","rust-harbor-3"]){
  if(process.argv.includes("--runtime-all")){
    console.log(JSON.stringify({id,mode:"all registered runtime indices",result:await run(id,true,true,true,true)}));
    continue;
  }
  const grid=process.argv.includes("--grid-key");
  const npcTraffic=process.argv.includes("--npc-traffic")||grid;
  const coast=process.argv.includes("--coastline")||npcTraffic;
  const baseline=()=>run(id,coast,npcTraffic,grid,false);
  const optimized=()=>run(id,true,coast,npcTraffic,grid);
  let a,b;
  if(process.argv.includes("--reverse")){b=await optimized();a=await baseline();}
  else {a=await baseline();b=await optimized();}
  assert.equal(a.digest,b.digest,id+" state/wire mismatch");
  assert.equal(a.snapshotBytes,b.snapshotBytes,id+" network bytes mismatch");
  console.log(JSON.stringify({id,mode:grid?"packed grid after NPC traffic":npcTraffic?"NPC fixed traffic after pier/coastline":coast?"coastline after pier":"pier",baseline:a,registered:b}));
 }
}finally{Date.now=originalNow;Math.random=originalRandom;SpatialGrid.prototype._cellKey=packedCellKey;}
