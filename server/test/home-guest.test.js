import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {connectSolo} from "../../game3d/solo.js";
import {C2S} from "../../shared/protocol.js";
import {createVisit} from "../../shared/interior-service.js";
import {interiorRoom} from "../../shared/interiors.js";
import {listProperties} from "../../shared/property-catalog.js";
import {companionProfile} from "../../shared/companions.js";
import {homeCanStand,homeFurnitureSites,homeRoute,homeTrustsVisitor} from "../../shared/home-routines.js";
import {createHomeGuest,stepHomeGuest} from "../../shared/home-guest.js";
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
  for(const cue of ["home_arrive","home_fridge","home_cook","home_read","home_watch","home_mirror","home_laundry","home_art","home_bench","home_goodbye"]){
    const line=COMPANION_LINES[pickCompanionLine(kandy,cue,new Map(),()=>.2,"foodie")];
    expect(line,cue).toHaveLength(4);
    expect(line.every(text=>text.length>5)).toBe(true);
  }
  expect(homeTrustsVisitor({trust:100,flags:{}})).toBe(false);
  expect(homeTrustsVisitor({trust:11,flags:{companionRide:true}})).toBe(false);
});

test("actual Solo ingress: visitor cannot invite from tour or stale visit; saved trust and deed allow private visit and remove it on exit",async()=>{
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
    room.npcs.recordCompanion(player,profile,"fixture-ride","first_ride",3,8);
    await Promise.all(player.npcs.companionWrites.values());
    expect(entering().ok).toBe(true);
    invite();expect(last(net,"home_invitation").problem).toBe("home_not_owner");
    expect(leave().ok).toBe(true);
    room.store.sessionHousing.grant(player.id,property,"fixture");
    expect(entering().ok).toBe(true);
    invite();expect(last(net,"home_invitation").problem).toBe("home_trust");
    room.npcs.recordCompanion(player,profile,"fixture-date","diner_date",3,4);
    await Promise.all(player.npcs.companionWrites.values());
    invite("stale");expect(last(net,"home_invitation").problem).toBe("home_not_owner");
    invite();expect(last(net,"home_invitation").problem).toBe(null);
    expect(last(net,"companion").stage).toBe("home_arrival");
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
    expect(last(net,"companion").party).toEqual([]);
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
    expect(choices.includes("cook"),type).toBe(guest.options.some(s=>s.action.id==="cook"));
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
    expect(next.cue).toBe("home_request_cook");
    expect(guest.queued?.site.action.id).toBe("cook");
    expect(actor.seat).toBe(0);
    for(let now=13_050;now<28_000&&!actor.homeRoutine;now+=50)stepHomeGuest(guest,visit,actor,now);
    expect(actor.homeRoutine?.id,type).toBe("cook");
    directed++;
  }
  expect(directed).toBeGreaterThanOrEqual(5);
  expect(availableTv).toBeGreaterThan(0);
});
