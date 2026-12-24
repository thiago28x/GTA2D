import * as THREE from "three";
import { createSignLettering } from "../buildings3d/world-sign.js";

const cream=0xf4e6c8, alabaster=0xfff4de, teal=0x285d61, sea=0x79a59c;
const jade=0x527d78, oak=0x866245, brass=0xc2a067, ink=0x34434a, silver=0xa9afad;
const glow=0xffe0ad;

export const BANK_ATMOSPHERE=Object.freeze({
  background:new THREE.Color("#20252c"),sunColor:0xffe9c9,
  sunIntensity:.24,hemiIntensity:.85,
});

// Shared primitives/instancing keep all of the bank's ornamental detail cheap.
class Parts {
  constructor(){this.batches=new Map();}
  part(kind,x,y,z,w,h,d,c,rx=0,ry=0,rz=0){
    if(!this.batches.has(kind))this.batches.set(kind,[]);
    const m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz));
    m.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z);
    this.batches.get(kind).push([m,c]);
  }
  flush(group){
    for(const [kind,items] of this.batches){
      const geo=kind==="round"?new THREE.CylinderGeometry(.5,.5,1,16):kind==="leaf"?new THREE.DodecahedronGeometry(.5,0):new THREE.BoxGeometry();
      const mat=kind==="glow"?new THREE.MeshBasicMaterial():new THREE.MeshLambertMaterial();
      const mesh=new THREE.InstancedMesh(geo,mat,items.length);
      mesh.name="Pelican Federal "+kind;mesh.receiveShadow=kind!=="glow";mesh.castShadow=kind!=="glow"&&kind!=="shell";
      items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new THREE.Color(c));});
      mesh.computeBoundingSphere();group.add(mesh);
    }
  }
}

function terrazzo(plan){
  const w=Math.round(plan.width*24),h=Math.round(plan.depth*24),data=new Uint8Array(w*h*4);
  let seed=1907;
  const furniture=[...plan.counters,...plan.waiting,...plan.desks,...plan.plants,...plan.storage,...plan.seats,...plan.tables];
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=(i+.5)/24-plan.width/2,z=(h-j-.5)/24-plan.depth/2;
    const edge=Math.min(plan.width/2-Math.abs(x),plan.depth/2-Math.abs(z));
    const r=Math.hypot(x,z-2.0), diamond=Math.abs(x)+Math.abs(z-2);
    let c=0xe1d5b8;
    if(z<-2.75){
      c=0xc1c0b2;
      if(x<-.6&&x>-5.1&&z<-3.36&&z>-5.52)c=0x98aaa2;
      else if(x>0&&((i%18===0)||(j%18===0)))c=0xa4a798;
    }
    if(edge<.33)c=teal;
    else if(edge<.42)c=brass;
    else if(z>-2.6&&Math.abs(x)>4.45)c=0xa6b9ad;
    else if(Math.abs(x)>4.35&&Math.abs(x)<4.45&&z>-2.6)c=brass;
    if(r<1.42&&z>0){
      c=r>1.31?brass:r>1.20?teal:r>1.10?cream:diamond<.7?teal:0xa6b9ad;
      if(diamond<.7&&Math.abs(x)<.15)c=brass;
    }
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    if(c===0xe1d5b8&&seed%97<3)c=[0xb7b7a8,0xf3e9d6,0xc7b9a0][seed%3];
    // Muted inset contact silhouettes, derived solely from the actual fixtures.
    for(const o of furniture){
      if(Math.abs(x-o.x)<o.w/2+.07&&Math.abs(z-o.z)<o.d/2+.07){c=0x8e9b8e;break;}
    }
    const k=(j*w+i)*4;data[k]=c>>16;data[k+1]=c>>8;data[k+2]=c;data[k+3]=255;
  }
  const tex=new THREE.DataTexture(data,w,h);tex.colorSpace=THREE.SRGBColorSpace;
  tex.magFilter=tex.minFilter=THREE.NearestFilter;tex.needsUpdate=true;return tex;
}

