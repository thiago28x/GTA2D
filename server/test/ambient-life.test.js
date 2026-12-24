import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { AMBIENT_ACTIVITIES, AMBIENT_ISLANDS, ambientHourAllowed, ambientRoleWeight } from "../../shared/ambient-life-activities.js";
import { createAmbientHabitats, roomAmbientHabitats } from "../../shared/ambient-life-habitats.js";
import { ambientLineText, createAmbientLifeChatter } from "../../shared/ambient-life-lines.js";
import { createAmbientLife } from "../../shared/ambient-life.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { onCustomLand } from "../../shared/island-math.js";
import { deriveDoors } from "../../shared/interiors.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { packPedestrian, unpackPedestrian } from "../../shared/police-wire.js";
import { createRoadPavementTest } from "../../shared/road-furniture.js";
import { registerStaticColliders } from "../../shared/static-collider-index.js";
import { SpatialGrid } from "../../shared/spatial-grid.js";
import { isCivilianCompanionPreset } from "../../shared/companions.js";
import { GATOR_GALS } from "../../shared/gator-gals.js";

const mapFor=id=>JSON.parse(readFileSync(new URL("../../data/island-maps/"+id+".json",import.meta.url),"utf8"));
const makeNpc=(id,x,z,presetId="dock_worker")=>({id,x,z,heading:0,animPhase:0,pose:"walk",presetId,routineId:"stroll",routineState:{phase:"walk"}});

function fakeDirector({kind="market",activities=["shop"],sites,people,blocked=()=>false}={}) {
  const plan=sites??[{id:"shop",kind,x:0,z:0,heading:0,pair:{x:1.35,z:.42}}];
  const npcs=people??[makeNpc("a",-3,0),makeNpc("b",3,0)];
  const spatial=new SpatialGrid(16);
  plan.forEach((s,i)=>spatial.upsert(i,s.x,s.z));
  const director=createAmbientLife({sites:plan,profile:{[kind]:activities},spatial,
    routeBetween:(a,b)=>blocked(a,b)?null:[b]},npcs,{regionId:"test-map",initialResidents:false});
  const lookup=id=>npcs.find(n=>n.id===id);
  const viewers=[{id:"viewer",x:0,z:6}];
  let now=0;
  function ticks(dt,total,{observers=viewers,worldTime=.45,traffic=[],onLine}={}){
    for(let i=0;i<Math.round(total/dt);i++){
      now+=dt;
      director.tick(dt,{npcs,observers,traffic,worldTime,lookup});
      for(const n of npcs){
        if(n.reaction||n.companionClaim||n.dead)director.interrupt(n,Boolean(n.dead||n.companionClaim));
        else director.step(n,dt,observers,onLine);
      }
    }
  }
  return {director,npcs,ticks,viewers,get now(){return now;}};
}

