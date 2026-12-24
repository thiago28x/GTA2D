// Simulate visits beyond the former seven-minute timeout, then ask the guest to leave.
// No account, item ledger or browser. Defaults to 1,296 complete visits.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {interiorRoom} from "../shared/interiors.js";
import {createVisit} from "../shared/interior-service.js";
import {homeCanStand,homeRoute} from "../shared/home-routines.js";
import {homeImprovClear,homeLoungeSpots} from "../shared/home-moments.js";
import {createHomeGuest,stepHomeGuest,homeGuestLeave} from "../shared/home-guest.js";
import {listProperties} from "../shared/property-catalog.js";

const map=JSON.parse(readFileSync(new URL("../data/island-maps/vice-key-1.json",import.meta.url)));
const types=[...new Set(listProperties(map).map(p=>p.modelId))];
const people=["quiet","carnival","crateDigger","foodie","daydreamer","competitor"];
const times=[.44,.78,.92],seeds=process.argv.includes("--quick")?[19,42]:
  process.argv.includes("--extended")?[5,16,89,104,511,839,1013,2759,5249,7001,9203,12853,22349,47791,61403,89011]:
  [7,19,42,77,311,2026,2291,4944];
const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const random=(seed)=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const summary={quiet:[],carnival:[],crateDigger:[],foodie:[],daydreamer:[],competitor:[]};

function loungeHost(visit){
  const origin={...visit.position};
  let result=null;
  for(const spot of homeLoungeSpots(visit.type)){
    for(const [x,z] of [[1.55,0],[0,1.55],[-1.55,0],[0,-1.55],[1.15,1.15],[-1.15,-1.15]]){
      const host={x:spot.x+x,z:spot.z+z};
      Object.assign(visit.position,host);
      if(homeImprovClear(visit,spot) && homeCanStand(visit,host,.32) && homeRoute(visit,origin,host)){result=host;break;}
    }
    if(result)break;
  }
  Object.assign(visit.position,origin);
  return result;
}
function run(type,personality,timeOfDay,seed,stayByDoor){
  const room=interiorRoom(type),visit=Object.assign(createVisit(type,"local-audit"),{
    propertyAccess:"owner",property:{id:"qa-deed",access:"owner"},
  });
  const lounge=stayByDoor?null:loungeHost(visit);
  const guest=createHomeGuest(visit,{personality},0,random(seed),{getWorldTime:()=>timeOfDay});
  let actor,prior=null,lastActivity=null,improv=0,offFloor=0,walkClose=0,repeated=0,captions=0,ends;
  const acts=new Set();
  for(let now=0;now<440_000;now+=100){
    if(now===12_000 && lounge && actor && near(actor,lounge)>.9)Object.assign(visit.position,lounge);
    if(now===399_000 && lounge && actor && near(actor,room.spawn)>.9)Object.assign(visit.position,room.spawn);
    if(now===425_000)homeGuestLeave(guest,now);
    const event=stepHomeGuest(guest,visit,actor,now);
    if(event?.kind==="arrive")actor={...event.point,companion:true,seat:0};
    if(event?.kind==="done"){assert.ok(now>=425_000,"Guest left without a request");ends=event;break;}
    if(!actor)continue;
    if(!actor.seat&&!homeCanStand(visit,actor))offFloor++;
    if(event?.moving && near(actor,visit.position)<.50)walkClose++;
    const {homeRoutine:next}=actor;
    if(next && next!==prior){
      if(next.id==="improv")improv++;
      else {
        if(next.id===lastActivity)repeated++;
        lastActivity=next.id;
        acts.add(next.id);
      }
    }
    prior=next;
    if(event?.cue && !["home_arrive","home_goodbye","home_exit_wait"].includes(event.cue))captions++;
  }
  assert.ok(ends,JSON.stringify({type,personality,timeOfDay,seed,phase:guest.phase}));
  assert.equal(offFloor,0,JSON.stringify({type,personality,seed,offFloor}));
  assert.equal(walkClose,0,JSON.stringify({type,personality,seed,walkClose}));
  assert.ok(improv<=1,JSON.stringify({type,personality,seed,improv}));
  if(personality==="quiet" || personality==="daydreamer")assert.equal(improv,0);
  return {type,personality,timeOfDay,seed,improv,captions,repeated,acts:acts.size,door:ends.doorway===true,
    timeOut:ends.timedOut===true,hostMoved:Boolean(lounge),
    ...(ends.timedOut?{lastPosition:{x:actor.x,z:actor.z},hostPosition:visit.position}:{})};
}
for(const [i,type] of types.entries())for(const [j,personality] of people.entries())for(const [k,timeOfDay] of times.entries())
  for(const [level,seed] of seeds.entries()){
    const result=run(type,personality,timeOfDay,seed+i*2729+j*463+k*719,level%2===0);
    summary[personality].push(result);
  }
const sum=(values,key)=>values.reduce((n,v)=>n+Number(v[key]),0);
const per=Object.fromEntries(Object.entries(summary).map(([persona,v])=>[persona,{
  visits:v.length,doorways:sum(v,"door"),timeouts:sum(v,"timeOut"),improv:sum(v,"improv"),
  meanDistinct:+(sum(v,"acts")/v.length).toFixed(2),meanCaptions:+(sum(v,"captions")/v.length).toFixed(2),
}]));
const all=Object.values(summary).flat();
console.log(JSON.stringify({visits:all.length,doorways:sum(all,"door"),timeouts:sum(all,"timeOut"),
  spontaneous:sum(all,"improv"),hostMoved:sum(all,"hostMoved"),immediateRepeats:sum(all,"repeated"),
  fallbackCases:all.filter(v=>v.timeOut),per},null,2));
assert.equal(sum(all,"door"),all.length,"A nominal visit did not end at the real doorway");
assert.equal(sum(all,"repeated"),0);
assert.ok(per.carnival.improv>0 && per.crateDigger.improv>0 && per.competitor.improv>0);
assert.ok(per.quiet.meanCaptions<per.carnival.meanCaptions);
