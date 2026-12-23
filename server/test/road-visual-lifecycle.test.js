import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { createRoadPath } from "../../shared/road-network.js";
mock.module("three", () => THREE);
const { buildRoadAndPoleGroups } = await import("../../game3d/island.js");

test("rebuild releases road, pole and lamp resources, preserves shared foliage and wires", () => {
  const path = createRoadPath({ id:"park", type:"parkway", median:"grass", points:[[-60,0],[60,0]], poles:true, lampSpacing:10, treeSpacing:10 });
  const map = {terrain:{halfLen:124}, roads:{paths:[path]}};
  const mat = new THREE.MeshLambertMaterial();
  const mats = {roadMat:mat, sidewalkMat:mat, grassMat:mat, shoulderMat:mat, whiteLineMat:mat, yellowLineMat:mat, poleMat:mat, armMat:mat, wireMat:mat};
  const scene = new THREE.Scene();
  const world = buildRoadAndPoleGroups(map,mats,[],[]);
  scene.add(world.roadGroup,world.poleGroup);
  const privateGeo = new Set(), sharedGeo = new Set(), lampMat = new Set();
  function visit(o, shared=false, lamp=false) {
    lamp ||= !!o.userData.ownsRoadLampMaterials;
    shared ||= o.name==="RoadMedianTree" || o.geometry?.parameters?.width===0.018;
    if (o.isMesh) {
      (shared?sharedGeo:privateGeo).add(o.geometry);
      if(lamp) lampMat.add(o.material);
    }
    for(const c of o.children) visit(c,shared,lamp);
  }
  visit(world.roadGroup);
  visit(world.poleGroup);
  expect(privateGeo.size).toBeGreaterThan(0);
  expect(sharedGeo.size).toBeGreaterThan(0);
  expect(lampMat.size).toBeGreaterThan(0);
  const count = new Map();
  for(const res of [...privateGeo,...sharedGeo,...lampMat,mat]) {
    count.set(res,0);
    res.addEventListener("dispose",()=>count.set(res,count.get(res)+1));
  }
  world.dispose();
  world.dispose();
  expect(scene.children).toHaveLength(0);
  expect(world.setPlanterDensity(path.id,1)).toBe(false);
  for(const res of [...privateGeo,...lampMat]) expect(count.get(res)).toBe(1);
  for(const res of [...sharedGeo,mat]) expect(count.get(res)).toBe(0);
  const next=buildRoadAndPoleGroups(map,mats,[],[]);
  next.dispose();
  for(const res of [...sharedGeo,mat]) expect(count.get(res)).toBe(0);
});
