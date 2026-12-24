// Reproducible, renderer-free stress audit of private household visits.
// Run: bun scripts/audit-home-life.mjs [--day-night] [--seed=42]
// No server, real account, map modifications, or database is used.
import { readFileSync } from 'node:fs';
import {listProperties} from '../shared/property-catalog.js';
import {createVisit} from '../shared/interior-service.js';
import {createHomeGuest,stepHomeGuest,homeGuestLeave,homeGuestPause} from '../shared/home-guest.js';
import {homeFurnitureSites,homeCanStand} from '../shared/home-routines.js';
import {companionProfile} from '../shared/companions.js';

const map=JSON.parse(readFileSync(new URL('../data/island-maps/vice-key-1.json',import.meta.url)));
const types=[...new Set(listProperties(map).map(p=>p.modelId))];
const personas=['quiet','carnival','crateDigger','foodie','daydreamer','competitor'];
const phases=process.argv.includes('--day-night')?[.5,.93]:[.5];
const seedArg=process.argv.find(a=>a.startsWith('--seed='));
const seed=seedArg?Number(seedArg.slice(7)):0;
if(!Number.isSafeInteger(seed))throw Error('Seed must be an integer');
const interval=50,leaveAt=120_000,deadline=145_000;
const problems=[],runs=[],stepTimings=[];
function randomFrom(seed){
  let n=seed;
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}
for(const [typeIndex,type] of types.entries()){
  for(const [personaIndex,personality] of personas.entries()){
    for(const worldTime of phases){
      const random=randomFrom(seed+101*typeIndex+personaIndex+1);
      const ctx={type,personality,worldTime};
      const visit=createVisit(type,`audit/${typeIndex}/${personaIndex}/${worldTime}`);
      visit.propertyAccess='owner';
      visit.property={id:`audit-deed-${typeIndex}`,access:'owner'};
      const guest=createHomeGuest(visit,{...companionProfile('companion:kandy'),personality},0,random,
        {getWorldTime:()=>worldTime});
      const approaches=homeFurnitureSites(type).flatMap(s=>s.approach);
      const spawn={...visit.position};
      let actor=null,done=false,current=null,finish=null,completion=null;
      const activityCounts={};
      for(let time=0;time<deadline;time+=interval){
        // Adversarial host stands near different furniture, including likely
        // destinations. Periodic conversation should pause safely, not warp.
        if(time>5000 && time%9000===0 && time<leaveAt && approaches.length)
          Object.assign(visit.position,approaches[Math.floor(random()*approaches.length)]);
        if(time>=14_000 && time<leaveAt && time%17_000===0 && actor)homeGuestPause(guest,visit,actor,time);
        if(time===leaveAt){Object.assign(visit.position,spawn);homeGuestLeave(guest,time);}
        const start=performance.now();
        const result=stepHomeGuest(guest,visit,actor,time);
        stepTimings.push(performance.now()-start);
        if(result?.kind==='arrive'){
          actor={...result.point,companion:true};visit.cast.push(actor);
        }
        if(result?.kind==='done'){done=true;finish=time;completion=result.doorway?'doorway':result.timedOut?'timeout':'other';break;}
        if(actor && !actor.seat && !homeCanStand(visit,actor)){
          problems.push({...ctx,time,problem:'standing position invalid',x:actor.x,z:actor.z});break;
        }
        const act=actor?.homeRoutine?.id??null;
        if(act!==current && act)activityCounts[act]=(activityCounts[act]??0)+1;
        current=act;
      }
      if(!done)problems.push({...ctx,problem:'departure did not complete within bounded audit window'});
      if(done && finish<leaveAt)problems.push({...ctx,problem:'early termination before requested departure',finish});
      if(done && completion!=='doorway')problems.push({...ctx,problem:'did not depart at a real doorway',completion,finish});
      const unique=Object.keys(activityCounts).length;
      if(!unique)problems.push({...ctx,problem:'no observable activity'});
      runs.push({...ctx,unique,activityCounts,finish,completion});
    }
  }
}
const sorted=runs.map(r=>r.unique).sort((a,b)=>a-b);
const timings=stepTimings.sort((a,b)=>a-b);
const q=(list,f)=>list[Math.floor((list.length-1)*f)];
const personaBreakdown=Object.fromEntries(personas.map(personality=>{
  const selected=runs.filter(r=>r.personality===personality),counts={};
  for(const r of selected)for(const [id,n] of Object.entries(r.activityCounts))counts[id]=(counts[id]??0)+n;
  return [personality,Object.fromEntries(Object.entries(counts).sort((a,b)=>b[1]-a[1]))];
}));
console.log(JSON.stringify({seed,runs:runs.length,types,phases,violations:problems.length,problems:problems.slice(0,12),
  uniqueActivitiesPerVisit:{min:sorted[0],median:q(sorted,.5),max:sorted.at(-1)},
  realDoorDepartures:runs.filter(r=>r.completion==='doorway').length,
  deadlineRemovals:runs.filter(r=>r.completion==='timeout').length,
  maxDepartureDelayMs:Math.max(...runs.map(r=>Math.max(0,(r.finish??deadline)-leaveAt))),
  singleGuestStepMs:{p50:q(timings,.5),p95:q(timings,.95),max:timings.at(-1)},personaBreakdown,
  note:'CPU-only individual simulation steps in a local audit; not live server or GPU FPS.'},null,2));
if(problems.length)process.exitCode=1;
