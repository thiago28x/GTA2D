import * as THREE from "three";
import { buildStockShowCar } from "../cars3d/show-models/coachwork.js";
import { buildCar } from "../cars3d/builders.js";
import { hdCarsEnabled } from "./car-detail-setting.js";

export function dealerPreview(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 1, .1, 60);
  scene.add(new THREE.HemisphereLight(0xfff4e3,0xa288c4,2.2));
  for (const [color, x, y, z] of [[0xffecd0,4,6,3],[0x80ffff,-3,3,-4],[0xff6295,-5,2,3]]) {
    const light=new THREE.DirectionalLight(color,2.4);
    light.position.set(x,y,z);
    scene.add(light);
  }
  let model, angle=.93, last;
  function draw() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!w || !h || !model) return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    const distance=4.9/Math.min(1,camera.aspect/1.7);
    camera.position.set(distance*Math.cos(angle), .6+distance*.32, distance*Math.sin(angle));
    camera.lookAt(0,.6,0);
    renderer.render(scene,camera);
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);last=e.clientX;};
  canvas.onpointermove=e=>{
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    angle-=(e.clientX-last)*.012;
    last=e.clientX;
    draw();
  };
  const resize=new ResizeObserver(draw);
  resize.observe(canvas);
  function clear(){
    model?.group.removeFromParent();
    model?.dispose?.();
  }
  return {
    show(id,color){
      clear();
      model=(hdCarsEnabled() && buildStockShowCar(id,{color})) || buildCar(id,{color,forwardAxis:"x"});
      scene.add(model.group);
      draw();
    },
    rotate(delta){ angle+=delta; draw(); },
    dispose(){
      resize.disconnect();
      clear();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
