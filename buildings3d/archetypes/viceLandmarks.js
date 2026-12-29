import * as THREE from "three";
import { createGroundPad, createWorldBox, createWorldPolygonPrism } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial, createShingleTexture } from "../textures.js";
import { createSignLettering } from "../world-sign.js";

// All six face +Z. The short runs of faceted curvature survive the pixel
// pass, while the silhouettes and illuminated lettering read from the road.
function roundedPlan(w,d,r) {
  const x=w/2,z=d/2;
  return [[x-r,-z+r,-90],[x-r,z-r,0],[-x+r,z-r,90],[-x+r,-z+r,180]]
    .flatMap(([cx,cz,start])=>Array.from({length:5},(_,i)=>{
      const angle=(start+22.5*i)*Math.PI/180;
      return [cx+r*Math.cos(angle),cz+r*Math.sin(angle)];
    }));
}

function kit(recipe,textures) {
  const {main,lot}=recipe.viceLandmark;
  const g=new THREE.Group(),{w,d,h,x,z}=main;
  const front=z+d/2, back=z-d/2;
  g.userData.supportSize=[w,d,x,z];g.userData.fitFoundation=true;
  const paint=(color,glow=0)=>createPixelMaterial(color,glow?{emissive:color,emissiveIntensity:glow}:{});
  const material=palette=>Object.fromEntries(Object.entries(palette).map(([k,v])=>
    [k,Array.isArray(v)?paint(...v):paint(v)]));
  const add=(mesh,x,y,z,name="")=>{
    mesh.position.set(x,y,z);mesh.name=name;g.add(mesh);return mesh;
  };
  const box=(w,h,d,x,y,z,m,name)=>add(createWorldBox(w,h,d,m),x,y,z,name);
  const prism=(points,h,x,y,z,m,name)=>add(createWorldPolygonPrism(points,h,m),x,y,z,name);
  const round=(w,d,r,h,x,y,z,m,name)=>prism(roundedPlan(w,d,r),h,x,y,z,m,name);
  const face=(points,d,x,y,z,m,name="",yaw=0)=>{
    const mesh=prism(points.map(([px,py])=>[px,-py]),d,x,y,z,m,name);
    mesh.rotation.set(Math.PI/2,yaw,0,"YXZ");return mesh;
  };
  const label=(value,w,h,x,y,z,color="#fff1cf",yaw=0)=>{
    const mesh=add(createSignLettering(value,w,h,{color,depth:.026,compact:true}),x,y,z,value);
    mesh.rotation.y=yaw;return mesh;
  };
  const board=(value,w,h,x,y,z,mat,ink)=>{
    box(w,h,.12,x,y,z,mat);
    label(value,w*.88,h*.65,x,y,z+.073,ink);
  };
  const wrap=(extra,high,y,mat,name)=>{
    if(main.r) return round(w+extra,d+extra,main.r+extra/2,high,x,y,z,mat,name);
    return box(w+extra,high,d+extra,x,y+high/2,z,mat,name);
  };
  const pave=(color="#b9b9b0")=>{
    const tex=createConcreteTexture(color,recipe.seed);
    textures.push(tex);
    add(createGroundPad(lot[0],.10,lot[1],createPixelMaterial(tex),2.5),0,-.012,0,"Landmark parcel");
  };
  const tiles=color=>{
    const tex=createShingleTexture(color,recipe.seed,{contrast:.78});
    textures.push(tex);return createPixelMaterial(tex);
  };
  const pane=(w,h,x,y,z,frame,glass,highlight,yaw=0)=>{
    const part=new THREE.Group();
    part.position.set(x,y,z);part.rotation.y=yaw;g.add(part);
    const insert=(w,h,d,x,y,z,mat)=>{
      const mesh=createWorldBox(w,h,d,mat);
      mesh.position.set(x,y,z);part.add(mesh);
    };
    insert(w,h,.12,0,0,0,frame);
    insert(w-.13,h-.14,.038,0,0,.068,glass);
    insert(.057,h-.12,.036,0,0,.096,frame);
    if(highlight) insert(w-.17,.045,.025,0,h*.27,.097,highlight);
    return part;
  };
  const arch=(w,h,x,y,z,d,mat,name,yaw=0)=>{
    const r=w/2, lower=h-r;
    const points=[[-r,0],[r,0],...Array.from({length:9},(_,i)=>{
      const a=i*Math.PI/8; return [r*Math.cos(a),lower+r*Math.sin(a)];
    })];
    return face(points,d,x,y,z,mat,name,yaw);
  };
  const beam=(a,b,w,d,mat,name)=>{
    const delta=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const mesh=box(w,delta.length(),d,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,mat,name);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return mesh;
  };
  const taper=(r0,r1,h,x,y,z,mat,n=12,name)=>{
    const mesh=prism(Array.from({length:n},(_,i)=>[r0*Math.cos(i*2*Math.PI/n),r0*Math.sin(i*2*Math.PI/n)]),
      h,x,y,z,mat,name);
    const p=mesh.geometry.getAttribute("position");
    for(let i=0;i<p.count;i++){
      const f=THREE.MathUtils.lerp(1,r1/r0,p.getY(i)/h);
      p.setX(i,p.getX(i)*f);p.setZ(i,p.getZ(i)*f);
    }
    p.needsUpdate=true;mesh.geometry.computeVertexNormals();return mesh;
  };
  const planter=(rect,pot,soil,green)=>{
    const {w,d,x,z}=rect;
    box(w,.34,d,x,.21,z,pot);
    box(w-.15,.042,d-.13,x,.385,z,soil);
    for(const dx of [-.29,0,.29]) round(w*.25,d*.67,.14,.27,x+w*dx,.39,z,green);
  };
  const vents=(y,x,z,base,cover)=>{
    box(1.18,.34,.74,x,y+.17,z,base);
    box(1.27,.065,.83,x,y+.36,z,cover);
    for(const u of [-.33,-.11,.11,.33])box(.055,.15,.034,x+u,y+.16,z+.38,cover);
  };
  return {g,w,d,h,x,z,front,back,box,round,face,label,board,wrap,pave,tiles,pane,arch,beam,taper,planter,vents,material};
}

