import { mock, expect, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";
import { ambientTowelPlacement } from "../shared/ambient-towel.js";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";
import { AMBIENT_ACTIVITY_BY_POSE } from "../shared/ambient-life-activities.js";
import { NPC_BODY_TYPES } from "../npcs3d/archetypes.js";
mock.module("three",()=>THREE);
const { buildNpc } = await import("../npcs3d/builders.js");
const { installNpcPixelCanvas } = await import("../scripts/test-fixtures/npc-pixel-canvas.mjs");
const { applyAmbientLifePose, clearAmbientLifePose } = await import("./ambient-life-pose.js");
const { ambientColoredBoxes }=await import("./ambient-colored-boxes.js");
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

test("new island gestures contact real cheek or latch positions and disappear when the scene ends",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try{
    const rendered=new NpcRenderer(new THREE.Group(),null,{reuseNpcAtlases:false});
    for(const presetId of ["bikini_coral","swimmer_max","biker_heavy","diva_noite"]){
      const actor={id:presetId,presetId,x:1,z:0,heading:1.34,floorY:0,pose:"life:sunblock",animPhase:4.23};
      rendered.sync([actor]);
      const skin=rendered.entries.get(actor.id);
      expect(skin.articulated).toBe(true);
      const {built}=skin, parts=built.parts, arch=NPC_BODY_TYPES[built.config.body];
      const cheek=parts.headPivot.localToWorld(new THREE.Vector3(-arch.head.w*.28,-arch.head.h*.19,arch.head.d*.5+.047));
      expect(parts.rightHandMount.getWorldPosition(new THREE.Vector3()).distanceTo(cheek)).toBeLessThan(.10);
      expect(skin.ambient.prop.parent).toBe(parts.leftHandMount);
      const tube=skin.ambient.prop;
      rendered.sync([{...actor,pose:"life:lunchbox",animPhase:1.28}]);
      const lunch=rendered.entries.get(actor.id), tray=lunch.ambient.prop;
      expect(tube.parent).toBeNull();
      expect(tray.userData.lid.rotation.x).toBeLessThan(-.65);
      const trayUp=new THREE.Vector3(0,1,0).applyQuaternion(tray.getWorldQuaternion(new THREE.Quaternion()));
      expect(trayUp.y).toBeGreaterThan(.98);
      const latch=tray.userData.grip.getWorldPosition(new THREE.Vector3());
      expect(lunch.built.parts.rightHandMount.getWorldPosition(new THREE.Vector3()).distanceTo(latch)).toBeLessThan(.11);
      rendered.sync([{...actor,pose:"life:swat",animPhase:1.51}]);
      expect(tray.parent).toBeNull();
      const swat=rendered.entries.get(actor.id);
      expect(swat.articulated).toBe(false);
      expect(swat.ambient.prop.visible).toBe(true);
      rendered.sync([{...actor,pose:"life:swat",animPhase:2.26}]);
      expect(swat.ambient.prop.visible).toBe(false);
      rendered.sync([{...actor,pose:"walk",animPhase:0}]);
      expect(swat.ambient).toBeNull();
    }
    rendered.sync([]);
  }finally{fixture.restore();}
});

test("rigid paint batching preserves cube positions, normals and color without extra draw groups",()=>{
  const source=[
    [.047,.183,.043,.153,.225,.016,"#efc97d"],
    [-.102,-.009,.269,.072,.039,.028,"#deab66"],
  ];
  const batch=ambientColoredBoxes(source);
  const {position,normal,color}=batch.geometry.attributes;
  expect(batch.geometry.groups).toHaveLength(0);
  expect(batch.geometry.index.count).toBe(72);
  expect(batch.material.vertexColors).toBe(true);
  expect(batch.material.color.getHex()).toBe(0xffffff);
  for(const [part,[x,y,z,w,h,d,paint]] of source.entries()){
    const original=new THREE.BoxGeometry(w,h,d), sample=original.attributes.position;
    const tint=new THREE.Color(paint);
    for(let i=0;i<sample.count;i++){
      const id=part*sample.count+i;
      expect(position.getX(id)).toBeCloseTo(sample.getX(i)+x,6);
      expect(position.getY(id)).toBeCloseTo(sample.getY(i)+y,6);
      expect(position.getZ(id)).toBeCloseTo(sample.getZ(i)+z,6);
      expect(normal.getX(id)).toBe(original.attributes.normal.getX(i));
      expect(normal.getY(id)).toBe(original.attributes.normal.getY(i));
      expect(normal.getZ(id)).toBe(original.attributes.normal.getZ(i));
      expect(color.getX(id)).toBeCloseTo(tint.r,6);
      expect(color.getY(id)).toBeCloseTo(tint.g,6);
      expect(color.getZ(id)).toBeCloseTo(tint.b,6);
    }
    original.dispose();
  }
  batch.geometry.dispose();
  batch.material.dispose();
});

