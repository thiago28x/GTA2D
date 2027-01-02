import * as THREE from "three";
import { createGroundPad, createWorldBox, createWorldPolygonPrism } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial, createShingleTexture } from "../textures.js";
import { createSignLettering } from "../world-sign.js";
import { viceLandmarkGroundShells } from "../../shared/vice-landmarks.js";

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
  const label=(value,w,h,x,y,z,color="#fff1cf",yaw=0,face=recipe.viceLandmark.signFace)=>{
    const mesh=add(createSignLettering(value===recipe.signText?(recipe.shopSignText??value):value,w,h,{color,depth:.026,compact:true,face}),x,y,z,value);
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
  return {g,w,d,h,x,z,front,back,box,prism,round,face,label,board,wrap,pave,tiles,pane,arch,beam,taper,planter,vents,material};
}

// A faceted roof from cross sections [x, rearZ, frontZ, rearLift, frontLift].
// The hard folds, overhang and colored fascia stay legible at gameplay size.
function foldRoof(prism, sections, floor, thick, material, follow = true, name = "") {
  for(let i=1;i<sections.length;i++){
    const [ax,ab,af,ar,al]=sections[i-1], [bx,bb,bf,br,bl]=sections[i];
    const slab=prism([[ax,ab],[bx,bb],[bx,bf],[ax,af]],thick,0,floor,0,material,name);
    const pts=slab.geometry.getAttribute("position");
    for(let j=0;j<pts.count;j++){
      const t=(pts.getX(j)-ax)/(bx-ax);
      const back=THREE.MathUtils.lerp(ab,bb,t),front=THREE.MathUtils.lerp(af,bf,t);
      const u=Math.max(0,Math.min(1,(pts.getZ(j)-back)/(front-back)));
      const lift=THREE.MathUtils.lerp(THREE.MathUtils.lerp(ar,br,t),THREE.MathUtils.lerp(al,bl,t),u);
      const y=pts.getY(j);
      pts.setY(j,y+lift*(follow?1:y/thick));
    }
    pts.needsUpdate=true;slab.geometry.computeVertexNormals();
  }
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

function velvetHour(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,back,h,z,box,round,face,label,wrap,pave,pane,taper,beam,planter,vents}=k;
  const {rotunda:l,entryX:ex,obstacles}=recipe.viceLandmark;
  const c=k.material({plum:"#492b47",charcoal:"#352541",ribbon:"#864264",cream:"#f3d1a6",
    pearl:"#ffebc4",sand:"#c49d80",soft:"#9f6d80",shadow:"#473653",jam:"#753950",
    window:["#6f5372",.09],glass:["#584d68",.12],lilac:["#ae83af",.14],
    rose:["#dd98a8",.20],violet:["#bb96c7",.24],honey:["#e6b191",.23],
    blush:["#eeafaa",.28],warm:["#ffe2a4",.46],amber:"#ceaa79",
    tile:"#b9868a",carpet:"#92445e",earth:"#664957",leaf:"#668677"});
  pave("#ae9fa2");

  // A low stucco wing meets a tall glass-block rotunda. Cream eyebrows
  // trace the curve in daylight, rather than relying on a black box and neon.
  wrap(.10,.18,.03,c.charcoal);
  wrap(0,h-.16,.16,c.plum,"Low plum masonry wing");
  wrap(.14,.23,h-.16,c.cream,"Masonry wing edge");
  wrap(.17,.078,h+.031,c.pearl);
  for(const [i,x] of [-5.35,-4.32,-3.29,-2.26,-1.23].entries()){
    box(.165,3.28,.18,x,1.92,f+.065,c.soft);
    box(.063,2.35,.053,x,2.15,f+.172,i%2?c.amber:c.blush);
  }
  const name=recipe.shopSignText??recipe.signText;
  const wingSignZ=f+.145;
  box(3.12,.56,.116,-3.58,2.99,wingSignZ,c.charcoal);
  label("DANCING",2.61,.309,-3.58,2.995,wingSignZ+.076,"#f4c6a0",0,"decoCondensed");
  pane(1.01,2.08,-4.61,1.16,back-.068,c.charcoal,c.glass,null,Math.PI);
  vents(h+.13,-4.21,z-1.59,c.charcoal,c.soft);

  const lf=l.z+l.d/2, rad=l.r;
  const ring=(extra,thick,y,mat,name)=>
    round(l.w+extra,l.d+extra,rad+.5*extra,thick,l.x,y,l.z,mat,name);
  ring(.12,.30,.031,c.jam,"Dark terrazzo plinth");
  ring(0,3.45,.24,c.cream,"Cream curved ground-floor shell");
  ring(.24,.27,2.95,c.ribbon,"Curved, wine-red entrance frieze");
  ring(.16,.062,3.19,c.amber);
  ring(.14,.27,3.263,c.pearl,"Projecting streamline eyebrow");
  ring(0,2.03,3.53,c.lilac,"Curved glass-block ballroom");
  ring(.21,.11,3.54,c.sand);
  ring(.28,.27,5.45,c.cream);
  ring(.33,.060,5.685,c.pearl);
  ring(.04,.272,5.734,c.plum,"Rounded opaque roof parapet");
  round(5.84,4.85,1.75,.45,l.x-.02,5.98,l.z-.31,c.soft,"Clerestory roof setback");
  round(5.91,4.92,1.785,.15,l.x-.02,6.37,l.z-.31,c.cream);
  const pattern=[c.rose,c.lilac,c.violet,c.blush,c.lilac,c.honey,c.violet,c.rose];
  const panes=[];
  for(let j=0;j<6;j++)panes.push([l.x+(j-2.5)*.414,lf+.035,0,.398]);
  for(const s of [-1,1]){
    for(let j=0;j<10;j++){
      const a=(j+.5)*Math.PI/20,r=rad+.071;
      const cx=l.x+s*(l.w/2-rad),zz=lf-rad;
      const angle=s*(Math.PI/2-a);
      panes.push([cx+s*r*Math.cos(a),zz+r*Math.sin(a),angle,.409]);
    }
    for(let j=0;j<4;j++){
      const dz=(j-1.5)*.435;
      panes.push([l.x+s*(l.w/2+.038),l.z+dz,s*Math.PI/2,.407]);
    }
  }
  // Each row is thick translucent-looking glass relief, not a printed grid;
  // a quiet pink/amber mosaic can be seen from both the street and the roof.
  for(const [i,[x,zz,a,wd]] of panes.entries()){
    const nX=Math.sin(a),nZ=Math.cos(a);
    for(let j=0;j<5;j++){
      const y=3.78+j*.342;
      const block=box(wd,.313,.105,x,y,zz,pattern[(i*5+j*3+Math.floor(i/3))%pattern.length],"Faceted glass block");
      block.rotation.y=a;
      if((i+j)%3===0){
        const glint=box(wd*.64,.041,.028,x+nX*.060,y+.090,zz+nZ*.060,c.pearl);
        glint.rotation.y=a;
      }
    }
  }
  // Tall fluted fin intercepts the curving glass and gives the club a civic-
  // scale profile without raising the dim service volume or widening its lot.
  const finX=l.x-2.50, finZ=lf-.57;
  const fin=[
    [-.75,.16], [.58,.16], [.58,6.13], [.43,6.74], [.21,7.18],
    [-.11,7.61], [-.40,7.71], [-.65,7.55], [-.75,7.25],
  ];
  face(fin,.51,finX,0,finZ,c.cream,"Curving Deco eyebrow fin");
  face(fin.map(([x,y])=>[x*.83,y*.995]),.171,finX,0,finZ+.428,c.pearl,"Carved cream fin reveal");
  for(const [i,x] of [-.38,-.08,.22].entries())
    box(.081,4.22-i*.28,.081,finX+x,4.71-i*.09,finZ+.632,i===0?c.jam:c.amber);
  box(.58,.143,.37,finX-.098,7.585,finZ+.21,c.jam);

  // Marquee projects where the front turns towards the sidewalk. It carries
  // a real editable Bézier script, brought forward under its amber soffit.
  const canopyZ=lf+.59;
  round(5.34,1.55,.70,.30,ex,2.71,canopyZ,c.jam,"Crescent entrance marquee");
  round(5.51,1.63,.738,.139,ex,2.989,canopyZ,c.pearl);
  round(5.53,1.65,.744,.044,ex,2.715,canopyZ,c.warm);
  round(5.46,1.58,.725,.072,ex,3.11,canopyZ,c.cream);
  const plateZ=canopyZ+.775;
  box(4.28,.804,.137,ex+.06,3.05,plateZ,c.jam,"Wine-red script signboard");
  box(4.26,.047,.17,ex+.06,3.454,plateZ,c.cream);
  box(4.26,.047,.17,ex+.06,2.65,plateZ,c.cream);
  label(name,4.02,.695,ex+.06,3.053,plateZ+.084,"#ffe0b1",0,"electricScript");
  for(const s of [-1,1]){
    const x=ex+s*1.87;
    box(.193,2.62,.16,x,1.37,lf+.052,c.charcoal);
    box(.127,.601,.148,x,1.844,lf+.149,c.warm);
  }
  box(3.56,2.70,.12,ex,1.41,lf+.035,c.charcoal,"Recessed vestibule");
  for(const dx of [-1.27,-.425,.425,1.27])pane(.790,2.29,ex+dx,1.25,lf+.128,c.jam,c.window,c.warm);
  const queueEnd=lf+1.77;
  box(2.43,.012,1.56,ex,.047,lf+.95,c.carpet,"Compact velvet-rope approach");
  for(const s of [-1,1]){
    const sx=ex+s*1.26,start=lf+.37;
    for(const zz of [start,queueEnd]){
      taper(.104,.098,.034,sx,.041,zz,c.charcoal,8);
      taper(.034,.027,.79,sx,.074,zz,c.amber,8);
    }
    beam([sx,.814,start],[sx,.661,(start+queueEnd)*.5],.042,.042,c.carpet);
    beam([sx,.661,(start+queueEnd)*.5],[sx,.814,queueEnd],.042,.042,c.carpet);
  }
  for(const p of obstacles)planter(p,c.soft,c.earth,c.leaf);
  return g;
}