test("real Vice Key, Mangrove Bay and Rust Harbor derive usable and distinct habitats without adding NPCs",()=>{
  const kindExpectations={
    "vice-key-1":["beach","market","bank","cafe"],
    "mangrove-bay-2":["bank","gear","market","promenade"],
    "rust-harbor-3":["industrial","cafe","market","social","bench"],
  };
  const expectedShops={"vice-key-1":"fashion","mangrove-bay-2":"bait","rust-harbor-3":"pawn"};
  for(const [id, kinds] of Object.entries(kindExpectations)){
    const map=mapFor(id), {colliders,buildingAnchors}=buildIslandStaticLayout({map});
    const m=new NpcManager({map,colliders});
    m.spawnDefaultPopulation({police:3,drivers:0});
    const beaches=m.spawnBeachPopulation(), doors=deriveDoors(buildingAnchors);
    const before=m.npcs.length;
    const originalCompanions=m.npcs.filter(n=>n.companionId).map(({id,companionId,x,z})=>[id,companionId,x,z]);
    const habitat=createAmbientHabitats({map,colliders,buildingAnchors,doors,beaches,population:m.authoredPopulation,
      authoredPeople:m.authoredPlan.people});
    const director=m.configureAmbientLife(beaches,buildingAnchors,doors);
    expect(m.npcs.length).toBe(before);
    expect(m.npcs.filter(n=>n.companionId).map(({id,companionId,x,z})=>[id,companionId,x,z])).toEqual(originalCompanions);
    expect(m.npcs.filter(n=>["stroll","beach"].includes(n.routineId)&&isCivilianCompanionPreset(n.presetId))
      .every(n=>Boolean(n.companionId))).toBe(true);
    expect(director.inspect().residents.length).toBeLessThanOrEqual(6);
    expect(director.inspect().residents.filter(r=>r.site.startsWith("market:")).length).toBeLessThanOrEqual(1);
    const categories=new Set(habitat.sites.map(s=>s.kind));
    for(const k of kinds)expect(categories.has(k)).toBe(true);
    const driveThru=map.objects.find(o=>!o.deleted&&o.assetType==="house:gatorGals");
    if(driveThru){
      const x=GATOR_GALS.lane.x*driveThru.scale,z=GATOR_GALS.lotD*.35*driveThru.scale;
      const c=Math.cos(driveThru.rotY||0),s=Math.sin(driveThru.rotY||0);
      expect(habitat.inVehicleApron(driveThru.pos[0]+x*c+z*s,driveThru.pos[2]-x*s+z*c)).toBe(true);
    }
    for(const paved of map.objects.filter(o=>!o.deleted&&o.assetType==="house:parkingSmall"))
      expect(habitat.inVehicleApron(paved.pos[0],paved.pos[2])).toBe(true);
    expect(habitat.sites.every(site=>!habitat.inVehicleApron(site.x,site.z)&&
      (!site.pair||!habitat.inVehicleApron(site.pair.x,site.pair.z)))).toBe(true);
    const stagedShops=habitat.sites.filter(s=>s.retailTheme&&s.pair);
    expect(stagedShops.some(s=>s.retailTheme===expectedShops[id])).toBe(true);
    for(const s of stagedShops){
      expect(s.kind).toBe("market");
      expect(doors.every(d=>Math.hypot(d.x-s.x,d.z-s.z)>2.55)).toBe(true);
      expect(doors.every(d=>Math.hypot(d.x-s.pair.x,d.z-s.pair.z)>2.55)).toBe(true);
    }
    const paved=createRoadPavementTest(map);
    for(const s of habitat.sites){
      expect(s.id).not.toBe("market:story-pay-n-spray");
      expect(onCustomLand(s.x,s.z,.45,map.terrain)).toBe(true);
      expect(paved(s.x,s.z,.19)).toBe(false);
      expect(habitat.canWalk(s.x,s.z,{seat:true})).toBe(true);
      expect(AMBIENT_ISLANDS[id][s.kind].every(a=>Object.hasOwn(AMBIENT_ACTIVITIES,a))).toBe(true);
      if(s.pair)expect(habitat.routeBetween(s,s.pair,{bends:false})).toBeTruthy();
      if(s.bench){
        expect(s.kind).toBe("bench");
        expect(onCustomLand(s.bench.seat.x,s.bench.seat.z,.45,map.terrain)).toBe(true);
        expect(Math.abs(s.bench.height)).toBeLessThan(100);
      }
      if(s.towel){
        expect(s.kind).toBe("towel");
        expect(onCustomLand(s.towel.seat.x,s.towel.seat.z,.45,map.terrain)).toBe(true);
        expect(paved(s.towel.seat.x,s.towel.seat.z,.19)).toBe(false);
      }
      if(Number.isFinite(s.waterHeading)){
        for(const d of [1.75,2.70])expect(onCustomLand(s.x+d*Math.sin(s.waterHeading),s.z+d*Math.cos(s.waterHeading),0,map.terrain)).toBe(false);
      }
    }
    if(id==="rust-harbor-3"||id==="mangrove-bay-2"){
      const sunsetKeep=director.nightResidents(), prior=new Map(m.npcs.map(n=>[n.id,n.presetId]));
      const civilians=m.npcs.filter(n=>!n.authoredPopulation&&n.routineId!=="police_patrol");
      expect(sunsetKeep.length).toBeGreaterThan(0);
      expect(sunsetKeep.length).toBeLessThanOrEqual(id==="rust-harbor-3"?2:1);
      m.syncNightWorkers(true);
      expect(m.npcs.filter(n=>civilians.includes(n)).length).toBe(Math.max(1,Math.round(civilians.length*.3)));
      for(const npcId of sunsetKeep)expect(m.npcById.get(npcId)?.presetId).toBe(prior.get(npcId));
      m.syncNightWorkers(false);
      expect(m.npcs.filter(n=>civilians.includes(n))).toHaveLength(civilians.length);
    }
  }
},15000);

test("habitats follow actual props, refuse unsafe paths and honor painted no-population",()=>{
  const map={regionId:"vice-key-1",terrain:{authoredOnly:true,polygon:[[-20,-20],[20,-20],[20,20],[-20,20]]},roads:{paths:[]},
    objects:[{id:"picnic",assetType:"picnic",category:"prop",pos:[7,0,0],scale:1}]};
  const config={map,colliders:[{x:0,z:0,halfW:.8,halfD:5}]};
  const habitat=createAmbientHabitats(config);
  expect(habitat.sites.some(s=>s.kind==="social")).toBe(true);
  expect(habitat.routeBetween({x:-3,z:0},{x:3,z:0})).toBeNull();
  expect(habitat.routeBetween({x:6,z:9},{x:9,z:9})).toBeTruthy();
  const occupied={anchors:[],humans:{"0,0":{preset:"beach_aunt",count:0},"0,-1":{preset:"beach_aunt",count:0}}};
  expect(createAmbientHabitats({...config,population:occupied}).sites).toHaveLength(0);
  const storyAt=habitat.sites[0], savedStory={...map,storyAnchors:{"vicekey.ray_surf":{x:storyAt.x,z:storyAt.z}}};
  const protectedArea=createAmbientHabitats({...config,map:savedStory});
  expect(protectedArea.canWalk(storyAt.x,storyAt.z,{seat:true})).toBe(false);
  expect(protectedArea.canWalk(storyAt.x,storyAt.z)).toBe(true); // Normal foot traffic is unaffected.
  expect(protectedArea.sites.every(p=>Math.hypot(p.x-storyAt.x,p.z-storyAt.z)>3.5)).toBe(true);
  map.objects[0].deleted=true;
  expect(createAmbientHabitats(config).sites).toHaveLength(0);
  expect(createAmbientHabitats({map:{...map,regionId:"a-quiet-new-island"}})).toBeNull();
});

