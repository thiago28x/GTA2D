import {expect,mock,test} from "bun:test";
import fs from "node:fs";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import {saturatedShoreBounds,outsideSaturatedShoreBounds,SATURATED_SHORE_DISTANCE} from "../../game3d/water-shore-bounds.js";
mock.module("three",()=>THREE);
const {WaterSystem}=await import("../../game3d/water.js");
const dir=new URL("../../data/island-maps/",import.meta.url);

// CPU reference to the exact existing fragment loop, using the uploaded
// Float32 edge pairs, the same all-ring parity and segment projection.
function distance(data,count,x,z){
  let min=1e9,inside=false;
  for(let i=0;i<count*4;i+=4){
    const ax=data[i],az=data[i+1],bx=data[i+2],bz=data[i+3];
    const dx=bx-ax,dz=bz-az,sq=dx*dx+dz*dz;
    const t=sq>1e-8?Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/sq)):0;
    min=Math.min(min,(x-ax-t*dx)**2+(z-az-t*dz)**2);
    if((az>z)!==(bz>z)&&x<ax+(z-az)*(bx-ax)/(bz-az))inside=!inside;
  }
  return inside?0:Math.sqrt(min);
}
test("all sampled skipped shore loops are fully saturated, all near-shore samples still use exact scan",()=>{
  const results=[];
  let total=0,skippedTotal=0;
  for(const f of fs.readdirSync(dir).filter(f=>f.endsWith(".json")&&f!=="regions-status.json")){
    const raw=JSON.parse(fs.readFileSync(new URL(f,dir),"utf8"));
    const water=new WaterSystem(raw);
    const u=water.sharedUniforms;
    const count=u.uPolyCount.value,data=u.uEdges.value.image.data;
    if(count<3)continue;
    const bounds=u.uCoastSaturatedBounds.value.toArray();
    expect(u.uCoastBoundsValid.value).toBe(true);
    let skipped=0,sampled=0;
    const points=[];
    // Synthetic 2400m square ocean plane sample (NOT projected pixels).
    for(let x=-1200;x<=1200;x+=24)for(let z=-1200;z<=1200;z+=24)points.push([x,z]);
    // Also explicitly sample near all coastline edges and the exact
    // padded-boundary threshold on both sides along every axis.
    for(let i=0;i<count*4;i+=4)for(const delta of [-1,0,1,95.9,96.11]){
      points.push([data[i]+delta,data[i+1]],[data[i],data[i+1]-delta]);
    }
    for(const [x,z] of points){
      const full=distance(data,count,x,z);
      const fast=outsideSaturatedShoreBounds(bounds,x,z);
      if(fast){expect(full).toBeGreaterThan(SATURATED_SHORE_DISTANCE);skipped++;}
      expect(Math.min(full,SATURATED_SHORE_DISTANCE)).toBe(fast?SATURATED_SHORE_DISTANCE:Math.min(full,SATURATED_SHORE_DISTANCE));
      sampled++;
    }
    results.push({map:f,count,sampled,skipped});
    total+=sampled; skippedTotal+=skipped;
  }
  expect(total).toBeGreaterThan(100000);
  expect(skippedTotal).toBeGreaterThan(90000);
  console.log(results);
});

test("water bounds track new islets, holes and live terrain edits; invalid or empty coast does not enable guard",()=>{
  const triangle=[[-20,-20],[20,-20],[0,20]];
  const water=new WaterSystem({terrain:{polygon:triangle,holes:[[[0,0],[2,0],[1,1]]],islets:[[[[120,80],[130,80],[125,90]]]]}});
  const u=water.sharedUniforms;
  expect(u.uPolyCount.value).toBe(9);
  const bounds=u.uCoastSaturatedBounds.value.toArray();
  expect(bounds[0]).toBeLessThan(-116);
  expect(bounds[2]).toBeGreaterThan(226);
  expect(bounds[3]).toBeGreaterThan(186);
  water.updateTerrain({terrain:{polygon:triangle}});
  expect(u.uCoastSaturatedBounds.value.z).toBeLessThan(117);
  water.updateTerrain({terrain:{polygon:[]}});
  expect(u.uCoastBoundsValid.value).toBe(false);
  expect(u.uPolyCount.value).toBe(-1);
  water.updateTerrain(null);
  expect(u.uCoastBoundsValid.value).toBe(false);
  expect(saturatedShoreBounds(Float32Array.from([NaN,0,1,2,2,3,4,5,6,7,8,9]),3)).toBeNull();
  expect(saturatedShoreBounds(new Float32Array(4),3)).toBeNull();
  expect(water.oceanMaterial.fragmentShader).toContain("return 96.0;");
});
