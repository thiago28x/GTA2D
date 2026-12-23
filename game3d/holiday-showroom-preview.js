import * as THREE from "three";
import { buildHoliday2026Mesh } from "./holiday-2026-meshes.js";

// Used by the public modal and the offline thumbnail renderer. No world tick,
// animations, gameplay state or economy dependencies; render on demand only.
export async function createHolidayPreview(canvas,asset,{artwork=false}={}){
  const model=await buildHoliday2026Mesh(asset.id);
  let renderer,resize,disposed=false;
  try{
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:artwork});
    renderer.setPixelRatio(artwork?1:Math.min(devicePixelRatio,2));
    const scene=new THREE.Scene();
    scene.add(model.group,new THREE.HemisphereLight("#ffefd9","#9bb3a9",2.1));
    for(const [color,x,y,z,power] of [["#fff3d6",4,6,5,3.1],["#d2efff",-3,4,-5,1.6],["#ffb3a5",-4,2,4,.9]]){
      const light=new THREE.DirectionalLight(color,power);light.position.set(x,y,z);scene.add(light);
    }
    const camera=new THREE.OrthographicCamera(-1,1,1,-1,.02,1000);
    model.group.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(model.group,true);
    const center=bounds.getCenter(new THREE.Vector3()),radius=bounds.getSize(new THREE.Vector3()).length()/2;
    let az=asset.kind==="car"?.98:.19, elev=asset.kind==="car"?.30:.07, last;
    function draw(){
      const w=canvas.clientWidth,h=canvas.clientHeight;if(disposed||!w||!h)return;
      renderer.setSize(w,h,false);
      camera.position.copy(center).addScaledVector(new THREE.Vector3(Math.sin(az)*Math.cos(elev),Math.sin(elev),Math.cos(az)*Math.cos(elev)),radius*2+10);
      camera.lookAt(center);camera.updateMatrixWorld(true);
      let wx=0,hy=0;for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
        const p=new THREE.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse);wx=Math.max(wx,Math.abs(p.x));hy=Math.max(hy,Math.abs(p.y));
      }
      const a=w/h,half=Math.max(wx/a,hy)*1.09;
      Object.assign(camera,{left:-half*a,right:half*a,top:half,bottom:-half});camera.updateProjectionMatrix();renderer.render(scene,camera);
    }
    function rotate(delta){az+=delta;draw()}
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);last=e.clientX};
    canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){rotate(-(e.clientX-last)*.012);last=e.clientX}};
    resize=new ResizeObserver(draw);resize.observe(canvas);draw();
    return {rotate,draw,dispose(){if(disposed)return;disposed=true;resize.disconnect();canvas.onpointerdown=canvas.onpointermove=null;model.group.removeFromParent();model.dispose();renderer.dispose();renderer.forceContextLoss()}};
  }catch(error){resize?.disconnect();model.dispose();renderer?.dispose();renderer?.forceContextLoss();throw error}
}