test("rotated full drive-through aprons forbid lingering but allow ordinary pedestrian passage",()=>{
  const object={id:"drive-through",assetType:"house:gatorGals",category:"building",pos:[4,0,6],rotY:1.1,scale:.81};
  const map={regionId:"vice-key-1",terrain:{authoredOnly:true,polygon:[[-40,-40],[40,-40],[40,40],[-40,40]]},
    roads:{paths:[]},objects:[object]};
  const c=Math.cos(object.rotY),s=Math.sin(object.rotY);
  const point=(x,z)=>({x:object.pos[0]+(x*c+z*s)*object.scale,z:object.pos[2]+(-x*s+z*c)*object.scale});
  const lane=point(GATOR_GALS.lane.x,6), bay=point(3.3,5.7), walk=point(.2,GATOR_GALS.lotD*.5+1);
  const staged=createAmbientHabitats({map});
  for(const p of [lane,bay]){
    expect(staged.inVehicleApron(p.x,p.z)).toBe(true);
    expect(staged.canWalk(p.x,p.z,{seat:true})).toBe(false);
    expect(staged.canWalk(p.x,p.z)).toBe(true);
  }
  expect(staged.canWalk(walk.x,walk.z,{seat:true})).toBe(true);
  const express={...map,objects:[{...object,assetType:"house:gatorGalsExpress"}]};
  expect(createAmbientHabitats({map:express}).canWalk(bay.x,bay.z,{seat:true})).toBe(true);
  const removed={...map,objects:[{...object,deleted:true}]};
  expect(createAmbientHabitats({map:removed}).canWalk(lane.x,lane.z,{seat:true})).toBe(true);
  const parking={...map,objects:[{...object,category:"flat",assetType:"house:parkingSmall"}]};
  const painted=createAmbientHabitats({map:parking});
  const center=point(0,0);
  expect(painted.canWalk(center.x,center.z)).toBe(true);
  expect(painted.canWalk(center.x,center.z,{seat:true})).toBe(false);
  expect(painted.canWalk(walk.x,walk.z,{seat:true})).toBe(true);
});

test("existing actors walk to a reservation, pose through the real wire, and return to their saved walking state",()=>{
  const {director,npcs,ticks}=fakeDirector();
  const originals=npcs.map(n=>({x:n.x,z:n.z,heading:n.heading,routineState:n.routineState}));
  ticks(.1,5.5);
  expect(director.inspect().scenes).toHaveLength(1);
  const pose=npcs.find(n=>n.pose==="life:shop");
  expect(pose).toBeTruthy();
  expect(Math.hypot(pose.x,pose.z)).toBeLessThan(.10);
  expect(unpackPedestrian(packPedestrian(pose)).pose).toBe("life:shop");
  expect(pose.routineId).toBe("stroll");
  ticks(.1,17);
  expect(director.inspect().scenes).toHaveLength(0);
  for(let i=0;i<npcs.length;i++){
    expect(Math.hypot(npcs[i].x-originals[i].x,npcs[i].z-originals[i].z)).toBeLessThan(.11);
    expect(npcs[i].routineState).toBe(originals[i].routineState);
  }
});

test("a paired reservation aborts when claimed or interrupted; unavailable houses/players don't start a scene",()=>{
  const {director,npcs,ticks}=fakeDirector({kind:"social",activities:["gossip"]});
  ticks(.1,10,{observers:[{x:1,z:5,ambientQuiet:true}]});
  expect(director.inspect().scenes).toHaveLength(0);
  ticks(.1,5);
  expect(director.inspect().scenes[0]?.actors).toHaveLength(2);
  expect(npcs.map(n=>n.pose).sort()).toEqual(["life:gossip","life:gossip.listen"]);
  npcs[0].companionClaim="owner";
  ticks(.1,.1);
  expect(npcs.every(n=>!n.pose.startsWith("life:gossip"))).toBe(true);
  ticks(.1,18);
  expect(director.inspect().scenes).toHaveLength(0);
  expect(npcs[0].companionClaim).toBe("owner");

  const quiet=fakeDirector({activities:["sunbathe"]});
  quiet.ticks(.1,12,{worldTime:.92});
  expect(quiet.director.inspect().scenes).toHaveLength(0);
  expect(ambientHourAllowed(AMBIENT_ACTIVITIES.danceoff,.92)).toBe(true);
  expect(ambientRoleWeight(AMBIENT_ACTIVITIES.sunbathe,makeNpc("beach",0,0,"bikini_coral"))).toBeGreaterThan(0);
});

test("parked vehicles, blockers and lack of observers prevent detour and occupancy",()=>{
  const a=fakeDirector();
  a.ticks(.1,12,{observers:[]});
  expect(a.director.inspect().scenes).toHaveLength(0);
  a.ticks(.1,12,{traffic:[{x:0,z:0,heading:0,speed:0,halfW:1,halfD:2}]});
  expect(a.director.inspect().scenes).toHaveLength(0);
  a.ticks(.1,5);
  expect(a.director.inspect().scenes).toHaveLength(1);
  const wall=fakeDirector({blocked:()=>true});
  wall.ticks(.1,12);
  expect(wall.director.inspect().scenes).toHaveLength(0);
});

