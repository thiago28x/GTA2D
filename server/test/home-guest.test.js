import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {connectSolo} from "../../game3d/solo.js";
import {GameRoom} from "../world/room.js";
import {interactCompanionWardrobe} from "../../shared/companion-wardrobe.js";
import {C2S,VEHICLE_STATE} from "../../shared/protocol.js";
import {extractGaragesFromMap} from "../../shared/vehicle-ownership.js";
import {unpackPedestrian} from "../../shared/police-wire.js";
import {createSnapshotFrame} from "../../shared/room-snapshot-frame.js";
import {createVisit} from "../../shared/interior-service.js";
import {interiorRoom} from "../../shared/interiors.js";
import {listProperties} from "../../shared/property-catalog.js";
import {soloPropertyClient} from "../../shared/session-housing.js";
import {companionProfile} from "../../shared/companions.js";
import {homeCanStand,homeFurnitureSites,homeRoute,homeTrustsVisitor} from "../../shared/home-routines.js";
import {createHomeGuest,homeGuestLeave,homeGuestPause,stepHomeGuest} from "../../shared/home-guest.js";
import {COMPANION_LINES,pickCompanionLine} from "../../shared/companion-copy.js";

const map=JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url)));
const kandy="companion:kandy";
const types=()=>[...new Set(listProperties(map).map(p=>p.modelId))];
const messages=()=>({
  events:[],onVehicleMeta(){},onNpcState(){},onPlayerEvent(e){this.events.push(e);},
  onInteriorState(){},onInteriorResult(){},onResprayResult(){},onPickupResult(){},onPickupTaken(){},
  onSnapshot(){},acknowledge(){},predictedInputs(){return [];},onWelcome(){},onStatusChange(){},
});
const last=(net,event)=>net.events.findLast(e=>e.event===event && (event!=="companion" || e.stage));

test("home affordances are attached to existing fixtures and reachable by an adult guest across deed layouts",()=>{
  expect(homeFurnitureSites("diner")).toEqual([]);
  for(const type of types()){
    const visit=createVisit(type,"test");
    const plan=interiorRoom(type);
    const available=homeFurnitureSites(type).filter(s=>s.approach.some(p=>homeRoute(visit,plan.spawn,p)));
    expect(available.length,type).toBeGreaterThan(3);
    expect(available.some(s=>s.action.id==="fridge"),type).toBe(true);
    expect(available.some(s=>s.action.seated),type).toBe(true);
    for(const s of available)for(const p of s.approach)expect(homeCanStand(visit,p,.32)).toBe(true);
    expect(homeRoute(visit,plan.spawn,{x:200,z:200})).toBeNull();
  }
});

test("the new routines reach their authored fixtures and return to walkable floor",()=>{
  for(const type of types()){
    const room=interiorRoom(type);
    const visit=Object.assign(createVisit(type,"home"),{propertyAccess:"owner",property:{id:"deed",access:"owner"}});
    const ids={sleep:["bed","trailerBunk"],wardrobe:["wardrobe","nightstand"],shower:["shower"],toilet:["toilet"],
      washFace:["vanity"],water:["plant","snakePlant","parlorPalm"]};
    for(const [id,props] of Object.entries(ids)){
      if(!room.props.some(p=>props.includes(p.type)))continue;
      const guest=createHomeGuest(visit,companionProfile(kandy),0,()=>.33,{present:true});
      const reachable=guest.options.filter(s=>s.action.id===id && s.approach.some(p=>homeRoute(visit,room.spawn,p)));
      expect(reachable.length,type+" "+id).toBeGreaterThan(0);
      guest.options=reachable;
      const actor={...room.spawn,seat:0,companion:true};
      // Isolate each autonomous choice with a host clear of its approach.
      Object.assign(visit.position,{x:100,z:100});
      let used=false,finished=false;
      for(let now=0;now<=56_000;now+=100){
        stepHomeGuest(guest,visit,actor,now);
        if(actor.homeRoutine){
          expect(actor.homeRoutine.id).toBe(id);
          expect(props).toContain(guest.site.fixtureType);
          if(["shower","toilet","sleep"].includes(id))expect(actor.seat).toBeGreaterThan(0);
          used=true;
        }else if(used){
          expect(homeCanStand(visit,actor)).toBe(true);
          expect(visit.homeGuestFixture).toBeNull();
          finished=true;break;
        }
      }
      expect(finished,type+" "+id).toBe(true);
    }
  }
});

test("guarded doorway, small idle gaps, and bounded walk cycles don't walk through a player or leave floor",()=>{
  const visit=createVisit("trailer_gulfstream","home");
  visit.propertyAccess="owner";visit.property={id:"deed",access:"owner"};
  const guest=createHomeGuest(visit,companionProfile(kandy),0,()=>.17);
  expect(stepHomeGuest(guest,visit,null,3199)).toBeNull();
  const arrived=stepHomeGuest(guest,visit,null,3500);
  expect(arrived?.kind).toBe("arrive");
  expect(homeCanStand(visit,arrived.point)).toBe(true);
  const actor={...arrived.point,companion:true};
  const activities=new Set();
  for(let now=3550;now<190_000;now+=50){
    stepHomeGuest(guest,visit,actor,now);
    if(actor.seat===0 || !actor.seat)expect(homeCanStand(visit,actor)).toBe(true);
    if(actor.homeRoutine)activities.add(actor.homeRoutine.id);
  }
  expect(activities.size).toBeGreaterThan(3);
  expect(stepHomeGuest(guest,{...visit,visitId:"other"},actor,190_000)).toEqual({kind:"done"});
});

