import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {zoneLabelAnchors,rebuildZoneMeshes}=await import("../../game3d/editor-zone-overlay.js");
const {ZONE_TYPES,PROTECTED_ZONE_TYPES}=await import("../../shared/island-zones.js");
const A=ZONE_TYPES[0].id,B=ZONE_TYPES[1].id,P=PROTECTED_ZONE_TYPES[0].id;
const zones={cell:8,cells:{"0,0":A,"0,1":A,"1,1":A,"2,2":A,"3,3":B,"4,4":B},protected:{"0,1":P}};
test("zone anchors stay on cardinal-connected real cells with protected overrides and diagonal separation",()=>{
  const anchors=zoneLabelAnchors(zones);
  expect(anchors.length).toBe(6);
  expect(anchors.map(a=>[a.x,a.z,a.spec.id])).toEqual([[4,4,A],[4,12,P],[12,12,A],[20,20,A],[28,28,B],[36,36,B]]);
});
test("hidden zone meshes use no terrain samples, visible rebuild reuses exact grid and releases old resources",()=>{
  const group=new THREE.Group(),terrain={polygon:[[-60,-60],[60,-60],[60,60],[-60,60]],heightEdits:{"0,0":3}};
  let calls=0;
  const heightAt=(x,z,m)=>{calls++;expect(m.terrain).toBe(terrain);return x*.1+z*.01;};
  rebuildZoneMeshes(group,zones,terrain,{visible:false,heightAt});
  expect(calls).toBe(0);expect(group.visible).toBe(false);expect(group.children).toHaveLength(0);
  rebuildZoneMeshes(group,zones,terrain,{heightAt});
  expect(calls).toBe(6*25);expect(group.children).toHaveLength(3);expect(group.visible).toBe(true);
  let disposals=0;
  for(const mesh of group.children){mesh.geometry.addEventListener("dispose",()=>disposals++);mesh.material.addEventListener("dispose",()=>disposals++);}
  const original=group.children[0].geometry.attributes.position.array.slice();
  rebuildZoneMeshes(group,zones,terrain,{heightAt:(x,z,m)=>heightAt(x,z,m)+1});
  expect(disposals).toBe(6);
  const changed=group.children[0].geometry.attributes.position.array;
  for(let i=0;i<changed.length;i++)if(i%3===1)expect(changed[i]-original[i]).toBeCloseTo(1,5);else expect(changed[i]).toBe(original[i]);
  rebuildZoneMeshes(group,zones,terrain,{visible:false,heightAt:()=>{throw Error("hidden query");}});
  expect(group.children).toHaveLength(0);expect(group.visible).toBe(false);
});
