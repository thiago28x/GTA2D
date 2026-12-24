import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {connectSolo} from "../../game3d/solo.js";
import {COMPANION_VENUES} from "../../shared/companions.js";
import {insideWalkable} from "../../shared/date-venues.js";
import {INTERIOR_TYPES,interiorRoom} from "../../shared/interiors.js";
import {C2S,VEHICLE_STATE} from "../../shared/protocol.js";
import {extractGaragesFromMap} from "../../shared/vehicle-ownership.js";
import {listProperties} from "../../shared/property-catalog.js";

test("actual Solo loopback: current-venue date, paired dance, disconnect and reload",async()=>{
  const map=JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url),"utf8"));
  const prior=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const values=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key),
  }});
  const makeNet=()=>({
    onVehicleMeta(){},onNpcState(m){this.contacts=m.contacts;},onPlayerEvent(e){
      if(e.event==="companion" && e.stage)this.event=e;
      if(e.event==="companion_locate")this.locate=e;
      if(e.event==="home_invitation")this.homeInvite=e;
    },
    onInteriorState(){},onInteriorResult(){},onResprayResult(){},onPickupResult(){},onPickupTaken(){},
    onSnapshot(){},acknowledge(){},predictedInputs(){return [];},onWelcome(){},onStatusChange(){},
  });
  let room,reloaded;
  try{
    const net=makeNet();
    room=await connectSolo(net,map,"vice-key-1");
    room.stop();
    const player=room.players.get("solo");
    room.getWorldTime=()=>.92;room.police.people.syncNightWorkers(true);
    const npc=room.police.people.npcs.find(n=>n.companionId==="companion:kandy");
    expect(npc).toBeTruthy();
    const garage=extractGaragesFromMap(room.map).find(g=>g.id==="vk-public-garage-1");
    const car=room.vehicles.spawnVehicle({modelId:"redWedgeSuper",x:garage.spawnX,z:garage.spawnZ,
      heading:garage.spawnHeading,state:VEHICLE_STATE.PARKED});
    Object.assign(player,{x:car.x,z:car.z,elevY:0});
    Object.assign(npc,{x:car.x+1.8,z:car.z,dead:false,leavingForDawn:false,companionClaim:null,
      _dayPresetId:null,inVehicle:false,reaction:null,ejection:null});
    expect(net.ws.send(JSON.stringify({type:C2S.VEHICLE_ENTER,vehicleId:car.netId})).ok).toBe(true);
    let sessionId;
    const action=(sub,value,visitId=player.interior?.visitId)=>net.ws.send(JSON.stringify({
      type:C2S.NPC_ACTION,action:"companion",sub,npcId:npc.id,sessionId,visitId,value,
    }));
    action("ride");sessionId=net.event.id;
    room.companions.step(.05,Date.now()+4500);
    expect(net.event.stage).toBe("riding");
    car.x+=1.5;room.companions.step(.05,Date.now()+5000);
    expect(net.ws.send(JSON.stringify({type:C2S.VEHICLE_EXIT})).ok).toBe(true);
    expect(net.event.stage).toBe("following");
    await Promise.all(player.npcs.companionWrites.values());
    expect(net.contacts.some(c=>c.id===npc.companionId)).toBe(true);
    net.ws.send(JSON.stringify({type:C2S.NPC_ACTION,action:"companion_find",npcId:npc.companionId,requestId:"with-you"}));
    expect(net.locate).toMatchObject({reason:"with_you",requestId:"with-you"});
    expect(net.locate.point).toBeUndefined();

    // Cancel a removed destination without dropping the party.
    action("party_date","donut");
    expect(net.event.target.name).toBe("Glazed");
    room.doorsById.delete(COMPANION_VENUES.donut.doorId);
    room.companions.step(.05,Date.now());
    expect(net.event.target).toBeUndefined();
    expect(net.event.party[0].id).toBe(npc.companionId);

    // Enter another valid diner of the same type with no outbound route.
    const alternate=room.doorsById.get("door:vk-lot-240");
    Object.assign(player,{x:alternate.x,z:alternate.z,elevY:0});
    expect(net.ws.send(JSON.stringify({type:C2S.INTERIOR_ENTER,doorId:alternate.doorId})).ok).toBe(true);
    expect(net.event.party[0].actions.some(a=>a.id==="party_activity_here")).toBe(true);
    const near=player.interior.cast.find(a=>a.companion);
    Object.assign(player.interior.position,{x:near.x,z:near.z});
    const priorAffection=room.npcs.stateFor(player,npc.companionId).affection;
    action("party_discover","spot");
    expect(net.event.reason).toBe("new_note");
    expect(net.event.lineId).toContain("discover_spot");
    expect(room.npcs.stateFor(player,npc.companionId).affection).toBe(priorAffection);
    // All café pairs occupied: the party survives with no blank prompt,
    // imaginary chair, charge, or forced relocation of another guest.
    const occupied=COMPANION_VENUES.diner.pairs.map(p=>({id:"block-"+p.id,...p.partner}));
    const alternativeVisit=player.interior;
    alternativeVisit.cast.push(...occupied);
    const purse=player.money;
    action("party_activity_here");
    expect(net.event.stage).toBe("following");
    expect(net.event.problem).toBe("date_no_table");
    expect(net.event.scene).toBe(null);
    expect(player.money).toBe(purse);
    alternativeVisit.cast=alternativeVisit.cast.filter(a=>!occupied.includes(a));
    player.companionActionAt=0;
    action("party_activity_here");
    expect(net.event.stage).toBe("arrived");
    expect(net.event.scene.visitId).toBe(player.interior.visitId);
    const dinerExit=interiorRoom("diner").exit;
    action("party_end_date");
    expect(net.event.party[0].id).toBe(npc.companionId);
    Object.assign(player.interior.position,{x:dinerExit.x,z:dinerExit.z});
    expect(net.ws.send(JSON.stringify({type:C2S.INTERIOR_EXIT,visitId:player.interior.visitId})).ok).toBe(true);

    const door=room.doorsById.get(COMPANION_VENUES.bar.doorId);
    Object.assign(player,{x:door.x,z:door.z,elevY:0});
    expect(net.ws.send(JSON.stringify({type:C2S.INTERIOR_ENTER,doorId:door.doorId})).ok).toBe(true);
    const visit=player.interior;
    action("party_activity_here");
    expect(net.event.stage).toBe("arrived");
    Object.assign(visit.position,INTERIOR_TYPES.bar.counter);
    await action("order","beer");
    expect(net.event.stage).toBe("seating");
    room.companions.step(.05,Date.now()+4500);
    expect(net.event.stage).toBe("table");
    Object.assign(visit.position,net.event.scene.table.player.approach);
    action("sit");
    room.companions.step(.05,Date.now()+6000);
    expect(net.event.stage).toBe("ordered");
    action("talk","day");
    action("activity","dance");
    expect(net.event.scene.dance.style).toBe("shoulder-roll");
    const dance=net.event.scene.dance;
    Object.assign(visit.position,dance.player);
    room.companions.step(.05,Date.now()+dance.startsAfter+50);
    expect(visit.cast.find(a=>a.companion)?.routine).toBe("dance");
    room.companions.step(.05,Date.now()+dance.startsAfter+7000);
    expect(net.event.stage).toBe("finish");
    // User closes the tab after the activity, without clicking Finish.
    await Promise.all(player.npcs.companionWrites.values());
    expect(room.npcs.stateFor(player,npc.companionId).flags.companionHistory[0].activity).toBe("dance");
    room.companions.detach(player);
    const fresh=makeNet();reloaded=await connectSolo(fresh,map,"vice-key-1");
    reloaded.stop();
    const again=reloaded.players.get("solo");
    const state=reloaded.npcs.stateFor(again,npc.companionId);
    expect(state.flags.companionHistory).toHaveLength(1);
    expect(state.flags).toMatchObject({companionRide:true,companionLastVenue:"bar",companionNotes:["spot","pastime"]});
    // No wall-clock wait just to expire the existing cooldown in this fixture.
    state.flags.companionLastAt=0;
    reloaded.getWorldTime=()=>.92;reloaded.police.people.syncNightWorkers(true);
    const familiar=reloaded.police.people.npcs.find(n=>n.companionId===npc.companionId);
    fresh.ws.send(JSON.stringify({type:C2S.NPC_ACTION,action:"companion_find",npcId:familiar.companionId,requestId:"after-reload"}));
    expect(fresh.locate).toMatchObject({reason:"sighting",requestId:"after-reload",point:{x:familiar.x,z:familiar.z}});
    const ride=reloaded.vehicles.spawnVehicle({modelId:"redWedgeSuper",x:garage.spawnX,z:garage.spawnZ,
      heading:garage.spawnHeading,state:VEHICLE_STATE.PARKED});
    Object.assign(again,{x:ride.x,z:ride.z,elevY:0});
    Object.assign(familiar,{x:ride.x+1.8,z:ride.z,dead:false,leavingForDawn:false,companionClaim:null,
      _dayPresetId:null,inVehicle:false,reaction:null,ejection:null});
    expect(fresh.ws.send(JSON.stringify({type:C2S.VEHICLE_ENTER,vehicleId:ride.netId})).ok).toBe(true);
    fresh.ws.send(JSON.stringify({type:C2S.NPC_ACTION,action:"companion",sub:"ride",npcId:familiar.id}));
    expect(fresh.event.stage).toBe("boarding");
    expect(fresh.event.cue).toBe("board");
    expect(fresh.event.lineId).toContain("reunion_dance");
    reloaded.companions.step(.05,Date.now()+4500);
    expect(fresh.event.stage).toBe("riding");
    expect(fresh.event.lineId).toBeUndefined();
    expect(reloaded.npcs.stateFor(again,npc.companionId)).toEqual(state);

    // The real Solo event stays friendly when there's no reach, and carries
    // a paired pose only in open space. Neither command can farm the journal.
    expect(fresh.ws.send(JSON.stringify({type:C2S.VEHICLE_EXIT})).ok).toBe(true);
    const diner=reloaded.doorsById.get("door:vk-lot-240");
    Object.assign(again,{x:diner.x,z:diner.z,elevY:0});
    expect(fresh.ws.send(JSON.stringify({type:C2S.INTERIOR_ENTER,doorId:diner.doorId})).ok).toBe(true);
    const socialize=fresh.event.id, roomVisit=again.interior, partner=roomVisit.cast.find(a=>a.companion);
    const highFive=()=>fresh.ws.send(JSON.stringify({type:C2S.NPC_ACTION,action:"companion",sub:"party_social",
      value:"high_five",npcId:familiar.id,sessionId:socialize,visitId:roomVisit.visitId}));
    const originalAffinity=reloaded.npcs.stateFor(again,npc.companionId).affection;
    Object.assign(roomVisit.position,{x:partner.x+1.48,z:partner.z});
    highFive();
    expect(fresh.event.lineId).toContain("high_five_near");
    expect(fresh.event.emote).toBeUndefined();
    // Locate a genuinely clear standing angle in this authored room.
    const at=[0,1,2,3,4,5,6,7].map(i=>{
      const u=i*Math.PI/4,dx=.82*Math.cos(u),dz=.82*Math.sin(u);
      return {point:{x:partner.x-dx,z:partner.z-dz},
        center:{x:partner.x-dx*.5,z:partner.z-dz*.5},
        elbow:{x:partner.x-dx*.5+dz*.30/.82,z:partner.z-dz*.5-dx*.30/.82}};
    }).find(({point,center,elbow})=>insideWalkable(roomVisit,point,.42,partner) &&
      insideWalkable(roomVisit,center,.16,partner) && insideWalkable(roomVisit,elbow,.19,partner) &&
      !roomVisit.cast.some(n=>n!==partner && (Math.hypot(n.x-center.x,n.z-center.z)<.43 ||
        Math.hypot(n.x-elbow.x,n.z-elbow.z)<.34)));
    expect(at).toBeTruthy();
    Object.assign(roomVisit.position,at.point);
    const actualClock=Date.now;
    try {
      Date.now=()=>actualClock()+1000;
      highFive();
    } finally {Date.now=actualClock;}
    expect(fresh.event.emote).toMatchObject({pair:"high_five",actorId:partner.id,visitId:roomVisit.visitId});
    partner.seat=.49;
    try {
      Date.now=()=>actualClock()+6000;
      highFive();
    } finally {Date.now=actualClock;}
    expect(fresh.event.lineId).toContain("high_five_seated");
    expect(fresh.event.emote).toBeUndefined();
    expect(reloaded.npcs.stateFor(again,npc.companionId).affection).toBe(originalAffinity);

    // The follower is already in this house; the phone should not promise
    // another arrival or add a duplicate cast entry to the same visit.
    const property=listProperties(reloaded.map).find(p=>p.modelId==="trailer_gulfstream"&&!p.storyOnly);
    reloaded.store.sessionHousing.grant(again.id,property,"test-home");
    Object.assign(roomVisit.position,interiorRoom("diner").exit);
    expect(fresh.ws.send(JSON.stringify({type:C2S.INTERIOR_EXIT,visitId:roomVisit.visitId})).ok).toBe(true);
    const homeDoor=reloaded.doorsById.get(property.doorId);
    Object.assign(again,{x:homeDoor.x,z:homeDoor.z,elevY:homeDoor.elevY??0});
    expect(fresh.ws.send(JSON.stringify({type:C2S.INTERIOR_ENTER,doorId:homeDoor.doorId})).ok).toBe(true);
    const home=again.interior,existing=home.cast.find(a=>a.companion);
    expect(existing?.npcId).toBe(familiar.companionId);
    fresh.ws.send(JSON.stringify({type:C2S.NPC_ACTION,action:"companion",sub:"invite_home",
      npcId:familiar.companionId,visitId:home.visitId,requestId:"follower-already-here"}));
    expect(fresh.homeInvite).toMatchObject({problem:null,alreadyInside:true,visitId:home.visitId});
    expect(fresh.event).toMatchObject({stage:"home_guest",id:socialize});
    expect(home.cast.filter(a=>a.companion)).toEqual([existing]);
    expect(reloaded.npcs.stateFor(again,npc.companionId).affection).toBe(originalAffinity);
  }finally{
    room?.stop();reloaded?.stop();
    if(prior)Object.defineProperty(globalThis,"localStorage",prior);
    else delete globalThis.localStorage;
  }
},10000);
