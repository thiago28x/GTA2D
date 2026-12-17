// Usage: node scripts/audit-vice-key-driveability.mjs [regionId] [--strict]
// Game physics exercise below is intentionally low speed and guided, not a full
// player driving simulation. The independent corridor sweep covers roads whose
// authored width or configuration does not produce traffic graph lanes.
import { readFileSync } from 'node:fs';
import { buildIslandStaticLayout } from '../shared/island-layout.js';
import { getRoadLayout, roadFurnitureColliders } from '../shared/road-furniture.js';
import { buildRoadLaneGraph, samplePathAt } from '../shared/traffic-ai.js';
import { stepVehicle, canMoveTo, DEFAULT_VEHICLE_SPEC } from '../shared/vehicle-physics.js';
import { sampleRoadCurve } from '../shared/road-network.js';
import { surfaceHeight, isOnLandOrBridge } from '../shared/island-math.js';

const id = process.argv.slice(2).find(arg => !arg.startsWith('--')) ?? 'vice-key-1';
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('Invalid region ID');
const map = JSON.parse(readFileSync(new URL('../data/island-maps/' + id + '.json', import.meta.url), 'utf8'));
const layout=buildIslandStaticLayout({map});
const colliders=[...layout.colliders,...roadFurnitureColliders(map)];
const diagnostics=[];
const graph=buildRoadLaneGraph(map,colliders,diagnostics);
const round=n=>Math.round(n*100)/100;
const detail=(x,z)=>{
 const obst=colliders.flatMap(c=> Math.hypot(Math.max(Math.abs(x-c.x)-c.halfW,0),Math.max(Math.abs(z-c.z)-c.halfD,0))<1.6 && (c.halfW>=.36||c.halfD>=.36)?[{
  x:round(c.x),z:round(c.z),halfW:round(c.halfW),halfD:round(c.halfD),
  objects:map.objects.filter(o=>!o.deleted&&Math.hypot(o.pos[0]-c.x,o.pos[2]-c.z)<1).map(o=>[o.id,o.name,o.assetType])
 }]:[]);
 return {at:[round(x),round(z)], land:isOnLandOrBridge(x,z,0,map), obstacles:obst};
};
const physical=[];
function simulate(path){
 const start=samplePathAt(path,0), state={x:start.x,z:start.z,heading:start.heading,speed:0};
 const dt=.03, spec={...DEFAULT_VEHICLE_SPEC,maxSpeed:4.6};
 let current=0, lastErr=0, worstErr=0, worstSlope=0, lastGround=surfaceHeight(state.x,state.z,map), collisions=0;
 const stop=Math.max(0,path.length-.55);
 if(!canMoveTo(state.x,state.z,colliders,spec.radius,.15,map))return {reason:'start blocked',...detail(state.x,state.z)};
 for(let steps=0;steps<Math.max(220,path.length/dt/2);steps++){
  let best=Infinity, chosen=current;
  for(let s=Math.max(0,current-.14);s<=Math.min(path.length,current+1.8);s+=.13){
    const p=samplePathAt(path,s), d=Math.hypot(p.x-state.x,p.z-state.z);
    if(d<best){best=d;chosen=s;}
  }
  current=Math.max(current,chosen); worstErr=Math.max(worstErr,best);
  if(current>=stop)return {ok:true,error:round(worstErr),maxGrade:round(worstSlope),collisions};
  const target=samplePathAt(path,Math.min(path.length,current+1.25)), a=Math.atan2(target.x-state.x,target.z-state.z);
  const turn=Math.atan2(Math.sin(a-state.heading),Math.cos(a-state.heading));
  const prevX=state.x, prevZ=state.z;
  const result=stepVehicle(state,{up:state.speed<3.6,left:turn>.025,right:turn<-.025,brake:Math.abs(turn)>.8&&state.speed>1.6},dt,colliders,spec,map);
  if(result.collided)collisions++;
  const ground=surfaceHeight(state.x,state.z,map), d=Math.hypot(state.x-prevX,state.z-prevZ);
  if(d>.05)worstSlope=Math.max(worstSlope,Math.abs(ground-lastGround)/d);
  lastGround=ground;
  if(state.sinking||!isOnLandOrBridge(state.x,state.z,0,map)||best>3.5||collisions>18)
    return {reason:state.sinking?'sank':collisions>18?'repeated collision':'left lane',s:round(current),error:round(best),maxGrade:round(worstSlope),collisions,...detail(state.x,state.z)};
 }
 return {reason:'stalled',s:round(current),error:round(worstErr),maxGrade:round(worstSlope),collisions,...detail(state.x,state.z)};
}
for(const path of [...graph.lanes,...graph.turns]){
 const key=path.corridor||path.fromLane||path.id;
 const r=simulate(path); physical.push({id:path.id,key,kind:path.kind,...r});
}

const corridors=[];
for(const {road,spec} of getRoadLayout(map).sampledRoads){
 const samples=sampleRoadCurve(road.points,road.smooth,1.0), stat={id:road.id,name:road.name,tested:0,failures:[],maxSlope:0};
 for(let i=1;i<samples.length-1;i++){
 const [x,z]=samples[i],a=samples[i-1],b=samples[i+1],d=Math.hypot(b[0]-a[0],b[1]-a[1]);
 if(d<.01)continue;
 const n=[(b[1]-a[1])/d,(a[0]-b[0])/d];
 const margin=Math.max(0,spec.width*.5-1.55), offsets=margin ? [0,-margin/2,margin/2,-margin,margin] : [0];
 const valid=offsets.some(o=>canMoveTo(x+n[0]*o,z+n[1]*o,colliders,1.44,.15,map));
 stat.tested++;stat.maxSlope=Math.max(stat.maxSlope,Math.abs(surfaceHeight(...a,map)-surfaceHeight(...b,map))/d);
 if(!valid){
  const hits=colliders.filter(c=>(c.halfW>=.36||c.halfD>=.36)&&Math.hypot(Math.max(Math.abs(x-c.x)-c.halfW,0),Math.max(Math.abs(z-c.z)-c.halfD,0)) < 1.44+margin);
  stat.failures.push({at:[+x.toFixed(2),+z.toFixed(2)],land:isOnLandOrBridge(x,z,0,map),hits:hits.map(c=>map.objects.find(o=>!o.deleted&&Math.hypot(o.pos[0]-c.x,o.pos[2]-c.z)<.15)?.id??[c.x,c.z])});
 }
 }
 stat.maxSlope=Number(stat.maxSlope.toFixed(3));corridors.push(stat);
}

const warnings = physical.filter(x => !x.ok);
console.log(JSON.stringify({ region: id, colliders: colliders.length, corridors, diagnostics,
  physical: { lanes: graph.lanes.length, turns: graph.turns.length, passed: physical.length - warnings.length, failures: warnings }
}, null, 2));
if (process.argv.includes('--strict') && (warnings.length || corridors.some(x => x.failures.length))) process.exitCode = 1;