function cinema(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,back,w,h,z,box,round,label,wrap,pave,pane,face,beam,vents}=k;
  const l=recipe.viceLandmark.lobby, lf=l.z+l.d/2, right=l.x+l.w/2;
  const m=k.material({cream:"#f3d7a5",ivory:"#ffedc3",tan:"#cc9973",shadow:"#a96555",
    copper:"#b45449",coral:"#df6e5f",tile:"#316b73",ink:"#29424d",
    dark:"#64394a",wood:"#593c46",glass:["#4f7677",.11],mint:["#a6e0c9",.26],
    amber:["#ffe2a6",.48],yellow:"#d5a56c",maroon:"#8f3c4e"});
  pave("#bfab88");
  wrap(.10,.27,.028,m.tile);
  wrap(0,h-.26,.26,m.tan,"Compact rear auditorium");
  wrap(.19,.18,h-.038,m.copper,"Auditorium parapet");
  for(const xx of [-5.82,-4.57,-3.32,-2.07,-.82]){
    box(.165,3.71,.19,xx,2.08,f+.063,m.shadow,"Terracotta pilaster");
    box(.22,.087,.213,xx,3.94,f+.08,m.cream);
  }
  for(const [i,x] of [-4.93,-3.34].entries()){
    box(1.10,1.51,.121,x,1.83,f+.119,m.dark,"Framed movie poster");
    box(.88,1.26,.031,x,1.83,f+.19,i?m.coral:m.tile);
    box(.67,.44,.028,x,2.02,f+.213,i?m.cream:m.mint);
    label(i?"NIGHT TIDE":"DOUBLE BILL",.78,.180,x,1.49,f+.235);
  }
  for(const dz of [-2.58,-.72,1.04,2.59])
    box(.13,3.77,.15,-.81-w/2-.042,2.12,z+dz,m.shadow);
  pane(1.08,2.09,-4.13,1.16,back-.062,m.shadow,m.wood,null,Math.PI);
  vents(h+.13,-3.51,z-1.46,m.shadow,m.copper);

  // Cream fluted corner forms the landmark body. The dark auditorium
  // is pushed a storey lower, so the tower actually organizes the volume.
  round(l.w,l.d,l.r,l.h-.18,l.x,.17,l.z,m.cream,"Masonry corner lobby");
  round(l.w+.11,l.d+.11,l.r+.055,.18,l.x,.028,l.z,m.tile);
  round(l.w+.20,l.d+.19,l.r+.10,.37,l.x,l.h-.18,l.z,m.ivory,"Tall Deco cornice");
  round(l.w+.21,l.d+.21,l.r+.105,.061,l.x,l.h+.125,l.z,m.coral);
  round(l.w-.21,l.d-.24,l.r-.105,.14,l.x,l.h+.188,l.z,m.copper);
  round(l.w+.075,l.d+.08,l.r+.038,.79,l.x,3.85,l.z,m.glass,"Rounded projection lobby glazing");
  for(const x of [-2.56,-1.63,-.71,.23,1.15,2.10,2.71])
    box(.083,.84,.071,l.x+x,4.22,lf+.063,m.yellow);
  for(const zz of [-1.52,-.48,.57,1.48])
    box(.071,.84,.083,right+.064,4.22,l.z+zz,m.yellow);
  const ft=3.793;
  round(l.w+.11,l.d+.11,l.r+.055,.088,l.x,ft,l.z,m.tile);
  round(l.w+.10,l.d+.10,l.r+.05,.091,l.x,4.65,l.z,m.tile);

  const mw=l.w+.64,md=l.d+.73, r=l.r+.32;
  const mz=lf+.365,sx=right+.32;
  round(mw,md,r,.23,l.x,2.64,l.z,m.tile,"Three-sided theatre canopy");
  round(mw+.07,md+.07,r+.035,.049,l.x,2.861,l.z,m.amber);
  round(mw-.035,md-.035,r-.018,.61,l.x,2.903,l.z,m.coral);
  round(mw+.09,md+.09,r+.045,.135,l.x,3.482,l.z,m.ivory);
  box(5.35,.452,.112,l.x,3.196,mz+.023,m.dark);
  label(recipe.signText,4.89,.388,l.x,3.20,mz+.091,"#ffe5b0");
  box(.109,.44,3.81,sx+.022,3.194,l.z,m.dark);
  label(recipe.signText,3.45,.328,sx+.088,3.195,l.z,"#ffe5b0",Math.PI/2);
  box(3.81,.40,.10,l.x,3.192,l.z-md/2-.022,m.dark);
  label("NOW SHOWING",3.35,.267,l.x,3.19,l.z-md/2-.086,"#ffe5b0",Math.PI);
  for(let i=0;i<13;i++){
    box(.066,.050,.068,l.x+(i-6)*.38,2.711,mz-.086,m.amber);
    if(i<9)box(.068,.050,.066,sx-.084,2.711,l.z+(i-4)*.414,m.amber);
  }
  const ticket=l.x-2.00;
  box(1.64,2.29,.105,ticket,1.30,lf+.057,m.shadow);
  pane(1.32,.77,ticket,1.54,lf+.128,m.tile,m.glass,m.amber);
  for(const s of [-1,1])box(.19,2.31,.41,ticket+s*.83,1.27,lf+.182,m.cream);
  box(1.42,.092,.25,ticket,1.11,lf+.24,m.yellow);
  label("TICKETS",1.17,.181,ticket,2.135,lf+.176);
  for(const x of [-.73,.22,1.17,2.12])
    pane(.899,2.15,l.x+x,1.177,lf+.071,m.tile,m.glass,m.mint);
  for(const zz of [-.64,.47,1.54])pane(.918,1.46,right+.051,1.64,l.z+zz,m.tile,m.glass,m.mint,Math.PI/2);
  box(3.94,.015,1.32,l.x+.67,.047,lf+.57,m.tan,"Street lobby approach");

  // Original picture-palace pylon, with heavy stepped masonry and a small
  // sun fan carved into the crown. Its silhouette works even without text.
  const px=right-1.40,pz=lf-.73,tz=pz+.13;
  round(2.82,1.86,.39,2.88,px,4.35,pz,m.copper,"Stepped pylon shoulders");
  round(2.04,1.81,.33,3.79,px,4.25,pz+.026,m.cream,"Masonry pylon center");
  round(1.51,1.61,.27,4.21,px,4.30,pz+.11,m.coral,"Tall Deco blade");
  round(1.17,1.52,.228,.288,px,8.49,pz+.13,m.ivory);
  for(const s of [-1,1]){
    box(.134,3.07,1.37,px+s*.81,6.31,pz+.178,m.ivory);
    box(.124,2.29,1.11,px+s*1.13,5.89,pz+.233,m.cream);
    box(.110,2.94,.054,px+s*.635,6.31,tz+.843,m.amber);
  }
  box(.878,2.87,.097,px,6.12,tz+.830,m.tile);
  [..."CINEMA"].forEach((ch,i)=>label(ch,.59,.345,px,7.273-i*.454,tz+.891,"#ffebc6"));
  const disk=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6)*.256,Math.sin(i*Math.PI/6)*.256]);
  face(disk,.029,px,8.047,tz+.825,m.ivory,"Rising sun crown");
  for(const a of [.25,.785,1.57,2.35,2.89])
    beam([px+Math.cos(a)*.21,8.038+Math.sin(a)*.19,tz+.864],
      [px+Math.cos(a)*.37,8.038+Math.sin(a)*.36,tz+.864],.043,.050,m.yellow);
  return g;
}