test("the full yacht footprint can block a shoreline scene but an aircraft overhead does not",()=>{
  const shoreline=fakeDirector({kind:"bank",activities:["lookwater"]});
  const yacht={x:0,z:-5.55,heading:0,speed:0,modelId:"pierPressure"};
  shoreline.ticks(.05,5,{traffic:[yacht]});
  expect(shoreline.director.inspect().scenes).toHaveLength(0);
  const above={x:0,z:0,heading:0,speed:0,altitude:7,spec:{category:"aircraft",radius:2}};
  shoreline.ticks(.05,5,{traffic:[above]});
  expect(shoreline.director.inspect().scenes[0]?.stage).toBe("perform");
});

test("a car stopping on only the second participant clears both gestures and releases the reserved pair",()=>{
  const site={id:"crowd-corner",kind:"social",x:0,z:0,heading:0,pair:{x:1.55,z:.3}};
  const pair=fakeDirector({kind:"social",sites:[site],activities:["gossip"],people:[makeNpc("a",-.9,0),makeNpc("b",2.5,.3)]});
  pair.ticks(.05,4);
  expect(pair.director.inspect().scenes[0]?.stage).toBe("perform");
  const pullOver={x:2.13,z:.58,heading:0,speed:0,halfW:.30,halfD:.71};
  pair.ticks(.05,.85,{traffic:[pullOver]});
  expect(pair.director.inspect().scenes[0]?.stage).toBe("return");
  expect(pair.npcs.every(n=>!n.pose.startsWith("life:"))).toBe(true);
  pair.ticks(.05,7,{traffic:[]});
  expect(pair.director.inspect().scenes).toHaveLength(0);
  expect(Math.hypot(pair.npcs[0].x+.9,pair.npcs[0].z)).toBeLessThan(.11);
  expect(Math.hypot(pair.npcs[1].x-2.5,pair.npcs[1].z-.3)).toBeLessThan(.11);
});

test("private party, mission and indoor spectators never receive optional ambient lines",()=>{
  const output=[];
  const grid=new SpatialGrid(12);
  const players=new Map();
  for(const [id,patch] of [
    ["walk",{}],["active",{missions:{runner:{run:{status:"active"}}}}],["inside",{interior:{}}],
    ["drive",{mode:"vehicle"}],["party",{party:true}],["far",{x:20}],["behindWall",{walled:true}],
  ]){
    const player={x:0,z:4,mode:"foot",...patch,sendFn:data=>output.push([id,JSON.parse(data)])};
    grid.upsert(id,player.x,player.z);players.set(id,player);
  }
  const room={grid,players,tickCount:1100,tickRate:20,companions:{suppressStreetTalk:p=>p.party},police:{visible:p=>!p.walled}};
  const emit=createAmbientLifeChatter(room), actor=makeNpc("speaker",0,0);
  emit(actor,"shop","market",()=>0);
  emit(actor,"shop","market",()=>0);
  expect(output).toHaveLength(1);
  expect(output[0][0]).toBe("walk");
  expect(output[0][1].activity).toBe("shop");
  for(const lang of ["en","pt","es","it"])expect(ambientLineText("shop",0,lang)).toBeTruthy();
  expect(new Set(["en","pt","es","it"].map(lang=>ambientLineText("shop",0,lang))).size).toBe(4);
});

test("an incidental line gets one audible opportunity instead of firing before the player arrives",()=>{
  const round=fakeDirector({activities:["shop"],people:[makeNpc("window-shopper",-.9,0)]});
  const listener={x:0,z:12,mode:"foot"}, heard=[];
  const onLine=(actor,id)=>{heard.push([actor.id,id]);return true;};
  round.ticks(.05,7,{observers:[listener],onLine});
  expect(round.director.inspect().scenes[0]?.stage).toBe("perform");
  expect(heard).toHaveLength(0);
  listener.z=5;listener.companionQuiet=true;
  round.ticks(.05,.30,{observers:[listener,{x:0,z:12,mode:"foot"}],onLine});
  expect(heard).toHaveLength(0);
  listener.companionQuiet=false;
  round.ticks(.05,1.3,{observers:[listener],onLine});
  expect(heard).toEqual([["window-shopper","shop"]]);
  round.ticks(.05,5,{observers:[listener],onLine});
  expect(heard).toHaveLength(1);
});

test("a blocked listener can come into earshot later without receiving replayed barks",()=>{
  const grid=new SpatialGrid(12), wire=[];
  const player={id:"listener",x:0,z:4,mode:"foot",walled:true,sendFn:m=>wire.push(JSON.parse(m))};
  const room={grid,tickCount:1000,players:new Map([[player.id,player]]),police:{visible:p=>!p.walled}};
  grid.upsert(player.id,player.x,player.z);
  const emit=createAmbientLifeChatter(room), actor=makeNpc("speaker",0,0);
  expect(emit(actor,"shop","market",()=>0)).toBe(false);
  expect(wire).toHaveLength(0);
  player.walled=false;
  expect(emit(actor,"shop","market",()=>0)).toBe(true);
  expect(emit(actor,"shop","market",()=>0)).toBe(false);
  expect(wire).toHaveLength(1);
});

