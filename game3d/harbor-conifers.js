import * as THREE from "three";
import { canopyGrain, canopyUVs } from "./canopy-grain.js";

// Height, crown base, spread radius, tiers, wind lean, bark, shaded and sunlit needles.
const forms = {
  "rust-shore-pine": [5.2, 2.45, 1.86, 4, 1.08, "#77503b", "#384e39", "#84945d"],
  "rust-black-spruce": [8.4, 1.65, 1.18, 8, .12, "#55473e", "#203e39", "#51725e"],
  "rust-blue-spruce": [6.1, .68, 2.04, 6, 0, "#594b42", "#335354", "#86a7a1"],
  "rust-balsam-fir": [7.2, .96, 1.64, 7, .06, "#695040", "#20453b", "#65916a"],
  "rust-tamarack": [6.8, 1.88, 1.48, 6, .29, "#674935", "#805827", "#d9ab47"],
};
const geometries = new Map();
let material;

function buildGeometry(type) {
  const [height, base, radius, tiers, lean, bark, dark, light] = forms[type];
  const positions = [], colors = [];
  function face(a,b,c,color,shade) {
    positions.push(...a,...b,...c);
    for (let i=0;i<3;i++) colors.push(color.r*shade,color.g*shade,color.b*shade);
  }
  const wood = new THREE.Color(bark);
  const trunk = (i,y,r) => [lean*y/height+r*Math.cos(i*Math.PI/3),y,r*Math.sin(i*Math.PI/3)];
  for(let i=0;i<6;i++) {
    const a=trunk(i,-.1,.19), b=trunk(i+1,-.1,.19);
    const c=trunk(i,base+.6,.105), d=trunk(i+1,base+.6,.105);
    const shade=.78+.11*(i%3);
    face(a,c,b,wood,shade);
    face(b,c,d,wood,shade);
    face(c,[lean,height,0],d,wood,shade);
  }

  const firstNeedle = positions.length / 3;
  // Alternate drooping branch tips and recessed notches around each whorl.
  const step=(height-base)/(tiers+1);
  for(let j=0;j<tiers;j++) {
    const t=j/tiers, y=base+j*step, x=lean*y/height;
    const width=radius*(1-t*(lean>1 ? .68 : .88));
    const top=j===tiers-1 ? height : y+step*(type==="rust-tamarack" ? 1.48 : 2.28);
    const apex=[lean*top/height,top,0], underside=[x,y+.12,0];
    const needles=new THREE.Color(dark).lerp(new THREE.Color(light),.14+.86*t);
    const ring=[];
    for(let i=0;i<14;i++) {
      const angle=i*Math.PI/7+j*2.4;
      const r=width*(i%2 ? .58 : .94+.1*Math.sin(i*7+j));
      ring.push([x+r*Math.cos(angle),y+r*(i%2 ? .17 : -.12),r*Math.sin(angle)]);
    }
    ring.forEach((a,i)=>{
      const b=ring[(i+1)%ring.length];
      face(a,apex,b,needles,i%2 ? .78 : 1.08);
      face(a,b,underside,needles,.49);
    });
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return canopyUVs(geometry, firstNeedle);
}

export function createHarborConifer(type) {
  if(!geometries.has(type)) geometries.set(type,buildGeometry(type));
  material ??= new THREE.MeshLambertMaterial({vertexColors:true,map:canopyGrain()});
  const tree=new THREE.Mesh(geometries.get(type),material);
  // Hang the crop just below the outer branches of the lowest whorl.
  const [height, base, radius, , lean] = forms[type];
  tree.userData.fruitAnchor = { center:[lean*base/height, base-radius*.12, 0], radius:radius*.81 };
  tree.castShadow=tree.receiveShadow=true;
  return tree;
}
