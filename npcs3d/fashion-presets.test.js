import assert from "node:assert/strict";
import fs from "node:fs";
import { mock, test } from "bun:test";
import * as THREE from "../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { installNpcPixelCanvas } = await import("../scripts/test-fixtures/npc-pixel-canvas.mjs");
const { buildNpc } = await import("./builders.js");
const { NPC_PRESETS, NPC_STUDIO_PRESETS, generateRandomNpcConfig } = await import("./presets.js");
const { fashionFabricColor } = await import("./fashion-patterns.js");
const ids = ["goth_baddie","y2k_party","miami_glam","rave_girl","biker_babe","pool_party_diva",
  "mango_cabana", "lagoon_sprinter", "orchid_tide", "cherry_surf", "midnight_marina"];

test("new fashion looks have distinctive rig accessories and stay out of the general roster", () => {
  const fixture = installNpcPixelCanvas(THREE);
  try {
    const labels = JSON.parse(fs.readFileSync(new URL("./preset-names.pt-BR.json",import.meta.url),"utf8")).names;
    for (const id of ids) {
      assert.ok(!NPC_PRESETS.some(p=>p.id===id));
      assert.ok(NPC_STUDIO_PRESETS.some(p=>p.id===id));
      assert.ok(labels[id]);
      const npc = buildNpc(id,{articulated:true});
      assert.equal(npc.meta.id,id);
      for (const [pose,t] of [["idle",.1],["walk",.7],["run",1.4],["sitting",2.1]]) {
        npc.setPose(pose,t);
        const bounds=new THREE.Box3().setFromObject(npc.group);
        assert.ok([...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite));
      }
      const find = name => npc.group.getObjectByName(name);
      if (id==="goth_baddie") { assert.ok(find("Choker")); assert.ok(find("ThighBoot")); }
      if (id==="y2k_party") { assert.ok(find("FlaredDenim")); assert.ok(find("SandalsSole")); }
      if (id==="miami_glam") assert.ok(find("Hair_longWavy").scale.x > 1);
      if (id==="rave_girl") assert.equal(npc.parts.leftKnee.children.filter(o=>o.name==="LegWarmer").length,3);
      if (id==="biker_babe") assert.ok(find("GlamExtras").children.length>=3);
      if (id==="pool_party_diva") { assert.ok(find("SandalsSole")); assert.equal(find("Glasses_sunglasses").children.length,5); }
      npc.dispose();
    }
    for(let n=1;n<=200;n++) {
      const random = generateRandomNpcConfig(n*2654435761);
      assert.ok(!["laceDress","halter","leopardDress","raveSuit","leatherVest"].includes(random.topStyle));
      assert.ok(!["flareJeans","sarong"].includes(random.bottomStyle));
    }
    for(const style of ["laceDress","leopardDress","sarong"]){
      const colors = new Set();
      for(let y=0;y<12;y++)for(let x=0;x<12;x++)colors.add(fashionFabricColor(style,x,y,"base","accent",()=> "shade"));
      assert.ok(colors.has("base")&&colors.has("accent"));
    }
  } finally { fixture.restore(); }
});

