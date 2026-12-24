import {expect,test,mock} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import {COLLECTION_FISH} from "../../shared/collection-wildlife-catalog.js";
mock.module("three",()=>THREE);
const {buildNpc,generateRandomNpcConfig}=await import("../../npcs3d/index.js");
const {installNpcPixelCanvas}=await import("../../scripts/test-fixtures/npc-pixel-canvas.mjs");
const {buildCatchFish,createFishingPresentation,FISH_LAND_MS}=await import("../../game3d/fishing-presentation.js");

test("every catch species produces a bounded finite trophy mesh",()=>{
  for(const [id,def] of Object.entries(COLLECTION_FISH)){
    const fish=buildCatchFish(id,def),bounds=new THREE.Box3().setFromObject(fish.group);
    expect(bounds.isEmpty(),id).toBe(false);
    expect([...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite),id).toBe(true);
    expect(bounds.max.x-bounds.min.x,id).toBeGreaterThan(.75);
    expect(fish.group.children.length,id).toBeGreaterThan(4);
    fish.dispose();
  }
});

test("casting holds rod at the actual right hand and trophy lifts to both hands on each avatar body; stopping releases props",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try { for(const body of ["regular","woman","glam","heavy"]){
    const scene=new THREE.Scene(),avatar=buildNpc({...generateRandomNpcConfig(23),body},{articulated:true}),group=new THREE.Group();
    group.add(avatar.group);scene.add(group);
    const p={x:0,z:0,heading:0,group,npc:avatar,activityWeaponHidden:false,setActivityWeaponHidden(x){this.activityWeaponHidden=x;},syncTransform(){group.rotation.y=0;}};
    const fs=createFishingPresentation(scene),spot={x:0,z:0,heading:0,waterX:0,waterZ:3};
    fs.casting(p,{started:0,ready:3700,spot},1800,false);
    const rod=scene.getObjectByName("Fishing rod held in right hand"),right=avatar.parts.rightHandMount.getWorldPosition(new THREE.Vector3());
    expect(rod.visible).toBe(true);expect(rod.position.distanceTo(right)).toBeLessThan(.01);expect(p.activityWeaponHidden).toBe(true);
    const id="mangrove-snapper",def=COLLECTION_FISH[id];fs.celebrate(p,{id,def,spot,start:0},FISH_LAND_MS+400,{position:{x:0,z:-4}});
    const trophy=scene.getObjectByName(`Caught ${def.name}`),left=avatar.parts.leftHandMount.getWorldPosition(new THREE.Vector3()),r=avatar.parts.rightHandMount.getWorldPosition(new THREE.Vector3());
    const center=left.clone().add(r).multiplyScalar(.5),head=avatar.parts.headPivot.getWorldPosition(new THREE.Vector3());
    expect(trophy.visible).toBe(true);expect(trophy.position.distanceTo(center)).toBeLessThan(.23);expect(trophy.position.y).toBeGreaterThan(head.y);expect(rod.visible).toBe(false);
    fs.stop();expect(scene.getObjectByName(`Caught ${def.name}`)).toBeUndefined();expect(p.activityWeaponHidden).toBe(false);expect(group.rotation.y).toBe(0);fs.dispose();avatar.dispose();
  }} finally {fixture.restore();}
});
