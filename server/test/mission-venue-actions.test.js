import { expect, test } from "bun:test";
import {
  chooseMissionOption, getMissionState, interactMission, missionCurbsideLocked,
  startMission, stepMission, validateMissionSteps,
} from "../../shared/missions.js";
import { GameRoom } from "../../shared/room.js";
import { interiorRoom } from "../../shared/interiors.js";
import { createStore } from "../db/store.js";
import { MissionService } from "../services/mission-service.js";
import { stepDocksideStage } from "../../shared/dockside-mission.js";

const venue={doorId:"door:shop",type:"diner",x:2,z:-3,elevY:2.745,radius:1};
const target={x:10,z:20,radius:2,venue};
const other={x:50,z:60,radius:2,venue:{...venue,doorId:"door:buyer",type:"laurelLobby",elevY:0}};
const foot=(anchor=target)=>({x:anchor.x,z:anchor.z,mode:"foot",vehicleId:null,law:{stars:0,respawns:0},
  interior:{doorId:anchor.venue.doorId,type:anchor.venue.type,visitId:"fresh",position:{x:anchor.venue.x,z:anchor.venue.z,elevY:anchor.venue.elevY}}});
const action=(id,extra={})=>({missionId:"probe",stepId:id,visitId:"fresh",...extra});
const interaction=(id,anchor,extra={})=>({id,anchor,type:"interaction",mode:"foot",label:id,interaction:{action:"talk",npcId:"redban",line:"All set."},...extra});
function runner(steps,anchors={ROOM:target,BUYER:other},reward={cash:100}) {
  const mission={id:"probe",version:2,title:"Probe",briefing:"Probe.",reward,giver:{npcId:"redban"},trigger:{type:"sms"},steps};
  validateMissionSteps(mission);
  const result={anchors,catalog:[mission],run:null};
  expect(startMission(result,mission.id)).toBe(true);
  return result;
}

test("indoor action requires the exact live visit, door, room, elevation and real local pose",()=>{
  const r=runner([interaction("office","ROOM")]);
  const p=foot();
  expect(getMissionState(r).objective).toMatchObject({kind:"interaction",stepId:"office",venue,interaction:{speaker:{npcId:"redban"}}});
  expect(stepMission(r,p,10)).toBe(false); // merely standing there never acknowledges
  expect(interactMission(r,{...p,interior:null},action("office"))).toBe(false);
  expect(interactMission(r,p,action("office",{visitId:"old"}))).toBe(false);
  expect(interactMission(r,p,action("office",{visitId:undefined}))).toBe(false);
  expect(interactMission(r,p,action("wrong"))).toBe(false);
  expect(interactMission(r,p,action("office",{missionId:"wrong"}))).toBe(false);
  for(const patch of [{doorId:"door:other"},{type:"surf"},{position:{x:10,z:20,elevY:2.745}},
    {position:{x:2,z:-3,elevY:0}},{position:{x:NaN,z:-3,elevY:2.745}}]) {
    expect(interactMission(r,{...p,interior:{...p.interior,...patch}},action("office",{x:2,z:-3,elevY:2.745}))).toBe(false);
  }
  expect(interactMission(r,p,action("office"))).toBe(true);
  expect(getMissionState(r).status).toBe("succeeded");
  expect(interactMission(r,p,action("office"))).toBe(false);
});

test("choice routes indoor action without spawning police while inside; a real escape and debt balance are required",()=>{
  const choice={id:"route",type:"choice",mode:"foot",anchor:"ROOM",label:"Choose",options:[
    {id:"clean",label:"Clean"},{id:"skim",label:"Skim",route:{anchor:"BUYER",bonusCash:100,startWantedStars:2,requireWantedClear:true}},
  ]};
  const r=runner([choice,interaction("deliver","ROOM",{interaction:{action:"deliver",line:"Thanks."}})],undefined,{cash:100,debtCash:300});
  const p=foot();
  const req=action("route",{optionId:"skim"});
  expect(chooseMissionOption(r,p,{...req,visitId:"old"})).toBe(false);
  expect(chooseMissionOption(r,p,req)).toBe(true);
  expect(getMissionState(r).objective.venue).toEqual(other.venue);
  let raises=0;
  const auth={raiseWanted:(player,stars)=>{raises++;player.law.stars=stars;}};
  expect(stepMission(r,p,.05,auth)).toBe(false);
  expect(raises).toBe(0);
  let buyer=foot(other);
  expect(interactMission(r,buyer,action("deliver"),auth)).toBe(false);
  expect(raises).toBe(0);
  buyer.interior=null;
  stepMission(r,buyer,.05,auth);
  expect(raises).toBe(1);
  buyer.interior=foot(other).interior;
  expect(interactMission(r,buyer,action("deliver"),auth)).toBe(false);
  buyer.law.stars=0;
  buyer.money=0;
  expect(interactMission(r,buyer,action("deliver"),auth)).toBe(true); // publishes shortfall, no completion
  expect(getMissionState(r)).toMatchObject({status:"active",settlementShortfall:100});
  buyer.money=100;
  expect(interactMission(r,buyer,action("deliver"),auth)).toBe(true);
  expect(getMissionState(r)).toMatchObject({status:"succeeded",awardCash:200});
});

