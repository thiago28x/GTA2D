// Real authored zoning meshes, draw-free CPU only. Compare the original
// per-subcell sampling loop and the extracted exact per-cell grid.
import fs from "node:fs";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {registerHooks} from "node:module";
registerHooks({resolve(specifier,ctx,next){
  if(specifier==="three")return {url:new URL("../game3d/vendor/three.module.min.js",import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const THREE=await import("three");
const {normalizeIslandMap}=await import("../shared/island-map-schema.js");
const {ZONE_BY_ID}=await import("../shared/island-zones.js");
const {hasTerrainGrade,landHeight}=await import("../shared/island-math.js");
const {rebuildZoneMeshes}=await import("../game3d/editor-zone-overlay.js");
function original(group,zones,terrain,heightAt){
  const cell=zones.cell||8,byZone=new Map(),map={terrain};
  for(const [key,id] of Object.entries({...zones.cells,...zones.protected})){
    if(!ZONE_BY_ID[id])continue;
    if(!byZone.has(id))byZone.set(id,[]);
    byZone.get(id).push(key);
  }
  for(const [id,keys] of byZone){
    const spec=ZONE_BY_ID[id],pos=[],indices=[];
    for(const key of keys){
      const [cx,cz]=key.split(",").map(Number);
      const margin=spec.mode==="reserved"?.22:.025;
      const x0=cx*cell+margin,z0=cz*cell+margin,x1=(cx+1)*cell-margin,z1=(cz+1)*cell-margin;
      const steps=hasTerrainGrade(terrain)?Math.ceil(cell/2.4):1;
      for(let l=0;l<steps;l++)for(let m=0;m<steps;m++){
        const x=x0+(x1-x0)*l/steps,X=x0+(x1-x0)*(l+1)/steps;
        const z=z0+(z1-z0)*m/steps,Z=z0+(z1-z0)*(m+1)/steps;
        const base=pos.length/3;
        for(const [a,b] of [[x,z],[x,Z],[X,z],[X,Z]])pos.push(a,heightAt(a,b,map)+.165,b);
        indices.push(base,base+1,base+2,base+2,base+1,base+3);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));geo.setIndex(indices);
    const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:spec.color,transparent:true,
      opacity:spec.mode==="reserved"?.27:.47,depthWrite:false}));
    mesh.renderOrder=900;group.add(mesh);
  }
}
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
function compare(a,b){
  assert.equal(a.children.length,b.children.length);
  for(let i=0;i<a.children.length;i++){
    const x=a.children[i],y=b.children[i];
    assert.equal(bytes(x.geometry.attributes.position).compare(bytes(y.geometry.attributes.position)),0);
    assert.equal(bytes(x.geometry.index).compare(bytes(y.geometry.index)),0);
    assert.equal(x.material.color.getHex(),y.material.color.getHex());
    assert.equal(x.material.opacity,y.material.opacity);assert.equal(x.material.depthWrite,y.material.depthWrite);
    assert.equal(x.renderOrder,y.renderOrder);assert.equal(x.material.transparent,y.material.transparent);
  }
}
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
  const old=[],fast=[],hidden=[];let oldSamples=0,fastSamples=0,triangles=0;
  for(let i=0;i<3;i++){
    const a=new THREE.Group(),b=new THREE.Group(),c=new THREE.Group();
    oldSamples=fastSamples=0;
    let start=performance.now();original(a,map.zones,map.terrain,(x,z,m)=>{oldSamples++;return landHeight(x,z,m);});old.push(performance.now()-start);
    start=performance.now();rebuildZoneMeshes(b,map.zones,map.terrain,{heightAt:(x,z,m)=>{fastSamples++;return landHeight(x,z,m);}});fast.push(performance.now()-start);
    compare(a,b);triangles=b.children.reduce((n,m)=>n+m.geometry.index.count/3,0);
    start=performance.now();rebuildZoneMeshes(c,map.zones,map.terrain,{visible:false,heightAt:()=>assert.fail("hidden overlay sampled terrain")});hidden.push(performance.now()-start);
    assert.equal(c.children.length,0);assert.equal(c.visible,false);
    for(const group of [a,b])rebuildZoneMeshes(group,map.zones,map.terrain,{visible:false});
  }
  console.log(JSON.stringify({name,triangles,oldSamples,fastSamples,oldMedianMs:+median(old).toFixed(2),fastMedianMs:+median(fast).toFixed(2),hiddenMedianMs:+median(hidden).toFixed(3),exactBytes:true}));
}