test("overlapping observers cannot schedule a third nearby scene for a saturated observer",()=>{
  const sites=[{id:"a",kind:"market",x:-16,z:0,heading:0},{id:"b",kind:"market",x:0,z:0,heading:0},
    {id:"c",kind:"market",x:16,z:0,heading:0}];
  const test=fakeDirector({sites,people:sites.map((p,i)=>makeNpc(String(i),p.x-1,p.z))});
  test.ticks(.05,9,{observers:[{x:0,z:12},{x:36,z:12}]});
  expect(test.director.inspect().scenes).toHaveLength(2);
});

test("approaching NPCs yield to a person in the path, then continue when they step aside",()=>{
  const test=fakeDirector({people:[makeNpc("walker",-4,0)]});
  const viewer={x:-2,z:0};
  test.ticks(.05,5,{observers:[{x:0,z:8},viewer]});
  expect(test.director.inspect().scenes).toHaveLength(0); // too close now; no scene starts under them
  viewer.x=-4;viewer.z=6;
  test.ticks(.05,2,{observers:[{x:0,z:8},viewer]});
  expect(test.director.inspect().scenes[0]?.stage).toBe("approach");
  viewer.x=-.96;viewer.z=0;
  test.ticks(.05,3,{observers:[{x:0,z:8},viewer]});
  expect(test.npcs[0].x).toBeLessThan(-1.83);
  expect(test.npcs[0].pose).toBe("idle");
  viewer.z=4;
  test.ticks(.05,4,{observers:[{x:0,z:8},viewer]});
  expect(test.director.inspect().scenes[0]?.stage).toBe("perform");
});

test("the fishing rod only appears at a verified water-facing spot, even if the shoreline site faces sideways",()=>{
  const site={id:"bank",kind:"bank",x:0,z:0,heading:0};
  const land=fakeDirector({kind:"bank",sites:[site],activities:["fish"]});
  land.ticks(.05,10);
  expect(land.director.inspect().scenes).toHaveLength(0);
  const water=fakeDirector({kind:"bank",sites:[{...site,waterHeading:Math.PI/2}],activities:["fish"]});
  water.ticks(.05,7.5);
  const fisher=water.npcs.find(n=>n.pose==="life:fish");
  expect(fisher?.heading).toBeCloseTo(Math.PI/2,1);
});

test("paired gossip swaps speaker and listener; coin flip gives the witness a different pose",()=>{
  const gossip=fakeDirector({kind:"social",activities:["gossip"]});
  gossip.ticks(.05,5);
  const before=gossip.npcs.map(n=>n.pose);
  gossip.ticks(.05,4.75);
  expect(gossip.npcs.map(n=>n.pose)).toEqual(before.reverse());
  const flip=fakeDirector({kind:"social",activities:["coinflip"]});
  flip.ticks(.05,5);
  expect(flip.npcs.map(n=>n.pose).sort()).toEqual(["life:coinflip","life:coinflip.watch"]);
});

test("a shopper visibly carries the same bag while walking out, but not if a reaction interrupts",()=>{
  const test=fakeDirector({people:[makeNpc("shopper",-3,0)]});
  test.ticks(.05,5);
  expect(test.npcs[0].pose).toBe("life:shop");
  for(let k=0;k<24&&test.director.inspect().scenes[0]?.stage==="perform";k++)test.ticks(.05,.5);
  expect(test.director.inspect().scenes[0]?.stage).toBe("return");
  expect(test.npcs[0].pose).toBe("life:shop.exit");
  test.ticks(.05,4);
  expect(test.npcs[0].pose).toBe("walk");

  const hit=fakeDirector();
  hit.ticks(.05,5);
  const shopper=hit.npcs.find(n=>n.pose==="life:shop");
  expect(shopper).toBeTruthy();
  shopper.reaction={type:"panic"};
  hit.ticks(.05,.05);
  expect(shopper.pose).not.toBe("life:shop.exit");
});

test("a bench uses its real authored height and safe front, and is skipped when obstructed",()=>{
  const map={regionId:"rust-harbor-3",terrain:{authoredOnly:true,polygon:[[-20,-20],[20,-20],[20,20],[-20,20]]},
    roads:{paths:[]},objects:[{id:"bench-model",assetType:"house:rh-bench",category:"flat",source:"added",pos:[6,0,0],scale:.76,rotY:Math.PI/2}]};
  const where=createAmbientHabitats({map}).sites.find(s=>s.kind==="bench");
  expect(where).toBeTruthy();
  expect(where.bench.height).toBeCloseTo(.531*.76);
  expect(where.x).toBeGreaterThan(where.bench.seat.x+.8);
  expect(createAmbientHabitats({map,colliders:[{x:where.x,z:where.z,halfW:.25,halfD:.25}]}).sites.find(s=>s.kind==="bench")).toBeUndefined();
  map.objects[0].scale=.45;
  expect(createAmbientHabitats({map}).sites.find(s=>s.kind==="bench")).toBeUndefined();
});