test("home visit barks resolve in every supported language",()=>{
  for(const cue of ["home_arrive","home_fridge","home_cook","home_prep","home_request_prep","home_read","home_watch","home_mirror","home_laundry","home_art","home_bench","home_goodbye"]){
    const line=COMPANION_LINES[pickCompanionLine(kandy,cue,new Map(),()=>.2,"foodie")];
    expect(line,cue).toHaveLength(4);
    expect(line.every(text=>text.length>5)).toBe(true);
  }
  expect(homeTrustsVisitor({trust:100,flags:{}})).toBe(false);
  expect(homeTrustsVisitor({trust:11,flags:{companionRide:true}})).toBe(false);
});

test("a tight kitchen can offer a real counter snack without pretending a stove has clearance",async()=>{
  const type="palm_bend_garage_house",visit=createVisit(type,"home");
  Object.assign(visit,{propertyAccess:"owner",property:{id:"deed",access:"owner"}});
  const guest=createHomeGuest(visit,companionProfile(kandy),0,()=>.4);
  const arrived=stepHomeGuest(guest,visit,null,3500);
  const actor={...arrived.point,companion:true};
  const {homeGuestRequest}=await import("../../shared/home-guest.js");
  expect(guest.options.some(s=>s.action.id==="cook")).toBe(false);
  expect(guest.options.some(s=>s.action.id==="prep")).toBe(true);
  expect(homeGuestRequest(guest,visit,actor,"cook",3500)).toMatchObject({cue:"home_request_prep"});
  for(let now=3550;now<16000 && !actor.homeRoutine;now+=50)stepHomeGuest(guest,visit,actor,now);
  expect(actor.homeRoutine).toMatchObject({id:"prep",workPoint:guest.site.workPoint});
  expect(actor.homeRoutine.workPoint.y).toBeGreaterThan(.8);
  expect(visit.homeGuestFixture).toBe(guest.site.fixtureId);
});

test("both Gulfstream kitchen requests route around a host at the fridge before accepting",async()=>{
  const {homeGuestRequest}=await import("../../shared/home-guest.js");
  for(const [roll,id] of [[.08,"cook"],[.99,"prep"]]){
    const visit=createVisit("trailer_gulfstream","fixture");
    Object.assign(visit,{propertyAccess:"owner",property:{id:"deed",access:"owner"}});
    const sites=homeFurnitureSites(visit.type),site=sites.find(s=>s.action.id===id);
    Object.assign(visit.position,sites.find(s=>s.action.id==="fridge").approach[0]);
    const guest=createHomeGuest(visit,companionProfile(kandy),0,()=>roll);
    const actor={...stepHomeGuest(guest,visit,null,4500).point,seat:0,companion:true};
    expect(homeGuestRequest(guest,visit,actor,"cook",4750)).toMatchObject({cue:"home_request_"+id});
    expect(guest.walk.track.length).toBeGreaterThan(1);
    for(let now=4800;now<12_000&&!actor.homeRoutine;now+=50){
      const update=stepHomeGuest(guest,visit,actor,now);
      if(update?.moving)expect(Math.hypot(actor.x-visit.position.x,actor.z-visit.position.z)).toBeGreaterThanOrEqual(.639);
    }
    expect(actor.homeRoutine).toMatchObject({id,fixtureId:site.fixtureId,workPoint:site.workPoint});
  }
});

test("a directed home action asks for room if blocked before or during the approved approach",async()=>{
  const {homeGuestRequest}=await import("../../shared/home-guest.js");
  const setup=()=>{
    const visit=createVisit("trailer_gulfstream","fixture");
    Object.assign(visit,{propertyAccess:"owner",property:{id:"deed",access:"owner"}});
    const guest=createHomeGuest(visit,companionProfile(kandy),0,()=>.99);
    const site=guest.options.find(s=>s.action.id==="prep");
    guest.options=[site];
    const actor={...stepHomeGuest(guest,visit,null,4500).point,seat:0,companion:true};
    return {visit,guest,site,actor};
  };
  const blocked=setup();
  Object.assign(blocked.visit.position,blocked.site.approach[1]);
  expect(homeGuestRequest(blocked.guest,blocked.visit,blocked.actor,"cook",4750)).toEqual({problem:"home_request_make_room"});
  expect(blocked.visit.homeGuestFixture??null).toBeNull();
  const after=setup();
  expect(homeGuestRequest(after.guest,after.visit,after.actor,"cook",4750)).toMatchObject({cue:"home_request_prep"});
  Object.assign(after.visit.position,after.guest.point);
  let cancelled;
  for(let now=4800;now<12_000&&!cancelled;now+=50){
    const update=stepHomeGuest(after.guest,after.visit,after.actor,now);
    if(update?.problem)cancelled=update;
    if(update?.moving)expect(Math.hypot(after.actor.x-after.visit.position.x,after.actor.z-after.visit.position.z)).toBeGreaterThanOrEqual(.59);
  }
  expect(cancelled).toMatchObject({problem:"home_request_make_room"});
  expect(after.visit.homeGuestFixture).toBeNull();
  expect(after.actor.homeRoutine).toBeNull();
});