export function buildPelicanBankInterior(plan,group){
  const f=new Parts(),box=f.part.bind(f,"box"),wall=f.part.bind(f,"shell"),light=f.part.bind(f,"glow");
  const round=(x,y,z,w,h,d,c,rx=0)=>f.part("round",x,y,z,w,h,d,c,rx);
  const {width,depth,wallHeight:wh}=plan,hw=width/2,hd=depth/2;
  const map=terrazzo(plan);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),new THREE.MeshLambertMaterial({map,emissiveMap:map}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;group.add(floor);
  const tag=(s,x,y,z,w,h,ry=0)=>{
    const m=createSignLettering(s,w,h,{color:"#fff1cb",depth:.007,compact:true});
    m.position.set(x,y,z);m.rotation.y=ry;group.add(m);
  };
  const plaque=(s,x,y,z,w,h)=>{
    wall(x,y,z,w+.14,h+.16,.10,teal);
    tag(s,x,y,z+.057,w,h);
  };
  wall(0,wh/2,-hd-.10,width+.4,wh,.2,cream);
  wall(0,wh-.07,-hd,width+.4,.14,.28,teal);
  wall(0,.48,-hd+.025,width,.96,.13,jade);
  for(const s of [-1,1]){
    wall(s*(hw+.10),wh/2,0,.2,wh,depth,cream);
    wall(s*hw,wh-.06,0,.30,.12,depth,teal);
    wall(s*(hw-.01),.52,0,.13,1.04,depth,jade);
    wall(s*(hw-.07),1.045,0,.14,.07,depth,brass);
    const fw=hw-1.08,cx=s*(1.08+fw/2);
    wall(cx,.255,hd,fw,.51,.2,jade);
    wall(cx,.52,hd,fw+.08,.085,.25,brass);
    wall(s*1.08,.62,hd,.16,1.24,.24,teal);
    for(const wz of [2.1,-.42]){
      wall(s*(hw-.057),2.11,wz,.14,1.47,2.05,teal);
      wall(s*(hw-.147),2.11,wz,.04,1.30,1.87,0x75a3a8);
      wall(s*(hw-.177),2.37,wz-.20,.035,.20,1.02,0xb7d0c9);
      wall(s*(hw-.177),2.11,wz,.06,1.30,.075,brass);
      wall(s*(hw-.15),1.36,wz,.25,.09,2.15,alabaster);
    }
    // Wall-mounted globe lamps add warmth without large overhead geometry.
    for(const wz of [3.85,.7,-1.9,-4.75]){
      box(s*(hw-.18),2.53,wz,.18,.37,.13,brass);
      light(s*(hw-.30),2.59,wz,.24,.24,.29,glow);
      if(wz===.7 || wz===-4.75){const lamp=new THREE.PointLight(0xffd8a3,1.1,3.1,2);lamp.position.set(s*(hw-.48),2.54,wz);group.add(lamp);}
    }
  }
  // Short interior cutaways retain the floor plan and doorways at gameplay angle.
  for(const p of plan.partitions){
    wall(p.x,.43,p.z,p.w,.86,p.d,cream);
    wall(p.x,.43,p.z,p.w+.035,.08,p.d+.04,brass);
    wall(p.x,.88,p.z,p.w+.05,.07,p.d+.07,teal);
  }
  // Teller furniture, three visible service stations; no transaction logic.
  for(const [n,p] of plan.counters.entries()){
    box(p.x,.49,p.z,p.w-.06,.98,p.d-.04,oak);
    box(p.x,.105,p.z,p.w,.18,p.d,jade);
    box(p.x,1.0,p.z,p.w,.12,p.d,alabaster);
    box(p.x,.45,p.z+p.d/2-.008,p.w-.14,.57,.035,teal);
    for(let dx=-p.w/2+.16;dx<p.w/2-.08;dx+=.23)box(p.x+dx,.45,p.z+p.d/2+.019,.045,.53,.025,sea);
    const stations=n===0?[-1.03,1.03]:[0];
    for(const dx of stations){
      const x=p.x+dx;
      box(x,1.08,p.z-.15,.37,.05,.23,ink);
      box(x,1.25,p.z-.20,.43,.33,.14,ink,-.12);
      box(x,1.25,p.z-.112,.35,.24,.022,0x9fbfc0,-.12);
      box(x-.35,1.085,p.z+.15,.28,.035,.20,cream);
      box(x+.38,1.09,p.z+.15,.16,.05,.21,brass);
      round(x,1.12,p.z+.26,.16,.06,.16,brass);
    }
  }
  for(const [i,p] of plan.seats.entries()){
    const {x,z,w,d}=p,dir=i===3?-1:1;
    round(x,.055,z,.48,.08,.48,ink);round(x,.24,z,.09,.39,.09,silver);
    box(x,.49,z,w,.15,d,teal);
    box(x,.78,z-dir*(d/2-.055),w,.45,.11,sea);
    for(const side of [-1,1])box(x+side*(w/2-.045),.61,z,.072,.08,d*.72,ink);
  }
  for(const p of plan.tables){
    box(p.x,.33,p.z,p.w-.09,.65,p.d-.07,oak);
    box(p.x,.66,p.z,p.w,.08,p.d,alabaster);
    box(p.x-.12,.718,p.z,.23,.027,.29,teal);
    box(p.x-.11,.742,p.z+.015,.17,.018,.21,cream);
    box(p.x+.18,.81,p.z-.06,.16,.25,.10,brass);
    box(p.x+.18,.91,p.z-.058,.12,.045,.11,glow);
  }
  // A comfortable waiting lounge, compact writing surface, and potted greenery.
  for(const [i,p] of plan.waiting.entries()){
    const s=Math.sign(p.x);
    box(p.x,.27,p.z,p.w-.10,.26,p.d-.09,oak);
    box(p.x,.47,p.z,p.w-.17,.22,p.d-.06,teal);
    box(p.x+s*.47,.83,p.z,.18,.66,p.d,sea);
    for(const z of [p.z-p.d/2+.12,p.z+p.d/2-.12])box(p.x,.70,z,p.w,.22,.20,oak);
    for(let z=p.z-p.d/2+.72;z<p.z+p.d/2-.25;z+=.81)box(p.x,.59,z,p.w-.20,.018,.026,ink);
    if(i===0)box(p.x,.14,p.z,p.w,.12,p.d,jade);
  }
  for(const {x,z} of plan.plants){
    round(x,.20,z,.56,.40,.56,teal);round(x,.405,z,.59,.08,.59,brass);
    round(x,.45,z,.48,.028,.48,0x695d44);
    for(let i=0;i<7;i++){
      const a=i*2.399,px=x+Math.cos(a)*.17,pz=z+Math.sin(a)*.17;
      f.part("leaf",px,.62+(i%3)*.115,pz,.30,.48,.26,i%2?0x82965f:0x41654e,.23,a,.29);
    }
  }
  // Small rear office and a deliberately stylized bank-vault display.
  for(const p of plan.desks){
    box(p.x,.35,p.z,p.w,.68,p.d,oak);
    box(p.x,.73,p.z,p.w+.015,.10,p.d+.015,alabaster);
    box(p.x-.65,.84,p.z-.07,.42,.10,.28,ink);
    box(p.x+.50,.805,p.z+.10,.37,.035,.24,cream);
    box(p.x+.79,.84,p.z-.18,.16,.13,.15,brass);
  }
  for(const [i,p] of plan.storage.entries()){
    box(p.x,.85,p.z,p.w,1.7,p.d,i?oak:ink);
    for(let y=.35;y<1.6;y+=.34){
      box(p.x+(i?.05:-.05),y,p.z,p.w,.05,p.d+.015,silver);
      const side=i?1:-1;
      for(let n=0;n<3;n++){
        const z=p.z+(n-1)*p.d/3;
        box(p.x+side*(p.w/2+.012),y+.12,z,.035,.22,p.d/3-.045,i?0xab8860:0x819593);
        box(p.x+side*(p.w/2+.036),y+.13,z,.045,.045,.10,brass);
      }
    }
  }
  // Oversized circular art-deco safe door in a dark contrasting alcove; a
  // static game prop, not a simulated locking or security system.
  wall(3.55,1.46,-hd+.04,3.36,2.90,.16,teal);
  round(3.55,1.34,-hd+.17,2.54,.20,2.54,ink,Math.PI/2);
  round(3.55,1.34,-hd+.29,2.35,.10,2.35,brass,Math.PI/2);
  round(3.55,1.34,-hd+.37,2.10,.12,2.10,silver,Math.PI/2);
  round(3.55,1.34,-hd+.46,1.83,.08,1.83,0x607e81,Math.PI/2);
  round(3.55,1.34,-hd+.52,.53,.09,.53,brass,Math.PI/2);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    box(3.55+Math.cos(a)*.37,1.34+Math.sin(a)*.37,-hd+.57,.48,.07,.08,silver,0,0,a);
  }
  plaque("VAULT",3.55,2.91,-hd+.20,1.9,.36);
  plaque("OFFICE",-3.65,2.78,-hd+.33,2.02,.43);
  // A branded wall panel and a stylized coastal horizon print.
  wall(-3.65,1.79,-hd+.11,2.54,1.05,.12,oak);
  wall(-3.65,1.79,-hd+.19,2.34,.87,.035,sea);
  wall(-3.65,1.56,-hd+.216,2.34,.27,.015,teal);
  round(-3.19,1.97,-hd+.23,.43,.025,.43,0xe5b06c,Math.PI/2);
  for(const [x,n] of [[-3.98,"1"],[-1.92,"2"],[2.7,"3"]]){
    box(x,.76,-.391,.38,.32,.055,brass);
    box(x,.76,-.355,.31,.25,.03,teal);
    tag(n,x,.76,-.334,.16,.20);
  }
  f.flush(group);
  return {map};
}
