import * as THREE from "three";
import { buildHoliday2026Mesh } from "./holiday-2026-meshes.js";
import { createPreviewSurface } from "./preview-surface.js";

// Public modal and offline thumbnail renderer: render only on demand.
export async function createHolidayPreview(canvas,asset,{artwork=false,wearer=null}={}){
  const model=wearer && asset.kind==="dress"
    ? asset.id ? (await import("../npcs3d/holiday-dresses.js")).buildHolidayDress(asset.id,{wearer})
      : (await import("../npcs3d/builders.js")).buildNpc(wearer,{articulated:true})
    : await buildHoliday2026Mesh(asset.id);
  let renderer,surface,disposed=false;
  function dispose(){
    if(disposed)return;
    disposed=true;surface?.dispose();model.group.removeFromParent();
    try{model.dispose();}finally{try{renderer?.dispose();}finally{renderer?.forceContextLoss();}}
  }
  try{
    // The async mesh import may finish after its preview modal was closed.
    // Avoid allocating a new GPU context for a detached interactive canvas.
    if(!artwork&&canvas.isConnected===false)throw Error("Preview was closed");
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:artwork});
    const scene=new THREE.Scene();
    scene.add(model.group,new THREE.HemisphereLight("#ffefd9","#9bb3a9",2.1));
    for(const [color,x,y,z,power] of [["#fff3d6",4,6,5,3.1],["#d2efff",-3,4,-5,1.6],["#ffb3a5",-4,2,4,.9]]){
      const light=new THREE.DirectionalLight(color,power);light.position.set(x,y,z);scene.add(light);
    }
    const camera=new THREE.OrthographicCamera(-1,1,1,-1,.02,1000);
    model.group.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(model.group,true);
    const center=bounds.getCenter(new THREE.Vector3()),radius=Math.max(.001,bounds.getSize(new THREE.Vector3()).length()/2);
    // Fixed model bounds; rotate the same eight corners without allocating
    // nine vectors and multiple arrays per pointer sample.
    const corners=[];
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])corners.push(new THREE.Vector3(x,y,z));
    const direction=new THREE.Vector3(),scratch=new THREE.Vector3();
    let az=asset.kind==="car"?.98:.19;
    const elev=asset.kind==="car"?.30:.07;
    surface=createPreviewSurface(canvas,renderer,({width,height})=>{
      direction.set(Math.sin(az)*Math.cos(elev),Math.sin(elev),Math.cos(az)*Math.cos(elev));
      camera.position.copy(center).addScaledVector(direction,radius*2+10);
      camera.lookAt(center);camera.updateMatrixWorld(true);
      let wx=0,hy=0;
      for(const corner of corners){
        scratch.copy(corner).applyMatrix4(camera.matrixWorldInverse);
        wx=Math.max(wx,Math.abs(scratch.x));hy=Math.max(hy,Math.abs(scratch.y));
      }
      const a=width/height,half=Math.max(.01,Math.max(wx/a,hy)*1.09);
      Object.assign(camera,{left:-half*a,right:half*a,top:half,bottom:-half});camera.updateProjectionMatrix();renderer.render(scene,camera);
    },{pixelRatio:()=>artwork?1:Math.min(globalThis.devicePixelRatio||1,2),onDrag:dx=>{az-=dx*.012;}});
    // Keep synchronous initial/explicit render for the artwork script, which
    // reads canvas pixels immediately after the promise resolves.
    surface.draw();
    return {rotate(delta){if(!disposed&&Number.isFinite(delta)){az+=delta;surface.draw();}},draw:()=>surface.draw(),dispose};
  }catch(error){dispose();throw error;}
}