test("existing deeds allow the same home visit through Play As and regular login with sales closed",async()=>{
  const property=listProperties(map).find(p=>!p.storyOnly);
  const store={housingPlaytest:false,sql:async (_query,id,home)=>id==="owner" && home===property.id?[{}]:[]};
  const room=new GameRoom({map,store,trafficCount:0});
  for(const isImpersonation of [false,true]){
    for(const id of ["owner","visitor"]){
      const visit=createVisit(property.modelId,property.doorId);
      const player={id,isImpersonation,interior:visit};
      room.players.set(id,player);
      await room.configurePropertyVisit(player,property,visit,{publish:false});
      if(id==="owner")expect(visit).toMatchObject({propertyAccess:"owner",property:{id:property.id,access:"owner"}});
      else expect(visit.propertyAccess).not.toBe("owner");
    }
  }
});

test("Play As can open the owner's companion wardrobe with the same entitlements",async()=>{
  const home=listProperties(map).find(p=>homeFurnitureSites(p.modelId).some(s=>s.action.id==="wardrobe"));
  const visit=createVisit(home.modelId,home.doorId);
  visit.position=homeFurnitureSites(home.modelId).find(s=>s.action.id==="wardrobe").approach[0];
  const player={id:"owner",isImpersonation:true,npcs:{ready:true,durableContacts:new Set()}};
  const store={transactCompanionWardrobe:async()=>({ok:true,owned:[],preferences:[]})};
  const request={op:"list",txId:"wardrobe-list"};
  expect((await interactCompanionWardrobe(store,player,visit,request)).code).toBe("PROPERTY_TOUR_READ_ONLY");
  Object.assign(visit,{propertyAccess:"owner",property:{id:home.id,access:"owner"}});
  expect(await interactCompanionWardrobe(store,player,visit,request)).toMatchObject({ok:true,readOnly:false,owned:[]});
});

