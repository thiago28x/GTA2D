import {expect,test} from "bun:test";
import {MissionService} from "../services/mission-service.js";
import {createStore} from "../db/store.js";
import {GameRoom} from "../../shared/room.js";
import {getMissionState,missionCurbsideLocked} from "../../shared/missions.js";
import {createRoomDockside} from "../../shared/room-dockside.js";
import {DOCKSIDE_CAR_ID,DOCKSIDE_CAR_COLOR} from "../../shared/dockside-playtest.js";
import {VEHICLE_STATE} from "../../shared/protocol.js";

const parking={x:10,z:12,radius:3,parkingBox:{width:2.8,length:5.4,heading:0}};
const roomTarget={x:0,z:4.15,radius:2.4,venue:{doorId:"door:shop",type:"diner",x:0,z:-2,radius:1.2}};
const steps=[
  {id:"collect",type:"interaction",mode:"foot",anchor:"SHOP",label:"Collect parcel",interaction:{action:"receive",npcId:"redban"}},
  {id:"drive",type:"reach_zone",mode:"vehicle",anchor:"PARK",label:"Park",vehicleKind:"roadCar",modifiers:{curbsideHandoff:true,timeLimitSec:45},interaction:{action:"deliver",npcId:"redban"}},
];
function fixtureMission(id,extra={}){
  return {id,version:1,title:id,briefing:"Parcel",giver:{npcId:"redban"},trigger:{type:"sms"},reward:{cash:100},steps,...extra};
}
async function fixture(){
  const store=createStore({databaseUrl:""});await store.init();
  const service=new MissionService(store,"vice-key-1",{live:true});
  const catalog=[fixtureMission("probe"),fixtureMission("locked",{requires:["missing"]})];
  service.makeRunner=()=>({runner:{catalog,anchors:{SHOP:roomTarget,PARK:parking},run:null},story:{wake:{copy:{}}},wakeLayout:null});
  const room=new GameRoom({store,missions:service,trafficCount:0,colliders:[],buildingAnchors:[{id:"shop",interior:{enabled:true,type:"diner"},x:0,z:0,rotY:0,bodyHalfW:5,bodyHalfD:3}]});
  const sent=[];
  const {player}=await room.addPlayer({id:"phone-test",username:"Tester",sendFn:line=>sent.push(JSON.parse(line))});
  const request=(action,missionId="probe",requestId=crypto.randomUUID())=>{
    room.handleMissionAction(player.id,{action,missionId,requestId});
    return sent.findLast(m=>m.phoneResult?.requestId===requestId);
  };
  const enter=()=>{
    const door=room.doorsById.get("door:shop");Object.assign(player,{x:door.x,z:door.z});
    expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);
  };
  return {service,store,room,player,request,enter};
}
test("phone starts and restarts inside a real room; resume preserves the actual interrupted attempt",async()=>{
  const {service,store,room,player,request,enter}=await fixture();
  enter();
  expect(request("phone_start","locked").phoneResult).toMatchObject({ok:false,code:"LOCKED"});
  const started=request("phone_start");
  expect(started).toMatchObject({phoneResult:{ok:true},run:{status:"active",stepIndex:0}});
  const visitId=player.interior.visitId;
  Object.assign(player.interior.position,{x:0,z:-2});
  room.handleMissionAction(player.id,{action:"interact",missionId:"probe",stepId:"collect",visitId});
  const old=player.missions.runner.run;
  expect(service.view(player).run).toMatchObject({stepIndex:1,cargo:true});
  Object.assign(old,{elapsed:12,rewardBonus:100,choiceRoute:{stepIndex:1,anchor:"PARK"},choices:{buyer:"skim"}});
  expect(request("phone_resume")).toMatchObject({phoneResult:{ok:true},run:{stepIndex:1,remainingSec:33,cargo:true}});
  expect(player.missions.runner.run).toBe(old);
  expect(player.interior.visitId).toBe(visitId);
  expect(request("phone_start","locked").phoneResult.ok).toBe(false);
  const restartId=crypto.randomUUID();
  expect(request("phone_restart","probe",restartId)).toMatchObject({phoneResult:{ok:true},run:{stepIndex:0,objective:{kind:"interaction",stepId:"collect"}}});
  const fresh=player.missions.runner.run;
  expect(fresh).not.toBe(old);
  expect(fresh.elapsed).toBe(0);
  expect(fresh.rewardBonus).toBeUndefined();
  expect(fresh.choices).toBeUndefined();
  expect(fresh.choiceRoute).toBeUndefined();
  expect(player.interior.visitId).toBe(visitId);
  // Retried transport request is an acknowledgement, never another reset.
  request("phone_restart","probe",restartId);
  expect(player.missions.runner.run).toBe(fresh);
  expect(service.view(player).run.cargo).toBeUndefined();
  expect(store.ledger.size).toBe(0);
  await service.detach(player);
  const records=await store.getMissionProgress(player.id);
  expect(records.find(r=>r.missionId==="vice_key_story_checkpoint")).toMatchObject({status:"active",progress:{missionId:"probe",stepIndex:0,elapsed:0}});
  await service.attach(player);
  expect(service.view(player).run).toMatchObject({status:"active",stepIndex:0});
  expect(service.view(player).run.cargo).toBeUndefined();
});
test("phone retries failed or abandoned runs from a car and resets curbside lock without clearing actual law",async()=>{
  const {service,store,room,player,request}=await fixture();
  expect(request("phone_start").phoneResult.ok).toBe(true);
  const old=player.missions.runner.run;
  old.stepIndex=1;old.elapsed=24;old.curbside={stepIndex:1,vehicleId:99,phase:"walking",phaseStartedAt:Date.now(),durationMs:3000,elapsedMs:500};
  Object.assign(player,{mode:"vehicle",vehicleId:99,vehicleModel:"redHatchback"});
  player.law.stars=2;
  expect(missionCurbsideLocked(player)).toBe(true);
  expect(request("phone_resume").run.objective.curbside.phase).toBe("walking");
  expect(request("phone_restart").run.stepIndex).toBe(0);
  expect(missionCurbsideLocked(player)).toBe(false);
  expect(player.vehicleId).toBe(99);
  expect(player.law.stars).toBe(2);
  player.missions.runner.run.status="failed";
  player.missions.runner.run.failureReason="timeout";
  expect(request("phone_restart").run).toMatchObject({status:"active",stepIndex:0});
  player.missions.runner.run.status="abandoned";
  expect(request("phone_restart").run).toMatchObject({status:"active",stepIndex:0});
  player.missions.pending.set("probe",{progress:{cash:100},saved:false});
  expect(request("phone_restart").phoneResult).toMatchObject({ok:false,code:"NOT_READY"});
  player.missions.pending.clear();
  player.missions.runner.run.status="succeeded";
  player.missions.completed.add("probe");
  expect(request("phone_start").phoneResult).toMatchObject({ok:false,code:"COMPLETED"});
  expect(store.ledger.size).toBe(0);
});

