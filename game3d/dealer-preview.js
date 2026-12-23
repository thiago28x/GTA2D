import * as THREE from "three";
import { buildStockShowCar } from "../cars3d/show-models/coachwork.js";
import { buildCar } from "../cars3d/builders.js";
import { hdCarsEnabled } from "./car-detail-setting.js";
import { createPreviewSurface, previewModelKey } from "./preview-surface.js";

export function dealerPreview(canvas){
  let renderer,surface,model=null,modelKey=null,angle=.93,disposed=false;
  function clear(){
    const previous=model;model=null;modelKey=null;
    previous?.group.removeFromParent();previous?.dispose?.();
  }
  function dispose(){
    if(disposed)return;
    disposed=true;surface?.dispose();
    try{clear();}finally{try{renderer?.dispose();}finally{renderer?.forceContextLoss();}}
  }
  try{
    renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(31,1,.1,60);
    scene.add(new THREE.HemisphereLight(0xfff4e3,0xa288c4,2.2));
    for(const [color,x,y,z] of [[0xffecd0,4,6,3],[0x80ffff,-3,3,-4],[0xff6295,-5,2,3]]){
      const light=new THREE.DirectionalLight(color,2.4);light.position.set(x,y,z);scene.add(light);
    }
    surface=createPreviewSurface(canvas,renderer,({width,height,resized})=>{
      if(!model)return;
      if(resized){camera.aspect=width/height;camera.updateProjectionMatrix();}
      const distance=4.9/Math.min(1,camera.aspect/1.7);
      camera.position.set(distance*Math.cos(angle),.6+distance*.32,distance*Math.sin(angle));
      camera.lookAt(0,.6,0);renderer.render(scene,camera);
    },{onDrag:dx=>{angle-=dx*.012;}});
    return {
      show(id,color){
        if(disposed)return;
        const detailed=hdCarsEnabled(),key=previewModelKey(id,color,detailed);
        // Choosing a different delivery garage can call show with the
        // identical vehicle/paint. Keep its owning geometry in that case.
        if(model&&key===modelKey)return;
        const next=(detailed&&buildStockShowCar(id,{color}))||buildCar(id,{color,forwardAxis:"x"});
        try{clear();}catch(error){next?.dispose?.();throw error;}model=next;modelKey=key;scene.add(model.group);surface.draw();
      },
      rotate(delta){if(!disposed&&Number.isFinite(delta)){angle+=delta;surface.draw();}},
      dispose,
    };
  }catch(error){dispose();throw error;}
}