test("actual Solo ingress: visitor cannot invite from tour or stale visit; trusted invitation follows outside, rides, returns and ends on request",async()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const saved=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:key=>saved.get(key)??null,setItem:(k,v)=>saved.set(k,v),
  }});
  let room;
  try{
    const net=messages();
    room=await connectSolo(net,map,"vice-key-1");room.stop();
    const player=room.players.get("solo");
    const property=listProperties(map).find(p=>p.modelId==="trailer_gulfstream" && !p.storyOnly);
    const door=room.doorsById.get(property.doorId);
    const entering=()=>{Object.assign(player,{x:door.x,z:door.z,elevY:door.elevY??0});
      return net.ws.send(JSON.stringify({type:C2S.INTERIOR_ENTER,doorId:door.doorId}));};
    const leave=()=>{
      Object.assign(player.interior.position,interiorRoom(player.interior.type).exit);
      return net.ws.send(JSON.stringify({type:C2S.INTERIOR_EXIT,visitId:player.interior.visitId}));};
    const invite=(visitId=player.interior.visitId)=>{
      player.homeInviteAttemptAt=-Infinity;
      return net.ws.send(JSON.stringify({type:C2S.NPC_ACTION,action:"companion",sub:"invite_home",npcId:kandy,
        visitId,requestId:crypto.randomUUID()}));};
    const profile=companionProfile(kandy);
    // Local admin Play As must pass the exact same deed and trust gates.
    player.isImpersonation=true;
    room.npcs.recordCompanion(player,profile,"fixture-ride","first_ride",3,8);
    await Promise.all(player.npcs.companionWrites.values());
    expect(entering().ok).toBe(true);
    invite();expect(last(net,"home_invitation").problem).toBe("home_not_owner");
    const visitId=player.interior.visitId;
    const homes=soloPropertyClient({map,regionId:map.regionId,getRoom:()=>room});
    room.store.players.get(player.id).money=property.cashPrice;
    const listing=(await homes.load()).properties.find(p=>p.id===property.id);
    let update;
    net.onInteriorState=msg=>{update=msg;};
    await homes.buy(listing,"purchase-on-tour");
    expect(update).toMatchObject({visitId,propertyAccess:"owner",property:{id:property.id,access:"owner"}});
    invite();expect(last(net,"home_invitation").problem).toBe("home_trust");
    room.npcs.recordCompanion(player,profile,"fixture-date","diner_date",3,4);
    await Promise.all(player.npcs.companionWrites.values());
    invite("stale");expect(last(net,"home_invitation").problem).toBe("home_not_owner");
    room.store.housingPlaytest=false;
    // Genuine doorway blockage didn't consume a visit. After clearing it
    // the host can try again without the full repeat-invitation delay.
    invite();expect(last(net,"home_invitation").problem).toBe(null);
    room.store.housingPlaytest=true;
    player.isImpersonation=false;
    const spawn=interiorRoom(player.interior.type).spawn;
    player.interior.cast=[
      {id:"center",x:spawn.x,z:spawn.z},
      {id:"left",x:spawn.x-.43,z:spawn.z+.55},
      {id:"right",x:spawn.x+.43,z:spawn.z+.55},
      {id:"back-left",x:spawn.x-.43,z:spawn.z-.55},
      {id:"back-right",x:spawn.x+.43,z:spawn.z-.55},
    ];
    const beforeCooldown=player.homeInviteAgainAt,blockedAt=Date.now()+16_000;
    room.companions.step(.05,blockedAt);
    expect(last(net,"home_invitation")).toMatchObject({problem:"home_door_blocked",requestId:null});
    expect(player.homeInviteAgainAt).toBe(blockedAt+1800);
    expect(player.homeInviteAgainAt).toBeLessThan(beforeCooldown);
    player.interior.cast=[];
    const realClock=Date.now;
    try{
      Date.now=()=>blockedAt+1850;
      invite();
    }finally{Date.now=realClock;}
    expect(last(net,"home_invitation").problem).toBe(null);
    expect(last(net,"companion").stage).toBe("home_arrival");
    const sessionId=last(net,"companion").id;
    invite();expect(last(net,"home_invitation").problem).toBe("home_party");
    expect(last(net,"companion").id).toBe(sessionId);
    const old=player.interior, prior=room.npcs.stateFor(player,kandy);
    for(let t=Date.now(),i=0;i<1100;i++)room.companions.step(.05,t+i*50);
    expect(last(net,"companion").stage).toBe("home_guest");
    expect(old.cast.find(a=>a.companion)?.npcId).toBe(kandy);
    // An indoor visitor cannot pollute the normal street NPC roster.
    expect(room.police.people.npcs.some(n=>String(n.id).startsWith("home/"))).toBe(false);
    expect(room.npcs.stateFor(player,kandy)).toEqual(prior);
    expect(leave().ok).toBe(true);
    expect(old.cast.some(a=>a.companion)).toBe(false);
    expect(old.homeGuestFixture??null).toBeNull();
    const party=()=>last(net,"companion");
    const confirmMember=stage=>{
      expect(party()).toMatchObject({id:sessionId,stage});
      expect(party().party).toHaveLength(1);
      expect(party().party[0].actions).toContainEqual({id:"party_leave",homeGuest:true});
    };
    const outside=()=>{
      player.nextPoliceTick=0;
      return room.buildSnapshotFor(player.id,createSnapshotFrame(8)).snapshot.police.people
        .map(unpackPedestrian).filter(n=>n.companionId===kandy);
    };
    confirmMember("following");
    expect(outside()).toHaveLength(1);
    const guest=outside()[0];
    expect(guest.wireId).toBe(party().npcId);
    const clock=Date.now()+800_000;
    room.companions.step(.05,clock);
    confirmMember("following");
    const garage=extractGaragesFromMap(room.map).find(g=>Number.isFinite(g.spawnX));
    const car=room.vehicles.spawnVehicle({modelId:"redWedgeSuper",x:garage.spawnX,z:garage.spawnZ,
      heading:garage.spawnHeading,state:VEHICLE_STATE.PARKED});
    Object.assign(player,{x:car.x,z:car.z,elevY:0});
    for(let i=0;i<20;i++)room.companions.step(.05,clock+i*50);
    expect(Math.hypot(outside()[0].x-player.x,outside()[0].z-player.z)).toBeLessThan(5);
    for(let i=0;i<2;i++){
      expect(room.handleVehicleEnter(player.id,car.netId).ok).toBe(true);
      room.companions.step(.05,clock+1100+i*6000);
      confirmMember("boarding");
      room.companions.step(.05,clock+5400+i*6000);
      confirmMember("riding");
      expect(outside()[0].vehicleId).toBe(car.netId);
      expect(room.handleVehicleExit(player.id).ok).toBe(true);
      confirmMember("following");
      expect(car.companionSeat).toBeNull();
    }
    expect(entering().ok).toBe(true);
    expect(player.interior.visitId).not.toBe(old.visitId);
    confirmMember("home_guest");
    expect(player.interior.cast.filter(actor=>actor.companion)).toHaveLength(1);
    for(let i=0;i<4500;i++)room.companions.step(.1,clock+15_000+i*100);
    confirmMember("home_guest");
    expect(player.interior.cast.find(actor=>actor.companion).id).toBe(guest.wireId);
    net.ws.send(JSON.stringify({type:C2S.NPC_ACTION,action:"companion",sub:"party_leave",sessionId}));
    expect(party().stage).toBe("home_leaving");
    room.companions.step(.05,clock+500_000);
    expect(party().party).toEqual([]);
    expect(player.interior.cast.some(actor=>actor.companion)).toBe(false);
    invite();expect(last(net,"home_invitation").problem).toBe("home_cooldown");
    player.homeInviteAgainAt=0;
    const previousMissions=player.missions;
    player.missions={...previousMissions,runner:{run:{status:"active"}}};
    invite();expect(last(net,"home_invitation").problem).toBe("home_busy");
    player.missions=previousMissions;
    invite();expect(last(net,"home_invitation").problem).toBe(null);
    room.companions.step(.05,Date.now()+3600);
    expect(player.interior.cast.filter(actor=>actor.companion)).toHaveLength(1);
    expect(last(net,"companion").id).not.toBe(sessionId);
    const ownerVisit=player.interior;
    player.missions={...previousMissions,runner:{run:{status:"reward_pending"}}};
    room.companions.step(.05,Date.now()+3700);
    expect(ownerVisit.cast.some(actor=>actor.companion)).toBe(false);
    expect(last(net,"companion")).toMatchObject({stage:"closed",reason:"interrupted",party:[]});
    expect(last(net,"companion").lineId).toBeUndefined();
    expect(room.npcs.stateFor(player,kandy)).toEqual(prior);
    player.missions=previousMissions;
  }finally{
    room?.stop();
    if(descriptor)Object.defineProperty(globalThis,"localStorage",descriptor);else delete globalThis.localStorage;
  }
});