test("Dockside retry guides the player to the actual borrowed van, including after it moves",()=>{
  const van={netId:23,modelId:DOCKSIDE_CAR_ID,colorHex:DOCKSIDE_CAR_COLOR,state:VEHICLE_STATE.PARKED,x:42,z:17,speed:0};
  const room={vehicles:{vehicles:new Map([[23,van]])}};
  const dockside=createRoomDockside(room);
  const step={id:"van",type:"reach_zone",mode:"vehicle",anchor:"MARINA",label:"Take van",modifiers:{docksideStage:"van"}};
  const run={status:"active",mission:{id:"dockside_drop",steps:[step],reward:{cash:750}},stepIndex:0,elapsed:0};
  const runner={run,anchors:{MARINA:{x:0,z:0,radius:4}}};
  const player={id:"driver",mode:"foot",vehicleId:null};
  expect(dockside.step(player,run,"van",runner.anchors.MARINA,.05).changed).toBe(true);
  expect(getMissionState(runner).objective).toMatchObject({x:42,z:17,kind:"take_car"});
  van.x=48;
  expect(dockside.step(player,run,"van",runner.anchors.MARINA,.05).changed).toBe(true);
  expect(getMissionState(runner).objective).toMatchObject({x:48,z:17});

  // Switching to an identical van cannot transfer the load, even if
  // another player's private van is parked in the delivery bay.
  const other={...van,netId:24,storyVehicleOwner:"peer",x:0,z:0};
  room.vehicles.vehicles.set(other.netId,other);
  player.vehicleId=other.netId;
  step.modifiers.docksideStage="delivery";
  const tick=()=>dockside.step(player,run,"delivery",runner.anchors.MARINA,.05);
  tick();
  expect(getMissionState(runner).objective).toMatchObject({x:48,z:17,dockside:{recoverVan:true,vanId:23}});
  player.vehicleId=van.netId;
  tick();
  expect(getMissionState(runner).objective.x).toBe(0);
  van.state=VEHICLE_STATE.WRECKED;
  expect(tick().failure).toBe("van_lost");
  dockside.cleanup(player,run);
  expect(run.docksideChase).toBeUndefined();
  expect(other.state).toBe(VEHICLE_STATE.PARKED);
});
