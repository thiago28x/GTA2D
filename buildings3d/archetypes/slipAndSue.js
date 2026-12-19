import * as THREE from "three";
import { SLIP_AND_SUE } from "../../shared/slip-and-sue.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";

const slides = [
  { name:"Pink Belly Flop", h:5.3, color:"#e08093", trim:"#f9adba", tube:false, steps:21,
    points:[[-7.6,5.3,-6.2],[-9.64,5.06,-4.55],[-10.35,3.68,-1.45],[-10.4,1.45,1.55],[-10.35,.64,4.11]],
    pool:[-10.35,4.88,3.25,3.45] },
  { name:"Seafoam Sidewinder", h:6.17, color:"#68bbc2", trim:"#b4e6db", tube:false, steps:25,
    points:[[-5.20,6.17,-6.2],[-3.35,5.84,-3.75],[-4.64,4.38,-1.65],[-5.45,3.07,.32],[-4.66,1.45,2.0],[-4.16,.63,4.22]],
    pool:[-4.15,4.98,3.47,3.47] },
  { name:"Pineapple Pipe", h:7.1, color:"#dfb756", trim:"#f7d983", tube:true, steps:26,
    points:[[-2.76,7.1,-6.36],[.45,6.70,-5.4],[3.8,5.22,-3.25],[4.01,3.2,-.55],[2.07,1.45,2.18],[2.49,.96,4.44]],
    pool:[2.53,5.08,3.69,3.43] },
];

