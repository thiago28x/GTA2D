// CPU-only exact repeated seat-point transform comparison with the actual
// vehicle mesh builders. No GPU or browser.
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {performance} from "node:perf_hooks";
registerHooks({resolve(specifier,ctx,next){
  if(specifier==="three")return {url:new URL("../game3d/vendor/three.module.min.js",import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const noop=()=>{};
const ctx=new Proxy({createRadialGradient:()=>({addColorStop:noop}),createLinearGradient:()=>({addColorStop:noop}),
  getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
  measureText:s=>({width:String(s).length*8})},{get:(o,k)=>o[k]??noop});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
globalThis.Image=class{set src(_v){}};
const THREE=await import("three");
const {buildCar}=await import("../cars3d/builders.js");
const {computeSeatedRiderWorldTransform}=await import("../game3d/seated-rider.js");
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(3);
for(const carId of ["sportBike","speedboat","pierPressure"]){
  const built=buildCar(carId,{forwardAxis:"z"}),scene=new THREE.Scene();
  scene.add(built.group);
  const v={carId,group:built.group,bodyGroup:built.bodyGroup,heading:0,suspension:{pitch:0,roll:0}};
  let nodes=0;v.group.traverse(()=>nodes++);
  const out=new THREE.Vector3();
  function run(legacy){
    const start=performance.now();let sum=0;
    for(let i=0;i<20000;i++){
      v.group.position.set(i*.0001,1,0);
      v.group.rotation.y=v.heading=i*.00002;
      v.bodyGroup.rotation.x=i*.000001;
      // This is the exact old redundant step, then the unchanged seat query.
      if(legacy)v.group.updateMatrixWorld(true);
      sum+=computeSeatedRiderWorldTransform(v,out).position.x;
    }
    return [performance.now()-start,sum];
  }
  run(true);run(false);
  const a=[],b=[];
  for(let i=0;i<5;i++){
    const[slow,ls]=run(true),[fast,fs]=run(false);
    assert.equal(ls,fs);a.push(slow);b.push(fast);
  }
  console.log(JSON.stringify({carId,nodes,queries:20000,legacyMs:median(a),ancestorOnlyMs:median(b)}));
  built.dispose();
}
