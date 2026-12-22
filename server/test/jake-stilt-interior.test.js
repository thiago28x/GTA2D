import { expect, test } from "bun:test";
import rawMap from "../../data/island-maps/vice-key-1.json" with {type:"json"};
import { createStore } from "../db/store.js";
import { GameRoom } from "../../shared/room.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { deriveDoors, interiorRoom } from "../../shared/interiors.js";
import { canPlayerMoveTo, stepPlayerOnFoot } from "../../shared/player-physics.js";
import { getStiltHouseMetrics, JAKE_BLUE_STILT_SHELL, jakeUpperSlider } from "../../shared/stilt-house-layout.js";
import { JAKE_STILT_PRESET } from "../../shared/jake-stilt-interior.js";
import { WAKE_HOME_ID } from "../../shared/wake-up-broke.js";

const map=normalizeIslandMap(rawMap,"vice-key-1");
const world=buildIslandStaticLayout({map});
const anchor=world.buildingAnchors.find(a=>a.id===WAKE_HOME_ID);
const door=deriveDoors([anchor])[0];
function worldPoint(x,z){
  const c=Math.cos(anchor.rotY),s=Math.sin(anchor.rotY);
  return {x:anchor.x+(x*c+z*s)*anchor.scale,z:anchor.z+(z*c-x*s)*anchor.scale};
}
test("the upper slider is aligned and physically reachable from the existing staircase",()=>{
  const plan=getStiltHouseMetrics(JAKE_BLUE_STILT_SHELL);
  const entry=jakeUpperSlider();
  const expected=worldPoint(entry.x,entry.porchZ);
  expect(door).toMatchObject({type:JAKE_STILT_PRESET,elevY:plan.floorY*anchor.scale});
  expect(door.x).toBeCloseTo(expected.x);expect(door.z).toBeCloseTo(expected.z);
  const stair=plan.stairs[0], p={...worldPoint(stair.rampEnd+.08,stair.z),vx:0,vz:0,elevY:0};
  const opts={colliders:world.colliders,map};
  const travel=(target) => {
    const azi=Math.atan2(p.x-target.x,p.z-target.z);
    for(let i=0;i<180 && Math.hypot(p.x-target.x,p.z-target.z)>.12;i++)
      stepPlayerOnFoot(p,{up:true},1/60,{...opts,azimuth:azi});
    p.vx=0;p.vz=0;
    expect(Math.hypot(p.x-target.x,p.z-target.z)).toBeLessThan(.24);
  };
  travel(worldPoint(stair.openingX,stair.z));
  travel(worldPoint(stair.openingX,entry.porchZ));
  travel(expected);
  expect(p.elevY).toBeCloseTo(door.elevY);
  expect(deriveDoors([{...anchor,presetKey:"coastal_stilt"}])).toEqual([]);
});

test("the ground underneath cannot enter; leaving restores authoritative porch elevation",async()=>{
  const store=createStore(); await store.init();
  const room=new GameRoom({store,map,trafficCount:0,colliders:world.colliders,buildingAnchors:world.buildingAnchors});
  const events=[];
  const {player}=await room.addPlayer({id:"jake-visitor",username:"Jake Visitor",sendFn:raw=>events.push(JSON.parse(raw))});
  Object.assign(player,{x:door.x,z:door.z,elevY:0});
  expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(false);
  expect(player.interior).toBeNull();
  player.elevY=door.elevY;
  expect(room.handleInteriorEnter(player.id,door.doorId).ok).toBe(true);
  const {visitId,position,obstacles}=player.interior;
  const plan=interiorRoom(JAKE_STILT_PRESET);
  expect(canPlayerMoveTo(position.x,position.z,obstacles,[],undefined,undefined,{interior:true})).toBe(true);
  const seen=new Set(["0,0"]), queue=[[0,0]];
  let bedroom=false,kitchen=false;
  while(queue.length){
    const [i,j]=queue.pop(),x=position.x+i*.10,z=position.z+j*.10;
    if(Math.abs(x)>plan.width/2 || Math.abs(z)>plan.depth/2)expect([x,z]).toEqual([]);
    bedroom ||= x< -1.52;
    kitchen ||= x>.70&&z<-.55;
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const u=i+a,v=j+b,key=u+","+v;
      if(seen.has(key))continue;
      seen.add(key);
      if(canPlayerMoveTo(position.x+u*.10,position.z+v*.10,obstacles,[],undefined,undefined,{interior:true}))queue.push([u,v]);
    }
  }
  expect([bedroom,kitchen]).toEqual([true,true]);
  Object.assign(position,plan.exit);
  expect(room.handleInteriorExit(player.id,visitId).ok).toBe(true);
  expect(player).toMatchObject({interior:null,x:door.x,z:door.z,elevY:door.elevY});
  expect(events.filter(e=>e.type==="interior_state").at(-1)).toMatchObject({inside:false,elevY:door.elevY});
});