function nightclub(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,back,w,d,h,z,box,round,face,label,board,wrap,pave,pane,taper,beam,planter,vents}=k;
  const m=k.material({ink:"#101728",black:"#1f2033",violet:"#42284e",blue:"#28425d",
    glass:["#2b3958",.11],ice:["#64f6e8",.76],pink:["#ff4c9f",.80],lilac:["#a587f3",.4],
    steel:"#79819b",carpet:"#803555",stone:"#77758a",surf:"#4e576e",plant:"#426956"});
  pave("#9a919e");
  wrap(.10,.22,.03,m.stone,"Black terrazzo foundation");
  wrap(0,h-.20,.20,m.black,"Two-storey club shell");
  wrap(.28,.24,2.90,m.violet,"Wraparound mezzanine fascia");
  wrap(.32,.065,3.12,m.ice);
  wrap(.37,.33,h-.14,m.ink,"Roof band");
  wrap(.43,.063,h+.11,m.pink,"Magenta roofline");
  round(10.4,5.66,1.12,.63,.65,h+.13,z-.43,m.violet,"Roof monitor");
  round(10.62,5.85,1.22,.105,.65,h+.73,z-.43,m.black);
  for(const x of [-3.2,-1.43,.34,2.11,3.88]) pane(1.42,.38,x,h+.43,z+2.42,m.ink,m.glass,m.lilac);
  for(const s of [-1,1]) {
    for(const depth of [-3.10,-1.54,.02,1.58,3.13]) pane(1.23,1.39,s*(w/2+.028),4.26,z+depth,m.ink,m.glass,m.ice,s*Math.PI/2);
    for(const x of [3.33,4.88,6.18]) {
      pane(1.03,1.42,s*x,4.21,f+.044,m.ink,m.glass,m.lilac);
      box(.10,1.84,.096,s*(x+.49),4.24,f+.149,m.pink);
      box(.91,.81,.09,s*x,1.81,f+.042,m.ink);
      box(.69,.046,.035,s*x,1.86,f+.108,m.ice);
    }
  }
  // Satin-black entry portal, layered zigzag frame and covered rope queue.
  const mouth=[[-2.69,0],[-2.69,5.35],[-1.98,6.30],[1.98,6.30],[2.69,5.35],[2.69,0]];
  face(mouth,.30,0,.10,f+.10,m.violet,"Faceted neon entrance portal");
  for(const s of [-1,1]) {
    beam([s*2.48,.26,f+.43],[s*2.48,5.27,f+.43],.077,.077,m.pink);
    beam([s*2.48,5.27,f+.43],[s*1.88,6.13,f+.43],.077,.077,m.pink);
    beam([s*2.24,.43,f+.43],[s*2.24,4.93,f+.43],.039,.039,m.ice);
  }
  box(3.76,.052,.069,0,6.13,f+.43,m.pink);
  round(5.06,1.80,.38,.26,0,2.89,f+.88,m.ink,"Queue canopy");
  round(5.10,1.86,.40,.058,0,3.10,f+.88,m.ice);
  for(const x of [-1.04,0,1.04]) pane(.97,2.25,x,1.28,f+.43,m.ink,m.glass,m.ice);
  label(recipe.signText,4.03,.53,0,4.70,f+.425,"#ffd1ec");
  board("NIGHTCLUB",2.47,.46,0,4.04,f+.45,m.ink,"#81ffee");
  const eq=[.19,.36,.64,.39,.82,.51,.72,.35,.54,.41,.19];
  eq.forEach((high,i)=>box(.138,high,.069,(i-5)*.23,5.45-high/2+.20,f+.425,i%3===1?m.pink:m.ice));
  box(2.80,.026,3.14,0,.063,f+1.87,m.carpet);
  for(const s of [-1,1]) for(const dz of [.92,2.08,3.24]) {
    taper(.134,.121,.054,s*1.61,.05,f+dz,m.ink,8);
    taper(.037,.028,.81,s*1.61,.105,f+dz,m.steel,8);
    if(dz<3) {
      const x=s*1.61;
      beam([x,.86,f+dz],[x,.70,f+dz+.58],.048,.048,m.carpet);
      beam([x,.70,f+dz+.58],[x,.86,f+dz+1.16],.048,.048,m.carpet);
    }
  }
  for(const p of recipe.viceLandmark.obstacles)planter(p,m.ink,m.stone,m.plant);
  box(1.15,2.18,.12,4.85,1.16,back-.052,m.blue,"Rear service door");
  for(const x of [-4.66,.22,5.82]) vents(h+.20,x,z-2.78,m.blue,m.steel);
  return g;
}