export function buildSlipAndSue() {
  const group = new THREE.Group();
  const {width,depth}=SLIP_AND_SUE;
  group.userData.supportSize=[width,depth,0,0];
  group.userData.fitFoundation=true;
  const mat=(color)=>new THREE.MeshLambertMaterial({color,flatShading:true});
  const steel=mat("#555d70"), concrete=mat("#b5a193"), deck=mat("#d2c4bb");
  const shade=mat("#566b83"), slate=mat("#253447"), cream=mat("#fff0cd"),
    aqua=mat("#218991"), sun=mat("#ebba65"), fadedPink=mat("#b95877");
  const mesh=(g,m,x,y,z,name)=>{
    const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.name=name||"";
    o.castShadow=o.receiveShadow=true;group.add(o);return o;
  };
  const box=(w,h,d,x,y,z,m,name)=>{
    const o=createWorldBox(w,h,d,m);o.position.set(x,y,z);o.name=name||"";group.add(o);return o;
  };
  const sign=(t,w,h,x,y,z,bg,fg)=>{
    const o=createSignPanel(t,w,h,{bgColor:bg,textColor:fg});o.position.set(x,y,z);group.add(o);return o;
  };
  const pad=createGroundPad(width,.085,depth,deck,3.2);
  pad.position.y=-.024;pad.userData.keepPad=true;pad.name="Waterpark concrete forecourt";group.add(pad);
  box(28.8,.018,15.65,-.12,.038,-1.39,concrete);
  box(27.9,.013,1.70,0,.042,7.17,shade,"Lifeguard walkway");
  box(27.9,.014,.06,0,.049,7.92,cream);
  box(27.9,.014,.06,0,.049,6.42,cream);
  for(const x of [-12.85,7.18])box(.69,.015,13.8,x,.049,-.48,deck,"Contrasting access walk");

  // Main tower, access platforms and stair treads; the staggered launches align with each pipe.
  for(const x of [-8.06,-1.75])for(const z of [-9.25,-6.38]){
    box(.25,7.22,.26,x,3.68,z,steel,"Tower column");
    box(.47,.18,.49,x,.10,z,shade);
  }
  for(const x of [-7.44,-5.12,-2.67]){
    const launch=slides[[-7.44,-5.12,-2.67].indexOf(x)];
    box(2.05,.24,3.54,x,launch.h-.17,-7.55,deck,"Slide launch");
    box(2.12,.15,.17,x,launch.h+.83,-9.35,steel);
    for(const sx of [-.94,.94]){
      box(.09,.87,.09,x+sx,launch.h+.38,-9.31,steel);
      box(.09,.87,.09,x+sx,launch.h+.38,-7.95,steel);
      box(.086,.11,1.48,x+sx,launch.h+.80,-8.65,steel);
    }
  }
  box(7.16,.16,1.8,-4.8,5.09,-9.59,shade,"Shared landing");
  box(6.96,.18,3.35,-4.86,8.12,-8.6,aqua,"Sun-faded canopy");
  box(7.02,.13,.16,-4.86,8.09,-6.90,cream);
  box(6.95,.17,1.62,-4.83,4.78,-7.5,steel);
  for(const x of [-7.7,-2.02])box(.16,5.55,.19,x,2.83,-8.9,steel).rotation.x=.45;
  // Two flights of exterior steps lead to the long rear access bridge.
  for(let i=0;i<20;i++){
    const x=11.75-i*.255,y=.15+(i+1)*.247,z=-5.7;
    box(.29,.14,1.69,x,y,z,deck,"Stair tread");
  }
  box(.18,5.22,1.80,6.49,2.62,-5.7,steel);
  box(8.45,.18,1.65,2.56,5.06,-7.53,shade,"Rear access bridge");
  box(2.20,.18,2.78,6.74,5.06,-6.60,shade,"Stair landing");
  box(1.71,.16,2.70,-1.48,5.07,-8.67,shade,"Tower landing");
  for(let i=0;i<12;i++){
    const x=-2.0-i*.38,y=5.12+i*.16;
    box(.42,.18,.81,x,y,-9.61,deck,"Tower level transition");
  }
  box(8.43,.095,.095,2.56,5.92,-8.30,steel);
  for(let i=0;i<6;i++)box(.09,.83,.095,-1.56+i*1.62,5.50,-8.30,steel);
  for(const z of [-6.52,-4.90]){
    const o=box(7.02,.085,.091,9.26,3.45,z,steel);
    o.rotation.z=-.77;
  }

  const water=mat("#4ba9bc"), watery=mat("#70c3cf"), glint=mat("#c0f0e9");
  for(const s of slides){
    const pts=s.points.map(([x,y,z])=>new THREE.Vector3(x,y,z));
    const path=new THREE.CatmullRomCurve3(pts,false,"centripetal");
    const palette=[mat(s.color),mat(s.trim)];palette.forEach(m=>m.side=THREE.DoubleSide);
    // A faceted open U or a closed round section along the actual centerline.
    const section = s.tube ? 10 : 7, r=.66, vertices=[], ids=[];
    const temp = new THREE.Vector3(), indicesByMaterial=[[],[]];
    for(let i=0;i<=s.steps;i++){
      const t=i/s.steps, center=path.getPointAt(t);
      const forward=path.getTangentAt(t);
      const right=new THREE.Vector3(forward.z,0,-forward.x).normalize();
      const up=new THREE.Vector3().crossVectors(forward,right).normalize();
      for(let j=0;j<=section;j++){
        const a=s.tube?j/section*Math.PI*2:Math.PI*.03+j/section*(Math.PI*.94);
        temp.copy(center).addScaledVector(right,Math.cos(a)*r)
          .addScaledVector(up,Math.sin(a)*r*(s.tube?1:-1));
        vertices.push(temp.x,temp.y,temp.z);
      }
    }
    const g=new THREE.BufferGeometry(), stride=section+1;
    for(let i=0;i<s.steps;i++)for(let j=0;j<section;j++){
      const n=i*stride+j;
      const k=s.tube ? +(i%4===3) : +(j===0||j===section-1);
      indicesByMaterial[k].push(n,n+stride,n+1,n+1,n+stride,n+stride+1);
    }
    g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    for(let m=0;m<indicesByMaterial.length;m++){
      g.addGroup(ids.length,indicesByMaterial[m].length,m);
      ids.push(...indicesByMaterial[m]);
    }
    g.setIndex(ids);g.computeVertexNormals();mesh(g,palette,0,0,0,s.name);
    for(const t of [.21,.45,.68]){
      const p=path.getPointAt(t);
      const clearY=p.y-.81;
      box(.17,clearY,.19,p.x,clearY/2+.045,p.z,steel,"Flume support");
      const brace=box(1.10,.145,.27,p.x,p.y-.737,p.z,shade);
      const v=path.getTangentAt(t);
      brace.rotation.y=Math.atan2(v.x,v.z);
    }
    const [x,z,w,d]=s.pool;
    const base=createGroundPad(w,.22,d,cream,2.1);base.position.set(x,.105,z);group.add(base);
    const fill=createGroundPad(w-.33,.036,d-.32,water,2.03);fill.position.set(x,.226,z);group.add(fill);
    for(let i=0;i<5;i++){
      box(.53+(i%3)*.22,.015,.072,x-.72+i*.33,.251,z-1.0+i*.4,i%2?watery:glint);
    }
    sign(s.name.toUpperCase(),w-.22,.31,x,.45,z+d/2+.10,"#273a4b","#fff3d5");
  }

  // Weathered entrance, lifeguard stand, and the lawyer on the next parcel.
  for(const x of [-9.1,-1.5])box(.32,3.68,.43,x,1.85,9.2,shade);
  box(8.16,1.44,.40,-5.3,3.35,9.16,fadedPink);
  sign("SLIP & SUE",7.85,1.16,-5.3,3.42,9.416,"#582a58","#fff1d0");
  sign("WATERPARK",5.25,.45,-5.3,2.69,9.416,"#582a58","#f5bf5a");
  box(2.70,1.80,2.65,9.25,.95,5.10,aqua,"Lifeguard kiosk");
  box(2.93,.15,2.94,9.25,1.96,5.10,cream);
  box(1.82,.66,.07,9.25,1.28,6.428,slate);
  sign("FIRST AID",2.38,.39,9.25,1.86,6.52,"#613952","#fff4d1");

  for(const x of [10.65,13.75])box(.36,4.07,.46,x,2.05,8.56,steel,"Lawyer billboard post");
  box(5.0,2.48,.34,12.12,4.45,8.56,cream,"Lawyer billboard");
  sign("SPLASH & CLAIM",4.82,.72,12.12,5.13,8.754,"#27384f","#fff3d4");
  sign("INJURY LAW",4.44,.53,12.12,4.42,8.754,"#27384f","#ffca71");
  sign("NEXT DOOR  >",4.44,.43,12.12,3.75,8.754,"#27384f","#e9f5e4");
  for(const x of [10.52,13.72])box(.44,.18,.26,x,5.79,8.83,sun);
  return group;
}
