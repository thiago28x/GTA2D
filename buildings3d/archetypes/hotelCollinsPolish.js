import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createGlowMaterial } from "../props.js";
import { createSignPanel } from "../world-sign.js";

// Collins sells guaranteed sunshine. Its two clock hands are permanently at noon;
// the towel desk and the last pool chair sit in the shade of the tower.
export function buildCollinsPolish(recipe, textures) {
  const group = new THREE.Group();
  group.userData.supportSize = [recipe.hotel?.width ?? 7.6, recipe.hotel?.depth ?? 5];
  const seed = recipe.seed ?? 705;
  const color = createPixelMaterial;
  function mineral(tint, salt) {
    const map = createConcreteTexture(tint, seed + salt);
    textures.push(map);
    return color(map);
  }
  const shell = mineral("#e8d8b7", 1), salmon = mineral("#df9b79", 2);
  const plaza = mineral("#b6a297", 5), tile = color("#647c91");
  const cream = color("#fff0ce"), petrol = color("#35445d"), bronze = color("#b47e52");
  const moss = color("#577656"), green = color("#82a176"), glass = color("#58728b");
  const warm = createGlowMaterial("#f6bf78", { emissive:"#ffd591", intensity:.76 });
  const sea = createGlowMaterial("#638da5", { emissive:"#6387a1", intensity:.17 });
  const lead = color("#525761"), roof = color("#8d8880"), shadow = color("#473d40");
  function box(name, w, h, d, x, y, z, material) {
    const mesh=createWorldBox(w,h,d,material);
    mesh.position.set(x,y,z);
    mesh.name=name; group.add(mesh);
    return mesh;
  }
  function panel(copy,w,h,x,y,z,bg="#34435b",ink="#fff1d1",rear=false) {
    const s=createSignPanel(copy,w,h,{bgColor:bg,textColor:ink,depth:.062});
    s.name=copy;
    s.position.set(x,y,z);
    if(rear) s.rotation.y=Math.PI;
    group.add(s);
  }
  function disc(name,radius,depth,x,y,z,mat) {
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,depth,16),mat);
    mesh.rotation.x=Math.PI/2; mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=true; mesh.name=name; group.add(mesh);
  }

  // Window frames, colored curtains and deep blue panes are hard-edged face
  // quads rather than an oblique texture or hundreds of separately submitted
  // parts. Keep lit panes separate so the existing night-light controller works.
  const paint = { pos:[], col:[], norm:[], ind:[] }, lit={ pos:[], col:[], norm:[], ind:[] };
  const colors = new Map();
  function rect(batch, side, u, y, plane, w, h, tint) {
    if (!colors.has(tint)) colors.set(tint,new THREE.Color(tint));
    const c=colors.get(tint), idx=batch.pos.length/3;
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      const v=u+i*w/2;
      if(side==="front"){batch.pos.push(v,y+j*h/2,plane);batch.norm.push(0,0,1);}
      else if(side==="back"){batch.pos.push(-v,y+j*h/2,plane);batch.norm.push(0,0,-1);}
      else if(side==="right"){batch.pos.push(plane,y+j*h/2,-v);batch.norm.push(1,0,0);}
      else {batch.pos.push(plane,y+j*h/2,v);batch.norm.push(-1,0,0);}
      batch.col.push(c.r,c.g,c.b);
    }
    batch.ind.push(idx,idx+1,idx+2,idx,idx+2,idx+3);
  }
  function window(side,u,y,plane,w,h,room) {
    const out=side==="back"||side==="left"?-1:1;
    rect(paint,side,u,y,plane+out*.012,w,h,"#304057");
    const pw=(w-.18)/2, ph=h-.14;
    for(const s of [-1,1]){
      const center=u+s*(pw+.045)/2, active=(room*7+(s===1?1:5))%9<2;
      rect(active?lit:paint,side,center,y,plane+out*.024,pw,ph,active?"#86a0a3":"#647e9a");
      if((room+s+6)%4===0) rect(paint,side,center+s*pw*.31,y,plane+out*.034,pw*.31,ph,"#b3947e");
    }
    rect(paint,side,u,y+h*.47,plane+out*.041,w+.05,.068,"#c0c5b6");
  }
  function finish(batch,name,material){
    if(!batch.ind.length)return;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(batch.pos,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(batch.col,3));
    geo.setAttribute("normal",new THREE.Float32BufferAttribute(batch.norm,3));
    geo.setIndex(batch.ind);
    const mesh=new THREE.Mesh(geo,material);mesh.name=name;mesh.receiveShadow=true;group.add(mesh);
  }
  const pad=createGroundPad(13.1,.12,9.65,plaza);pad.position.set(0,-.06,1.53);group.add(pad);

  // Recessed dark lobby in a low podium, with a detached sunshade supported
  // by two paired V pilotis. The clear foreground path reaches the left doors.
  box("Inset lobby",8.18,1.80,4.93,0,.90,-.12,tile);
  box("Podium lip",8.63,.20,5.30,0,1.81,-.04,cream);
  box("Low west dado",2.5,.48,.09,-2.8,.24,2.38,salmon);
  window("front",-2.62,.95,2.348,1.64,.95,4);
  window("front",1.85,.98,2.348,2.40,1.08,6);
  window("back",-.8,.92,-2.586,2.36,.89,4);
  box("Bronze hotel doorframe",1.63,1.63,.13,-.54,.825,2.37,petrol);
  for(const s of [-1,1]) {
    box("Blue glazed lobby leaf",.72,1.41,.055,-.54+s*.386,.79,2.47,glass);
    box("Bright metal pull",.045,.42,.055,-.54+s*.093,.71,2.521,bronze);
  }
  box("Hanging lobby pendant",.28,.23,.26,-1.47,1.23,2.49,warm);
  box("Sandstone threshold",1.82,.08,.55,-.54,.04,2.59,cream);
  const canopy=box("Blade porte cochere",4.17,.18,1.06,-.51,1.73,2.94,salmon);
  canopy.rotation.z=-.042;
  for(const s of [-1,1]){
    const support=box("Paired V pilotis",.105,1.62,.16,1.18+s*.17,.79,3.21,bronze);
    support.rotation.z=-s*.20;
  }
  box("Marquee enamel cabinet",4.12,.62,.18,-.51,2.09,3.20,petrol);
  panel("COLLINS",3.85,.49,-.51,2.09,3.34);
  box("Marquee footlight",3.97,.035,.047,-.51,1.81,3.323,warm);

  // The tall pale stair blade and lower guest wing aren't a solid block:
  // the right-hand wing steps in twice, leaving a real open end terrace.
  const left=-1.80, rear=-2.35, start=1.92, fh=1.33;
  for(let f=0;f<8;f++){
    const level=start+f*fh;
    const right=f<4?3.70:(f<7?3.20:2.03);
    const zFront=f<4?1.50:(f<7?1.30:1.02),edge=zFront+.76;
    const width=right-left;
    box("Set-back guest floor",width,fh-.075,zFront-rear,(left+right)/2,level+fh/2,(zFront+rear)/2,shell);
    const floor=box("Rounded-end gallery slab",width+.21,.135,edge-rear+.09,
      (left+right)/2,level+.02,(edge+rear)/2,cream);
    floor.receiveShadow=true;
    const n=f<7?3:2, bay=width/n;
    for(let j=0;j<n;j++){
      const x=left+(j+.5)*bay;
      window("front",x,level+.68,zFront,bay-.24,.91,seed+f*3+j);
      window("back",-x,level+.68,rear,bay-.36,.76,seed+f*7+j);
    }
    for(const z of [-1.45,-.18]) window("right",-z,level+.68,right,.86,.80,seed+f*2+Math.round(z*3));
    // Narrow end cheeks make it possible to see the wall behind the balconies.
    box("Wing end balcony cheek",.15,fh-.10,.72,right-.04,level+fh*.51,zFront+.34,salmon);
    box("Copper parapet",width-.16,.29,.12,(left+right)/2,level+.30,edge-.035,tile);
    box("Bright parapet cap",width-.08,.055,.14,(left+right)/2,level+.48,edge-.035,cream);
    // Recesses in the border and two staggered privacy screens: no uniform
    // rail grid running the whole elevation. Top deck is open to the view.
    if(f===1||f===4||f===6) {
      const screenX=right-bay*.52;
      for(let k=0;k<4;k++)
        box("Gallery privacy fin",.075,.82,.24,screenX+(k-1.5)*.17,level+.92,edge-.13,bronze);
    }
    if(f===3||f===6) box("Terrace planting strip",1.13,.18,.29,right-.62,level+.56,edge-.27,green);
  }
  const top=start+8*fh;
  box("Upper suite roof visor",4.15,.17,4.68,.12,top,0,cream);
  box("Inset slate roof surface",3.80,.045,4.16,.12,top+.113,-.12,roof);

  // Two-tone elevator lantern and mechanical clock in a sculptural copper bezel.
  // A true separated taller blade preserves the asymmetric silhouette from the rear.
  const sx=-2.76, stairH=12.47;
  box("Salmon stair tower",1.89,stairH,3.86,sx,stairH/2+.19,-.39,salmon);
  box("Reeded stair face",1.51,9.11,.17,sx,6.66,1.61,petrol);
  for(let f=0;f<7;f++){
    window("left",-.37,2.61+f*fh,-3.705,1.53,.62,seed+f);
    window("back",-sx,2.60+f*fh,-2.32,1.12,.64,f+2);
    box("Stair enamel spandrel",1.12,.31,.05,sx,2.79+f*fh,1.724,f%3?tile:bronze);
  }
  for (const dx of [-.65,-.46,.53]) {
    box("Copper stair reed",.068,9.01,.085,sx+dx,6.67,1.756,bronze);
  }
  box("Clock head enclosure",1.93,1.39,2.40,sx,12.06,.55,shell);
  box("Stepped clock crown",2.06,.19,2.58,sx,12.85,.55,bronze);
  box("Clock crown hat",1.47,.26,1.60,sx-.16,13.05,.40,salmon);
  disc("Clock bronze bezel",.70,.16,sx,12.01,1.86,bronze);
  disc("Clock ivory face",.595,.06,sx,12.01,1.977,cream);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const m=box("Clock index",i%3===0?.054:.035,i%3===0?.13:.067,.026,
      sx+.47*Math.sin(a),12.01+.47*Math.cos(a),2.024,petrol);
    m.rotation.z=-a;
  }
  box("Noon minute hand",.052,.408,.033,sx,12.20,2.057,petrol);
  box("Noon hour hand",.093,.26,.039,sx,12.12,2.063,petrol);
  disc("Clock hub",.067,.045,sx,12.01,2.095,warm);
  panel("NOON",1.1,.24,sx,11.17,1.747,"#644e4a","#fff3d3");

  // Shallow rain courtyard, with a single long chair and the overconfident towel window.
  box("Pool surround",3.29,.105,1.63,2.76,.06,4.28,cream);
  box("Mosaic pool coping",3.07,.055,1.44,2.76,.137,4.28,tile);
  box("Quiet lagoon",2.85,.032,1.24,2.76,.188,4.28,sea);
  for(const [x,z,w] of [[2.23,4.42,.51],[3.03,4.11,.67],[3.34,4.54,.38]])
    box("Pool ripple",w,.012,.035,x,.211,z,cream);
  box("Pool locker",.88,.95,.45,4.44,.48,2.72,salmon);
  panel("SUN GUARANTEED",1.54,.32,4.43,1.08,2.96,"#875748","#fff3d3");
  box("Single chaise cushion",.49,.11,1.06,4.80,.20,4.15,salmon);
  const back=box("Sloping chaise back",.49,.43,.11,4.80,.37,3.74,cream);
  back.rotation.x=-.39;
  for(const x of [-4.29,-3.62]){
    box("Entrance trough",.55,.29,.58,x,.16,2.95,bronze);
    for(const [dx,angle] of [[-.105,.26],[.04,-.10],[.14,-.35]]){
      const blade=box("Agave blade",.12,.45,.18,x+dx,.49,2.95,dx>0?green:moss);
      blade.rotation.z=angle;
    }
  }
  finish(paint,"Collins architectural glazing",new THREE.MeshLambertMaterial({vertexColors:true}));
  const nightGlass=new THREE.MeshLambertMaterial({vertexColors:true,emissive:"#f1c08b",emissiveIntensity:0});
  nightGlass.userData.nightWindowGlow=true;
  finish(lit,"Collins occupied rooms",nightGlass);
  return group;
}