test("a diner-bench resident backs onto the seat then uses the same guarded front when interrupted",()=>{
  const site={id:"bench-demo",kind:"bench",x:0,z:0,heading:0,bench:{height:.40,seat:{x:0,z:-.91}}};
  const bench=fakeDirector({kind:"bench",sites:[site],activities:["doze"],people:[makeNpc("dozing",-2,0)]});
  const worldTime=.9;
  bench.ticks(.05,6,{worldTime});
  const npc=bench.npcs[0];
  expect(npc.pose).toBe("life:doze.seated");
  expect(npc.z).toBeCloseTo(site.bench.seat.z,2);
  expect(unpackPedestrian(packPedestrian(npc)).pose).toBe("life:doze.seated");
  bench.ticks(.05,.2,{worldTime,observers:[{x:0,z:6,ambientQuiet:true}]});
  expect(bench.director.inspect().scenes[0]?.stage).toBe("return");
  expect(npc.z).toBeGreaterThan(site.bench.seat.z);
  bench.ticks(.05,5,{worldTime,observers:[{x:0,z:6,ambientQuiet:true}]});
  expect(bench.director.inspect().scenes).toHaveLength(0);
  expect(Math.hypot(npc.x+2,npc.z)).toBeLessThan(.10);
});

test("only a fitting swim outfit uses a small existing towel, and the resting actor returns",()=>{
  const t={id:"authored-umbrella",kind:"towel",x:0,z:0,heading:0,long:true,
    towel:{scale:.80,height:.04,seat:{x:0,z:-1.22}}};
  const beach=fakeDirector({kind:"towel",sites:[t],activities:["sunbathe"],people:[
    makeNpc("surfer",-3,0,"swimmer_max"),makeNpc("bikini",3,0,"bikini_coral"),
  ]});
  beach.ticks(.05,6);
  expect(beach.npcs[0].pose).toBe("walk");
  expect(beach.npcs[1].pose).toBe("life:sunbathe.towel");
  expect(beach.npcs[1].z).toBeCloseTo(-1.22,2);
  beach.ticks(.05,6,{worldTime:.92});
  expect(beach.director.inspect().scenes).toHaveLength(0);
  expect(Math.hypot(beach.npcs[1].x-3,beach.npcs[1].z)).toBeLessThan(.10);
});

test("overlapping missions, parties and interior spectators cannot create extra or stale claims",()=>{
  const plan=Array.from({length:16},(_,i)=>({id:"p"+i,kind:"market",x:(i%4)*28,z:Math.floor(i/4)*28,heading:0}));
  const people=plan.map((p,i)=>makeNpc("town"+i,p.x-2,p.z));
  const originalIds=people.map(n=>n.id);
  const {director,npcs,ticks}=fakeDirector({sites:plan,people});
  const observers=plan.flatMap(({x,z},i)=>[
    {id:"viewer"+i,x:x+.15,z:z+5,mode:"foot"},
    {id:"quiet"+i,x:x+3,z:z+8,mode:"foot",ambientQuiet:i%2===0,companionQuiet:i%2===1},
    {id:"indoor"+i,x,z,interior:true,mode:"foot"},
  ]);
  ticks(.05,11,{observers});
  const start=director.inspect().scenes;
  expect(start.length).toBeGreaterThan(2);
  expect(start.length).toBeLessThanOrEqual(9);
  expect(new Set(start.flatMap(s=>s.actors)).size).toBe(start.flatMap(s=>s.actors).length);
  expect(new Set(start.map(s=>s.site)).size).toBe(start.length);
  // Hand two scenes over to other gameplay, block another scene and
  // leave the rest with only quiet/indoor observers.
  const a=npcs.find(n=>n.id===start[0].actors[0]), b=npcs.find(n=>n.id===start[1].actors[0]);
  const c=plan.find(p=>p.id===start[2].site);
  a.reaction={type:"panic"};b.companionClaim="active-party";
  ticks(.05,2,{observers:observers.filter(o=>!o.id.startsWith("viewer")),
    traffic:[{x:c.x,z:c.z,speed:0,halfW:1.5,halfD:3,heading:0}]});
  expect(npcs.every(n=>!n.pose.startsWith("life:"))).toBe(true);
  expect(b.companionClaim).toBe("active-party");
  ticks(.05,21,{observers:[]});
  expect(director.inspect().scenes).toHaveLength(0);
  expect(npcs.map(n=>n.id)).toEqual(originalIds);
});

test("an empty room leaves local routines idle with no path evaluations",()=>{
  const npcs=Array.from({length:6},(_,i)=>makeNpc("neighbor"+i,30+i,6)), site={id:"local",kind:"cafe",x:0,z:0,heading:0};
  const spatial=new SpatialGrid(16);spatial.upsert(0,site.x,site.z);
  let routeCalls=0;
  const life=createAmbientLife({sites:[site],profile:{cafe:["snack"]},spatial,routeBetween:(p,q)=>{
    routeCalls++;return Math.hypot(p.x-q.x,p.z-q.z)<=14?[q]:null;
  }},npcs,{regionId:"vice-key-1"});
  const active=life.inspect().residents[0];
  expect(active).toBeTruthy();
  const resident=npcs.find(n=>n.id===active.id), at={x:resident.x,z:resident.z};
  routeCalls=0;
  const lookup=id=>npcs.find(n=>n.id===id);
  for(let i=0;i<400;i++){
    life.tick(.05,{npcs,lookup,observers:[],worldTime:.49});
    life.step(resident,.05,[]);
  }
  expect(routeCalls).toBe(0);
  expect(resident.pose).toBe("idle");
  expect({x:resident.x,z:resident.z}).toEqual(at);
});