function cinema(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,d,h,z,box,round,label,board,wrap,pave,pane,beam,vents}=k;
  const m=k.material({cream:"#f1d9ba",pearl:"#ffedce",rose:"#c87679",red:"#a13758",
    shade:"#405968",tile:"#39777c",glass:["#516d79",.12],dark:"#273745",metal:"#d6b489",
    neon:["#ff83a8",.72],mint:["#9effe1",.62],warm:["#ffe1a2",.64]});
  pave("#c9b7ad");
  wrap(.13,.20,.02,m.tile);
  wrap(0,h-.20,.20,m.cream,"Rounded cinema auditorium");
  wrap(.30,.22,h-.04,m.pearl,"Deco roof coping");
  wrap(.40,.06,h+.12,m.rose);
  wrap(.16,.13,1.06,m.rose);
  const {frontBay,ticketBooths}=recipe.viceLandmark;
  round(frontBay.w,frontBay.d,.48,4.76,0,.05,frontBay.z,m.pearl,"Curved theater front");
  const bayFront=frontBay.z+frontBay.d/2;
  for(const s of [-1,1]) {
    for(const dx of [3.84,5.56]) {
      box(.19,4.62,.17,s*dx,2.44,bayFront+.04,m.rose);
      box(.087,4.18,.073,s*dx,2.53,bayFront+.15,m.mint);
    }
    const x=s*5.68;
    box(1.08,1.62,.13,x,1.49,f+.075,m.dark,"Movie poster case");
    box(.86,1.37,.037,x,1.49,f+.155,m.red);
    box(.64,.56,.024,x,1.66,f+.182,s<0?m.mint:m.warm);
    label(s<0?"GALAXY":"LOVE BITES",.67,.22,x,1.19,f+.201);
  }
  for(const x of [-1.67,-.56,.56,1.67])pane(1.06,2.20,x,1.19,bayFront+.078,m.tile,m.glass,m.mint);
  for(const [i,p] of ticketBooths.entries()){
    const {w,d,x,z}=p;
    round(w,d,.16,2.22,x,.045,z,m.rose,"Exterior ticket booth");
    round(w+.13,d+.13,.21,.115,x,2.25,z,m.pearl);
    pane(.73,.83,x,1.42,z+d/2+.027,m.metal,m.glass,m.mint);
    box(.79,.081,.16,x,1.03,z+d/2+.11,m.metal);
    label(i?"TICKETS":"BOX OFFICE",.87,.169,x,2.06,z+d/2+.035);
  }
  const signZ=f+1.56;
  round(9.99,3.01,.81,.26,0,2.75,signZ,m.tile,"Curved marquee canopy");
  round(10.15,3.13,.87,.072,0,2.92,signZ,m.neon);
  round(9.74,2.94,.82,.77,0,2.98,signZ,m.red,"Marquee body");
  round(9.98,3.07,.86,.13,0,3.71,signZ,m.pearl);
  const signFront=signZ+1.49;
  box(7.7,.65,.14,0,3.32,signFront,m.dark);
  label(recipe.signText,6.67,.47,0,3.35,signFront+.087,"#ffe7b6");
  for(let i=0;i<22;i++) box(.069,.050,.035,(i-10.5)*.36,3.017,signFront+.091,m.warm);
  board("NOW SHOWING",4.03,.45,0,4.23,bayFront+.16,m.tile,"#fff0d2");
  const tx=-3.05,tz=f-.18;
  round(1.64,1.62,.25,4.28,tx,3.37,tz,m.rose,"Stacked cinema blade");
  round(1.20,1.64,.23,4.66,tx,3.55,tz+.08,m.pearl);
  box(.80,3.20,.12,tx,5.84,tz+.96,m.tile);
  [..."CINEMA"].forEach((char,i)=>label(char,.54,.38,tx,7.03-i*.48,tz+1.044,"#fff2be"));
  for(const s of [-1,1])beam([tx+s*.66,4.32,tz+.88],[tx+s*.66,7.40,tz+.88],.068,.068,m.neon);
  for(const x of [-4.8,2.1,5.05]) vents(h+.01,x,z-2.75,m.metal,m.tile);
  for(const s of [-1,1]) for(const i of [0,1,2]){
    const x=s*6.4;
    box(.12,.12,1.37,x,h-.81,z-2.86+i*1.88,m.rose);
  }
  return g;
}
function aquarium(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,w,z,h,box,round,face,label,board,wrap,pave,pane,taper,planter,vents}=k;
  const m=k.material({lagoon:"#3c788a",white:"#d8eadf",ink:"#25354c",sand:"#d0bfaa",
    deep:"#315c66",sea:"#56a9a6",glass:["#315e77",.18],cyan:["#76edd5",.72],
    steel:"#697d91",slate:"#536779",belly:"#cad6d3",mouth:"#583d54",
    gums:"#b16369",tooth:["#fff4d6",.16],eye:"#172b3b",pupil:["#ecede8",.14],plant:"#4e776e"});
  pave("#b3c9c1");
  wrap(.12,.24,.018,m.deep);
  wrap(0,h-.20,.20,m.lagoon,"Tropical oceanarium shell");
  wrap(.27,.27,h-.075,m.white);
  wrap(.32,.061,h+.145,m.cyan);
  round(13.1,7.7,1.31,.42,0,h+.174,z-.20,m.deep,"Set-back roof bulkhead");
  for(const s of [-1,1]) {
    for(const x of [4.92,6.31,7.64]) {
      pane(1.23,1.57,s*x,1.70,f+.048,m.deep,m.glass,m.cyan);
      box(1.30,.096,.20,s*x,.84,f+.068,m.white);
    }
    for(const dz of [-3.66,-1.89,-.12,1.65,3.42])pane(1.56,1.13,s*(w/2+.026),2.0,z+dz,m.deep,m.glass,m.cyan,s*Math.PI/2);
    board(s<0?recipe.signText:"AQUARIUM",3.96,.67,s*6.26,3.38,f+.079,m.deep,"#bdf4df");
    for(const dz of [-2.15,1.26])vents(h+.19,s*4.59,z+dz,m.deep,m.steel);
  }
  // The entrance is a walk-up shark mouth, not a shark printed on a box.
  // Two piers support the hollow ring; the closed lobby doors sit behind it.
  for(const p of recipe.viceLandmark.piers)
    round(p.w,p.d,.32,1.38,p.x,.045,p.z,m.steel,"Shark jaw abutment");
  for(const p of recipe.viceLandmark.obstacles)planter(p,m.deep,m.sand,m.plant);
  const jf=f+2.70, cy=2.64;
  const ring=(z,rx,ry,insideW,insideH,depth,name)=>{
    const ell=(a,xx,yy)=>[Math.cos(a)*xx,Math.sin(a)*yy];
    const N=18;
    for(let i=0;i<N;i++){
      const a=2*Math.PI*i/N, b=2*Math.PI*(i+1)/N;
      const top=Math.sin((a+b)*.5)>0;
      face([ell(a,rx,ry),ell(b,rx,ry),ell(b,insideW,insideH),ell(a,insideW,insideH)],
        depth,0,cy,z,top?(i%3===1?m.steel:m.slate):m.belly,name);
    }
  };
  ring(f+.17,3.72,2.47,2.41,1.82,2.38,"Shark head tunnel");
  ring(jf-.32,3.53,2.35,2.58,1.87,.32,"Faceted shark muzzle");
  for(const s of [-1,1]) {
    const e=[[s*3.07,2.75],[s*4.63,2.53],[s*4.07,3.37],[s*3.12,3.70]];
    face(e,.86,0,0,f+.31,m.slate,"Shark pectoral fin");
    const x=s*2.84;
    face([[-.25,-.09],[-.17,.19],[.12,.25],[.28,.08],[.15,-.14],[-.10,-.18]],
      .084,x,3.84,jf-.037,m.eye,"Shark eye");
    box(.122,.108,.05,x-.048,3.91,jf+.048,m.pupil);
    box(.40,.061,.065,s*3.39,3.14,f+1.49,m.deep,"Gill slit");
    box(.43,.061,.065,s*3.39,3.34,f+1.49,m.deep);
  }
  // The tall hooked fin points out of the roofline even from the side.
  face([[-.90,4.60],[-.65,5.94],[.59,6.90],[.34,5.93],[1.43,4.64]],
    .79,0,0,f+.71,m.slate,"Shark dorsal fin");
  for(let i=0;i<9;i++){
    const x=(i-4)*.543;
    const factor=Math.sqrt(1-(x/2.72)**2);
    const top=cy+1.87*factor,bottom=cy-1.87*factor;
    face([[x-.20,top+.03],[x+.21,top+.03],[x+.014,top-.45]],.16,0,0,jf-.075,m.tooth,"Upper shark tooth");
    face([[x-.17,bottom-.06],[x+.19,bottom-.06],[x-.033,bottom+.30]],.16,0,0,jf-.072,m.tooth,"Lower shark tooth");
  }
  round(5.75,2.94,.49,.14,0,.034,f+1.68,m.belly,"Shark mouth boarding ramp");
  box(4.75,.055,2.63,0,.176,f+1.35,m.deep);
  box(4.24,2.91,.20,0,1.68,f+.07,m.mouth);
  for(const x of [-1.28,0,1.28])pane(1.20,2.53,x,1.55,f+.20,m.ink,m.glass,m.cyan);
  box(3.67,.064,.10,0,3.00,f+.18,m.cyan);
  return g;
}

