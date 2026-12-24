import { expect, test, mock } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {createBeachCollectiblesView}=await import("../../game3d/beach-collectibles-view.js");

test("detection rank creates a lazy hint only in its extra radius, never increases physical pickup reach",()=>{
  const scene=new THREE.Scene(),view=createBeachCollectiblesView(scene,()=>0);
  const item={id:"find-test",itemId:"seaGlass",x:14,z:0,path:[{x:14,z:0,d:0}],heading:0,phase:0,speed:0,idle:1};
  view.sync([item],0);
  const group=scene.getObjectByName("Small world collectibles");
  const player={x:0,z:0};
  view.update(player,true,{detection:0});
  expect(group.children).toHaveLength(1); // no baseline geometry or draw
  expect(group.children[0].visible).toBe(false);
  view.update(player,true,{detection:2});
  const glint=group.children.find(o=>o.geometry?.type==="OctahedronGeometry");
  expect(glint?.visible).toBe(true);
  expect(view.nearestPickup(player)).toBeNull();
  view.update(player,true,{detection:2});
  expect(group.children).toHaveLength(2); // reuse
  view.update(player,true,{detection:0});
  expect(glint.visible).toBe(false);
  view.update({x:13,z:0},true,{detection:2});
  expect(glint.visible).toBe(false);
  expect(view.nearestPickup({x:13,z:0})?.id).toBe(item.id);
  view.remove(item.id);expect(group.children).toHaveLength(0);
  view.dispose();expect(group.parent).toBeNull();
});