test("a moderate driver can stage a scene ahead; going past it or speeding does not schedule one behind",()=>{
  const forward=fakeDirector();
  const motor={x:0,z:-76,mode:"vehicle",speed:16,vehicle:{heading:0,spec:{category:"road"}}};
  forward.ticks(.05,2,{observers:[motor]});
  expect(forward.director.inspect().scenes[0]?.stage).toBe("approach");
  motor.vehicle.heading=Math.PI;
  forward.ticks(.05,.2,{observers:[motor]});
  expect(forward.director.inspect().scenes[0]?.stage).toBe("return");
  for(const update of [
    {z:76,vehicle:{heading:0}},{speed:22,vehicle:{heading:0}},
    {speed:10,vehicle:{heading:0,spec:{category:"watercraft"}}},{ambientQuiet:true,vehicle:{heading:0}},
  ]){
    const bypass=fakeDirector();
    bypass.ticks(.05,5,{observers:[{x:0,z:-76,mode:"vehicle",speed:16,...update}]});
    expect(bypass.director.inspect().scenes).toHaveLength(0);
  }
});

test("the same coordinates in a plane or boat do not start, block, or sustain a street routine",()=>{
  for(const category of ["aircraft","watercraft"]){
    const round=fakeDirector();
    const vehicle={x:0,z:0,mode:"vehicle",speed:0,vehicle:{heading:0,spec:{category}}};
    round.ticks(.05,5,{observers:[vehicle]});
    expect(round.director.inspect().scenes).toHaveLength(0);
    round.ticks(.05,5,{observers:[vehicle,{x:0,z:5,mode:"foot"}]});
    expect(round.director.inspect().scenes[0]?.stage).toBe("perform");
    round.ticks(.05,.2,{observers:[vehicle]});
    expect(round.director.inspect().scenes[0]?.stage).toBe("return");
    expect(round.npcs.some(n=>n.pose.startsWith("life:"))).toBe(false);
  }
});

test("small island-specific vignettes respect role and hours, use the normal actor wire, and are localized",()=>{
  for(const [id,kind,hour,preset] of [
    ["sunblock","beach",.53,"bikini_coral"],["swat","bank",.72,"marina_fisher"],["lunchbox","industrial",.49,"dock_worker"],
  ]){
    const definitions=Object.values(AMBIENT_ISLANDS).filter(profile=>profile[kind]?.includes(id));
    expect(definitions).toHaveLength(1);
    const actor=makeNpc(id,-1.42,0,preset);
    const round=fakeDirector({kind,activities:[id],people:[actor]});
    round.ticks(.05,3,{worldTime:.12});
    expect(round.director.inspect().scenes).toHaveLength(0);
    round.ticks(.05,5,{worldTime:hour});
    expect(unpackPedestrian(packPedestrian(actor)).pose).toBe("life:"+id);
    const translations=["en","pt","es","it"].map(lang=>ambientLineText(id,0,lang));
    expect(new Set(translations).size).toBe(4);
    expect(translations.every(Boolean)).toBe(true);
  }
  expect(ambientRoleWeight(AMBIENT_ACTIVITIES.sunblock,makeNpc("outfit",0,0,"dock_worker"))).toBe(0);
});

test("only real themed retail aprons host price checks; a sparse shop does not need a second walker",()=>{
  const shop={id:"pair-shop",kind:"market",x:0,z:0,heading:0,pair:{x:1.4,z:.35}};
  const generic=fakeDirector({sites:[shop],activities:["pricecheck","haggle"]});
  generic.ticks(.05,7);
  expect(generic.director.inspect().scenes).toEqual([]);
  const solo=fakeDirector({sites:[{...shop,retailTheme:"bait"}],activities:["pricecheck","haggle"],people:[makeNpc("alone",-2,0)]});
  solo.ticks(.05,5);
  expect(solo.npcs[0].pose).toBe("life:pricecheck");
  for(const retailTheme of ["fashion","bait","pawn"]){
    const live=fakeDirector({sites:[{...shop,retailTheme}],activities:["haggle"]});
    const line=[];
    live.ticks(.05,7.8,{onLine:(actor,id,kind,random,theme)=>line.push({actor,id,kind,random,theme})});
    expect(live.npcs.map(a=>a.pose).sort()).toEqual(["life:haggle","life:haggle.consider"]);
    expect(line).toHaveLength(1);
    expect(line[0].theme).toBe(retailTheme);
    const out=[];
    const grid=new SpatialGrid(12);
    grid.upsert("recipient",0,4);
    createAmbientLifeChatter({grid,tickCount:1000,players:new Map([["recipient",{mode:"foot",sendFn:w=>out.push(JSON.parse(w))}]])})
      (line[0].actor,"haggle","market",()=>0,retailTheme);
    expect(out[0].activity).toBe("haggle."+retailTheme);
    expect(["en","pt","es","it"].every(lang=>ambientLineText(out[0].activity,out[0].index,lang))).toBe(true);
    live.npcs[0].companionClaim="another-player";
    live.ticks(.05,.2);
    expect(live.npcs.every(n=>!n.pose.startsWith("life:haggle"))).toBe(true);
    expect(live.npcs[0].companionClaim).toBe("another-player");
  }
});

