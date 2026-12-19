import * as THREE from "three";
import { createWorldBox } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";
import { PALM_PENDING as plan } from "../../shared/palm-pending.js";

export function buildPalmPending() {
  const g = new THREE.Group();
  const colors = {
    pavement:"#484c57", concrete:"#cbc0a7", stripe:"#f8e7b0", antique:"#ffe6be", stucco:"#ef859b",
    palePink:"#ffd0bc", berry:"#9c425f", mint:"#85d8b1", green:"#276757", jade:"#3c9071",
    grass:"#71894b", glass:"#243c54", sky:"#74aab5", rubber:"#303039", chrome:"#acafba",
    white:"#fff3dc", gold:"#ebbe63", red:"#c94157", amber:"#fbb551", sign:"#24495c",
  };
  const m=Object.fromEntries(Object.entries(colors).map(([name,color])=>[name,createPixelMaterial(color)]));
  const box=(w,h,d,k,x,y,z,p=g)=>{
    const o=createWorldBox(w,h,d,m[k]);
    o.position.set(x,y,z); p.add(o); return o;
  };
  function panel(text,w,h,x,y,z,{bg="#24495c",ink="#fff4c8",side=1,parent=g}={}) {
    const p=createSignPanel(text,w,h,{bgColor:bg,textColor:ink,depth:.075});
    p.position.set(x,y,z); if(side<0)p.rotation.y=Math.PI;
    parent.add(p); return p;
  }
  function disc(r,h,key,x,y,z,parent=g,axis="y") {
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,8),m[key]);
    mesh.position.set(x,y,z); if(axis==="x")mesh.rotation.z=Math.PI/2;
    mesh.castShadow=true; parent.add(mesh); return mesh;
  }
  function surface(w,h,d,k,x,y,z){
    const pad=box(w,h,d,k,x,y,z); pad.userData.groundPad=true; return pad;
  }
  const edge=plan.lotD/2;
  surface(plan.lotW,.10,plan.lotD,"pavement",0,0,0);
  surface(2.93,.084,7.85,"concrete",0,.045,.27);
  surface(3.03,.052,14.86,"concrete",-9.42,.07,0);
  surface(2.65,.082,14.86,"grass",9.63,.056,0);
  for(const x of [-7.62,7.62]){
    for(let i=0;i<7;i++) box(.081,.016,1.02,"stripe",x,.064,i*2-5.9);
  }
  for(const x of [-1.77,1.77]) {
    box(.09,.018,7.69,"stripe",x,.066,.28);
    box(3.43,.018,.11,"stripe",x+Math.sign(x)*2.15,.066,5.9);
  }
  // Painted lane arrows sit directly on the road geometry so no physical gate blocks a drive.
  function arrow(x,z,dir) {
    box(.15,.018,.87,"stripe",x,.066,z-dir*.13);
    for(const s of [-1,1]) {
      const tip=box(.12,.018,.51,"stripe",x+.145*s,.068,z+dir*.23);
      tip.rotation.y=dir*s*.72;
    }
  }
  for(const z of [6.68,-5.48]) {
    arrow(-plan.thruX,z,-1);
    arrow(plan.thruX,z,1);
  }
  // Retro pink guard booth with windows on all sides, a shallow striped awning and hatch.
  const { booth:b, pylonX,pylonZ }=plan;
  const wf=b.z+b.d/2, wr=b.z-b.d/2;
  box(b.w,2.51,b.d,"stucco",0,1.355,b.z);
  box(b.w+.10,.17,b.d+.07,"berry",0,.20,b.z);
  box(b.w+.31,.12,b.d+.29,"antique",0,2.57,b.z);
  box(b.w+.42,.19,b.d+.38,"mint",0,2.705,b.z);
  box(b.w+.26,.10,b.d+.21,"jade",0,2.845,b.z);
  const air=box(.90,.24,.64,"antique",-.63,3.015,b.z-.64);
  for(let i=0;i<5;i++) box(.039,.125,.026,"glass",air.position.x+(i-2)*.14,3.02,air.position.z+.33);
  function window(x,y,z,w,h,rot=0){
    const p=new THREE.Group();p.position.set(x,y,z);p.rotation.y=rot;g.add(p);
    box(w+.13,h+.13,.11,"antique",0,0,0,p);
    box(w,h,.046,"glass",0,0,.073,p);
    box(.10,h*.76,.023,"sky",-w*.33,.04,.104,p);
    box(.047,h,.023,"mint",0,0,.103,p);
    box(w,.053,.048,"mint",0,-h*.46,.107,p);
    return p;
  }
  window(0,1.68,wf+.013,1.94,.91);
  for (const s of [-1,1]) {
    window(s*(b.w/2+.013),1.65,b.z+.42,1.58,.83,s*Math.PI/2);
    box(.127,.098,1.68,"antique",s*(b.w/2+.092),1.17,b.z+.43);
  }
  const rearDoor=box(1.08,2.02,.11,"berry",0,1.11,wr-.037);
  box(.81,.73,.044,"glass",0,1.62,rearDoor.position.z-.073);
  box(.067,.051,.039,"gold",.34,.94,rearDoor.position.z-.071);
  for(let i=0;i<10;i++){
    const awning=box(.284,.073,.67,i%2?"antique":"jade",(i-4.5)*.284,2.285,wf+.27);
    awning.rotation.x=.21;
  }
  panel("GUARD",1.16,.28,0,.91,wf+.13,{bg:"#9c425f"});
  panel("TAKE A NUMBER",1.39,.18,0,.64,wf+.13,{bg:"#ffe6be",ink:"#613050"});
  // Entrance pillars and marquee are lifted high to clear both open lanes.
  for(const s of [-1,1]){
    const x=s*pylonX;
    box(.98,.28,1.10,"berry",x,.21,pylonZ);
    box(.81,4.45,.84,"stucco",x,2.36,pylonZ);
    for(const y of [1.02,3.77,4.25]) box(.90,.087,.92,"antique",x,y,pylonZ);
    box(.99,.18,.99,"mint",x,4.63,pylonZ);
    box(.72,.20,.76,"jade",x,4.81,pylonZ);
    box(.39,.53,.32,"green",x,3.01,pylonZ+.51);
    box(.235,.34,.093,"gold",x,3.025,pylonZ+.703);
  }
  box(14.46,.19,.52,"jade",0,4.71,pylonZ);
  box(13.78,.16,.23,"antique",0,4.54,pylonZ-.08);
  box(8.20,1.33,.79,"stucco",0,5.29,pylonZ);
  box(8.33,.11,.85,"mint",0,5.996,pylonZ);
  box(8.32,.105,.86,"antique",0,4.64,pylonZ);
  panel("PALM PENDING",7.51,.77,0,5.44,pylonZ+.46);
  panel("ACTIVE RETIREMENT",4.13,.31,0,4.91,pylonZ+.47,{bg:"#276757"});
  panel("PALM PENDING",7.45,.73,0,5.45,pylonZ-.46,{side:-1});
  for(const s of [-1,1]){
    box(.06,.30,.06,"green",s*5.08,4.42,pylonZ+.065);
    box(.06,.30,.06,"green",s*5.84,4.42,pylonZ+.065);
    panel(s<0?"RESIDENTS":"EXIT",1.58,.30,s*5.46,4.23,pylonZ+.13,{bg:"#276757"});
    // The arms are permanently up; the game does not have to animate or open them.
    const x=s*1.20, z=3.13;
    box(.33,.78,.38,"jade",x,.49,z);
    box(.24,.17,.28,"antique",x,.88,z);
    for(let i=0;i<8;i++){
      const a=box(.112,.263,.13,i%2?"white":"red",x+s*i*.016,1.08+i*.268,z);
      a.rotation.z=-s*.06;
    }
  }
  // Static impatient residents' queue, separate from the through lanes. No vehicle entities.
  function cart({x,z,turn,color},i){
    const p=new THREE.Group();p.position.set(x,.10,z);p.rotation.y=turn+Math.PI;g.add(p);
    box(1.38,.27,2.18,"green",0,.26,.01,p);
    box(1.41,.29,.83,color,0,.52,.68,p);
    box(1.40,.18,.77,color,0,.45,-.70,p);
    box(1.23,.19,.63,"white",0,.56,-.33,p);
    box(1.22,.38,.15,"white",0,.77,-.64,p);
    box(.65,.071,.084,"rubber",0,.43,1.14,p);
    box(.56,.08,.08,"berry",0,.43,-1.13,p);
    for(const s of [-1,1]){
      for(const w of [-.72,.72]){
        disc(.264,.191,"rubber",s*.684,.265,w,p,"x");
        disc(.131,.032,"chrome",s*.796,.265,w,p,"x");
      }
      for(const f of [-.67,.69]) box(.058,.85,.061,"green",s*.59,1.05,f,p);
      box(.17,.10,.039,"white",s*.46,.56,1.11,p);
    }
    box(1.53,.104,1.64,"antique",0,1.49,-.018,p);
    box(1.49,.034,1.60,color,0,1.553,-.018,p);
    const column=box(.065,.38,.069,"rubber",-.34,.65,.42,p);
    column.rotation.x=.32;
    const wheel=new THREE.Mesh(new THREE.TorusGeometry(.13,.023,5,9),m.rubber);
    wheel.rotation.x=-.77; wheel.position.set(-.34,.82,.37);p.add(wheel);
    panel(i===1?"HONK":"STILL WAITING",.75,.19,0,1.49, .834,{parent:p,bg:"#fff3dc",ink:"#674256"});
  }
  plan.queue.forEach(cart);
  // Simple subtropical planting and the queue's pedestrian message board, off both lanes.
  const boardX=-9.53, boardZ=edge-.78;
  for(const dx of [-.62,.62])box(.087,1.23,.083,"green",boardX+dx,.67,boardZ);
  panel("CART QUEUE",1.97,.38,boardX,1.28,boardZ+.048,{bg:"#24495c"});
  panel("EST. 1986",1.74,.27,boardX,.921,boardZ+.046,{bg:"#ffe6be",ink:"#72344b"});
  function palm(x,z,h){
    const stem=disc(.13,h-.55,"antique",x,(h-.55)/2+.12,z);
    stem.rotation.z=.085;
    const geo=new THREE.BufferGeometry(), v=[];
    for(let i=0;i<7;i++){
      const t=i*Math.PI*2/7;
      const d=[Math.sin(t),Math.cos(t)], k=[d[1],-d[0]];
      const a=[x-.1,h-.38,z], e=[a[0]+d[0]*1.16,h-.56,a[2]+d[1]*1.16];
      const p=[a[0]+d[0]*.6+k[0]*.33,h-.16,a[2]+d[1]*.6+k[1]*.33];
      const q=[a[0]+d[0]*.6-k[0]*.33,h-.25,a[2]+d[1]*.6-k[1]*.33];
      v.push(...a,...p,...e,...a,...e,...q);
    }
    geo.setAttribute("position",new THREE.Float32BufferAttribute(v,3));
    geo.computeVertexNormals();
    const leaves=m.jade.clone(); leaves.side=THREE.DoubleSide;
    const mesh=new THREE.Mesh(geo,leaves);mesh.castShadow=true;g.add(mesh);
  }
  palm(9.50,5.20,3.74);palm(9.53,-4.87,3.92);
  return g;
}