function socialClub(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,w,z,h,box,round,face,label,board,wrap,pave,tiles,pane,arch,beam,taper,vents}=k;
  const m=k.material({coral:"#d77e74",cream:"#f2dbb2",yellow:"#efd07d",yellowDark:"#c9a963",
    brick:"#ab574d",jade:"#368075",turq:"#70beaa",sea:"#417e87",shade:"#384c57",
    glass:["#516671",.12],gold:"#cda76d",warm:["#ffc77c",.50],iron:"#37534c",
    soil:"#6c4e42",terra:"#b47a5b",leaf:"#5b805a",pink:["#f39b99",.51]});
  const tile=tiles("#b75947");
  pave("#c8ae83");
  wrap(.10,.20,.044,m.brick);
  wrap(0,h-.21,.20,m.coral,"Coral social-club shell");
  wrap(.21,.19,h-.06,m.cream,"Projecting cornice");
  wrap(.14,.052,h+.128,m.jade);
  for(const s of [-1,1]) {
    box(.14,4.85,.15,s*5.34,2.65,f+.052,m.cream);
    for(const dz of [-2.38,-.28,1.80]) pane(1.22,1.36,s*(w/2+.034),4.12,z+dz,m.cream,m.glass,m.warm,s*Math.PI/2);
  }
  const cx=[-3.40,0,3.40];
  const balconyZ=f+.63;
  box(10.54,.16,1.47,0,3.25,balconyZ,m.jade,"Wrought-iron street balcony");
  box(10.53,.079,.08,0,4.14,balconyZ+.70,m.iron);
  box(10.40,.059,.068,0,3.60,balconyZ+.70,m.iron);
  for(let i=0;i<29;i++){
    const x=(i-14)*.357;
    box(.037,.84,.052,x,3.732,balconyZ+.70,m.iron);
    if(i%3===1) {
      const ornament=box(.172,.172,.045,x,3.78,balconyZ+.744,m.gold);
      ornament.rotation.z=Math.PI/4;
    }
  }
  for(const x of cx) {
    arch(1.63,1.56,x,3.36,f+.041,.086,m.cream,"Upper French doors");
    arch(1.43,1.41,x,3.39,f+.136,.063,m.jade);
    arch(1.16,1.22,x,3.48,f+.202,.027,m.glass);
    box(.053,1.26,.041,x,4.10,f+.244,m.jade);
    for(const s of [-1,1]) {
      box(.28,1.19,.069,x+s*.92,4.06,f+.127,m.turq);
      for(let i=0;i<7;i++)box(.23,.027,.041,x+s*.92,3.64+i*.135,f+.181,m.jade);
    }
  }
  const rowZ=recipe.viceLandmark.columns[0].z;
  for(const p of recipe.viceLandmark.columns) {
    box(p.w,2.49,p.d,p.x,1.30,p.z,m.yellow,"Loggia column");
    box(p.w+.12,.16,p.d+.12,p.x,.17,p.z,m.brick);
    box(p.w+.17,.15,p.d+.16,p.x,2.52,p.z,m.cream);
  }
  for(const x of cx){
    // Thick arches modeled as a light lintel above a clear walking passage.
    const radius=1.49, span=11;
    for(let i=0;i<span;i++){
      const a=i*Math.PI/span,b=(i+1)*Math.PI/span;
      const point=(angle,r)=>[Math.cos(angle)*r,Math.sin(angle)*r];
      face([point(a,radius),point(b,radius),point(b,radius-.18),point(a,radius-.18)],
        .24,x,1.18,rowZ-.10,i%3===1?m.cream:m.yellow,"Open arcade arch");
    }
  }
  box(10.96,.47,1.89,0,2.86,2.38,m.yellowDark);
  box(11.02,.13,1.98,0,3.126,2.38,m.cream);
  const roof=box(11.38,.15,1.08,0,3.16,3.25,tile,"Tiled loggia canopy");
  roof.rotation.x=.29;
  box(11.41,.075,.11,0,3.01,3.76,m.brick);
  for(const dx of [-3.40,0,3.40]) {
    box(.25,.135,.28,dx,2.577,rowZ-.23,m.warm);
    if(dx===0)pane(1.92,2.18,0,1.20,f+.076,m.jade,m.glass,m.turq);
    else pane(2.04,1.24,dx,1.54,f+.082,m.cream,m.glass,m.turq);
  }
  box(1.96,.09,.37,-3.40,.96,f+.20,m.jade,"Cafecito window ledge");
  label("CAFECITO",1.63,.225,-3.40,2.29,f+.17);
  board(recipe.signText,4.61,.61,0,5.21,f+.123,m.jade,"#fff2c6");
  box(4.15,.052,.042,0,4.87,f+.20,m.pink);
  // Outside domino tables only. No enterable rooms or minigame.
  for(const {w,d,x,z} of recipe.viceLandmark.dominoTables) {
    box(w,.084,d,x,.77,z,m.jade,"Patio domino table");
    for(const s of [-1,1]) {
      box(.10,.72,.10,x+s*.37,.384,z+.37,m.iron);
      box(.10,.72,.10,x+s*.37,.384,z-.37,m.iron);
      const chairZ=z+s*.74;
      box(.42,.057,.42,x,.432,chairZ,m.yellowDark);
      box(.43,.405,.063,x,.637,chairZ+s*.183,m.iron);
    }
    for(let i=0;i<6;i++) {
      const tile=box(.064,.025,.136,x+(i-2.5)*.106,.823,z+(i%2)*.12,m.cream);
      tile.rotation.y=i%2?-.43:.17;
      box(.018,.008,.018,x+(i-2.5)*.106,.839,z+(i%2)*.12+.031,m.shade);
    }
  }
  for(const x of [-5.64,5.64]) {
    taper(.29,.36,.39,x,.052,5.53,m.terra,8);
    taper(.36,.29,.06,x,.426,5.53,m.soil,8);
    for(const s of [-1,0,1])beam([x,.51,5.53],[x+s*.27,.99,5.56+s*.15],.14,.15,m.leaf);
    vents(h+.15,x*.70,z-1.66,m.brick,m.cream);
  }
  return g;
}
function bowling(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,w,d,h,z,box,round,face,label,board,wrap,pave,pane,beam,taper,vents}=k;
  const m=k.material({blue:"#426d7d",dusk:"#2d4155",ink:"#242d42",gray:"#a3acaf",
    coral:"#dd6e64",cream:"#e8dcbd",chrome:"#bdbcb0",glass:["#476a7c",.15],
    turquoise:["#78f6cc",.72],pink:["#ff858e",.74],lemon:["#ffd273",.62],
    tire:"#343647",white:"#f7e7ce",red:"#ba434f"});
  pave("#a9b2ae");
  wrap(.09,.28,.04,m.dusk);
  wrap(0,h-.28,.28,m.blue,"Wide bowling hall");
  wrap(.15,.17,1.02,m.dusk);
  const fold=w/4;
  for(let i=0;i<4;i++){
    const x=(i-1.5)*fold,wd=fold/2;
    const profile=[[-wd,0],[-wd,.09],[wd,.70],[wd,0]];
    face(profile,d+.33,x,h-.071,z-d/2-.165,i%2?m.gray:m.chrome,"Folded bowling hall roof");
    const wt=Math.hypot(fold,.61);
    const cap=box(wt,.114,d+.53,x,h+.29,z,m.dusk);
    cap.rotation.z=Math.atan2(.61,fold);
    box(.095,.26,d+.53,x+wd,h+.63,z,m.gray);
  }
  for(const s of [-1,1]) {
    for(const x of [4.93,6.37,7.80]){
      pane(1.19,.79,s*x,1.89,f+.101,m.dusk,m.glass,m.turquoise);
      box(1.28,.09,.18,s*x,1.45,f+.106,m.cream);
    }
    for(const dz of [-2.97,-.94,1.09,3.12]) pane(1.33,.59,s*(w/2+.049),2.48,z+dz,m.ink,m.glass,m.lemon,s*Math.PI/2);
  }
  // Long Googie canopy and a small arrow in the sign face point to the doors.
  face([[-4.45,0],[-3.71,.58],[2.96,.60],[4.92,1.12],[4.06,.19]],
    1.66,0,2.48,f+.083,m.coral,"Googie boomerang canopy");
  beam([-4.43,2.53,f+1.80],[4.12,2.71,f+1.80],.062,.080,m.pink);
  beam([3.10,3.05,f+1.80],[4.92,3.60,f+1.80],.062,.080,m.turquoise);
  box(4.25,2.23,.19,0,1.24,f+.074,m.ink);
  for(const x of [-1.55,-.51,.51,1.55])pane(.99,2.13,x,1.24,f+.20,m.cream,m.glass,m.turquoise);
  label("LANES",2.22,.38,0,2.84,f+1.77,"#fff2cb");
  box(5.17,.09,1.63,0,.087,f+.89,m.cream);
  const p=recipe.viceLandmark.signBase;
  round(p.w,p.d,.18,.32,p.x,.042,p.z,m.dusk);
  taper(.24,.19,2.40,p.x,.34,p.z,m.gray,10,"Bowling sign pylon");
  const pin=[[.27,0],[.52,.14],[.64,.71],[.54,1.30],[.33,1.82],[.26,2.11],[.29,2.31],[.39,2.62],[.34,2.92],[.18,3.08],[.07,3.15]];
  for(let i=1;i<pin.length;i++) {
    const [[a,y],[b,yy]]=[pin[i-1],pin[i]];
    taper(a,b,yy-y,p.x,2.60+y,p.z,i===6||i===8?m.red:m.white,14,"Oversized bowling pin");
  }
  const sz=p.z+.49;
  face([[-1.99,-.44],[-1.60,.49],[1.83,.54],[2.27,-.15],[1.60,-.58]],
    .20,p.x+.55,2.45,sz,m.ink,"Roadside bowling marquee");
  label(recipe.signText,3.44,.321,p.x+.60,2.52,sz+.22,"#fff0c3");
  label("BOWLING",2.05,.208,p.x+.54,2.12,sz+.224,"#86f5dc");
  for(let i=0;i<9;i++) box(.079,.074,.071,p.x-1.03+i*.384,2.88,sz+.21,i%2?m.pink:m.lemon);
  for(const x of [-4.3,4.3]){
    for(const s of [-1,1])box(.079,.012,2.32,x+s*.96,.065,f+2.63,m.cream);
    box(1.92,.012,.075,x,.066,f+1.47,m.cream);
  }
  vents(h+.18,4.5,z-2.93,m.ink,m.gray);
  return g;
}

