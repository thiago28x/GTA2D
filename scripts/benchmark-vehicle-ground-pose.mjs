// CPU-only actual map visual syncTransform loops; not gameplay FPS.
import fs from "node:fs";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {performance} from "node:perf_hooks";
registerHooks({resolve(specifier,ctx,next){
  if(specifier==="three")return {url:new URL("../game3d/vendor/three.module.min.js",import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const THREE=await import("three");
const {DrivableVehicle}=await import("../game3d/car.js");
const {normalizeIslandMap}=await import("../shared/island-map-schema.js");
const {registerStaticCoastline}=await import("../shared/coastline-index.js");
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(3);
function built(){
  const group=new THREE.Group(),bodyGroup=new THREE.Group();group.add(bodyGroup);
  return {group,bodyGroup,wheels:[],rotors:[],doors:[],meta:{name:"fixture",width:1.6,length:3.5},dispose(){}};
}
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
  registerStaticCoastline(map.terrain);
  const legacy=new DrivableVehicle({map,built:built(),carId:"redHatchback"}),
    candidate=new DrivableVehicle({map,built:built(),carId:"redHatchback",staticGround:true});
  function run(v,mode){
    let sum=0,start=performance.now();
    for(let i=0;i<5000;i++){
      const n=mode==="idle"?0:mode==="duplicates"?Math.floor(i/4):i;
      v.x=(name==="rust-harbor-3"?-181:172)+n*.001;
      v.z=65-n*.001;v.heading=.4+n*.0002;
      v.bounceY=(i%5)*.02;v.fallAngle=(i%7)*.01;
      v.syncTransform();
      sum+=v.group.position.y+v.group.rotation.x+v.group.rotation.z;
    }
    return [performance.now()-start,sum];
  }
  const result={name};
  for(const mode of ["idle","duplicates","moving"]){
    run(legacy,mode);run(candidate,mode);
    const a=[],b=[];
    for(let i=0;i<5;i++){
      const[l,lc]=run(legacy,mode),[h,hc]=run(candidate,mode);
      assert.equal(lc,hc);a.push(l);b.push(h);
    }
    result[mode]={unmemoizedMedianMs:median(a),memoizedMedianMs:median(b)};
  }
  console.log(JSON.stringify(result));legacy.dispose();candidate.dispose();
}