test("phone explains invite gates rather than offering an impossible action",async()=>{
  const {homeInviteBlocked,homeGuestText}=await import("../../game3d/home-guest-copy.js");
  expect(homeInviteBlocked({owner:false,contact:{trust:20}})).toBe("home_not_owner");
  expect(homeInviteBlocked({owner:true,contact:{trust:11}})).toBe("home_trust");
  expect(homeInviteBlocked({owner:true,contact:{trust:"100"}})).toBe("home_trust");
  expect(homeInviteBlocked({owner:true,busy:true,contact:{trust:12}})).toBe("home_busy");
  expect(homeInviteBlocked({owner:true,contact:{trust:12}})).toBeNull();
  expect(homeInviteBlocked({owner:true,contact:{id:"a",trust:12},party:{id:"b"}})).toBe("home_party");
  expect(homeInviteBlocked({owner:true,contact:{id:"a",trust:12},party:{id:"a",status:"home_guest"}})).toBe("home_already");
  expect(homeInviteBlocked({owner:true,contact:{id:"a",trust:12},party:{id:"a",status:"following"}})).toBeNull();
  for(const locale of ["en","pt-BR","es","it"]){
    expect(homeGuestText("home_invite_hint",locale)).toContain("Waifus");
    expect(homeGuestText("home_trust",locale)).toContain("12");
  }
});

test("At home request options match real furniture; existing tree routes selections",async()=>{
  const {HOME_REQUESTS,homeGuestChoices}=await import("../../shared/home-requests.js");
  const {homeGuestRequest}=await import("../../shared/home-guest.js");
  const {createInteractionTree,partyInteractionTree}=await import("../../game3d/interaction-tree.js");
  let directed=0,availableTv=0;
  for(const type of types()){
    const visit=createVisit(type,"owned-property");
    visit.propertyAccess="owner";visit.property={id:"deed",access:"owner"};
    const guest=createHomeGuest(visit,companionProfile(kandy),0,()=>.28);
    const site=homeFurnitureSites(type).find(s=>s.action.id==="fridge");
    // Host not taking up a chair or the only stove approach.
    Object.assign(visit.position,{x:99,z:99});
    const start=site.approach.find(p=>homeRoute(visit,interiorRoom(type).spawn,p));
    const actor={...start,seat:0,routine:"party_follow"};
    guest.phase="idle";
    const choices=homeGuestChoices(guest);
    if(choices.includes("watch"))availableTv++;
    expect(choices,type).toContain("relax");
    expect(choices.includes("cook"),type).toBe(guest.options.some(s=>["cook","prep"].includes(s.action.id)));
    for(const key of choices){
      expect(guest.options.some(site=>HOME_REQUESTS[key].acts.includes(site.action.id))).toBe(true);
      const nodes=partyInteractionTree([{id:"party_home",choices}],key=>key,key=>key);
      const tree=createInteractionTree();
      tree.set(nodes);
      expect(tree.select("party_home")).toEqual({branch:true});
      expect(tree.select(key)).toEqual({action:"party_home",value:key});
      const cue=COMPANION_LINES[pickCompanionLine(kandy,HOME_REQUESTS[key].cue,new Map(),()=>.21,"foodie")];
      expect(cue,key).toHaveLength(4);
      expect(cue.every(text=>text.length>4)).toBe(true);
    }
    const result=homeGuestRequest(guest,visit,actor,"relax",1000);
    if(result.problem){expect(result.problem).toBe("home_request_make_room");continue;}
    expect(result.cue).toBe("home_request_relax");
    expect(homeGuestRequest(guest,visit,actor,"cook",1010).problem).toBe("home_request_wait");
    for(let now=1050;now<12_000&&!actor.homeRoutine;now+=50)stepHomeGuest(guest,visit,actor,now);
    expect(actor.homeRoutine?.id,type).toBe("relax");
    expect(actor.seat,type).toBeGreaterThan(.2);
    if(!choices.includes("cook"))continue;
    const next=homeGuestRequest(guest,visit,actor,"cook",13_000);
    if(next.problem){expect(next.problem).toBe("home_request_make_room");continue;}
    const meal=guest.queued?.site.action.id;
    expect(["cook","prep"]).toContain(meal);
    expect(next.cue).toBe(meal==="prep"?"home_request_prep":"home_request_cook");
    expect(actor.seat).toBe(0);
    for(let now=13_050;now<28_000&&!actor.homeRoutine;now+=50)stepHomeGuest(guest,visit,actor,now);
    expect(actor.homeRoutine?.id,type).toBe(meal);
    directed++;
  }
  expect(directed).toBeGreaterThanOrEqual(5);
  expect(availableTv).toBeGreaterThan(0);
});

