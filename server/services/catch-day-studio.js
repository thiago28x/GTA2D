import {
  CATCH_CARD, CATCH_COPY, CATCH_BOAT, CATCH_ID, CATCH_REGION, catchBoatPoints, catchDistance,
  catchFlightLeg, catchFlightPose, isCatchApproach, normalizeCatchCopy, normalizeCatchRoute, newCatchRoute,
} from "../../shared/catch-day-studio.js";
import { createBoatClearance } from "../../shared/boat-navigation.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";

const hold = .65;
const fall = .85;
const planeSpeed = 19;
const heading = (a,b) => Math.atan2(b.x-a.x,b.z-a.z);
const runs = new WeakMap();
const waterByRoom = new WeakMap();
const fail = (code, detail) => ({ok:false,code,detail});
export const catchRun = player => runs.get(player);
export const clearCatchRun = player => runs.delete(player);

export function prepareCatchRun(room, player, request) {
  if(!room.docksidePlaytest?.studio || room.regionId!==CATCH_REGION) return fail("unknown_step");
  const stepIndex=CATCH_CARD.steps.findIndex(s=>s.id===request.stepId);
  if(stepIndex<0)return fail("unknown_step");
  const route=request.route==null ? newCatchRoute() : normalizeCatchRoute(request.route);
  if(!route)return fail("catch_route","Draft route has invalid points or dimensions.");
  let water=waterByRoom.get(room);
  if(!water){water=createBoatClearance(room.map,[],room.colliders);waterByRoom.set(room,water);}
  const boat=catchBoatPoints(route);
  for(let i=0;i<boat.length;i++){
    if(!water.clear(boat[i].x,boat[i].z))return fail("catch_route",CATCH_CARD.steps[i].anchor+" sits in blocked water. Move it in Map Editor → Stories.");
    if(i>0&&!water.clearLeg(boat[i-1],boat[i]))return fail("catch_route","Boat leg to "+CATCH_CARD.steps[i].anchor+" crosses blocked water.");
  }
  const from=boat[Math.max(0,stepIndex-1)],target=boat[Math.max(1,stepIndex)];
  const goal=heading(from,target),start=stepIndex===0?from.heading:goal;
  // Spawn on a clear part of the approach, never inside a dock hull or pickup.
  let pose;
  for (const along of [0,3,6,9,-3,-6,12]) {
    for(const across of [0,3.8,-3.8,6,-6]){
      const x=from.x+Math.sin(goal)*along+Math.cos(goal)*across;
      const z=from.z+Math.cos(goal)*along-Math.sin(goal)*across;
      if(!water.clear(x,z)||!water.clearLeg({x,z},target))continue;
      if(stepIndex>0&&catchDistance({x,z},target)<(target.radius??0)+3)continue;
      const busy=room.vehicles.grid.queryRadius(x,z,9).some(id=>{
        const v=room.vehicles.get(id);
        return v&&v.studioOwner!==player.id&&(v.altitude||0)<2.5&&catchDistance(v,{x,z})<(v.spec.radius||1.8)+2.7;
      });
      if(!busy){pose={x,z,heading:start};break;}
    }
    if(pose)break;
  }
  if(!pose)return fail("no_safe_spawn",CATCH_CARD.steps[stepIndex].anchor);
  return {ok:true,route,stepIndex,pose,copy:normalizeCatchCopy(request.copy)};
}
function cue(run,key) {
  const [speaker] = CATCH_COPY[key];
  run.line={serial:++run.serial,speaker,text:run.copy[key],key};
  run.cueAt=run.time;
}
function advance(run,index) {
  run.stepIndex=index;
  run.stepTime=0;
  run.holdTime=0;
  run.dropAt=null;
  run.near=false;
  run.missed=false;
  run.planePath=index===0 ? catchFlightLeg(run.route,0)
    : index===4 ? run.route.plane.slice(run.route.plane.findIndex(p=>p.drop===2))
    : catchFlightLeg(run.route,index-1);
  run.planeDistance=0;
  run.plane=catchFlightPose(run.planePath,0);
  run.phase=index===0?"Cast off":index===4?"Approach the berth":"Travis is on approach";
}
export function startCatchRun(player,prep,boat) {
  const run={id:crypto.randomUUID(),boatId:boat.netId,route:prep.route,copy:prep.copy,status:"active",
    time:0,serial:0,cueAt:-Infinity,cargo:Math.max(0,prep.stepIndex-1),spawn:prep.pose};
  runs.set(player,run);
  advance(run,prep.stepIndex);
  if(prep.stepIndex===0)cue(run,"launch");
  return run;
}
export function abandonCatchRun(player) {
  const run=catchRun(player);
  if(run?.status!=="active")return false;
  run.status="abandoned";
  run.phase="Abandoned";
  return true;
}

