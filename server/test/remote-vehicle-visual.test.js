import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
if (typeof globalThis.Image === "undefined") globalThis.Image = class { set src(_v) {} };
const {WorldVehiclesManager}=await import("../../game3d/world-vehicles.js");
const {DamageVfxManager}=await import("../../game3d/vfx-damage.js");
const {VEHICLE_STATE}=await import("../../shared/protocol.js");
function makeVehicle(extra={}){
  const group=new THREE.Group(), bodyGroup=new THREE.Group();
  group.add(bodyGroup);
  const v={netId:1,netState:VEHICLE_STATE.PARKED,group,bodyGroup,x:0,z:0,
    targetX:0,targetZ:0,heading:0,targetHeading:0,speed:0,targetSpeed:0,...extra};
  v.syncTransform=mock(()=>{
    group.position.set(v.x,0,v.z); group.rotation.y=v.heading;
    bodyGroup.scale.y=v.crushed?.45:1;
  });
  return v;
}
test("parked/coasting yaw and crush-only correction reaches the visible mesh, stable vehicles stay cheap",()=>{
  const manager=new WorldVehiclesManager(new THREE.Scene());
  for(const state of [VEHICLE_STATE.PARKED,VEHICLE_STATE.COASTING,VEHICLE_STATE.WRECKED]){
    const v=makeVehicle({netState:state,targetHeading:1});
    manager.list=[v];
    manager.updateRemote(.016,0,0);
    expect(v.syncTransform).toHaveBeenCalledTimes(1);
    expect(v.group.rotation.y).toBe(v.heading);
    // A heading correction with no further motion must stop recomposing.
    v.targetHeading=v.heading;
    manager.updateRemote(.016,0,16);
    expect(v.syncTransform).toHaveBeenCalledTimes(1);
    v.crushed=true;
    manager.updateRemote(.016,0,32);
    expect(v.bodyGroup.scale.y).toBe(.45);
    v.crushed=false;
    manager.updateRemote(.016,0,48);
    expect(v.bodyGroup.scale.y).toBe(1);
    expect(v.syncTransform).toHaveBeenCalledTimes(3);
  }
});
test("sub-threshold parked interpolation compares against last rendered position/yaw",()=>{
  const manager=new WorldVehiclesManager(new THREE.Scene());
  const v=makeVehicle({targetX:.01,targetHeading:.01});
  manager.list=[v];
  for(let i=0;i<150;i++)manager.updateRemote(.001,0,i);
  expect(v.syncTransform).toHaveBeenCalled();
  expect(Math.abs(v.x-v.group.position.x)).toBeLessThanOrEqual(.0005);
  expect(Math.abs(v.heading-v.group.rotation.y)).toBeLessThanOrEqual(.0005);
  const before=v.syncTransform.mock.calls.length;
  manager.updateRemote(.016,1,200); // Local driven pose still handled by prediction.
  expect(v.syncTransform).toHaveBeenCalledTimes(before);
});
test("live vehicle transition to WRECKED triggers explosion callback once and VFX cleans up without lights",()=>{
  const scene=new THREE.Scene();
  const manager=new WorldVehiclesManager(scene);
  const v=makeVehicle({spec:{category:"car",maxHp:800},damage:{hp:200,exploded:false,stage:"burning"}});
  manager.byNetId.set(1,v);
  manager.list=[v];
  const exploded=[];
  manager.applySnapshot([{n:1,x:10,z:20,h:0,s:0,st:VEHICLE_STATE.WRECKED}],0,[],[],null,null,1,16,(veh)=>exploded.push(veh));
  manager.applySnapshot([{n:1,x:10,z:20,h:0,s:0,st:VEHICLE_STATE.WRECKED}],0,[],[],null,null,2,32,(veh)=>exploded.push(veh));
  expect(exploded).toHaveLength(1);
  expect(v.damage.exploded).toBe(true);

  const vfx=new DamageVfxManager(scene);
  vfx.triggerExplosion(10,20,10,0.5);
  let lightCount=0;
  vfx.group.traverse((o)=>{if(o.isLight)lightCount++;});
  expect(lightCount).toBe(0);
  expect(vfx._explosions).toHaveLength(1);
  for(let i=0;i<150;i++)vfx.update(0.06);
  expect(vfx._explosions).toHaveLength(0);
  expect(vfx._scorches).toHaveLength(0);
  vfx.dispose();
});