function aquarium(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,h,z,box,round,prism,face,label,wrap,pave,pane,beam,planter}=k;
  const spec=recipe.viceLandmark,t=spec.tankWing,e=spec.entryRecess;
  const m=k.material({ivory:"#f4e8cd",limestone:"#d7d4b6",sand:"#d7c3a1",slate:"#738a8b",
    deep:"#24475e",cobalt:"#226083",blue:"#2a819c",aqua:"#71b8b0",
    glass:["#307a97",.095],topGlass:["#4fa9b7",.105],navy:"#264968",
    bright:["#9dd4c8",.25],ambient:["#fde1a6",.32],plaque:"#387b8c",
    fish:"#9cc8bb",reef:"#397078",soil:"#536f68",plant:"#628d74"});
  pave("#bdc9b9");
  const doorZ=f-e.d;
  for(const p of viceLandmarkGroundShells(spec)){
    box(p.w,h-.14,p.d,p.x,h*.5+.039,p.z,m.limestone,"Rear gallery and entry walls");
  }
  wrap(.24,.20,h-.129,m.ivory,"Low limestone entry gallery");
  wrap(.13,.099,h+.059,m.aqua);
  box(3.69,.012,3.68,e.x,.044,f+.929,m.sand,"Level street approach to recessed doors");
  for(const s of [-1,1]){
    box(.070,.012,3.58,e.x+s*1.94,.046,f+.915,m.blue);
    box(.18,2.56,.17,e.x+s*1.82,1.409,doorZ+.121,m.deep);
  }
  for(const dx of [-1.24,-.42,.42,1.24])
    pane(.794,2.43,e.x+dx,1.305,doorZ+.135,m.deep,m.glass,m.ambient);
  // One genuinely supported, rounded streamline canopy. Keep the approach
  // clear under the horizontal soffit and avoid the disconnected wave panels.
  const canopyBack=doorZ-.20, canopyFront=f+1.60;
  const canopyDepth=canopyFront-canopyBack, canopyZ=(canopyFront+canopyBack)/2;
  round(5.24,canopyDepth,.40,.145,e.x,2.95,canopyZ,m.deep,"Continuous entry soffit");
  round(5.34,canopyDepth+.10,.44,.095,e.x,3.092,canopyZ,m.ivory,"Rounded limestone canopy");
  round(5.10,canopyDepth-.08,.38,.042,e.x,3.185,canopyZ,m.aqua,"Sea-glass edge");
  box(3.59,.66,.11,e.x,3.52,f+.088,m.deep);
  label(recipe.signText,3.32,.321,e.x,3.624,f+.158,"#e7f3d9");
  label("AQUARIUM",2.20,.165,e.x,3.359,f+.158,"#b7e2d0");

  const tf=t.z+t.d/2,tr=t.x+t.w/2;
  round(t.w+.08,t.d+.08,t.r+.04,.31,t.x,.033,t.z,m.deep);
  round(t.w,t.d,t.r,3.25,t.x,.339,t.z,m.cobalt,"Curved oceanarium pavilion");
  round(t.w+.07,t.d+.078,t.r+.037,2.63,t.x,.755,t.z,m.glass,"Tall curved tank glass");
  round(t.w+.084,t.d+.09,t.r+.043,.48,t.x,2.924,t.z,m.topGlass);
  round(t.w+.137,t.d+.145,t.r+.071,.17,t.x,.67,t.z,m.aqua);
  round(t.w+.149,t.d+.153,t.r+.078,.15,t.x,3.344,t.z,m.aqua);
  const post=(x,zz,rot)=>{
    const o=box(.088,2.57,.065,x,2.055,zz,m.navy);o.rotation.y=rot;
  };
  for(const dx of [-2.89,-1.93,-.96,0,.96,1.93,2.89])post(t.x+dx,tf+.063,0);
  for(const dz of [-2.10,-1.19,-.22,.75,1.70,2.26])post(tr+.062,t.z+dz,Math.PI/2);
  for(const a of [Math.PI/8,Math.PI/4,3*Math.PI/8]){
    const r=t.r+.072;
    post(tr-t.r+r*Math.cos(a),tf-t.r+r*Math.sin(a),Math.PI/2-a);
  }
  const fish=[[-.26,0],[-.44,.17],[-.41,-.16],[-.24,-.044],[-.06,-.134],[.27,-.065],[.38,0],[.19,.085],[-.06,.12]];
  for(const [dx,y,sz,s] of [[-2.40,2.10,1.0,1],[-1.74,1.85,.50,1],[-.63,2.58,.70,-1],[.91,2.035,1.36,-1],[2.25,1.94,.63,-1]]){
    face(fish.map(([u,v])=>[u*sz*s,v*sz]),.010,t.x+dx,y,tf+.045,m.fish,"Ceramic fish frit");
  }
  for(const dx of [-2.65,-1.57,-.37,.74,1.81,2.69]){
    face([[-.39,0],[-.19,.25],[-.075,.17],[.055,.41],[.17,.15],[.28,.29],[.37,0]],
      .010,t.x+dx,.83,tf+.048,m.reef,"Decorative reef at sill");
  }

  // An elegant, low-profile Streamline roof: continuous smooth bands follow
  // the rounded tank wing instead of a tall, segmented crest. Each upper band
  // is slightly inset, producing a gentle crown with no open seams or gaps.
  round(t.w+.32,t.d+.32,t.r+.16,.14,t.x,3.48,t.z,m.cobalt,"Continuous cobalt roof fascia");
  round(t.w+.44,t.d+.44,t.r+.22,.065,t.x,3.615,t.z,m.aqua,"Fine sea-glass fascia band");
  round(t.w+.38,t.d+.38,t.r+.19,.17,t.x,3.678,t.z,m.ivory,"Broad limestone roof cap");
  round(t.w+.08,t.d+.08,t.r+.04,.12,t.x,3.845,t.z,m.ivory,"Shallow stepped roof crown");
  round(t.w-.46,t.d-.46,t.r-.23,.068,t.x,3.96,t.z,m.limestone,"Recessed upper coping");
  const stampX=-6.54,stampZ=f+.076;
  box(1.16,.71,.095,stampX,1.74,stampZ,m.plaque,"Small shark tile");
  face([[-.47,-.020],[-.28,.045],[-.17,.091],[-.084,.092],[.067,.247],
    [.055,.092],[.19,.082],[.315,.032],[.457,.152],[.444,-.111],
    [.29,-.026],[.139,-.098],[-.015,-.118],[-.108,-.186],[-.095,-.092],[-.31,-.079]],
    .018,stampX,1.775,stampZ+.057,m.ivory,"Small shark mosaic");
  for(const p of spec.obstacles)planter(p,m.plaque,m.soil,m.plant);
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
  board(recipe.signText,4.61,.74,0,5.24,f+.123,m.jade,"#fff2c6");
  box(4.15,.052,.042,0,4.87,f+.20,m.pink);
  const propGroup=(id,name,px,pz)=>{
    const part=new THREE.Group();
    part.name=name;part.position.set(px,0,pz);part.userData.buildingProp=id;g.add(part);
    return (...meshes)=>{
      for(const mesh of meshes){mesh.position.x-=px;mesh.position.z-=pz;part.add(mesh);}
    };
  };
  // Outside domino tables only. No enterable rooms or minigame.
  for(const [tableIndex,{w,d,x,z}] of recipe.viceLandmark.dominoTables.entries()) {
    const addTable=propGroup(`dominoTable:${tableIndex}`,`Patio domino table ${tableIndex+1}`,x,z);
    addTable(box(w,.084,d,x,.77,z,m.jade,"Patio domino table"));
    for(const s of [-1,1]) {
      addTable(
        box(.10,.72,.10,x+s*.37,.384,z+.37,m.iron),
        box(.10,.72,.10,x+s*.37,.384,z-.37,m.iron),
      );
      const chairZ=z+s*.74,chairSide=s<0?0:1;
      const addChair=propGroup(`dominoChair:${tableIndex}:${chairSide}`,`Patio chair ${tableIndex+1}-${chairSide+1}`,x,chairZ);
      addChair(
        box(.42,.057,.42,x,.432,chairZ,m.yellowDark),
        box(.43,.405,.063,x,.637,chairZ+s*.183,m.iron),
      );
      for(const lx of [-.17,.17])for(const lz of [-.17,.17])
        addChair(box(.06,.39,.06,x+lx,.219,chairZ+lz,m.iron));
    }
    for(let i=0;i<6;i++) {
      const tile=box(.064,.025,.136,x+(i-2.5)*.106,.823,z+(i%2)*.12,m.cream);
      tile.rotation.y=i%2?-.43:.17;
      addTable(tile,box(.018,.008,.018,x+(i-2.5)*.106,.839,z+(i%2)*.12+.031,m.shade));
    }
  }
  for(const [planterIndex,x] of [-5.64,5.64].entries()) {
    const addPlanter=propGroup(`planter:${planterIndex}`,`Patio planter ${planterIndex+1}`,x,5.53);
    addPlanter(
      taper(.29,.36,.39,x,.052,5.53,m.terra,8),
      taper(.36,.29,.06,x,.426,5.53,m.soil,8),
    );
    for(const s of [-1,0,1])addPlanter(beam([x,.51,5.53],[x+s*.27,.99,5.56+s*.15],.14,.15,m.leaf));
    vents(h+.15,x*.70,z-1.66,m.brick,m.cream);
  }
  return g;
}
function bowling(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,back,w,d,h,z,box,round,prism,face,label,wrap,pave,pane,beam,taper,vents}=k;
  const m=k.material({blue:"#368f91",teal:"#30686f",night:"#304c5a",roof:"#6e9f93",
    cream:"#f3deb2",lemon:["#f8cc8c",.28],pink:["#f5a09c",.37],coral:"#e87965",
    coralDeep:"#b6515c",glass:["#367786",.115],frost:["#98d4c6",.26],
    chrome:"#d0c6a7",white:"#f9e6c7",red:"#c24755"});
  pave("#a7b9af");
  wrap(.09,.24,.038,m.teal);
  wrap(0,h-.19,.19,m.blue,"Compact mid-century bowling hall");
  wrap(.137,.104,.57,m.cream,"Enameled storefront base");
  const hip=[
    [-w/2-.42,back-.18,f+.36,1.03,1.66],
    [-w/2-.17,back-.43,f+.56,1.025,1.64],
    [-.16,back-.36,f+.67,.14,.19],
    [w/2+.17,back-.43,f+.56,1.08,1.43],
    [w/2+.42,back-.18,f+.36,1.11,1.44],
  ];
  // Wide and light at the edges, low at the center: the butterfly shape
  // reads before the bowling sign does, even from a roof-level view.
  foldRoof(prism,hip,h-.51,.189,m.teal,false,"Glazed clerestory mass");
  foldRoof(prism,hip,h-.331,.238,m.roof,true,"Butterfly roof");
  const roofEdge=hip.map(([x,b,f,br,fr])=>[x,f-.131,f+.043,fr-.022,fr]);
  foldRoof(prism,roofEdge,h-.285,.166,m.cream,true,"Butterfly roof light edge");
  // Warm angled clerestory band echoes the roof without a neon wash.
  const cf=f+.09;
  for(const side of [-1,1]){
    const dx=side*3.67;
    const shape=[[-3.04,0],[3.04,0],[3.04,.22+Math.max(0,side)*.90],[-3.04,.22+Math.max(0,-side)*1.09]];
    face(shape,.063,dx,h-.31,cf,m.night,"Angled clerestory");
    for(let i=0;i<8;i++){
      const x=dx+(i-3.5)*.73;
      const ht=.18+(side<0?(7-i):(i))*.134;
      box(.064,ht,.048,x,h-.30+ht/2,cf+.078,m.chrome);
    }
  }

  const frontZ=f+2.31,ey=2.80;
  const sweep=[[-5.58,.78],[-2.42,.335],[.09,.0],[3.63,.67],[5.12,1.12],
    [4.61,.65],[3.62,.291],[.09,-.218],[-2.68,.072],[-5.31,.563]];
  face(sweep,2.14,0,ey,f+.167,m.coral,"Deep swept Googie butterfly canopy");
  beam([-5.44,3.365,frontZ],[.10,2.607,frontZ],.078,.069,m.lemon);
  beam([.11,2.606,frontZ],[4.66,3.468,frontZ],.079,.069,m.pink);
  box(6.70,.014,1.98,0,.044,f+1.02,m.cream,"Walk under the angled canopy");

  face([[-3.70,.20],[3.70,.20],[3.70,2.89],[.05,2.33],[-3.70,2.70]],
    .116,0,0,f+.077,m.night,"Butterfly glazing surround");
  face([[-3.46,.255],[3.46,.255],[3.46,2.739],[.05,2.212],[-3.46,2.557]],
    .063,0,0,f+.199,m.glass,"Angled forecourt glazing");
  for(const x of [-3.11,-2.35,-1.51,-.80,.80,1.51,2.35,3.11]){
    const y=x<.05?2.212+(.05-x)*.098:2.212+(x-.05)*.1546;
    box(.061,y-.25,.066,x,(y+.25)/2,f+.281,m.chrome);
  }
  for(const s of [-1,1]){
    pane(.73,1.93,s*.401,1.229,f+.29,m.night,m.glass,m.frost);
    box(.055,.233,.076,s*.284,1.116,f+.431,m.cream);
    const x=s*5.47;
    pane(2.05,.881,x,1.645,f+.074,m.night,m.glass,m.frost);
    box(2.20,.093,.15,x,1.159,f+.085,m.cream);
    for(const dz of [-2.31,-.56,1.15,2.84])pane(1.19,.73,s*(w/2+.035),2.38,z+dz,m.teal,m.glass,m.frost,s*Math.PI/2);
  }
  label("BOWL",1.36,.288,3.83,3.315,frontZ+.031,"#fff0be");

  // A normal roadside identity sign at the parcel edge, not another
  // oversize lawn or a joke structure in front of the entrance.
  const p=recipe.viceLandmark.signBase;
  round(p.w,p.d,.17,.23,p.x,.041,p.z,m.teal);
  taper(.184,.149,2.37,p.x,.25,p.z,m.teal,9,"Sign pylon");
  const pin=[[.22,0],[.43,.18],[.51,.64],[.42,1.13],[.26,1.50],[.22,1.72],[.235,1.93],[.296,2.137],[.230,2.323],[.068,2.40]];
  for(let i=1;i<pin.length;i++) {
    const [[a,y],[b,yy]]=[pin[i-1],pin[i]];
    taper(a,b,yy-y,p.x,2.546+y,p.z,[6,8].includes(i)?m.red:m.white,14,"Bowling-pin sign");
  }
  const sz=p.z+.40;
  face([[-1.57,-.49],[-1.31,.31],[1.23,.47],[1.63,.102],[1.22,-.48]],
    .221,p.x+.688,2.395,sz,m.coralDeep,"Retro roadside sign");
  label(recipe.signText,2.84,.365,p.x+.706,2.493,sz+.241,"#fff0c6");
  label("LANES",1.34,.185,p.x+.677,2.147,sz+.242,"#d4efe0");
  for(const x of [-5.57,5.67]){
    box(2.23,.011,.071,x,.05,f+2.27,m.cream);
    box(.063,.012,.94,x-1.06,.05,f+2.72,m.cream);
    box(.063,.012,.94,x+1.06,.05,f+2.72,m.cream);
  }
  vents(h+.61,4.47,z-2.92,m.teal,m.chrome);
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
  board(recipe.signText,2.85,.43,t.x-.26,1.68,towerFront+.108,m.stucco,"#48382f");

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

const builders={badInfluence:nightclub,velvetHour,matineeVice:cinema,deepEndAquarium:aquarium,
  clubMarea:socialClub,splitDecisionLanes:bowling,santaPalomaChapel:chapel};

export function buildViceLandmark(recipe,textures=[]) {
  return builders[recipe.viceLandmarkKey](recipe,textures);
}
