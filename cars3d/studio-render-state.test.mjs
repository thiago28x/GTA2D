import assert from "node:assert/strict";
import { test } from "node:test";
import { createStudioRenderGate, studioNeedsContinuousFrame } from "./studio-render-state.js";
const base=()=>({carId:"sedan",x:2,z:3,speed:0,doors:[{open:0,target:0}],suspension:{pitch:0,roll:0,bounceY:0},deformation:{getState:()=>({hoodStatus:"intact",looseDoors:0,detachedDoors:0})}});
const context=()=>({keys:{up:false},rider:false,vfx:false,target:{x:2,y:1,z:3},targetY:1});

test("a stationary closed undamaged car submits one GPU frame; motion and final settled frame remain",()=>{
  const gate=createStudioRenderGate(),entry=base(),ctx=context();
  let renders=0;
  for(let i=0;i<600;i++)if(gate.shouldRender(entry,studioNeedsContinuousFrame(entry,ctx)))renders++;
  assert.equal(renders,1);
  ctx.keys.up=true;
  for(let i=0;i<10;i++)assert(gate.shouldRender(entry,studioNeedsContinuousFrame(entry,ctx)));
  ctx.keys.up=false;
  assert(gate.shouldRender(entry,studioNeedsContinuousFrame(entry,ctx))); // final settled frame
  assert(!gate.shouldRender(entry,false));
  gate.invalidate();assert(gate.shouldRender(entry,false));assert(!gate.shouldRender(entry,false));
  assert(gate.shouldRender(base(),false));
});
test("rider, rotor, vehicle movement, door, loose damage, particles, springs and camera follow remain live",()=>{
  for(const [name,change] of [
    ["wheel speed",(e,c)=>e.speed=.01],["driver input",(e,c)=>c.keys.up=true],
    ["rider idle",(e,c)=>c.rider=true],["helicopter",(e,c)=>e.carId="helicopter"],
    ["door",(e,c)=>e.doors[0].target=1],["loose door",(e,c)=>e.doors[0].damageStatus="loose"],
    ["hood damage",(e,c)=>e.deformation.getState=()=>({hoodStatus:"detached"})],
    ["particles",(e,c)=>c.vfx=true],["spring settle",(e,c)=>e.suspension.pitchVel=.005],
    ["steering settle",(e,c)=>e.suspension.steerVisual=.02],["camera follow",(e,c)=>c.target.x+=.1],
  ]){const e=base(),c=context();change(e,c);assert(studioNeedsContinuousFrame(e,c),name);}
  assert(studioNeedsContinuousFrame(null,{vfx:true}));assert(!studioNeedsContinuousFrame(null,{vfx:false}));
  const e=base(),c=context();e.suspension.pitch=.00001;c.target.x+=.00001;assert(!studioNeedsContinuousFrame(e,c));
});