test("only authenticated outdoor foot interactions and no street reach zones from inside",()=>{
  const r=runner([interaction("talk","OUT"),{id:"drive",anchor:"OUT",label:"Drive",type:"reach_zone",mode:"foot"}],{OUT:{x:0,z:0,radius:2}});
  const p={x:0,z:0,mode:"foot",vehicleId:null};
  expect(interactMission(r,{...p,interior:foot().interior},action("talk"))).toBe(false);
  expect(interactMission(r,p,action("talk"))).toBe(false);
  expect(interactMission(r,{...p,vehicleId:3},action("talk",{visitId:null}))).toBe(false);
  expect(interactMission(r,p,action("talk",{visitId:null}))).toBe(true);
  expect(stepMission(r,{...p,interior:foot().interior},1)).toBe(false);
  expect(stepMission(r,p,.05)).toBe(true);
});

test("curbside vehicle must stop inside the actual parking rectangle; motion resets approach and cargo is projected",()=>{
  const parking={x:0,z:0,radius:7,parkingBox:{width:3,length:5,heading:Math.PI/2},handoffFrom:{x:4,z:0}};
  const receive={id:"collect",anchor:"PARK",type:"reach_zone",mode:"vehicle",vehicleKind:"roadCar",label:"Park",
    modifiers:{curbsideHandoff:true},interaction:{action:"receive",npcId:"redban",line:"Here."}};
  const deliver={...receive,id:"exchange",interaction:{action:"deliver",cargoAfter:true}};
  const final={...receive,id:"deliver",interaction:{action:"deliver"}};
  const r=runner([receive,deliver,final],{PARK:parking});
  const p={x:0,z:0,mode:"vehicle",vehicleId:3,vehicleModel:"redHatchback",speed:0,missions:{runner:r}};
  const tick=(seconds)=>{for(let i=0;i<Math.ceil(seconds/.05);i++)stepMission(r,p,.05);};
  p.z=2;tick(10); // Within outer radius, but outside rotated rectangle.
  expect(getMissionState(r).objective.curbside.phase).toBe("waiting");
  p.z=0;p.speed=2;tick(10);
  expect(r.run.stepIndex).toBe(0);
  p.speed=0;tick(.5);
  expect(getMissionState(r).objective.curbside.phase).toBe("walking");
  expect(missionCurbsideLocked(p)).toBe(true);
  p.vehicleId=4;tick(.05);
  expect(getMissionState(r).objective.curbside.phase).toBe("waiting");
  expect(missionCurbsideLocked(p)).toBe(false);
  tick(2.5);
  expect(getMissionState(r).objective.curbside.phase).toBe("transferring");
  expect(r.run.stepIndex).toBe(0);
  tick(.8);
  expect(getMissionState(r)).toMatchObject({stepIndex:1,cargo:true});
  tick(3.1);
  expect(getMissionState(r)).toMatchObject({stepIndex:2,cargo:true});
  tick(3.1);
  expect(getMissionState(r).status).toBe("succeeded");
  expect(getMissionState(r).cargo).toBeUndefined();
  expect(missionCurbsideLocked(p)).toBe(false);
});

test("interaction metadata rejects wrong modes, invalid actors and non-delivery exchanges",()=>{
  for(const bad of [
    interaction("bad","ROOM",{mode:"vehicle"}),
    interaction("bad","ROOM",{interaction:{action:"receive",cargoAfter:true}}),
    interaction("bad","ROOM",{interaction:{action:"talk",npcId:"invalid"}}),
    interaction("bad","ROOM",{interaction:{action:"talk",line:"x".repeat(141)}}),
    {...interaction("bad","ROOM"),type:"reach_zone"},
    {...interaction("bad","ROOM"),type:"reach_zone",modifiers:{curbsideHandoff:true}},
  ])expect(()=>validateMissionSteps({id:"probe",steps:[bad]})).toThrow();
});

