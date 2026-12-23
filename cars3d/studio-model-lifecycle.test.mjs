import assert from "node:assert/strict";
import { test } from "node:test";
import { releaseStudioCarModel } from "./studio-model-lifecycle.js";

test("recolor reclaims detached parts before disposing separately owned model, maps and low-poly clone",()=>{
  const order=[],scene={remove:group=>order.push("remove "+group)},registry=new Map([["bike",{}],["other",{}]]);
  const entry={carId:"bike",group:"base",deformation:{reset:()=>order.push("reattach damage")},
    detailed:{group:{removeFromParent:()=>order.push("detach detailed")},dispose:()=>order.push("dispose detailed maps")},
    lowPolyClone:{group:"clone",dispose:()=>order.push("dispose clone")},
    dispose:()=>order.push("dispose base"),nightLights:{},mountedLights:{}};
  releaseStudioCarModel(entry,scene,registry);
  assert.deepEqual(order,["reattach damage","detach detailed","dispose detailed maps","remove base","dispose base","remove clone","dispose clone"]);
  assert.equal(registry.size,1);assert(registry.has("other"));
  for(const key of ["deformation","detailed","lowPolyClone","nightLights","mountedLights"])assert.equal(entry[key],null);
});
test("base-only car release does not assume a damage rig, detail model, clone or light entry",()=>{
  const scene={removed:[],remove(group){this.removed.push(group);}},entry={carId:"car",group:{}};
  const registry=new Map();
  releaseStudioCarModel(entry,scene,registry);
  assert.deepEqual(scene.removed,[entry.group]);assert.equal(registry.size,0);
});
