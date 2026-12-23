import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {NpcHeartParticles}=await import("../../game3d/npc-heart-particles.js");
const {computeSeatedRiderWorldTransform,getSeatedVehicleConfig}=await import("../../game3d/seated-rider.js");

test("heart material reuse keeps original color, position, sway, pop, fade, lifetime and new sprite order",()=>{
  const group=new THREE.Group(),texture=new THREE.Texture();
  const values=[.2,.8,.15,.5,.7,.1,.95,.2,.4,.25,.1,.8];
  let n=0;
  const hearts=new NpcHeartParticles(group,{texture,random:()=>values[n++%values.length],maxFree:2});
  const sprite=hearts.spawn(1,2,3,10),mat=sprite.material;
  expect(sprite.position.x).toBeCloseTo(1+.3*.44);
  expect(sprite.position.z).toBeCloseTo(3-.35*.34);
  expect(sprite.position.y).toBeCloseTo(2+1.9+.5*.16);
  expect(mat.color.getHexString()).toBe("ff4f8b");
  expect(mat.opacity).toBe(.96);
  expect(sprite.scale.x).toBe(.28);
  const beforeY=sprite.position.y,baseX=sprite.position.x;
  hearts.update(10.27,.27);
  expect(sprite.position.y).toBeCloseTo(beforeY+.27*.85,10);
  expect(sprite.position.x).toBeCloseTo(baseX+Math.sin(.27*4.5+.7*Math.PI*2)*(.08+.1*.08),10);
  expect(sprite.scale.x).toBeCloseTo(.28*1.2,10);
  hearts.update(11.1,.1);
  expect(mat.opacity).toBeLessThan(.96);
  hearts.update(11.36,.1);
  expect(group.children).toHaveLength(0);
  const next=hearts.spawn(4,5,6,12);
  expect(next).not.toBe(sprite);
  expect(next.material).toBe(mat);
  expect(next.material.color.getHexString()).toBe("ff2f73");
  expect(next.material.opacity).toBe(.96);
  expect(next.scale.x).toBe(.28);
  let materialDisposals=0,textureDisposals=0;
  mat.addEventListener("dispose",()=>materialDisposals++);
  texture.addEventListener("dispose",()=>textureDisposals++);
  hearts.clear();hearts.dispose();hearts.dispose();
  expect(group.children).toHaveLength(0);
  expect(materialDisposals).toBe(1);
  expect(textureDisposals).toBe(1);
});

test("busy crowd retains every active heart but dramatically reduces material churn; free pool bounded and clears cleanly",()=>{
  const group=new THREE.Group(),hearts=new NpcHeartParticles(group,{texture:new THREE.Texture(),random:()=>.4});
  const materials=new Map();let spawns=0,peak=0;
  for(let frame=0;frame<100;frame++){
    const now=frame*.34;
    for(let worker=0;worker<13;worker++){
      const sprite=hearts.spawn(worker,0,0,now),mat=sprite.material;
      if(!materials.has(mat)){
        materials.set(mat,0);mat.addEventListener("dispose",()=>materials.set(mat,materials.get(mat)+1));
      }
      spawns++;
    }
    hearts.update(now,.34);
    peak=Math.max(peak,group.children.length);
    expect(hearts.active.length).toBe(group.children.length);
    expect(hearts.free.length).toBeLessThanOrEqual(32);
  }
  expect(spawns).toBe(1300);
  expect(peak).toBe(52);
  expect(materials.size).toBeLessThan(80);
  hearts.clear();hearts.clear();
  expect(group.children).toHaveLength(0);
  for(const count of materials.values())expect(count).toBe(1);
  console.log({spawns,peak,allocatedMaterials:materials.size});

  const tiny=new NpcHeartParticles(new THREE.Group(),{texture:new THREE.Texture(),maxFree:2});
  for(let i=0;i<50;i++)tiny.spawn(i,0,0,0);
  expect(tiny.active).toHaveLength(50);
  tiny.update(2,0);
  expect(tiny.active).toHaveLength(0);expect(tiny.free).toHaveLength(2);
  tiny.dispose();
});

function rig(){
  const parent=new THREE.Group(),group=new THREE.Group(),bodyGroup=new THREE.Group(),wheel=new THREE.Group();
  parent.add(group);group.add(bodyGroup,wheel);wheel.add(new THREE.Object3D());
  const v={carId:"pierPressure",group,bodyGroup,heading:0,suspension:{pitch:.01,roll:-.03}};
  return {parent,group,bodyGroup,wheel,v};
}
test("seat point updates the complete dirty ancestor chain without touching unrelated vehicle descendants",()=>{
  const old=rig(),next=rig();
  const original=next.wheel.updateMatrixWorld.bind(next.wheel);
  let descendantWalks=0;
  next.wheel.updateMatrixWorld=(...args)=>{descendantWalks++;return original(...args);};
  for(let i=0;i<150;i++){
    for(const r of [old,next]){
      r.parent.position.set(i*.003,-.5,12);
      r.parent.rotation.y=i*.007;
      r.group.position.set(3,1,i*.016);
      r.group.rotation.set(.025,i*.009,-.08);
      r.group.scale.set(1.2,.95,1.1);
      r.bodyGroup.position.set(-.02,i*.001,.05);
      r.bodyGroup.rotation.set(i*.0001,.015,-.02);
      r.v.heading=i*.009;
    }
    const cfg=getSeatedVehicleConfig(old.v);
    old.group.updateMatrixWorld(true);
    const expected=old.bodyGroup.localToWorld(new THREE.Vector3(cfg.seatLocal.x,cfg.seatLocal.y,cfg.seatLocal.z));
    const actual=computeSeatedRiderWorldTransform(next.v);
    expect(actual.position.toArray()).toEqual(expected.toArray());
    expect(actual.heading).toBe(next.v.heading);
    expect(actual.pitch).toBe(-next.v.suspension.pitch);
    expect(actual.roll).toBe(-next.v.suspension.roll);
  }
  expect(descendantWalks).toBe(0);
});
