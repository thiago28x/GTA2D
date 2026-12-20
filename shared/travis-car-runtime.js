import { PLAYER_MODE, VEHICLE_STATE } from "./protocol.js";
import { TRAVIS_CAR_MISSION, WAKE_CAR_ID, WAKE_CAR_PAINT } from "./wake-up-broke.js";

const DRIVE_IN_MS=1700, DOOR_CLOSED_MS=1200, DRIVE_OUT_MS=1300;
const TRAVIS_ENTER_MS=2050, TRAVIS_DEPART_MS=3900;
const W=Object.freeze({complete:false});
const D=Object.freeze({complete:true});
const fail=Object.freeze({complete:false,failure:"story_truck_lost"});
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.min(1,Math.max(0,t));
const span=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const pose=car=>({x:car.x,z:car.z,heading:car.heading});
const valid=(v)=>v && v.modelId===WAKE_CAR_ID && ![VEHICLE_STATE.WRECKED,VEHICLE_STATE.SINKING].includes(v.state) && !v.damage?.exploded;
const speaker={npcId:"travis-philips",name:"Travis",portrait:"/assets/npcs/avatars/travis-philips.webp"};
const handoffLine="Looks good. I’m delivering the stuff. If anyone asks, you haven’t seen me.";

function pathPoint(points,ratio,heading) {
  const lengths=points.slice(1).map((p,i)=>span(points[i],p));
  let remaining=lengths.reduce((a,b)=>a+b,0)*ratio;
  for(let i=0;i<lengths.length;i++){
    if(remaining<=lengths[i] || i===lengths.length-1) {
      if(!lengths[i]) continue;
      const a=points[i],b=points[i+1], fraction=clamp(remaining/lengths[i]);
      return {x:mix(a.x,b.x,fraction),z:mix(a.z,b.z,fraction),heading:Math.atan2(b.x-a.x,b.z-a.z)};
    }
    remaining-=lengths[i];
  }
  return {...points[0],heading};
}

/** Local Vice Key only. This adapter moves one existing authoritative vehicle;
 * the client observes a scene and never creates/recolours a gameplay object. */