test("public room action uses authoritative indoor movement and pays once while still inside",async()=>{
  const store=createStore({databaseUrl:""});await store.init();
  const service=new MissionService(store,"vice-key-1");
  const spawn=interiorRoom("diner").spawn;
  const roomAnchor={x:0,z:4,radius:2,venue:{doorId:"door:shop",type:"diner",x:spawn.x,z:spawn.z-1.6,radius:.85,elevY:0}};
  const mission={id:"probe",version:2,title:"Probe",briefing:"Probe.",reward:{cash:100},trigger:{type:"menu"},giver:{npcId:"redban"},
    steps:[interaction("inside","ROOM")]};
  service.makeRunner=()=>({runner:{anchors:{ROOM:roomAnchor},catalog:[mission],run:null},story:null,wakeLayout:null});
  const room=new GameRoom({store,missions:service,trafficCount:0,colliders:[],buildingAnchors:[
    {id:"shop",interior:{enabled:true,type:"diner"},x:0,z:0,rotY:0,bodyHalfW:5,bodyHalfD:3},
    {id:"other",interior:{enabled:true,type:"diner"},x:20,z:0,rotY:0,bodyHalfW:5,bodyHalfD:3},
  ]});
  const sent=[];
  const {player}=await room.addPlayer({id:"probe_user",username:"Tester",sendFn:line=>sent.push(JSON.parse(line))});
  const money=player.money;
  room.handleMissionAction(player.id,{action:"start",missionId:"probe"});
  const moveToDoor=id=>{const door=room.doorsById.get(id);Object.assign(player,{x:door.x,z:door.z});expect(room.handleInteriorEnter(player.id,id).ok).toBe(true);};
  moveToDoor("door:other");
  const wrongVisit=player.interior.visitId;
  room.handleMissionAction(player.id,{action:"interact",...action("inside",{visitId:wrongVisit})});
  expect(player.missions.runner.run.stepIndex).toBe(0);
  expect(room.handleInteriorExit(player.id,wrongVisit).ok).toBe(true);
  moveToDoor("door:shop");
  const visitId=player.interior.visitId;
  room.handleMissionAction(player.id,{action:"interact",...action("inside",{visitId})});
  expect(player.missions.runner.run.stepIndex).toBe(0);
  player.interior.lastMove-=1000;
  expect(room.handleInteriorMove(player.id,{visitId,steps:Array(4).fill([.1,0,1])})).toBe(true);
  expect(Math.hypot(player.interior.position.x-roomAnchor.venue.x,player.interior.position.z-roomAnchor.venue.z)).toBeLessThan(.85);
  room.step(.05);
  expect(player.missions.runner.run.stepIndex).toBe(0);
  room.handleMissionAction(player.id,{action:"interact",...action("inside",{visitId:wrongVisit})});
  expect(player.missions.runner.run.stepIndex).toBe(0);
  room.handleMissionAction(player.id,{action:"interact",...action("inside",{visitId})});
  expect(player.missions.runner.run.status).toBe("succeeded");
  const reaction=service.view(player).storyReaction;
  expect(reaction).toMatchObject({line:"All set.",speaker:{npcId:"redban"}});
  room.handleMissionAction(player.id,{action:"interact",...action("inside",{visitId})});
  expect(service.view(player).storyReaction.id).toBe(reaction.id);
  room.step(.05);
  await service.flush(player);
  expect(player.money).toBe(money+100);
  expect((await store.getMissionProgress(player.id)).find(row=>row.missionId==="probe").status).toBe("succeeded");
  room.step(.05);
  expect(player.money).toBe(money+100);
});

test("a changed saved active mission restarts from a safe retry offer rather than replaying old steps",async()=>{
  const store=createStore({databaseUrl:""});await store.init();
  const player=await store.loadOrCreatePlayer({id:"resume_user",username:"Tester",spawn:{x:0,z:0,heading:0}});
  await store.saveMissionProgress(player.id,"vice_key_story_checkpoint","active",{
    missionId:"probe",version:1,stepIndex:4,elapsed:3,leftAt:Date.now(),rewardBonus:500,
  });
  const service=new MissionService(store,"vice-key-1",{live:true});
  const r=runner([interaction("new","ROOM")]);
  r.run=null;
  service.makeRunner=()=>({runner:r,story:{wake:{copy:{}}},wakeLayout:null});
  await service.attach(player);
  expect(service.view(player)).toMatchObject({run:{status:"abandoned",stepIndex:0},offer:{missionId:"probe"}});
  expect(player.missions.runner.run.rewardBonus).toBeUndefined();
  await service.saveLiveCheckpoint(player);
  expect((await store.getMissionProgress(player.id)).find(row=>row.missionId==="vice_key_story_checkpoint").status).toBe("abandoned");
});

