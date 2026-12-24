import fs from "node:fs";
import {registerHooks} from "node:module";
import {performance} from "node:perf_hooks";
registerHooks({resolve(specifier,ctx,next){
  if(specifier==="three")return {url:new URL("../game3d/vendor/three.module.min.js",import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const THREE=await import("three");
const {normalizeIslandMap}=await import("../shared/island-map-schema.js");
const {registerStaticCoastline}=await import("../shared/coastline-index.js");
const {landHeight}=await import("../shared/island-math.js");
const {buildGradedCap,cutGrassGeometry}=await import("../game3d/terrain-grade.js");
const {buildGameplayTerrainChunks}=await import("../game3d/terrain-render-chunks.js");
const cellMeters=Number(process.env.TERRAIN_CHUNK_CELL??96);
const ids=process.argv.slice(2).length?process.argv.slice(2):["vice-key-1","rust-harbor-3"];
const makeFrustum=camera=>{
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
};
for(const name of ids){
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
  registerStaticCoastline(map.terrain);
  const vectors=ring=>ring.map(([x,z])=>new THREE.Vector2(x,z));
  const shape=new THREE.Shape(vectors(map.terrain.polygon));
  for(const hole of map.terrain.holes??[])shape.holes.push(new THREE.Path(vectors(hole)));
  const beforeBuild=performance.now();
  const cap=buildGradedCap([shape],map,new THREE.MeshLambertMaterial({vertexColors:name==="rust-harbor-3"}));
  if(map.terrain.grassCuts){
    const original=cap.geometry;
    cap.geometry=cutGrassGeometry(original,map.terrain.grassCuts);
    original.dispose();
  }
  const buildMs=performance.now()-beforeBuild;
  const root=new THREE.Group();root.add(cap);root.updateMatrixWorld(true);
  const source=cap.geometry,index=source.index.array,attrs=source.attributes;
  const beforeBytes=index.byteLength+Object.values(attrs).reduce((n,a)=>n+a.array.byteLength,0);
  source.computeBoundingBox();source.computeBoundingSphere();
  const t=performance.now();
  const group=buildGameplayTerrainChunks(cap,{cellMeters});
  const chunkMs=performance.now()-t;
  const meta={name,cellMeters,triangles:index.length/3,buildMs:+buildMs.toFixed(2),chunkMs:+chunkMs.toFixed(2),beforeMiB:+(beforeBytes/1048576).toFixed(2)};
  if(!group){console.log(JSON.stringify({...meta,partition:false}));continue;}
  root.add(group);root.updateMatrixWorld(true);
  const order=new Map(group.children.map(c=>[c.name.slice("Terrain cell ".length),{start:c.geometry.drawRange.start,end:c.geometry.drawRange.start+c.geometry.drawRange.count,geo:c.geometry}]));
  // Exact per-bucket original-order tuple comparison, not a hash/checksum.
  const p=attrs.position;
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    const key=Math.floor((p.getX(a)+p.getX(b)+p.getX(c))/(3*cellMeters))+","+Math.floor((p.getZ(a)+p.getZ(b)+p.getZ(c))/(3*cellMeters));
    const row=order.get(key);
    for(const j of [a,b,c]){
      if(source.index.getX(row.start++)!==j)throw Error("Triangle tuple changed");
      const v=new THREE.Vector3().fromBufferAttribute(p,j);
      if(!row.geo.boundingSphere.containsPoint(v))throw Error("Sphere missed vertex");
    }
  }
  for(const [key,row] of order)if(row.start!==row.end)throw Error("Draw range mismatch "+key);
  const shared=new Set([source.index,...Object.values(attrs)]);
  for(const c of group.children){shared.add(c.geometry.index);for(const a of Object.values(c.geometry.attributes))shared.add(a);}
  const afterBytes=[...shared].reduce((n,a)=>n+a.array.byteLength,0);
  if(beforeBytes!==afterBytes)throw Error("Shared buffer bytes changed");
  const poses=name==="vice-key-1"?[[172.6,65.94],[72,55],[0,0],[-179,8]]:[[0,0],[-181,32],[115,-40],[210,60]];
  const cases=[];
  function census(camera,label){
    const f=makeFrustum(camera);
    const full=f.intersectsObject(cap)?index.length/3:0;
    const visible=group.children.filter(c=>f.intersectsObject(c));
    const drawn=visible.reduce((sum,c)=>sum+c.geometry.drawRange.count/3,0);
    cases.push({label,baselineTriangles:full,chunkTriangles:drawn,baselineDraws:Number(full>0),chunkDraws:visible.length});
  }
  for(const [x,z] of poses)for(const azimuth of [Math.PI/4,Math.PI,Math.PI*1.5]){
    const h=landHeight(x,z,map), elevation=18*Math.PI/180, dist=10.5;
    for(const far of [500,84]){
      const camera=new THREE.PerspectiveCamera(54,2181/766,.5,far);
      camera.position.set(x+dist*Math.cos(elevation)*Math.sin(azimuth),h+dist*Math.sin(elevation),z+dist*Math.cos(elevation)*Math.cos(azimuth));
      camera.lookAt(x-Math.sin(azimuth)*5,h+1.05,z-Math.cos(azimuth)*5);
      census(camera,far===500?"drive/color":"drive/normal");
    }
  }
  const bounds=source.boundingBox,center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  const over=new THREE.OrthographicCamera(-size.x/2-20,size.x/2+20,size.z/2+20,-size.z/2-20,.1,2000);
  over.position.set(center.x,500,center.z);over.up.set(0,0,-1);over.lookAt(center);
  census(over,"overview/all cells");
  for(const label of ["drive/color","drive/normal"]){
    const rows=cases.filter(c=>c.label===label),counts=rows.map(c=>c.chunkTriangles);
    const draws=rows.map(c=>c.chunkDraws);
    meta[label]={minTriangles:Math.min(...counts),maxTriangles:Math.max(...counts),
      meanTriangles:Math.round(counts.reduce((a,b)=>a+b,0)/counts.length),
      minDraws:Math.min(...draws),maxDraws:Math.max(...draws),
      meanDraws:+(draws.reduce((a,b)=>a+b,0)/draws.length).toFixed(1)};
  }
  console.log(JSON.stringify({...meta,partition:true,cells:group.children.length,afterMiB:+(afterBytes/1048576).toFixed(2),overview:cases.at(-1)}));
}
