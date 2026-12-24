import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {DISGUST_EMOJI_DEFS,NpcHeartParticles}=await import("../../game3d/npc-heart-particles.js");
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

test("custom blue hearts and random disgusted face emojis share material pool and dispose cleanly",()=>{
  expect(DISGUST_EMOJI_DEFS.length).toBeGreaterThanOrEqual(4);
  for(const def of DISGUST_EMOJI_DEFS){
    expect(def.rows).toHaveLength(16);
    for(const row of def.rows){
      expect(row).toHaveLength(16);
      for(const ch of row) if(ch!==".") expect(def.palette[ch],`${def.id}:${ch}`).toBeTruthy();
    }
  }
  const group=new THREE.Group();
  const heartTex=new THREE.Texture();
  const disgustTex=[new THREE.Texture(),new THREE.Texture(),new THREE.Texture()];
  let seq=0;
  const rndValues=[0.0,0.5,0.5,0.5,0.5,0.5, 0.7,0.5,0.5,0.5,0.5,0.5, 0.0,0.5,0.5,0.5,0.5,0.5];
  const particles=new NpcHeartParticles(group,{
    texture:heartTex,
    disgustTextures:disgustTex,
    random:()=>rndValues[seq++%rndValues.length],
    maxFree:2,
  });

  // Blue heart for budget cars
  const blue=particles.spawn(0,0,0,0,{colors:["#4da6ff"]});
  expect(blue.material.color.getHexString()).toBe("4da6ff");
  expect(blue.material.map).toBe(heartTex);
  particles.update(2,0);
  expect(particles.free).toHaveLength(1);

  // Reuses pooled material for a random disgusted face emoji with white tint (full-color pixel art)
  const mat=blue.material;
  const ew=particles.spawnDisgust(0,0,0,3);
  expect(ew.material).toBe(mat);
  expect(ew.material.map).toBe(disgustTex[2]);
  expect(ew.material.color.getHexString()).toBe("ffffff");
  expect(ew.scale.x).toBeGreaterThan(0.28);

  // Switching back to a heart restores the heart map on the pooled material
  particles.update(5,0);
  const backToHeart=particles.spawn(0,0,0,6,{colors:["#ff4f8b"]});
  expect(backToHeart.material).toBe(mat);
  expect(backToHeart.material.map).toBe(heartTex);
  expect(backToHeart.material.color.getHexString()).toBe("ff4f8b");

  let disgustDisposals=0;
  for(const t of disgustTex) t.addEventListener("dispose",()=>disgustDisposals++);
  particles.dispose();
  expect(disgustDisposals).toBe(disgustTex.length);
  expect(group.children).toHaveLength(0);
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
