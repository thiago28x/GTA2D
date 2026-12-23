import { readFileSync } from "node:fs";
import { expect,test } from "bun:test";
import assert from "node:assert/strict";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { REGIONS } from "../../shared/regions.js";
import { landHeight } from "../../shared/island-math.js";
import { refineEditorGroundHit } from "../../game3d/editor-ground-pointer.js";

test("ground hover preserves the exact four-plane result over all authored terrain maps with fewer redundant reads",()=>{
  const plane = new THREE.Plane(new THREE.Vector3(0,1,0),0);
  const flat = plane.clone();
  let seed=347381, reads=0, count=0;
  const rng = () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const region of REGIONS){
    const map=JSON.parse(readFileSync(new URL(`../../data/island-maps/${region.id}.json`,import.meta.url)));
    for(let i=0;i<400;i++){
      const ray=new THREE.Ray(new THREE.Vector3(650*rng()-325,100,650*rng()-325),
        new THREE.Vector3(rng()-.5,-1,rng()-.5).normalize());
      const reference=ray.intersectPlane(flat,new THREE.Vector3());
      const candidate=reference.clone();
      for(let step=0;step<4;step++){
        plane.constant=-landHeight(reference.x,reference.z,map);
        assert.equal(ray.intersectPlane(plane,reference),reference);
      }
      assert.equal(refineEditorGroundHit(ray,plane,candidate,map,(x,z,s)=>{reads++;return landHeight(x,z,s);}),candidate);
      assert.deepEqual(candidate.toArray(),reference.toArray(),region.id);
      count++;
    }
  }
  expect(count).toBe(4000);
  expect(reads).toBeLessThan(4*count);
  console.log({ baselineSamples:4*count, exactSamples:reads });
});