test("night preferences and short routine follow-through are variety, not new lockouts",async()=>{
  const {homeFollowup,homeMoment,homeSiteWeight}=await import("../../shared/home-routines.js");
  const type="trailer_gulfstream",visit=createVisit(type,"fixture");
  visit.propertyAccess="owner";visit.property={id:"deed",access:"owner"};
  const actor={...interiorRoom(type).spawn,seat:0,routine:"party_follow"};
  Object.assign(visit.position,{x:100,z:100});
  const g=createHomeGuest(visit,{personality:"competitor"},1000,()=>.12,{present:true});
  const cook=g.options.find(s=>s.action.id==="cook"), read=g.options.find(s=>s.action.id==="read");
  expect(homeMoment(.75)).toBe("evening");
  expect(homeMoment(.33)).toBe("daylight");
  expect(homeMoment(.05)).toBe("quiet");
  expect(homeMoment(1.05)).toBe("quiet");
  expect(homeMoment(undefined)).toBeNull();
  expect(homeSiteWeight(g.state,read,"quiet",actor,"quiet")).toBeGreaterThan(homeSiteWeight(g.state,read,"quiet",actor,"daylight"));
  expect(homeSiteWeight(g.state,cook,"foodie",actor,"evening")).toBeGreaterThan(homeSiteWeight(g.state,cook,"foodie",actor,"quiet"));
  expect(homeFollowup(g.state,"cook","foodie",.2)).toBe("snack");
  expect(homeFollowup(g.state,"cook","competitor",.2)).toBe("dishes");
  expect(homeFollowup(g.state,"cook","quiet",.7)).toBeNull();
  Object.assign(g,{phase:"using",site:cook,point:cook.approach[0],until:2000});
  Object.assign(actor,{...g.point,homeRoutine:{id:"cook"}});
  stepHomeGuest(g,visit,actor,2100);
  expect(g.followup).toBe("dishes");
  for(let time=2150;time<=16_000&&!actor.homeRoutine;time+=50)stepHomeGuest(g,visit,actor,time);
  expect(actor.homeRoutine?.id).toBe("dishes");
  expect(g.followup).toBeNull();
  expect(g.linked).toBe(true);
});

test("guest waits for an unblocked standing point rather than clipping through a host by the couch",()=>{
  const type="palm_bend_garage_house",visit=createVisit(type,"fixture");
  visit.propertyAccess="owner";visit.property={id:"deed",access:"owner"};
  const g=createHomeGuest(visit,companionProfile(kandy),0,()=>.5,{present:true});
  const site=g.options.find(s=>s.action.id==="relax"),point=site.approach[0];
  const actor={...site.seat,routine:"home_routine",homeRoutine:{id:"relax"}};
  Object.assign(g,{site,point,phase:"using",until:1000});
  visit.homeGuestFixture=site.fixtureId;
  Object.assign(visit.position,point);
  for(const p of site.approach)expect(Math.hypot(p.x-point.x,p.z-point.z)).toBeLessThan(.55);
  expect(stepHomeGuest(g,visit,actor,1000)).toBeNull();
  expect(actor.seat).toBe(site.seat.seat);
  expect(visit.homeGuestFixture).toBe(site.fixtureId);
  for(let t=1450;t<3250;t+=450)expect(stepHomeGuest(g,visit,actor,t)).toBeNull();
  expect(stepHomeGuest(g,visit,actor,3250)).toEqual({kind:"note",cue:"home_notice_seat_space"});
  expect(stepHomeGuest(g,visit,actor,3700)).toBeNull();
  Object.assign(visit.position,{x:100,z:100});
  expect(stepHomeGuest(g,visit,actor,4150)?.kind).toBe("actor");
  expect(actor.seat).toBe(0);
  expect(homeCanStand(visit,actor)).toBe(true);
  expect(visit.homeGuestFixture).toBeNull();
});