test("a saved rotation or removed fixture produces no stale real-map rest anchor",()=>{
  for(const [region,kind] of [["vice-key-1","towel"],["rust-harbor-3","bench"]]){
    const map=mapFor(region);
    function build(m){
      const {colliders,buildingAnchors}=buildIslandStaticLayout({map:m});
      return createAmbientHabitats({map:m,colliders,buildingAnchors,doors:deriveDoors(buildingAnchors)});
    }
    const previous=build(map).sites.find(s=>s.kind===kind);
    expect(previous).toBeTruthy();
    const key=previous[kind].id;
    const changed={...map,objects:map.objects.map(o=>o.id===key?{...o,rotY:(o.rotY??0)+Math.PI/2}:o)};
    const rotated=build(changed).sites.find(s=>s.id===previous.id);
    // Either the new clear approach fits the new geometry, or it is
    // skipped. Never retain the prior authored orientation or seat.
    if(rotated){
      expect(rotated.heading-previous.heading).toBeCloseTo(Math.PI/2,4);
      expect(Math.hypot(rotated.x-previous.x,rotated.z-previous.z)).toBeGreaterThan(.15);
    }
    const removed={...map,objects:map.objects.map(o=>o.id===key?{...o,deleted:true}:o)};
    expect(build(removed).sites.some(s=>s.id===previous.id)).toBe(false);
  }
},15000);

test("two real Rust bench slots reserve separate fronts, and either blocked slot falls back to solo",()=>{
  const o={id:"wide-bench",assetType:"house:rh-bench",category:"flat",source:"added",pos:[6,0,0],scale:.84,rotY:0};
  const map={regionId:"rust-harbor-3",terrain:{authoredOnly:true,polygon:[[-20,-20],[20,-20],[20,20],[-20,20]]},
    roads:{paths:[]},objects:[o]};
  const geometry=createAmbientHabitats({map});
  const site=geometry.sites.find(s=>s.id==="bench:wide-bench");
  expect(site?.partnerBench).toBeTruthy();
  expect(site.partnerBench.seat.x-site.bench.seat.x).toBeGreaterThan(.97);
  const left=makeNpc("left",site.x,site.z+.9,"biker_heavy"),right=makeNpc("right",site.pair.x,site.pair.z+.9,"swimmer_max");
  const round=fakeDirector({kind:"bench",sites:[site],activities:["benchchat"],people:[left,right]});
  round.ticks(.05,5,{observers:[{x:6,z:6}]});
  expect([left.pose,right.pose]).toEqual(["life:benchchat.left","life:benchchat.right"]);
  expect(left.x).toBeCloseTo(site.bench.seat.x,2);
  expect(right.x).toBeCloseTo(site.partnerBench.seat.x,2);
  expect(left.heading).toBeCloseTo(right.heading,2); // Both face out, not into each other's knees.
  right.companionClaim="another-player";
  round.ticks(.05,.2,{observers:[{x:6,z:6}]});
  expect(round.director.inspect().scenes[0]?.stage).toBe("return");
  expect(left.z).toBeGreaterThan(site.bench.seat.z);
  expect(right.companionClaim).toBe("another-player");
  round.ticks(.05,5,{observers:[]});
  expect(round.director.inspect().scenes).toHaveLength(0);

  const blocked=createAmbientHabitats({map,colliders:[{...site.pair,halfW:.10,halfD:.10}]}).sites
    .find(s=>s.id===site.id);
  expect(blocked.bench).toBeTruthy();
  expect(blocked.partnerBench).toBeNull();
  o.scale=.76;
  expect(createAmbientHabitats({map}).sites.find(s=>s.id===site.id).partnerBench).toBeNull();
  o.assetType="picnic";o.scale=1.05;
  expect(createAmbientHabitats({map}).sites.find(s=>s.id===site.id).partnerBench).toBeNull();
});

test("only explicitly immutable canonical rooms share habitats, and an edited map has its own geometry",()=>{
  const map={regionId:"vice-key-1",terrain:{authoredOnly:true,polygon:[[-20,-20],[20,-20],[20,20],[-20,20]]},
    roads:{paths:[]},objects:[{id:"deck-picnic",assetType:"picnic",category:"prop",pos:[8,0,0],scale:1}]};
  const options={map,colliders:registerStaticColliders([])};
  const cached=roomAmbientHabitats(options,true);
  expect(cached.sites.some(s=>s.kind==="bench")).toBe(true);
  expect(roomAmbientHabitats({...options},true)).toBe(cached);
  expect(roomAmbientHabitats(options,false)).not.toBe(cached);
  const changed={...map,objects:map.objects.map(o=>({...o,deleted:true}))};
  expect(roomAmbientHabitats({...options,map:changed},true).sites).toHaveLength(0);
  const blockers=[{x:8,z:0,halfW:4,halfD:4}];
  const injected=roomAmbientHabitats({...options,colliders:blockers},true);
  expect(injected).not.toBe(cached);
  expect(injected.sites).toHaveLength(0);
  const registered=roomAmbientHabitats({...options,colliders:registerStaticColliders(blockers)},true);
  expect(registered).not.toBe(cached);
  expect(registered.sites).toHaveLength(0);
});
