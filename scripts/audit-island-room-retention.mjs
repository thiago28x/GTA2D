import { pathToFileURL } from "node:url";
import { heapStats } from "bun:jsc";
import { mock } from "bun:test";

// Run: bun room-retention.mjs ABSOLUTE_CHECKOUT enabled|baseline|no-ambient injected|canonical [cycles] [collect]
// Use fresh processes in sequence. Only loopback and disposable in-memory stores; no capacity changes.
// "no-ambient" is a causal shadow, not a proposed product setting. GC check is reachability, not a capacity benchmark.
const root=process.argv[2], run=process.argv[3], mode=process.argv[4]??"injected", cycles=+process.argv[5]||8;
const manual=process.argv[6]==="collect";
const imp=x=>import(pathToFileURL(root+"/"+x));
const types={};
function weak(kind,value){(types[kind]??=[]).push(new WeakRef(value));}
const habitatPath=root+"/shared/ambient-life-habitats.js";
if(await Bun.file(habitatPath).exists()){
  const habitatModule=await imp("shared/ambient-life-habitats.js");
  const original=habitatModule.roomAmbientHabitats;
  const seen=new WeakSet();
  mock.module(pathToFileURL(habitatPath).href,()=>({
    ...habitatModule,
    roomAmbientHabitats(...args){
      const habitat=original(...args);
      if(habitat&&!seen.has(habitat)){
        seen.add(habitat);
        weak("habitat",habitat);
        weak("route",habitat.routeBetween);
      }
      return habitat;
    },
  }));
}
const {createGameServer}=await imp("server/index.js");
const {NpcManager}=await imp("shared/npc-manager.js");
const original=NpcManager.prototype.configureAmbientLife;
if(original)NpcManager.prototype.configureAmbientLife=function(...args){
  if(run==="no-ambient")return null;
  const director=original.apply(this,args);
  if(director)weak("director",director);
  return director;
};
const opts=()=>mode==="injected"?
  {port:0,databaseUrl:"",trafficCount:0,colliders:[],parkedVehicles:[]}:
  {port:0,databaseUrl:"",trafficCount:0};
const recordRoom=(room)=>{
  weak("room",room);
  weak("pedestrians",room.police.people);
  weak("mapView",room.map);
  weak("colliders",room.colliders);
};
let roomTimes=[];
async function stopCycle(){
  const t=performance.now(), timings=[];
  const srv=await createGameServer(opts());
  timings.push(performance.now()-t);
  weak("game",srv);
  recordRoom(srv.room);
  const ids=mode==="canonical"?["vice-key-1","mangrove-bay-2","rust-harbor-3"]:["vice-key-1"];
  for(const id of ids){
    const at=performance.now(),room=srv.roomRegistry.createRoom(id).room;
    timings.push(performance.now()-at);
    recordRoom(room);
  }
  await srv.stop();
  roomTimes.push(timings.map(x=>+x.toFixed(2)));
}
async function ticks(force){
  for(let i=0;i<3;i++) {await Bun.sleep(10);if(force)Bun.gc(true);}
  await Bun.sleep(10);
}
function measured(step){
  let m=process.memoryUsage(),j=heapStats();
  const meg=n=>+(n/2**20).toFixed(2);
  const retained=Object.fromEntries(Object.entries(types).map(([k,v])=>[k,`${v.filter(r=>r.deref()!=null).length}/${v.length}`]));
  console.log(JSON.stringify({mode,run,manual,step,rss:meg(m.rss),jsHeap:meg(j.heapSize),capacity:meg(j.heapCapacity),arrayBuffers:meg(m.arrayBuffers),objects:j.objectCount,retained,...(step==="final"?{roomTimes}:null)}));
}
await ticks(true); measured("pre");
for(let i=1;i<=cycles;i++){
  await stopCycle();
  if(i===1||i%2===0||i===cycles){await ticks(manual);measured(i);}
}
await ticks(true);measured("final");