export function createTravisCarRuntime(room) {
  const layout=room.docksidePlaytest?.wakeUpBroke;
  const story=room.docksidePlaytest?.travisOpening;
  if(!layout || !story) return null;
  const seed=layout.signatureCar;
  if (!seed) return null;
  const live = room.docksidePlaytest.live === true;
  // Reuse the editor's parked car on the first pickup instead of spawning a duplicate.
  const parked = [...room.vehicles.vehicles.values()].find(v => valid(v) &&
    v.state === VEHICLE_STATE.PARKED && Math.hypot(v.x-seed.x, v.z-seed.z) < 0.05);
  const marked=(player)=>[...room.vehicles.vehicles.values()].find(v=>v.travisOpeningCar && valid(v) && (!live || v.storyVehicleOwner === player?.id));
  function touch(car,meta=false){
    car.dirtyTick=room.tickCount;
    room.vehicles.grid.upsert(car.netId,car.x,car.z);
    if(meta) for(const player of room.players.values()){
      player.knownVehicleNetIds.delete(car.netId);
      player.parkedTicks.delete(car.netId);
    }
  }
  function vehiclePose(car,p,speed=0){
    Object.assign(car,p,{speed,bumpVx:0,bumpVz:0,abandoned:false});
    touch(car);
  }
  function fresh(player, resumePose = null){
    if (live && !player) return null;
    if (live && !parked && !resumePose && !room.map?.storyAnchors?.["wake.car"]) return null;
    for(const existing of [...room.vehicles.vehicles.values()]){
      if(existing.travisOpeningCar && existing.driverId==null && (!live || existing.storyVehicleOwner===player.id))room.vehicles.removeVehicle(existing.netId);
    }
    const spec = {...seed,...resumePose,colorHex:WAKE_CAR_PAINT,respawnDelay:0};
    const car = parked && parked.driverId == null && !parked.travisOpeningCar && room.vehicles.get(parked.netId) === parked
      ? parked : live
      ? room.vehicles.spawnVehicle({...spec,state:VEHICLE_STATE.PARKED,tick:room.tickCount})
      : room.vehicles.resetParkedVehicle(spec,room.tickCount);
    if(car) {
      car.colorHex=WAKE_CAR_PAINT;
      car.respawnDelay=0;
      car.travisOpeningCar=true;
      if (live) car.storyVehicleOwner=player.id;
    }
    return car;
  }
  function recover(player,run){
    const data=run?.travis;
    if(!data?.vehicleId || !data.pose) return marked(player) ?? fresh(player);
    let car=room.vehicles.get(data.vehicleId);
    if(!valid(car)||!car.travisOpeningCar || (car.travisOpeningOwner && car.travisOpeningOwner!==player.id) || (live && car.storyVehicleOwner!==player.id)){
      car=marked(player) ?? fresh(player,data.pose);
      if(!car)return null;
      vehiclePose(car,data.pose);
    }
    data.vehicleId=car.netId;
    car.travisOpeningOwner=player.id;
    if(data.paint && car.colorHex!==data.paint){car.colorHex=data.paint;touch(car,true);}
    if(data.scene){
      const { phase }=data.scene;
      data.scene.vehicleId=car.netId;
      data.scene.startedAt=Date.now()-Math.min(data.scene.durationMs,Math.max(0,data.pausedMs||0));
      data.pausedMs=0;
      car.storyScripted=true;
      car.storyLocked=phase.startsWith("travis_");
      player.storyFreeze=true;
      if(phase.startsWith("spray_")){
        Object.assign(player,{vehicleId:car.netId,mode:PLAYER_MODE.IN_VEHICLE,x:car.x,z:car.z,heading:car.heading,speed:0});
        Object.assign(car,{driverId:player.id,driverNetId:player.netId,state:VEHICLE_STATE.DRIVEN});
      }else{
        Object.assign(player,{vehicleId:null,mode:PLAYER_MODE.ON_FOOT,speed:0});
        Object.assign(car,{driverId:null,driverNetId:0,state:VEHICLE_STATE.PARKED});
        car.storyNpcDriver=phase==="travis_depart"?"travis-philips":null;
      }
      touch(car,true);
    }
    return car;
  }
  function phase(data,car,name,durationMs,label=null){
    data.scene={
      phase:name,vehicleId:car.netId,garageId:story.garage?.id,
      startedAt:Date.now(),durationMs,x:car.x,z:car.z,heading:car.heading,
      ...(label?{line:label,speaker}:{}),
    };
    data.from=pose(car);
    touch(car,true);
    return {complete:false,changed:true};
  }
  function cut(player,car,freeze){
    player.storyFreeze=freeze;
    player.inputQueue.length=0;
    player.inputCredit=0;
    car.storyScripted=freeze;
    touch(car,true);
  }
  function step(player,run,stage,ordinary){
    if(run.mission.id!==TRAVIS_CAR_MISSION)return fail;
    if(stage==="take"){
      if(!ordinary)return W;
      const candidate=room.vehicles.get(player.vehicleId);
      if(!valid(candidate)||!candidate.travisOpeningCar||candidate.colorHex!==WAKE_CAR_PAINT||candidate.driverId!==player.id)return W;
      candidate.travisOpeningOwner=player.id;
      run.travis={vehicleId:candidate.netId,paint:candidate.colorHex,pose:pose(candidate)};
      return D;
    }
    const data=run.travis;
    const car=room.vehicles.get(data?.vehicleId);
    if(!valid(car)||!car.travisOpeningCar||car.travisOpeningOwner!==player.id){player.storyFreeze=false;return fail;}
    data.pose=pose(car);
    if(stage==="return") return ordinary&&player.vehicleId===car.netId&&car.driverId===player.id&&data.resprayDone&&car.colorHex===data.paint?D:W;
    const scene=data.scene;
    if(stage==="spray"){
      if(!story.garage)return fail;
      if(!scene){
        if(!ordinary||!data.selectedPaint||player.vehicleId!==car.netId||car.driverId!==player.id)return W;
        cut(player,car,true);
        return phase(data,car,"spray_enter",DRIVE_IN_MS);
      }
      const t=clamp((Date.now()-scene.startedAt)/scene.durationMs);
      const g=story.garage;
      if(scene.phase==="spray_enter"){
        // Give the shutter time to lift before the front bumper reaches it.
        const aligned = clamp(t / .34), u=clamp((t-.34)/.66);
        const from = t < .34 ? data.from : g.apron, end = t < .34 ? g.apron : g.bay;
        const progress = t < .34 ? aligned : u;
        vehiclePose(car,{x:mix(from.x,end.x,progress),z:mix(from.z,end.z,progress),heading:angle(data.from.heading,g.heading,aligned)},u<1?6:0);
        if(t>=1)return phase(data,car,"spray_closed",DOOR_CLOSED_MS);
      }else if(scene.phase==="spray_closed"){
        if(t>=.55&&!data.resprayDone){
          car.colorHex=data.selectedPaint;
          data.paint=car.colorHex;
          data.resprayDone=true;
          touch(car,true);
        }
        if(t>=1)return phase(data,car,"spray_exit",DRIVE_OUT_MS);
      }else if(scene.phase==="spray_exit"){
        const u=clamp((t-.27)/.73);
        vehiclePose(car,{x:mix(g.bay.x,g.apron.x,u),z:mix(g.bay.z,g.apron.z,u),heading:g.heading},u<1?-6:0);
        if(t>=1){
          data.scene=null;
          data.pose=pose(car);
          cut(player,car,false);
          return D;
        }
      }
      data.pose=pose(car);
      return W;
    }
    if(stage==="handoff"){
      if(!scene){
        if(!data.resprayDone||car.colorHex!==data.paint||span(car,story.TRAVIS_HANDOFF)>story.TRAVIS_HANDOFF.radius)return W;
        car.speed=0;
        if(player.vehicleId===car.netId)room.vehicles.exitVehicle(player,room.tickCount);
        if(player.vehicleId!=null || player.mode!==PLAYER_MODE.ON_FOOT)return W;
        Object.assign(car,{storyLocked:true,storyScripted:true,state:VEHICLE_STATE.PARKED,abandoned:false});
        cut(player,car,true);
        data.escape=[pose(car),...story.escape];
        return phase(data,car,"travis_enter",TRAVIS_ENTER_MS,handoffLine);
      }
      const t=clamp((Date.now()-scene.startedAt)/scene.durationMs);
      if(scene.phase==="travis_enter"&&t>=1){
        car.storyNpcDriver="travis-philips";
        return phase(data,car,"travis_depart",TRAVIS_DEPART_MS);
      }
      if(scene.phase==="travis_depart"){
        const u=t*t;
        vehiclePose(car,pathPoint(data.escape,u,car.heading),18*t);
        data.pose=pose(car);
        if(t>=1){
          cut(player,car,false);
          data.scene=null;
          data.departed=true;
          // This is Travis's car now, not a reward. Remove his exited
          // vehicle from the private review simulation after the drive-off.
          room.vehicles.removeVehicle(car.netId);
          return D;
        }
      }
      return W;
    }
    return fail;
  }
  function pause(player,run){
    const data=run?.travis,car=room.vehicles.get(data?.vehicleId);
    if(!data||!valid(car))return;
    data.pose=pose(car);
    if(data.scene)data.pausedMs=Date.now()-data.scene.startedAt;
    player.storyFreeze=false;
  }
  function cleanup(player,run){
    const car=room.vehicles.get(run?.travis?.vehicleId);
    player.storyFreeze=false;
    if(car?.travisOpeningCar){
      if(player.vehicleId===car.netId)room.vehicles.exitVehicle(player,room.tickCount);
      const kept=room.vehicles.get(car.netId);
      if(kept){kept.storyScripted=false;kept.storyLocked=false;kept.abandoned=false;}
    }
    fresh(player);
  }
  return { step,recover,fresh,pause,cleanup };
}