test("contoured bikini bodice is opt-in and shaped only beneath the painted cups", () => {
  const fixture=installNpcPixelCanvas(THREE);
  try {
    const diva=buildNpc("pool_party_diva",{articulated:true});
    const shaped=diva.group.getObjectByName("ContouredBodice");
    assert.ok(shaped);
    const {width,height,depth}=shaped.geometry.parameters;
    const pos=shaped.geometry.attributes.position;
    let peak=0, peakRow=0;
    for(let i=0;i<pos.count;i++){
      const excess=pos.getZ(i)-depth*.5;
      if(excess<=1e-5)continue;
      const row=(.5-pos.getY(i)/height)*12;
      assert.ok(row>1&&row<11);
      assert.ok(Math.abs(pos.getX(i))<width*.5);
      if(excess>peak){peak=excess;peakRow=row;}
    }
    assert.ok(peak>depth*.54&&peak<depth*.58);
    assert.ok(Math.abs(peakRow-6.5)<1e-4);
    // Check the real front mesh's side silhouette follows the half-ellipse.
    for (const row of [1.5,2.5,4.5,6.5,8.5,10.5]) {
      const t=(row-6.5)/(row<6.5?5.5:4.5);
      let observed=0;
      for(let i=0;i<pos.count;i++)if(Math.abs((.5-pos.getY(i)/height)*12-row)<1e-5)observed=Math.max(observed,pos.getZ(i)-depth*.5);
      assert.ok(Math.abs(observed-depth*.56*Math.sqrt(1-t*t))<1e-5);
    }
    const pixels=shaped.material[4].map.image.pixels;
    const color=new THREE.Color(NPC_STUDIO_PRESETS.find(p=>p.id==="pool_party_diva").topColor).getHex();
    const rgb=[color>>16&255,color>>8&255,color&255];
    for(const y of [1,2,3,4,5,6,7,8,9]){
      assert.deepEqual(Array.from(pixels.slice((y*12+5)*4,(y*12+5)*4+3)),rgb);
    }
    for(const id of ["grandma_hat","beach_aunt","jason_coastal","firefighter"]) {
      const npc=buildNpc(id,{articulated:true});
      assert.ok(!npc.group.getObjectByName("ContouredBodice")); npc.dispose();
    }
    const preset=NPC_STUDIO_PRESETS.find(p=>p.id==="pool_party_diva");
    const changed=buildNpc({...preset,topStyle:"shirtless"},{articulated:true});
    assert.ok(!changed.group.getObjectByName("ContouredBodice")); changed.dispose();
    diva.dispose();
  } finally { fixture.restore(); }
});

test("every opted-in adult female preset shares the covered round shape and original outfit", () => {
  const fixture=installNpcPixelCanvas(THREE);
  try {
    const eligible=NPC_STUDIO_PRESETS.filter(p=>p.bustShape==="contoured");
    for (const id of ids) assert.ok(eligible.some(p => p.id === id), id);
    for(const preset of eligible){
      const npc=buildNpc(preset.id,{articulated:true});
      const mesh=npc.group.getObjectByName("ContouredBodice");
      assert.ok(mesh,preset.id);
      const {width,height,depth}=mesh.geometry.parameters;
      const fraction=preset.body==="woman"?.6:1;
      const pos=mesh.geometry.attributes.position;
      let peak=0, peakRow=0;
      for(let i=0;i<pos.count;i++){
        const excess=pos.getZ(i)-depth*.5;
        if(excess<=1e-5)continue;
        const row=(.5-pos.getY(i)/height)*12/fraction;
        assert.ok(row>1&&row<11,preset.id);
        assert.ok(Math.abs(pos.getX(i))<width*.5,preset.id);
        if(excess>peak){peak=excess;peakRow=row;}
      }
      assert.ok(Math.abs(peak-depth*.56)<1e-5,preset.id);
      assert.ok(Math.abs(peakRow-6.5)<1e-4,preset.id);
      assert.deepEqual(mesh.geometry.groups.filter(g=>g.materialIndex!==4).map(g=>g.count),[6,6,6,6,6]);
      const image=mesh.material[4].map.image;
      const skin=new THREE.Color(preset.skin).getHex();
      const rgb=[skin>>16&255,skin>>8&255,skin&255];
      for(let y=Math.floor(fraction);y<Math.ceil(fraction*11);y++)for(let x=0;x<image.width;x++){
        const pixel=Array.from(image.pixels.slice((y*image.width+x)*4,(y*image.width+x)*4+3));
        assert.notDeepEqual(pixel,rgb,preset.id+" skin inside the fitted garment");
      }
      for(const [pose,t] of [["idle",.1],["walk",.7],["run",1.4],["sitting",2.1]]){
        npc.setPose(pose,t); const bounds=new THREE.Box3().setFromObject(npc.group);
        assert.ok([...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite));
      }
      npc.dispose();
    }
    const custom=buildNpc({body:"woman",topStyle:"tshirt"},{articulated:true});
    assert.ok(!custom.group.getObjectByName("ContouredBodice")); custom.dispose();
    const masculine=buildNpc({body:"regular",bustShape:"contoured",topStyle:"tshirt"});
    assert.ok(!masculine.group.getObjectByName("ContouredBodice")); masculine.dispose();
  } finally { fixture.restore(); }
});
