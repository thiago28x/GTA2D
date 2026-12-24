import assert from "node:assert/strict";
import fs from "node:fs";
import { mock, test } from "bun:test";
import * as THREE from "../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {installNpcPixelCanvas}=await import("../scripts/test-fixtures/npc-pixel-canvas.mjs");
const {buildNpc}=await import("../npcs3d/builders.js");
const {NPC_PRESETS,NPC_STUDIO_PRESETS,generateRandomNpcConfig,serializeNpcOneLine}=await import("../npcs3d/presets.js");
const {PLAYER_MESH_IDS}=await import("../data/player-meshes.js");
const {POPULATION_PRESETS}=await import("../shared/population-authoring.js");
test("firefighter is a studio-only rig with helmet, reflective bands and gloves", () => {
  const fixture=installNpcPixelCanvas(THREE);
  try {
    const preset=NPC_STUDIO_PRESETS.find(p=>p.id==="firefighter");
    assert.ok(preset);
    assert.ok(!NPC_PRESETS.includes(preset) && !POPULATION_PRESETS.includes(preset) && !PLAYER_MESH_IDS.includes(preset.id));
    assert.equal(JSON.parse(fs.readFileSync(new URL("./preset-names.pt-BR.json", import.meta.url), "utf8")).names.firefighter,"Bombeiro");
    for(let n=0;n<256;n++){
      const c=generateRandomNpcConfig(n*2654435761);
      assert.notEqual(c.topStyle,"turnoutCoat");
      assert.notEqual(c.bottomStyle,"turnoutPants");
      assert.notEqual(c.hat,"fireHelmet");
    }
    const npc=buildNpc(preset.id,{articulated:true});
    assert.equal(npc.meta.name,"Firefighter");
    const helmet=npc.parts.headPivot.getObjectByName("Hat_fireHelmet");
    assert.equal(helmet.children.length,7);
    const brim = helmet.children[3];
    assert.ok(brim.position.z < 0 && brim.geometry.parameters.depth > 0.6);
    const initial=new THREE.Box3().setFromObject(npc.group);
    assert.ok(initial.min.y>=-0.01 && initial.max.y>1.3);
    const rgb=(hex)=>String([(hex>>16)&255,(hex>>8)&255,hex&255]);
    const rowPixel=(mat, x, y)=>{
      const image=mat.map.image, i=(y*image.width+x)*4;
      return String(image.pixels.slice(i,i+3));
    };
    const coat=npc.parts.bodyPivot.children.find(p=>p.isMesh && p.userData.part==="top");
    const silver=rgb(new THREE.Color("#dce1d8").getHex());
    const lime=rgb(new THREE.Color(preset.patternColor).getHex());
    for (const face of [0,1,4,5]){
      assert.equal(rowPixel(coat.material[face],0,3),silver);
      assert.equal(rowPixel(coat.material[face],0,4),lime);
    }
    const gloveSolid=new THREE.Color("#363139").getHex();
    for(const joint of [npc.parts.leftElbow,npc.parts.rightElbow,npc.parts.leftKnee,npc.parts.rightKnee]){
      const limb=joint.children.find(o=>o.isMesh&&o.material.map);
      assert.equal(rowPixel(limb.material,0,6),silver);
      assert.equal(rowPixel(limb.material,0,7),lime);
    }
    assert.ok(npc.parts.leftElbow.children.some(n=>n.isMesh&&n.material.color.getHex()===gloveSolid));
    for(const [pose,t] of [["idle",.1],["walk",.7],["run",1.4],["sitting",2.1]]){
      npc.setPose(pose,t);
      const bounds=new THREE.Box3().setFromObject(npc.group);
      assert.ok(bounds.min.toArray().every(Number.isFinite) && bounds.max.toArray().every(Number.isFinite));
    }
    assert.deepEqual(JSON.parse(serializeNpcOneLine(preset)).pat,preset.patternColor);
    npc.dispose();
  } finally { fixture.restore(); }
});
