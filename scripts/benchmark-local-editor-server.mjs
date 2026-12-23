import {mkdtempSync,copyFileSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRegionMapLoader} from "../server/world/map-loader.js";
import {createGameServer} from "../server/index.js";

const dir=mkdtempSync(join(tmpdir(),"editor-save-benchmark-"));
const id="vice-key-1",rust="rust-harbor-3";
let srv;
try{
 for(const mapId of [id,rust])copyFileSync("data/island-maps/"+mapId+".json",join(dir,mapId+".json"));
 const source=createRegionMapLoader({mapsDir:dir,warn:()=>{}});
 srv=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",mapSource:source,liveViceKeyStory:false,devMode:true,trustProxy:false,trafficCount:32,googleClientId:"",adminEmails:[],localDev:{checkout:{branch:"fixture"},reload:{inject:html=>html},pauseEmptySimulation:true}});
 srv.systemMonitor.setOverrideMetrics({rssMb:100,cpuPct:0,eventLoopLagMs:0,maxTickMs:0});
 const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
 const raw=JSON.parse(readFileSync(join(dir,id+".json"),"utf8"));
 const moving=process.argv.includes("--move-building");
 const foliage=process.argv.includes("--move-foliage");
 const fixtureObject=raw.objects.find(o=>foliage ? o.category==="foliage"&&!o.deleted : o.id==="west-supplies"), initialX=fixtureObject.pos[0];
 const rebuilds=[],timings=[],inspectMs=[];
 let building=0,inspecting=0;
 const create=srv.roomRegistry.createRoom.bind(srv.roomRegistry);
 srv.roomRegistry.createRoom=(...args)=>{const t=performance.now();try{return create(...args);}finally{building+=performance.now()-t;}};
 const inspect=source.inspect;
 source.inspect=(...args)=>{const t=performance.now();try{return inspect(...args);}finally{inspecting+=performance.now()-t;}};
 for(let i=0;i<12;i++){
  raw.name="Fixture "+i;
  if(moving||foliage)fixtureObject.pos[0]=initialX+i*.02;
  building=inspecting=0;
  const start=performance.now();
  const response=await fetch(srv.url+"/__save-map/"+id,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(raw)});
  const result=await response.text();
  if(!response.ok)throw Error(result);
  if(i>=2){timings.push(performance.now()-start);rebuilds.push(building);inspectMs.push(inspecting);}
 }
 console.log(JSON.stringify({map:id,geometryEdits:foliage?"foliage":moving?"building":"none",saveRequestMedianMs:median(timings),roomBuildMedianMs:median(rebuilds),mapInspectMedianMs:median(inspectMs),fileBytes:readFileSync(join(dir,id+".json")).byteLength}));
 // Measure real process CPU spent by idle local gameplay room timers.
 // No browser is running; this isolates background work, not editor FPS.
 const one=srv.roomRegistry.getRoomEntry(id).room;
 const measure=async(label,rooms)=>{
   await Bun.sleep(200);const before=rooms.map(r=>r.tickCount),cpu=process.cpuUsage(),start=performance.now();
   await Bun.sleep(2000);
   const diff=process.cpuUsage(cpu);
   console.log(JSON.stringify({label,elapsedMs:performance.now()-start,cpuMs:(diff.user+diff.system)/1000,ticks:rooms.map((r,i)=>r.tickCount-before[i]),populations:rooms.map(r=>r.police.people.npcs.length),traffic:rooms.map(r=>r.vehicles.vehicles.size)}));
 };
 await measure("vice-empty",[one]);
 const two=srv.roomRegistry.createRoom(rust,{pinned:true}).room;
 await measure("vice+rust-empty",[one,two]);
}finally{await srv?.stop();rmSync(dir,{recursive:true,force:true});}