export function stepStudioCatchRoom(room,dt) {
  for(const player of room.players.values()) {
    const run=catchRun(player);
    if(run?.status!=="active")continue;
    const v=room.vehicles.get(run.boatId);
    if(!v||v.damage?.exploded||[VEHICLE_STATE.WRECKED,VEHICLE_STATE.SINKING].includes(v.state)||player.pendingRespawn){
      run.status="failed";run.phase="Boat lost. Retry this checkpoint.";continue;
    }
    const aboard=player.vehicleId===run.boatId;
    if(!aboard&&run.aboard!==false)cue(run,"reboard");
    run.aboard=aboard;
    run.time+=dt;
    if(!aboard){run.phase="Reboard the speedboat";continue;}
    run.stepTime+=dt;
    const index=run.stepIndex;
    // The aircraft waits with the player on the cast-off beat, and each
    // subsequent pass is gated by the previous pickup rather than a deadline.
    const speed=index===0?7:planeSpeed;
    run.planeDistance+=speed*dt;
    run.plane=catchFlightPose(run.planePath,run.planeDistance);
    if(index===0){
      run.phase="Cast off";
      if(catchDistance(v,run.spawn)>=6){advance(run,1);cue(run,"castOff");}
      continue;
    }
    if(index===4) {
      run.phase="Approach the berth";
      run.holdTime=catchDistance(v,run.route.finish)<=run.route.finish.radius&&Math.abs(v.speed)<1.2?run.holdTime+dt:0;
      if(run.holdTime>=hold){run.status="succeeded";run.phase="Tied up";cue(run,"finish");}
      continue;
    }
    const target=run.route.drops[index-1];
    if(run.dropAt===null&&run.plane?.done){
      run.dropAt=run.time;run.release={...run.plane};cue(run,"splash"+index);
    }
    const since=run.dropAt===null?-1:run.time-run.dropAt;
    if(run.plane?.done && since>=0){
      // Depart from the drop point along the same heading. The next stage
      // begins a new paced pass, so drivers never need to race the plane.
      const h=run.plane.heading,leg=since*planeSpeed;
      run.plane.x+=Math.sin(h)*leg;
      run.plane.z+=Math.cos(h)*leg;
      run.plane.altitude+=Math.min(6,since*1.4);
    }
    if(since<fall){run.phase=since<0?"Travis is on approach":"Parcel falling";continue;}
    const near=catchDistance(v,target)<=target.radius*1.2;
    const valid=isCatchApproach(v,target);
    run.phase=valid?"Luana is grabbing the parcel":near?"Slow down with the parcel on the right":"Line up beside the floating parcel";
    run.holdTime=valid?run.holdTime+dt:0;
    if(!near&&run.near&&!run.missed&&run.time-run.cueAt>2.8){run.missed=true;cue(run,"miss");}
    run.near=near;
    if(run.holdTime>=hold){
      run.cargo=index;
      advance(run,index+1);
      cue(run,"pickup");
    }
  }
}
export function catchRunView(room,player) {
  const r=catchRun(player);
  if(!r)return null;
  const s=CATCH_CARD.steps[r.stepIndex];
  const boat=room.vehicles.get(r.boatId);
  const aboard=player.vehicleId===r.boatId;
  const target=r.stepIndex===0?r.route.drops[0]:r.stepIndex===4?r.route.finish:r.route.drops[r.stepIndex-1];
  const objective=r.status==="active"?{
    x:aboard?target.x:boat?.x??target.x,z:aboard?target.z:boat?.z??target.z,
    radius:aboard?target.radius:2.25,kind:"water_pickup",
    label:aboard?s.label:"Reboard the speedboat.",
  }:null;
  const parcel=r.stepIndex>0&&r.stepIndex<4&&r.dropAt!==null?
    {x:target.x,z:target.z,radius:target.radius,age:r.time-r.dropAt,release:r.release,pickup:r.holdTime/hold,fall}:null;
  return {
    run:{missionId:CATCH_ID,stepIndex:r.stepIndex,status:r.status,objective},
    step:{id:s.id,anchor:s.anchor,type:s.type,mode:s.mode},
    phase:r.phase,speaker:r.line?.speaker==="travis-philips"?"Travis":r.line?"Luana":null,
    vehicle:boat?{id:boat.netId,modelId:boat.modelId,hp:boat.damage?.hp}:null,
    actions:{wreck:!!boat&&r.status==="active",lose:false,expire:false},
    catchView:{id:r.id,time:r.time,stepIndex:r.stepIndex,status:r.status,phase:r.phase,boatId:r.boatId,cargo:r.cargo,
      plane:r.plane,parcel,target:objective,line:r.line,aboard,pose:boat?{x:boat.x,z:boat.z,heading:boat.heading}:null},
  };
}