test("an old Dockside checkpoint with a removed intro line safely plays the one new box",()=>{
  const run={dockside:{stage:"meet",phase:"talking",lineIndex:3,phaseStartedAt:0}};
  const player={x:0,z:0,mode:"foot"};
  expect(stepDocksideStage(player,run,"meet",{now:10000,target:{x:0,z:0}})).toMatchObject({changed:true});
  expect(run.dockside.caption.line).toContain("Redban Sunburn");
  expect(stepDocksideStage(player,run,"meet",{now:20000,target:{x:0,z:0}})).toMatchObject({complete:true});
});

test("scripted handoff locks only the current player's movement and voluntary exit, then releases on displacement or forced respawn",async()=>{
  const store=createStore({databaseUrl:""}); await store.init();
  const service=new MissionService(store,"vice-key-1");
  const anchor={x:0,z:0,radius:5,parkingBox:{width:3,length:5,heading:0},handoffFrom:{x:2,z:0}};
  const mission={id:"probe",version:2,title:"Probe",briefing:"Probe.",reward:{cash:100},trigger:{type:"menu"},giver:{npcId:"redban"},steps:[
    {id:"stop",anchor:"PARK",label:"Park",mode:"vehicle",vehicleKind:"roadCar",type:"reach_zone",
      modifiers:{curbsideHandoff:true},interaction:{action:"receive",line:"Here."}},
  ]};
  service.makeRunner=()=>({runner:{anchors:{PARK:anchor},catalog:[mission],run:null},story:null,wakeLayout:null});
  const room=new GameRoom({store,missions:service,trafficCount:0,colliders:[]});
  const {player}=await room.addPlayer({id:"curb_driver",username:"Driver",sendFn:()=>{}});
  Object.assign(anchor,{x:player.x,z:player.z,handoffFrom:{x:player.x+2,z:player.z}});
  const car=room.vehicles.spawnVehicle({modelId:"redHatchback",x:player.x,z:player.z,heading:0,state:"parked"});
  expect(room.handleVehicleEnter(player.id,car.netId).ok).toBe(true);
  room.handleMissionAction(player.id,{action:"start",missionId:"probe"});
  for(let i=0;i<10;i++)room.step(.05);
  expect(missionCurbsideLocked(player)).toBe(true);
  expect(room.handleVehicleExit(player.id)).toMatchObject({ok:false,code:"SCENE_ACTIVE"});
  const pos={x:car.x,z:car.z};
  for(let i=1;i<=10;i++) {
    expect(room.enqueueInput(player.id,{seq:i,dt:.05,up:true})).toBe(true);
    room.step(.05);
  }
  expect(Math.hypot(car.x-pos.x,car.z-pos.z)).toBeLessThan(.15);
  expect(player.inputQueue.length).toBe(0);
  car.x=anchor.x+4; room.step(.05);
  expect(missionCurbsideLocked(player)).toBe(false);
  car.x=anchor.x;car.z=anchor.z;car.speed=0;
  for(let i=0;i<10;i++)room.step(.05);
  expect(missionCurbsideLocked(player)).toBe(true);
  room.respawn(player,{x:anchor.x,z:anchor.z,heading:0});
  expect(missionCurbsideLocked(player)).toBe(false);
  expect(player.vehicleId).toBeNull();
});

test("a passenger picked up directly before dropoff remains bound to the actual boarded car",()=>{
  const pass={npcId:"marta"};
  const pick={id:"pick",type:"reach_zone",anchor:"P",mode:"vehicle",label:"Pick up",role:"pickup",passenger:pass};
  const drop={...pick,id:"drop",anchor:"D",role:"dropoff"};
  const r=runner([pick,drop],{P:{x:0,z:0,radius:2},D:{x:20,z:0,radius:2}});
  const p={x:0,z:0,mode:"vehicle",vehicleId:10,vehicleModel:"redHatchback",vehiclePaint:"#123456"};
  expect(stepMission(r,p,.05)).toBe(true);
  Object.assign(p,{x:20,vehicleId:11});
  expect(stepMission(r,p,.05,{carStillUsable:()=>true})).toBe(false);
  p.vehicleId=10;
  expect(stepMission(r,p,.05,{carStillUsable:()=>true})).toBe(true);
});
