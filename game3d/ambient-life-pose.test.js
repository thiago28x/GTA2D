import { mock, expect, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";
import { AMBIENT_ACTIVITY_BY_POSE } from "../shared/ambient-life-activities.js";
mock.module("three",()=>THREE);
const { buildNpc } = await import("../npcs3d/builders.js");
const { installNpcPixelCanvas } = await import("../scripts/test-fixtures/npc-pixel-canvas.mjs");
const { applyAmbientLifePose, clearAmbientLifePose } = await import("./ambient-life-pose.js");
const { NpcRenderer } = await import("./npc-renderer.js");

test("outdoor activities use current NPC rigs, finite silhouettes and disposable cosmetic props",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  function rod(built){
    const g=new THREE.Group();built.parts.rightHandMount.add(g);return g;
  }
  try {
    for(const preset of ["bikini_coral","jogger_woman","dock_worker","grandma_hat"]){
      const built=buildNpc(preset);
      const entry={built};
      for(const pose of Object.keys(AMBIENT_ACTIVITY_BY_POSE)){
        for(const phase of [0,.38,1.05,3.72,6.38,-.38]){
          expect(applyAmbientLifePose(entry,{pose,animPhase:phase},rod)).toBe(true);
          const b=new THREE.Box3().setFromObject(built.group);
          expect([...b.min.toArray(),...b.max.toArray()].every(Number.isFinite)).toBe(true);
          expect(b.min.y).toBeGreaterThan(-.45);
          expect(b.max.y).toBeLessThan(3);
        }
        const storedProp=entry.ambient.prop;
        expect(applyAmbientLifePose(entry,{pose:"walk",animPhase:0},rod)).toBe(false);
        if(storedProp)expect(storedProp.parent).toBeNull();
        expect(entry.ambient).toBeNull();
      }
      clearAmbientLifePose(entry);built.dispose();
    }
  } finally {fixture.restore();}
});

test("fishing float stays on the actual water plane through tugs and different arm rigs",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try {
    for(const preset of ["marina_fisher","sailor_girl","dock_worker","bikini_lilas"]){
      const entry={built:buildNpc(preset)};
      const g=entry.built.group;
      g.position.set(100,.18,70);g.rotation.y=Math.PI*.64;
      for(const phase of [.48,1.65,3.3,6.1,8.7]){
        applyAmbientLifePose(entry,{pose:"life:fish",animPhase:phase});
        const {float,linePositions}=entry.ambient.prop.userData;
        const p=float.getWorldPosition(new THREE.Vector3());
        expect(p.y).toBeGreaterThan(OCEAN_SURFACE_Y+.02);
        expect(p.y).toBeLessThan(OCEAN_SURFACE_Y+.14);
        expect(Math.hypot(g.position.x-p.x,g.position.z-p.z)).toBeLessThan(2.55);
        expect(Math.abs(linePositions.getY(1)-float.position.y)).toBeLessThan(.001);
      }
      clearAmbientLifePose(entry);entry.built.dispose();
    }
  } finally {fixture.restore();}
});

test("eligible sunbathers settle above, not through, their towels",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try {
    for(const preset of ["bikini_lilas","bikini_coral","swimmer_max","beach_surfer","lifeguard_ray"]){
      const built=buildNpc(preset),entry={built};
      built.group.position.y=.04;
      for(const t of [1.2,2.8,6.1]){
        applyAmbientLifePose(entry,{pose:"life:sunbathe",animPhase:t});
        built.group.updateMatrixWorld(true);
        const body=new THREE.Box3().setFromObject(built.parts.bodyPivot);
        const towel=new THREE.Box3().setFromObject(entry.ambient.prop);
        expect(body.min.y).toBeGreaterThan(towel.max.y-.01);
        expect(body.min.y).toBeLessThan(towel.max.y+.07);
      }
      clearAmbientLifePose(entry);built.dispose();
    }
  } finally {fixture.restore();}
});

test("occupied real bench resolves the right fixture and keeps articulated shoes by the pavement",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try {
    for(const scale of [.70,.76,.84]){
      const map={regionId:"rust-harbor-3",terrain:{},objects:[
        {id:"missing",assetType:"house:rh-bench",pos:[0,0,0],scale:.88,deleted:true},
        {id:"authored",assetType:"house:rh-bench",pos:[0,0,0],scale,rotY:0}
      ]};
      const r=new NpcRenderer(new THREE.Group(),map,{reuseNpcAtlases:false});
      for(const presetId of ["dock_worker","biker_heavy","jogger_woman","neon_club"]){
        const at={id:presetId,presetId,pose:"life:doze.seated",animPhase:3.5,heading:0,x:-.41*scale,z:.032*scale,floorY:0};
        r.sync([at]);
        const e=r.entries.get(presetId), p=e.built.parts;
        e.built.group.updateMatrixWorld(true);
        expect(e.articulated).toBe(true);
        expect(e.ambientBench.height).toBeCloseTo(.531*scale,4);
        expect(p.bodyPivot.getWorldPosition(new THREE.Vector3()).y).toBeGreaterThan(e.ambientBench.height);
        expect(p.bodyPivot.getWorldPosition(new THREE.Vector3()).y).toBeLessThan(e.ambientBench.height+.025);
        const shoe=new THREE.Box3().setFromObject(p.leftLegPivot);
        expect(shoe.min.y).toBeGreaterThan(-.05);
        expect(shoe.min.y).toBeLessThan(.09);
        expect(p.leftKnee.rotation.x).toBeGreaterThan(.7);
        r.sync([{...at,pose:"walk",animPhase:1}]);
        expect(r.entries.get(presetId).articulated).toBe(false);
        expect(r.entries.get(presetId).ambient?.id).toBeUndefined();
      }
      r.sync([]);
    }
  } finally {fixture.restore();}
});

test("bait stays upright and opens; the net's taut strand meets the real pulling hand",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try {
    const built=buildNpc("dock_worker");
    built.group.rotation.y=1.23;
    const entry={built};
    applyAmbientLifePose(entry,{pose:"life:baitcheck",animPhase:2.7});
    const tin=entry.ambient.prop, upright=new THREE.Vector3(0,1,0).applyQuaternion(tin.getWorldQuaternion(new THREE.Quaternion()));
    expect(tin.userData.hinge.rotation.x).toBeLessThan(-.65);
    expect(upright.y).toBeGreaterThan(.98);
    applyAmbientLifePose(entry,{pose:"life:baitcheck",animPhase:4.18});
    expect(built.parts.headPivot.rotation.x).toBeLessThan(-.12);
    applyAmbientLifePose(entry,{pose:"life:netmend",animPhase:2.5});
    const net=entry.ambient.prop, strand=net.userData.pull;
    expect(tin.parent).toBeNull();
    expect(strand.visible).toBe(true);
    const target=net.localToWorld(new THREE.Vector3().fromBufferAttribute(strand.geometry.attributes.position,1));
    expect(target.distanceTo(built.parts.rightHandMount.localToWorld(new THREE.Vector3(0,-.013,.06)))).toBeLessThan(.002);
    clearAmbientLifePose(entry);built.dispose();
  } finally {fixture.restore();}
});
