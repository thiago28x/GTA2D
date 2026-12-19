import * as THREE from "three";
import { PAR_WARS } from "../../shared/par-wars.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";

const surface=(color)=>new THREE.MeshLambertMaterial({color,flatShading:true});
const glow=(color)=>new THREE.MeshBasicMaterial({color,toneMapped:false});
const lanes=[
  {n:"1",path:[[-3.2,5.88],[-3.6,2.5],[-4.25,.5],[-4.1,-2.1],[-3.85,-5.62]],lime:"#5ab764"},
  {n:"2",path:[[0,5.88],[0,2.55],[.62,.25],[.4,-2.0],[.18,-5.65]],lime:"#69b85b"},
  {n:"3",path:[[3.12,5.88],[3.14,3.12],[3.77,1.1],[3.80,-2.1],[3.5,-5.64]],lime:"#59ae62"},
];

export function buildParWars() {
  const group=new THREE.Group();
  const {width,depth}=PAR_WARS;
  group.userData.supportSize=[width,depth,0,0];
  group.userData.fitFoundation=true;
  const walk=surface("#d7bd98"), trim=surface("#ecd3ad"), teal=surface("#156e6c"),
    pink=surface("#e97367"), asphalt=surface("#596060"), cream=surface("#ffe2ab"),
    dark=surface("#203344"), lime=surface("#b7ed60"), turf=surface("#336950"),
    metal=surface("#4d5362"), edge=glow("#66f6df"), waterWhite=glow("#b1f8f3");
  const put=(geo,mat,x,y,z,name)=>{
    const m=new THREE.Mesh(geo,mat);
    m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;
    if(name)m.name=name;
    group.add(m);return m;
  };
  const box=(w,h,d,x,y,z,m,name)=>{
    const node=createWorldBox(w,h,d,m);
    node.position.set(x,y,z);if(name)node.name=name;
    group.add(node);return node;
  };
  const sign=(label,w,h,x,y,z,bg,fg)=>{
    const node=createSignPanel(label,w,h,{bgColor:bg,textColor:fg});
    node.position.set(x,y,z);group.add(node);return node;
  };
  const round=(r,h,n,x,y,z,m,rt=r)=>{
    return put(new THREE.CylinderGeometry(rt,r,h,n),m,x,y,z);
  };
  const lump=(r,x,y,z,sx,sy,sz,m)=>{
    const node=put(new THREE.IcosahedronGeometry(r,0),m,x,y,z);
    node.scale.set(sx,sy,sz);return node;
  };
  const ribbon=(pts,w,y,m,name)=>{
    const s=new THREE.Shape();
    pts.forEach(([x,z],i)=>{if(i===0)s.moveTo(x-w,-z);else s.lineTo(x-w,-z);});
    [...pts].reverse().forEach(([x,z])=>s.lineTo(x+w,-z));s.closePath();
    const node=put(new THREE.ShapeGeometry(s),m,0,y,0,name);
    node.rotation.x=-Math.PI/2;node.castShadow=false;return node;
  };
  const wallStripe=(a,b)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const node=box(Math.hypot(dx,dz)+.08,.085,.09,(a[0]+b[0])/2,.11,(a[1]+b[1])/2,trim);
    node.rotation.y=-Math.atan2(dz,dx);
  };

  const pad=createGroundPad(width,.09,depth,walk,2.4);
  pad.position.y=-.025;pad.userData.keepPad=true;pad.name="Mini-golf forecourt";group.add(pad);
  box(23.6,.028,15.48,0,.035,-1.37,turf);
  box(23.6,.035,2.30,0,.043,7.94,walk);
  box(13.7,.035,2.27,0,.043,-7.78,walk);
  // Real grass ribbons with separate tee pads, cups, flags, and low edging.
  for(const lane of lanes){
    const {n,path}=lane;
    ribbon(path,1.26,.057,asphalt);
    ribbon(path,1.15,.069,surface(lane.lime),`Putting green ${n}`);
    for(const side of [-1,1])
      for(let i=1;i<path.length;i++) wallStripe(
        [path[i-1][0]+side*1.22,path[i-1][1]], [path[i][0]+side*1.22,path[i][1]]);
    const [tx,tz]=path[0],[cx,cz]=path.at(-1);
    box(1.39,.014,.66,tx,.09,tz-.37,teal);
    box(.28,.016,.052,tx-.28,.10,tz-.41,cream);
    box(.28,.016,.052,tx+.28,.10,tz-.41,cream);
    box(.10,.65,.10,tx-1.04,.394,tz+.40,teal);
    sign(n,.44,.35,tx-1.04,.70,tz+.46,"#163739","#faffc9");
    round(.125,.016,10,cx,.083,cz,dark);
    round(.02,.84,6,cx+.35,.50,cz,cream);
    box(.38,.225,.04,cx+.54,.81,cz,n==="2"?lime:pink);
    lump(.049,tx+.05,.15,tz-.68,1,1,1,cream);
  }
  // Ticket kiosk with a flush front counter, visible to the forecourt.
  box(3.8,2.31,2.7,-8.6,1.18,4.62,teal,"Ticket kiosk");
  box(4.03,.23,2.99,-8.6,2.44,4.65,pink);
  box(2.51,1.03,.067,-8.57,1.46,5.994,dark);
  box(2.63,.09,.34,-8.57,1.0,6.12,cream);
  for(let i=0;i<7;i++)box(.415,.095,.54,-9.84+i*.42,2.025,6.22,i%2?teal:cream);
  sign("CLUBS & BALLS",3.21,.43,-8.6,2.51,6.16,"#17363c","#fff3ca");
  for(const x of [-4.2,4.2]){
    box(.26,2.74,.26,x,1.40,7.35,teal);
    box(.4,.15,.4,x,.12,7.35,trim);
  }
  box(8.72,.25,.36,0,2.97,7.35,pink);
  sign("PAR WARS",8.43,1.01,0,2.59,7.56,"#1c4e56","#fff0bf");
  box(8.44,.055,.072,0,2.06,7.64,edge);

  // Candy-bright molded fiberglass crocodilian. A low plaque names the lane.
  const green=surface("#58c05d"), leaf=surface("#9de568"), pine=surface("#256c48");
  const belly=surface("#e7dd7f"), inside=surface("#983737");
  const gx=-7.80,gz=-3.65;
  round(1.0,.44,10,gx,.24,gz,teal).scale.set(1.37,1,2.30);
  lump(1,gx,1.12,gz-.27,1.06,.68,1.45,green);
  for(const side of [-1,1]){
    const hip=lump(1,gx+side*.85,.75,gz-.35,.57,.31,.43,green);hip.rotation.y=side*.65;
    const foot=lump(1,gx+side*.99,.64,gz+.70,.42,.25,.38,pine);foot.rotation.y=side*.4;
  }
  const tail=lump(1,gx-.38,.85,gz-1.43,.45,.35,.84,green);tail.rotation.y=.57;
  lump(1,gx-.74,.74,gz-1.89,.30,.25,.52,leaf).rotation.y=.75;
  lump(1,gx,1.38,gz+.94,.80,.54,.82,green);
  lump(1,gx,1.25,gz+1.53,.66,.29,.65,belly);
  lump(1,gx,1.46,gz+1.60,.62,.14,.63,inside);
  const muzzle=lump(1,gx,1.65,gz+1.45,.66,.34,.83,leaf);muzzle.rotation.x=.16;
  for(const side of [-1,1]){
    lump(.21,gx+side*.49,1.77,gz+.94,1,1,1,belly);
    lump(.094,gx+side*.51,1.81,gz+1.088,.73,1,.67,dark);
    lump(.08,gx+side*.27,1.79,gz+1.98,1,.42,1,pine);
    for(let i=0;i<4;i++) round(.055,.17,4,gx+side*(.53-i*.04),1.41,gz+1.24+i*.19,cream,.012);
  }
  for(let i=0;i<5;i++)round(.19,.26,4,gx,1.69-i*.072,gz+.19-i*.40,pine,.015);
  sign("GATOR GAUNTLET",3.13,.49,gx,.38,gz+2.38,"#14514d","#fff3ca");

  // Bent corrugated sheets, differently painted faceted panels, rivets and a cap.
  const sheets=["#5b6874","#837966","#995f52","#6f7276","#727f83"].map(surface);
  const vx=7.75,vz=-4.90;
  const volcano=(r,y,a)=>[r*Math.cos(a),y,r*Math.sin(a)];
  const sectors=12;
  for(let i=0;i<sectors;i++){
    const a=i*Math.PI*2/sectors,b=(i+1)*Math.PI*2/sectors;
    const baseA=volcano(2.09,0,a),baseB=volcano(2.09,.03,b);
    const topA=volcano(.69,3.31+(i%3)*.12,a),topB=volcano(.69,3.31+((i+1)%3)*.12,b);
    const vertices=[...baseA,...topB,...baseB,...baseA,...topA,...topB];
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();
    const mat=sheets[(i*3)%sheets.length];mat.side=THREE.DoubleSide;
    put(geo,mat,vx,.05,vz,"Salvaged sheet metal");
    for(let j=1;j<5;j++){
      const v=a+(b-a)*j/5;
      const rib=box(.053,3.20,.074,vx+Math.cos(v)*1.34,1.51,vz+Math.sin(v)*1.34,metal);
      const axis=new THREE.Vector3(Math.cos(v),0,Math.sin(v));
      rib.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-axis.x*.44,.898,-axis.z*.44));
    }
  }
  round(.73,.18,12,vx,3.49,vz,pink,.81);
  round(.59,.035,12,vx,3.591,vz,dark);
  for(const a of [0,1.2,2.5,3.8,5.1])round(.066,.13,5,vx+Math.cos(a)*.68,3.63,vz+Math.sin(a)*.68,cream);
  // Water spills from the summit onto a visible blue shelf, then into the pool.
  const aqua=surface("#27b6d0"), deep=surface("#127baf");
  const fall=(xOffset,z0,y0,z1,y1,w,m)=>{
    const boxLength=Math.hypot(y1-y0,z1-z0);
    const node=box(w,.049,boxLength,vx+xOffset,(y1+y0)/2,(z1+z0)/2,m,"Water cascade");
    node.rotation.x=-Math.atan2(y1-y0,z1-z0);
  };
  fall(0,vz+.59,3.56,vz+1.66,1.46,.69,aqua);
  fall(0,vz+1.66,1.46,vz+2.28,1.42,.84,aqua);
  fall(0,vz+2.28,1.42,vz+2.94,.19,.96,deep);
  for(const x of [-.27,0,.27]){
    fall(x,vz+.67,3.44,vz+1.56,1.63,.056,waterWhite);
    fall(x,vz+2.32,1.37,vz+2.88,.26,.062,waterWhite);
  }
  const rim=round(1,.23,12,vx,.13,-1.20,trim);rim.scale.set(1.95,1,1.48);
  const pool=round(1,.045,12,vx,.255,-1.22,deep);pool.scale.set(1.72,1,1.26);
  for(let i=0;i<9;i++){
    const a=i*2.399;
    lump(.14,vx+Math.cos(a)*(.31+i*.066),.31,-2.0+Math.sin(a)*.41,1.65,.39,.54,i%2?waterWhite:aqua);
  }
  sign("TIN CAN FALLS",3.5,.49,vx,.43,.32,"#17363c","#fff3ce");
  // Low planters and benches dress the edges without blocking the green.
  for(const x of [-10.72,10.54])for(const z of [-7.02,2.91]){
    round(.43,.46,8,x,.27,z,pink,.36);
    lump(.45,x,.70,z,1.13,1.03,.98,surface("#4c9a63"));
  }
  return group;
}
