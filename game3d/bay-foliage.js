import * as THREE from "three";
import { canopyGrain, canopyUVs } from "./canopy-grain.js";

const cache = new Map();
let material, canopy;
const radial = (a,r,y) => new THREE.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);

function buildPlant(type) {
  // Bake rigid parts once per species. Only the finished mesh survives.
  const positions=[], colors=[], fruitPoints=[];
  const woodyRanges=[];
  const up=new THREE.Vector3(0,1,0);
  const facets=new THREE.IcosahedronGeometry(1);
  const stem=new THREE.CylinderGeometry(.62,1,1,5,1,true);
  const transform=new THREE.Matrix4(), point=new THREE.Vector3();
  function part(shape,center,rotation,scale,tint) {
    transform.compose(center,rotation,scale);
    const color=new THREE.Color(tint), vertices=shape.attributes.position;
    for(let i=0;i<(shape.index?.count ?? vertices.count);i++) {
      point.fromBufferAttribute(vertices,shape.index ? shape.index.getX(i) : i).applyMatrix4(transform);
      positions.push(point.x,point.y,point.z);
      colors.push(color.r,color.g,color.b);
    }
  }
  function limb(a,b,r,color) {
    const axis=b.clone().sub(a);
    const size=new THREE.Vector3(r,axis.length(),r);
    woodyRanges.push(positions.length/3);
    part(stem,a.clone().lerp(b,.5),new THREE.Quaternion().setFromUnitVectors(up,axis.normalize()),size,color);
    woodyRanges.push(positions.length/3);
  }
  function tuft(p,w,h,d,color,angle=0,tilt=0) {
    const rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,-angle,tilt,"YXZ"));
    part(facets,p,rotation,new THREE.Vector3(w,h,d),color);
  }
  const foot=radial(0,0,-.06);
  if(type==="bay-cypress") {
    const bark=0x76604a;
    limb(foot,radial(0,0,1.2),.56,bark);
    limb(radial(0,0,.94),radial(0,0,7.45),.27,bark);
    for(let i=0;i<8;i++){
      const a=i*2.4;
      limb(radial(a,.79,-.08),radial(a,.14,1.5),.19,bark);
      limb(radial(a,1.22+i%3*.27,-.08),radial(a,1.22+i%3*.27,.24+i%4*.1),.105,bark);
    }
    for(let i=0;i<15;i++){
      const a=i*2.4, y=3.15+i*.29, w=1.5-i*.075;
      const tip=radial(a,w,y);
      limb(radial(0,0,y-.39),tip,.085,bark);
      tuft(tip,w*.48+.54,.52,.89,[0x66833c,0x829c4b,0x9aad57][i%3],a,.16);
    }
    tuft(radial(0,0,7.54),.84,.94,.8,0xa3b95d);
  } else if(type==="bay-palmetto") {
    for(let i=0;i<11;i++){
      const a=i*2.4, h=.54+i%4*.21, r=1.08-i%4*.19;
      const hub=radial(a,r,h);
      limb(foot,hub,.04,0x78823a);
      for(let j=-4;j<=4;j++){
        const end=hub.clone().add(radial(a+j*.25,.66,.36-.025*j*j));
        const fold=end.clone().add(radial(a+j*.25+Math.PI/2,.076,.04));
        const edge=end.clone().add(radial(a+j*.25-Math.PI/2,.076,0));
        for(const p of [hub,fold,edge,hub,edge,fold]){
          positions.push(p.x,p.y,p.z);
          colors.push(.12+i%3*.036,.29+(j%2)*.06,.065);
        }
      }
    }
  } else if(type==="bay-cattails") {
    for(let i=0;i<12;i++){
      const a=i*2.4, r=.13+.1*(i%5), h=1.05+.16*(i%4);
      const root=radial(a,r,-.04), tip=radial(a,r+.1,h);
      limb(root,tip,.024,0x949547);
      tuft(tip,.061,.23,.061,0x77432b);
      for(const side of [-1,1]){
        const angle=a+side*.7;
        const end=root.clone().add(radial(angle,.41,h*.76));
        tuft(root.clone().lerp(end,.5),.068,root.distanceTo(end)*.6,.034,
          side===1?0x607932:0x829443,angle,-Math.atan2(.41,h*.76));
      }
    }
  } else {
    const [height,spread,bark,shades]={
      "bay-black-mangrove":[4.8,1.65,0x51463a,[0x365b40,0x53764b,0x759457]],
      "bay-buttonwood":[3.6,1.38,0x81705a,[0x668477,0x8fa999,0xa8bda1]],
      "bay-sea-grape":[2.75,1.5,0x835840,[0x49723b,0x759339,0xa25832]],
      "bay-gumbo-limbo":[6.1,2.25,0xb65c38,[0x46752e,0x729936,0x92af47]],
      "bay-hibiscus":[1.48,.66,0x755234,[0x285f35,0x417f39,0x619f42]],
    }[type];
    const fork=radial(.5,height*.057,height*.35);
    limb(foot,fork,height*.052,bark);
    for(let i=0;i<9;i++){
      const a=i*2.4, r=spread*(1-i*.091), y=height*(.59+i*.045);
      const depth=type==="bay-gumbo-limbo" ? .7 : type==="bay-buttonwood" ? .74
        : type==="bay-sea-grape" ? .58 : height*.15;
      if(i<6 && type!=="bay-hibiscus") fruitPoints.push(radial(a,r,y-depth).toArray());
      const elbow=radial(a,r*.68,y*.73), end=radial(a,r,y);
      limb(i%3===0 ? foot : fork,elbow,height*.03,bark);
      limb(elbow,end,height*.019,bark);
      const w=spread*.75;
      if(type==="bay-sea-grape"){
        // Thick, rounded leaf clusters with copper new growth.
        tuft(end,w*.78,.61,w*.72,shades[i%2],a);
        for(let j=0;j<4;j++){
          const angle=a+j*Math.PI/2;
          const leaf=end.clone().add(radial(angle,w*.57,.31));
          tuft(leaf,.44,.21,.42,shades[j===0 && i%2 ? 2 : j%2],angle,.44);
        }
      } else if(type==="bay-gumbo-limbo"){
        const split=end.clone().add(radial(a+1.3,.85,.38));
        limb(elbow,split,.084,bark);
        tuft(end,w,.73,w*.75,shades[i%3],a,.11);
        tuft(split,1.22,.63,1.04,shades[(i+1)%3],a);
      } else if(type==="bay-buttonwood"){
        tuft(end,w*.78,.81,w*.66,shades[i%3],a,.58);
        tuft(end.clone().add(radial(a,.37,.37)),.61,.49,.57,shades[2],a);
      } else {
        tuft(end,w,height*.157,w*.88,shades[i%3],a,.19);
      }
      if(type==="bay-hibiscus"){
        const bloom=end.clone().add(radial(a,w*.9,.09));
        for(let j=0;j<5;j++){
          const t=j*Math.PI*.4;
          const petal=bloom.clone().add(radial(a+Math.PI/2,.062*Math.cos(t),.062*Math.sin(t)));
          tuft(petal,.055,.078,.074,0xf24937,a);
        }
        tuft(bloom.add(radial(a,.062,0)),.037,.04,.04,0xffbc34);
      }
      if(type==="bay-black-mangrove"){
        for(let j=0;j<3;j++){
          const angle=a+j*.15, distance=.5+((i+j)%5)*.23;
          limb(radial(angle,distance,-.04),radial(angle,distance,.18+j*.09),.041,bark);
        }
      }
    }
  }
  facets.dispose();
  stem.dispose();
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  if (fruitPoints.length || type==="bay-cypress") {
    canopyUVs(geometry);
    for (let i=0;i<woodyRanges.length;i+=2)
      geometry.attributes.uv.array.fill(0,2*woodyRanges[i],2*woodyRanges[i+1]);
  }
  return {geometry,fruitPoints};
}

export function createBayPlant(type) {
  if(!cache.has(type)) cache.set(type,buildPlant(type));
  material ??= new THREE.MeshLambertMaterial({vertexColors:true});
  const {geometry,fruitPoints}=cache.get(type);
  if (geometry.attributes.uv) canopy ??= new THREE.MeshLambertMaterial({vertexColors:true,map:canopyGrain()});
  const plant=new THREE.Mesh(geometry,geometry.attributes.uv ? canopy : material);
  if(type==="bay-cypress") plant.userData.treeTrunk=true;
  if(type==="bay-black-mangrove" || type==="bay-cypress") plant.userData.exposedRoots=true;
  if(fruitPoints.length) plant.userData.fruitPoints=fruitPoints;
  plant.castShadow=plant.receiveShadow=true;
  return plant;
}