test("six visual routines use seven owned prop meshes in total and retain all original triangles",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try{
    const built=buildNpc("bikini_coral",{articulated:true}),entry={built};
    const counts=[
      ["sunbathe",5,1],["pricecheck",6,1],["clipboard",6,1],
      ["sunblock",4,1],["lunchbox",10,2],["swat",3,1],
    ];
    for(const [id,boxes,draws] of counts){
      applyAmbientLifePose(entry,{pose:"life:"+id,animPhase:2.14});
      let meshes=0,triangles=0,geometriesDisposed=0,materialsDisposed=0;
      entry.ambient.prop.traverse(part=>{
        if(!part.isMesh)return;
        meshes++;triangles+=part.geometry.index.count/3;
        part.geometry.addEventListener("dispose",()=>geometriesDisposed++);
        part.material.addEventListener("dispose",()=>materialsDisposed++);
      });
      expect(meshes).toBe(draws);
      expect(triangles).toBe(boxes*12);
      clearAmbientLifePose(entry);
      expect(geometriesDisposed).toBe(draws);
      expect(materialsDisposed).toBe(draws);
    }
    built.dispose();
  }finally{fixture.restore();}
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

test("a real umbrella towel supports the same rig without adding a second towel",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try {
    for(const scale of [.80,1.008,1.087]){
      const object={id:"oneUmbrella",assetType:"beach:beachUmbrellaSet",pos:[2,0,3],scale,rotY:.22};
      const map={regionId:"vice-key-1",objects:[object],terrain:{}};
      const slot=ambientTowelPlacement(object,map);
      const renderer=new NpcRenderer(new THREE.Group(),map,{reuseNpcAtlases:false});
      const n={id:"lounger",presetId:"bikini_lilas",pose:"life:sunbathe.towel",animPhase:3.2,heading:slot.heading,
        x:slot.seat.x,z:slot.seat.z,floorY:0};
      renderer.sync([n]);
      const e=renderer.entries.get(n.id), b=e.built;
      b.group.updateMatrixWorld(true);
      const body=new THREE.Box3().setFromObject(b.parts.bodyPivot);
      expect(e.ambient.prop).toBeNull();
      expect(e.ambientTowel.height).toBeCloseTo(slot.height,5);
      expect(body.min.y).toBeGreaterThan(slot.height-.016);
      expect(body.min.y).toBeLessThan(slot.height+.06);
      renderer.sync([{...n,pose:"walk"}]);
      expect(e.ambient).toBeNull();
      expect(e.ambientTowel).toBeNull();
      renderer.sync([]);
    }
  } finally {fixture.restore();}
});

test("switching the world renderer off clears an existing pose and does not build outdoor props while inside",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try {
    const renderer=new NpcRenderer(new THREE.Group(),null,{reuseNpcAtlases:false});
    const npc={id:"outside-the-house",presetId:"dock_worker",x:0,z:0,heading:0,floorY:0,pose:"life:lantern",animPhase:2.5};
    renderer.sync([npc]);
    const entry=renderer.entries.get(npc.id), prop=entry.ambient.prop;
    expect(prop.parent).toBeTruthy();
    renderer.group.visible=false;
    renderer.sync([npc]);
    expect(entry.ambient).toBeNull();
    expect(prop.parent).toBeNull();
    renderer.sync([{...npc,pose:"life:coinflip"}]);
    expect(entry.ambient).toBeNull();
    renderer.group.visible=true;
    renderer.sync([npc]);
    expect(entry.ambient.id).toBe("lantern");
    renderer.sync([]);
  } finally {fixture.restore();}
});

test("roomy bench pairs leave clearance between broad bodies and held props throughout both gestures",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try {
    const scale=.8, left={built:buildNpc("biker_heavy",{articulated:true})},
      right={built:buildNpc("swimmer_max",{articulated:true})};
    left.built.group.position.set(-.64*scale,.04,.03*scale);
    right.built.group.position.set(.58*scale,.04,.03*scale);
    for(let i=0;i<=44;i++){
      const t=i*.2;
      applyAmbientLifePose(left,{pose:"life:benchchat.left",animPhase:t},undefined,.531*scale);
      applyAmbientLifePose(right,{pose:"life:benchchat.right",animPhase:t},undefined,.531*scale);
      const a=new THREE.Box3().setFromObject(left.built.group);
      const b=new THREE.Box3().setFromObject(right.built.group);
      expect(b.min.x-a.max.x).toBeGreaterThan(.018);
      if(i===10){
        expect(left.built.parts.headPivot.rotation.y).toBeGreaterThan(.5);
        expect(right.built.parts.headPivot.rotation.y).toBeLessThan(-.2);
      }
    }
    for(const e of [left,right]){clearAmbientLifePose(e);e.built.dispose();}
  } finally {fixture.restore();}
});