test("all normal entrance positions allow arrival; blocked entrances wait and emit a bounded failure",()=>{
  for(const type of types()){
    const visit=createVisit(type,"entry"),s=interiorRoom(type).spawn;
    visit.propertyAccess="owner";visit.property={id:"deed",access:"owner"};
    Object.assign(visit.position,s);
    const newGuest=()=>createHomeGuest(visit,companionProfile(kandy),0,()=>.6);
    expect(stepHomeGuest(newGuest(),visit,null,3500)?.kind,type).toBe("arrive");
    const c=Math.cos(s.heading??0),v=Math.sin(s.heading??0);
    visit.cast=[[-.4,.44],[.4,.44],[0,0]].map(([x,z])=>({x:s.x+c*x+v*z,z:s.z-v*x+c*z}));
    const blocked=newGuest();
    expect(stepHomeGuest(blocked,visit,null,3500),type).toBeNull();
    expect(stepHomeGuest(blocked,visit,null,15701),type).toEqual({kind:"done",problem:"home_door_blocked"});
    const delayed=newGuest();
    expect(stepHomeGuest(delayed,visit,null,3500),type).toBeNull();
    visit.cast=[];
    expect(stepHomeGuest(delayed,visit,null,3600)?.kind,type).toBe("arrive");
  }
});

test("blocked paths do not warp; talking pauses the walk; guest leaves by a real doorway",()=>{
  const type="kingfisher_split",visit=createVisit(type,"host");
  visit.propertyAccess="owner";visit.property={id:"deed",access:"owner"};
  Object.assign(visit.position,{x:100,z:100});
  const guest=createHomeGuest(visit,companionProfile(kandy),0,()=>.34);
  guest.options=guest.options.filter(s=>s.action.id==="fridge");
  const actor={...stepHomeGuest(guest,visit,null,3500).point,seat:0,routine:"party_follow"};
  let time=3500;
  while(guest.phase!=="walking" && time<10_000)stepHomeGuest(guest,visit,actor,time+=50);
  expect(guest.phase).toBe("walking");
  const pause=homeGuestPause(guest,visit,actor,time);
  expect(pause?.kind).toBe("actor");
  expect(guest.phase).toBe("idle");
  expect(visit.homeGuestFixture).toBeNull();
  expect(guest.state.nextAt).toBeGreaterThan(time+1000);
  // Reselect a route and occupy the planned approach with the host.
  while(guest.phase!=="walking" && time<25_000)stepHomeGuest(guest,visit,actor,time+=50);
  expect(guest.phase).toBe("walking");
  const start={x:actor.x,z:actor.z};
  Object.assign(visit.position,guest.point);
  time+=1500;
  stepHomeGuest(guest,visit,actor,time);
  expect(Math.hypot(actor.x-start.x,actor.z-start.z)).toBeLessThan(.35);
  for(let i=0;i<66;i++){
    stepHomeGuest(guest,visit,actor,time+=50);
    expect(homeCanStand(visit,actor)).toBe(true);
    expect(actor.homeRoutine).toBeNull();
  }
  // Restore the normal host space and exercise an explicit departure.
  Object.assign(visit.position,{x:100,z:100});
  homeGuestLeave(guest,time);
  let result;
  for(let i=0;i<260&&result?.kind!=="done";i++)result=stepHomeGuest(guest,visit,actor,time+=50);
  expect(result?.kind).toBe("done");
  expect(Math.hypot(actor.x-interiorRoom(type).spawn.x,actor.z-interiorRoom(type).spawn.z)).toBeLessThan(.86);
  expect(visit.homeGuestFixture).toBeNull();
});

test("Biscayne guest reuses her actual walk endpoint when a mid-stride exit search cannot launch",async()=>{
  const {makeDateWalk}=await import("../../shared/date-venues.js");
  const type="biscayne_l_wing",visit=createVisit(type,"fixture");
  Object.assign(visit,{propertyAccess:"owner",property:{id:"deed",access:"owner"}});
  Object.assign(visit.position,interiorRoom(type).spawn);
  const actor={x:.6089211621782646,z:-1.3191077775080622,seat:0,companion:true};
  const previous={x:-.1012576756434711,z:-1.2682155550161243};
  const later={x:1.3191,z:-1.37};
  const site=homeFurnitureSites(type).find(s=>s.action.id==="snack");
  const guest=createHomeGuest(visit,{personality:"competitor"},0,()=>.34,{present:true});
  Object.assign(guest,{phase:"walking",site,point:later,walkAt:419_500,lastTick:419_900,
    walk:makeDateWalk(previous,[later],1.78)});
  visit.homeGuestFixture=site.fixtureId;
  const clear=p=>Math.hypot(p.x-visit.position.x,p.z-visit.position.z)>=.64;
  expect(homeCanStand(visit,actor)).toBe(true);
  expect(homeRoute(visit,actor,{x:-1.42,z:-.79},clear)).toBeNull();
  homeGuestLeave(guest,420_000);
  const started=stepHomeGuest(guest,visit,actor,420_000);
  expect(started).toMatchObject({kind:"actor",cue:"home_goodbye"});
  expect([previous,later]).toContainEqual(guest.walk.track[0].to);
  expect(visit.homeGuestFixture).toBeNull();
  let result;
  for(let t=420_050;t<433_000;t+=50){
    const from={x:actor.x,z:actor.z};
    result=stepHomeGuest(guest,visit,actor,t);
    if(result?.kind==="done")break;
    expect(homeCanStand(visit,actor)).toBe(true);
    expect(clear(actor)).toBe(true);
    expect(Math.hypot(actor.x-from.x,actor.z-from.z)).toBeLessThan(.090);
  }
  expect(result).toEqual({kind:"done",doorway:true});
});