function chapel(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,x,w,d,h,z,front:f,back,box,round,face,label,board,wrap,pave,tiles,pane,arch,beam,taper}=k;
  const m=k.material({cream:"#ede0c0",ivory:"#fcf0d0",stucco:"#d4bd96",stone:"#b89977",
    roof:"#9e4c42",gable:"#af5e4b",walk:"#d0ad86",earth:"#8c7455",grass:"#7f8a59",
    wood:"#664d3e",dark:"#453f3c",ocean:["#4b797c",.16],shine:["#fac591",.45],
    brass:"#b99358",gray:"#adae98",iron:"#484b3f",sage:"#506a4f",leaf:"#71875b"});
  pave("#c6b797");
  const tiled=tiles("#a75945");
  wrap(.13,.23,.028,m.stone,"Chapel plinth");
  wrap(0,h-.20,.20,m.cream,"Spanish Revival nave");
  wrap(.16,.13,h-.13,m.ivory);
  const roofRise=1.62;
  face([[-w/2,0],[w/2,0],[0,roofRise]],d,x,h-.055,back,m.gable,"Nave gable");
  const angle=Math.atan2(roofRise,w/2);
  for(const s of [-1,1]) {
    const roof=box(Math.hypot(w/2,roofRise)+.29,.158,d+.62,x+s*w/4,h+roofRise*.50+.057,z,tiled,"Clay tile roof");
    roof.rotation.z=-s*angle;
    for(const dz of [-2.89,.03,2.73]) {
      const wx=x+s*(w/2+.041),wy=1.41;
      arch(.87,1.86,wx,wy,z+dz,.061,m.stone,"Arched chapel window",s*Math.PI/2);
      arch(.65,1.67,wx+s*.066,wy+.077,z+dz,.052,m.ocean,"Colored chapel glass",s*Math.PI/2);
      box(.051,1.27,.045,wx+s*.123,wy+.69,z+dz,m.ivory);
    }
    box(1.01,.12,d+.57,x+s*(w/2-.31),h-.008,z,m.roof);
  }
  box(.23,.13,d+.56,x,h+roofRise+.108,z,m.roof);
  arch(2.46,3.27,x,.12,f+.031,.17,m.ivory,"Scalloped chapel entry");
  arch(1.88,2.78,x,.163,f+.207,.08,m.wood,"Closed double wooden doors");
  box(.055,2.36,.054,x,1.37,f+.308,m.dark);
  for(const s of [-1,1]){
    for(const dx of [.20,.46,.72])box(.027,1.91,.035,x+s*dx,1.25,f+.301,m.gable);
    box(.071,.18,.078,x+s*.21,1.29,f+.318,m.brass);
    box(.111,.31,.17,x+s*1.53,2.17,f+.19,m.shine);
  }
  round(3.05,1.08,.17,.12,x,.035,f+.35,m.stone,"Chapel steps");
  round(2.83,.66,.17,.09,x,.15,f+.25,m.ivory);
  const circle=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6),Math.sin(i*Math.PI/6)]);
  face(circle.map(([u,v])=>[u*.55,v*.55]),.069,x,4.55,f+.039,m.ivory,"Rose window surround");
  face(circle.map(([u,v])=>[u*.43,v*.43]),.049,x,4.55,f+.112,m.ocean,"Rose window");
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    beam([x,4.55,f+.168],[x+.42*Math.cos(a),4.55+.42*Math.sin(a),f+.168],.055,.047,m.stucco);
  }
  const cross=(x,y,z,w,h,m,name)=>{
    box(w*.24,h,.16,x,y+h/2,z,m,name);
    box(w,h*.18,.16,x,y+h*.64,z,m);
  };
  cross(x,h+roofRise+.126,f-.06,.64,.94,m.brass,"Nave ridge cross");

  const t=recipe.viceLandmark.tower, towerFront=t.z+t.d/2;
  box(t.w,6.40,t.d,t.x,3.24,t.z,m.cream,"Chapel bell tower");
  for(const yy of [.23,3.82,4.57,6.42])box(t.w+.19,.14,t.d+.20,t.x,yy,t.z,m.stone);
  for(const s of [-1,1]){
    arch(1.08,1.37,t.x+s*(t.w/2+.031),4.85,t.z,.087,m.ivory,"Bell tower side arch",s*Math.PI/2);
    arch(.86,1.22,t.x+s*(t.w/2+.13),4.87,t.z,.047,m.dark,"Bell tower recess",s*Math.PI/2);
  }
  arch(1.52,1.53,t.x,4.78,towerFront+.032,.086,m.ivory,"Open-looking belfry arch");
  arch(1.22,1.39,t.x,4.79,towerFront+.127,.054,m.dark);
  beam([t.x,6.05,towerFront+.212],[t.x,5.60,towerFront+.212],.095,.09,m.brass);
  taper(.39,.26,.31,t.x,5.26,towerFront+.203,m.brass,10,"Belfry bell");
  taper(.43,.38,.077,t.x,5.194,towerFront+.203,m.brass,10);
  taper(.078,.065,.12,t.x,5.12,towerFront+.204,m.dark,8);
  round(2.48,2.63,.26,.13,t.x,6.40,t.z,m.roof);
  taper(1.37,.987,.31,t.x,6.52,t.z,m.roof,8,"Terracotta cupola base");
  taper(.99,.68,.43,t.x,6.82,t.z,m.roof,8);
  taper(.69,.15,.51,t.x,7.24,t.z,m.gable,8,"Terracotta cupola");
  cross(t.x,7.72,t.z,.59,.85,m.brass,"Tower cross");
  board(recipe.signText,2.85,.35,t.x-.26,1.68,towerFront+.108,m.stucco,"#48382f");

  // Real gaps in short courtyard and cemetery walls, with no giant lot collider.
  const wall=(p,cemetery)=>{
    const {w,d,x,z}=p;
    box(w,cemetery?.71:.87,d,x,cemetery?.40:.48,z,m.stucco,"Low stone enclosure");
    box(w+.09,.075,d+.09,x,cemetery?.782:.948,z,m.ivory);
    if(d>1.0)for(let zz=z-d/2+.48;zz<z+d/2-.11;zz+=.64)
      box(.025,.28,.38,x+w/2+.009,.40,zz,m.stone);
  };
  recipe.viceLandmark.courtWalls.forEach(p=>wall(p,false));
  recipe.viceLandmark.cemeteryWalls.forEach(p=>wall(p,true));
  box(5.51,.019,9.21,6.28,.053,2.02,m.grass,"Cemetery greensward");
  box(1.62,.023,9.18,6.25,.068,2.15,m.walk,"Graveyard path");
  box(2.30,.018,5.72,x,.054,5.48,m.walk,"Chapel court walk");
  for(let i=0;i<11;i++) box(2.31,.012,.028,x,.066,2.85+i*.515,m.earth);
  for(const [i,p] of recipe.viceLandmark.graves.entries()){
    box(p.w,.11,p.d,p.x,.13,p.z,m.stone);
    box(p.w-.09,.071,p.d-.12,p.x,.216,p.z,m.gray);
    const nz=p.z-p.d*.32;
    if(i%3===1)cross(p.x,.248,nz,.42,.69,m.gray,"Cemetery cross");
    else arch(.52,.65,p.x,.25,nz-.09,.16,m.gray,"Weathered headstone");
    if(i%2===0) box(.16,.067,.14,p.x+.09,.28,p.z+.15,m.sage);
  }
  for(const [tx,tz] of [[-6.42,4.43],[.20,4.83],[8.55,-1.78],[8.57,4.34]]) {
    taper(.105,.08,1.81,tx,.05,tz,m.wood,7);
    taper(.50,.25,.64,tx,1.42,tz,m.sage,7);
    taper(.40,.035,1.37,tx,1.86,tz,m.leaf,7,"Court cypress");
  }
  return g;
}

const builders={badInfluence:nightclub,matineeVice:cinema,deepEndAquarium:aquarium,
  clubMarea:socialClub,splitDecisionLanes:bowling,santaPalomaChapel:chapel};

export function buildViceLandmark(recipe,textures=[]) {
  return builders[recipe.viceLandmarkKey](recipe,textures);
}
