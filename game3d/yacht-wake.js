import * as THREE from "three";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";

// One mesh per active yacht; two broken foam arms plus a short prop wash.
export function createYachtWake(spec) {
  const positions=[], colors=[];
  const color=new THREE.Color("#d9f7e9");
  const add=([x,z,alpha])=>{positions.push(x,0,z);colors.push(color.r,color.g,color.b,alpha);};
  const strip=(side,x,z,width,length,spread,alpha)=>{
    const row=(t,w,opacity)=>[-1,0,1].map(k=>[
      side*(x+spread*t+k*width*w), z-length*t, k===0 ? opacity : 0,
    ]);
    const rows=[row(0,.43,0),row(.23,.77,alpha),row(.68,1,alpha*.78),row(1,.55,0)];
    for(let j=1;j<rows.length;j++) for(let k=0;k<2;k++) {
      const A=rows[j-1][k], B=rows[j-1][k+1], C=rows[j][k+1], D=rows[j][k];
      for(const p of [A,B,C,A,C,D])add(p);
    }
  };
  for(const side of [-1,1]){
    strip(side,.51,.03,.24,1.70,.48,.79);
    strip(side,1.08,-1.77,.23,1.59,.49,.63);
    strip(side,1.65,-3.37,.28,1.65,.64,.44);
    strip(side,2.27,-5.14,.30,1.47,.57,.27);
    strip(side,.81,-.41,.12,.89,.22,.47);
    strip(side,1.45,-2.36,.13,1.11,.36,.31);
    strip(side,.11,-.2,.17,1.65,.23,.56);
    strip(side,.34,-1.71,.22,1.62,.17,.38);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,4));
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,transparent:true,
    vertexColors:true,depthWrite:false,opacity:0});
  const mesh=new THREE.Mesh(geo,material);
  mesh.name="Yacht wake";
  mesh.visible=false;
  mesh.position.z=-spec.length*.49;
  return {
    mesh,
    update(vehicle) {
      const speed = Math.max(0,vehicle.speed);
      mesh.visible = speed > 1.5 && !vehicle.sinking && !vehicle.damage?.exploded;
      if(!mesh.visible)return;
      const strength=Math.min(1,(speed-1.5)/9);
      mesh.position.y=OCEAN_SURFACE_Y-vehicle.group.position.y+.052;
      mesh.scale.set(spec.width*.51*(.72+.28*strength),1,.37+.78*strength);
      material.opacity=.18+.61*strength;
    },
    dispose() {geo.dispose();material.dispose();},
  };
}
