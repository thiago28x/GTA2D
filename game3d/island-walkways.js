import * as THREE from "three";
import { addConcretePromenade } from "./beach-promenade.js";
import { sampleWalkway, mergeWidePromenadeWalks, WALK_COLORS } from "../shared/island-walks.js";
import { landHeight, onCustomLand } from "../shared/island-math.js";
import { harborFinish } from "../buildings3d/harbor-finishes.js";
import { createWoodPlankTexture } from "../buildings3d/textures.js";

const paints={
  brick:["#a48569","#766b54","brick"],
  gravel:["#817760","#635e4c","gravel"],
  concrete:["#9c9587","#796e5d","concrete"],
  boardwalk:["#95866a","#6f6658","wood"],
};
let planks;
export function buildIslandWalkways(map) {
  const group=new THREE.Group();
  group.name="Pedestrian routes";
  if(!map.terrain?.walkways?.length)return group;
  const mats=new Map();
  for(const walk of mergeWidePromenadeWalks(map.terrain.walkways)) {
    const samples=sampleWalkway(walk.points);
    if (walk.surface === "promenade") {
      addConcretePromenade(group, map, walk, samples, mats);
      continue;
    }
    const [paint,edge,finish]=paints[walk.surface];
    const key = walk.surface + "/" + (walk.color || "");
    if(!mats.has(key)){
      const tint = WALK_COLORS[walk.color];
      const texture=finish==="wood"?(planks??=createWoodPlankTexture("#e1d3bd",449)):harborFinish(finish);
      mats.set(key,[
        new THREE.MeshLambertMaterial({color:tint ? new THREE.Color(tint).multiplyScalar(.55) : edge,map:harborFinish("gravel"),vertexColors:true}),
        new THREE.MeshLambertMaterial({color:tint || paint,map:texture,vertexColors:true}),
      ]);
    }
    function layer(outset, lift, mat){
      const p=[],uv=[],colors=[],indices=[];
      let distance=0;
      for(let i=0;i<samples.length;i++){
        const [x,z]=samples[i], before=samples[Math.max(0,i-1)], after=samples[Math.min(samples.length-1,i+1)];
        const norm=Math.hypot(before[1]-after[1],after[0]-before[0])||1;
        const nx=(before[1]-after[1])/norm,nz=(after[0]-before[0])/norm;
        if(i)distance+=Math.hypot(x-before[0],z-before[1]);
        for(const side of [-1,0,1]){
          const roughness=walk.surface==="gravel"?.11:.034;
          const w=walk.width/2+outset+roughness*Math.sin(distance*2.5+side*2);
          const wx=x+nx*w*side,wz=z+nz*w*side;
          p.push(wx,landHeight(wx,wz,map)+lift,wz);
          uv.push(walk.surface==="boardwalk"?side*walk.width*.33:wx/3.9,walk.surface==="boardwalk"?distance/4.8:wz/3.9);
          const grime=.88+.08*Math.sin(x*.39+z*.17)+.045*Math.cos(distance*1.9+side*1.1);
          colors.push(grime,grime,grime);
        }
        if(i && onCustomLand(x,z,.04,map.terrain) && onCustomLand(before[0],before[1],.04,map.terrain)){
          const j=(i-1)*3;
          for(let side=0;side<2;side++)indices.push(j+side,j+side+1,j+side+3,j+side+1,j+side+4,j+side+3);
        }
      }
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
      geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
      geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh=new THREE.Mesh(geometry,mat);
      mesh.name=walk.name;
      mesh.receiveShadow=true;
      group.add(mesh);
    }
    const [skirt,surface]=mats.get(key);
    layer(.36,.019,skirt);
    layer(0,.041,surface);
  }
  return group;
}
