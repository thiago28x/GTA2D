import * as THREE from "three";

// Ceramic star-and-corner motifs are baked into the home's one floor texture.
export function azulejoInk(x,z) {
  const cell=.48;
  const u=Math.abs(x/cell-Math.floor(x/cell)-.5);
  const v=Math.abs(z/cell-Math.floor(z/cell)-.5);
  const rose=Math.min(Math.max(u,v)*1.30+Math.min(u,v)*.68,(u+v)*1.23);
  if (rose<.088) return 3;              // ochre center
  if (rose<.235) return 1;              // cobalt four-point flower
  if (u+v>.79 && Math.abs(u-v)<.107) return 2; // corner petals join neighboring tiles
  return 0;
}

export function buildAzulejoDado(b,length,inward,face,trim) {
  if(length<.45)return;
  b.box(length,.215,.019,0,.244,face,"#254570");
  b.box(length,.025,.028,0,.366,face+inward*.007,trim);
  b.box(length,.019,.025,0,.119,face,trim);
  const count=Math.max(1,Math.floor(length/.285)), pitch=length/count;
  for(let i=0;i<count;i++){
    const x=((i+.5)/count-.5)*length;
    b.box(Math.min(pitch*.59,.135),.116,.009,x,.244,face+inward*.013,
      i%2?"#b9c6ba":"#e3d3a9",{rotZ:Math.PI/4});
    b.box(Math.min(pitch*.24,.048),.041,.009,x,.244,face+inward*.020,"#4b77a0",{rotZ:Math.PI/4});
  }
}

// One faceted voussoir: actual extrusion around the opening, not a solid
// decal with a painted arch. All pieces bake into existing house batches.
function archStone(innerX,innerY,outerX,outerY,spring,a0,a1,depth) {
  const curve=(rx,ry,a,z)=>[Math.cos(a)*rx,spring+Math.sin(a)*ry,z];
  const ring=z=>[
    curve(innerX,innerY,a0,z),curve(outerX,outerY,a0,z),
    curve(outerX,outerY,a1,z),curve(innerX,innerY,a1,z),
  ];
  const front=ring(depth/2),back=ring(-depth/2);
  const pos=[],face=(a,b,c,d)=>pos.push(...a,...b,...c,...a,...c,...d);
  face(...front); face(...back.toReversed());
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    face(front[i],back[i],back[j],front[j]);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildAzulejoArch(b,{width,spring,rise,color,accent,door,front}) {
  const inner=width/2, band=door?.159:.135, depth=front?.204:.158;
  for(const sign of [-1,1]){
    const x=(inner+band/2)*sign;
    b.box(band,spring,depth,x,spring/2,0,color);
    b.box(band+.09,.223,depth+.073,x,.116,0,accent);
    b.box(band+.072,.086,depth+.062,x,spring-.019,0,color);
    if(door){
      // Two inward-open, recessed walnut door leaves clear of the passage.
      const clear=.055+.10, doorSide=sign*(inner+clear);
      b.box(.079,1.66,.48,doorSide,.843,-.25,"#624738",{rotY:sign*.24});
      b.box(.086,1.43,.35,doorSide,.843,-.26,"#8a6047",{rotY:sign*.24});
      b.box(.083,.066,.035,doorSide,1.02,-.45,"#c49b63",{rotY:sign*.24});
    }
  }
  for(let i=0;i<11;i++){
    const a0=i*Math.PI/11+.004,a1=(i+1)*Math.PI/11-.004;
    const geometry=archStone(inner,rise,inner+band,rise+band,spring,a0,a1,depth);
    b.meshShape(geometry,i===5?accent:i%2?"#e1ceb0":color);
    geometry.dispose();
  }
}