test("narrow Coral and Jacaranda exits route around a host standing at the spawn marker",()=>{
  for(const [type,x,z] of [["coral_split_level",-3.82533,.4339],["jacaranda_ranch",-.26846,-.43433]]){
    const v=createVisit(type,"door");
    v.propertyAccess="owner";v.property={id:"ours",access:"owner"};
    const g=createHomeGuest(v,companionProfile(kandy),0,()=>.18,{present:true});
    const actor={x,z,heading:0,seat:0,routine:"party_follow"};
    homeGuestLeave(g,1000);
    let result;
    for(let t=1050;t<11000;t+=50){
      result=stepHomeGuest(g,v,actor,t);
      expect(homeCanStand(v,actor),type).toBe(true);
      if(result?.kind==="done")break;
    }
    expect(result,type).toEqual({kind:"done",doorway:true});
    const exit=interiorRoom(type).exit;
    expect(Math.hypot(actor.x-exit.x,actor.z-exit.z),type).toBeLessThan(1);
  }
});

test("a truly blocked door gets a single quiet wait line and bounded departure",()=>{
  const v=createVisit("coral_split_level","door");
  v.propertyAccess="owner";v.property={id:"ours",access:"owner"};
  const g=createHomeGuest(v,companionProfile(kandy),0,()=>.35,{present:true});
  const {exit}=interiorRoom(v.type);
  v.cast=Array.from({length:12},(_,i)=>({x:exit.x+[-.66,-.22,.22,.66][i%4],z:exit.z-[.20,.58,1.01][Math.floor(i/4)]}));
  const p=g.options.flatMap(site=>site.approach).find(p=>Math.hypot(p.x-exit.x,p.z-exit.z)>1.8 && homeCanStand(v,p));
  expect(p).toBeDefined();
  const actor={...p,heading:0,seat:0,routine:"party_follow"};
  expect(homeCanStand(v,actor)).toBe(true);
  homeGuestLeave(g,500);
  const cues=[];
  let ended;
  for(let t=550;t<=13500;t+=50){
    const result=stepHomeGuest(g,v,actor,t);
    if(result?.cue)cues.push(result.cue);
    if(result?.kind==="done"){ended=result;break;}
    expect(homeCanStand(v,actor)).toBe(true);
  }
  expect(cues).toEqual(["home_exit_wait"]);
  expect(ended).toEqual({kind:"done",timedOut:true});
  expect(actor.x).toBe(p.x);
  expect(actor.z).toBe(p.z);
});

test("safely reachable décor reflects the actual mounted room, not a raw prop heading",async()=>{
  const {homePropSpec,mountHomeFixture}=await import("../../shared/home-prop-catalog.js");
  const {homeFollowup}=await import("../../shared/home-routines.js");
  let roomsWithArt=0,roomsWithPlants=0,roomsWithLight=0;
  for(const type of types()){
    const visit=createVisit(type,"fixture"),room=interiorRoom(type);
    const reachable=homeFurnitureSites(type).filter(site=>site.approach.some(p=>homeRoute(visit,room.spawn,p)));
    for(const site of reachable.filter(site=>site.action.id==="admire")){
      const index=Number(site.fixtureId.split(":")[1]),raw=homePropSpec(room.props[index]);
      const mounted=room.rooms?mountHomeFixture(raw,room.walls):raw;
      expect(Math.hypot(site.target.x-mounted.x,site.target.z-mounted.z),type).toBeLessThan(.06);
    }
    roomsWithArt+=Number(reachable.some(site=>site.action.id==="admire"));
    roomsWithPlants+=Number(reachable.some(site=>site.action.id==="water"));
    roomsWithLight+=Number(reachable.some(site=>site.litCorner));
    const noCook=reachable.filter(site=>site.action.id!=="cook");
    const follow=homeFollowup({recent:["fridge"]},"fridge","foodie",.2, noCook);
    expect(follow,null).not.toBe("cook");
  }
  expect(roomsWithArt).toBeGreaterThanOrEqual(4);
  expect(roomsWithPlants).toBeGreaterThanOrEqual(6);
  expect(roomsWithLight).toBeGreaterThanOrEqual(6);
});

test("Jacaranda glances outward without a repeat stall; Suncoast can leave from its actual threshold",()=>{
  for(const [type,x,z] of [["jacaranda_ranch",-.59721912,-.81443824],["suncoast_lanai_court",-.41000017,-1.14956998]]){
    const v=createVisit(type,"door");
    v.propertyAccess="owner";v.property={id:"our-home",access:"owner"};
    const g=createHomeGuest(v,companionProfile(kandy),0,()=>.15,{present:true});
    const actor={x,z,heading:0,seat:0,routine:"party_follow"};
    homeGuestLeave(g,1000);
    let ended;
    for(let t=1050;t<8000;t+=50){
      const result=stepHomeGuest(g,v,actor,t);
      expect(homeCanStand(v,actor),type).toBe(true);
      if(result?.kind==="done"){ended=result;break;}
    }
    expect(ended,type).toEqual({kind:"done",doorway:true});
  }
});
