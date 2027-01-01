import { HARBOR_ASSETS } from "../../shared/rust-harbor.js";
import { INDUSTRIAL_FENCE, forEachIndustrialFenceWire } from "../../shared/industrial-mesh-fence.js";
import { HARBOR_BENCH_SEAT } from "../../shared/ambient-furniture-data.js";
import { buildTinwaterTrailer } from "./mobileHome.js";
import { harborMascot } from "../harbor-mascots.js";
import * as THREE from "three";
import { harborFinish } from "../harbor-finishes.js";
import { fitSignType, harborSignColors, paintHarborSign } from "../sign-lettering.js";

const exteriorDetails = new Map([
  [HARBOR_ASSETS.tenement, detailTenement],
  [HARBOR_ASSETS.surplus, detailSurplus],
  [HARBOR_ASSETS.parts, detailParts],
  [HARBOR_ASSETS.pawn, detailPawn],
  [HARBOR_ASSETS.gate, detailGate],
  [HARBOR_ASSETS.customs, detailCustoms],
  [HARBOR_ASSETS.drydock, detailDrydock],
  [HARBOR_ASSETS.market, detailMarket],
  [HARBOR_ASSETS.diner, detailDiner],
  [HARBOR_ASSETS.foundry, detailFoundry],
  [HARBOR_ASSETS.loft, detailLoft],
  [HARBOR_ASSETS.club, detailClub],
  [HARBOR_ASSETS.highrise, detailHighrise],
  [HARBOR_ASSETS.prison, detailPrison],
  [HARBOR_ASSETS.intake, detailIntake],
  [HARBOR_ASSETS.fuel, detailFuel],
  [HARBOR_ASSETS.panel, detailPanel],
]);

const STEEL = "#414c4c", DARK = "#292f32", CONCRETE = "#88877c";
const GLASS = "#324f54", AMBER = "#e9b969", LINE = "#c4a86a", WHITE = "#e5d8bb";
let tankCap;
const UNIT_BOX = new THREE.BoxGeometry();
const UNIT_CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const Y = new THREE.Vector3(0, 1, 0);

// Merge colored primitive parts into a single mesh for each finish. Putting
// detail into the silhouette need not mean hundreds of draw calls per shed.
export function buildHarborAsset(spec, seed = 1) {
  const { kind, w, d, h } = spec;
  if (kind === "trailerhome") return buildTinwaterTrailer(spec,seed);
  const colors = ["#a96548","#618388","#9b955a","#7b7770","#626e68","#71657e"];
  const colorsHarrow = ["#a59a81","#a28a76","#a39b89","#878a80","#929c99","#9e8b83"];
  const color = kind === "container" || kind === "wreck" ? colors[Math.abs(seed) % colors.length]
    : kind === "panel" ? colorsHarrow[Math.abs(seed) % colorsHarrow.length] : spec.color;
  const rng = (() => { let s = seed >>> 0; return () => ((s = (1664525*s+1013904223)>>>0)/4294967296); })();
  const group = new THREE.Group();
  const batches = new Map();
  function part(unit, x,y,z, a,b,c, paint, r = null) {
    if (!batches.has(paint)) batches.set(paint, {p:[], n:[]});
    const {p,n} = batches.get(paint), pos = unit.attributes.position, norm = unit.attributes.normal;
    const index = unit.index;
    const v = new THREE.Vector3(), u = new THREE.Vector3();
    for (let j=0;j<(index?.count ?? pos.count);j++) {
      const i=index ? index.getX(j) : j;
      v.fromBufferAttribute(pos,i); v.set(v.x*a,v.y*b,v.z*c);
      u.fromBufferAttribute(norm,i); u.set(u.x/a,u.y/b,u.z/c).normalize();
      if(r) { v.applyQuaternion(r); u.applyQuaternion(r); }
      p.push(v.x+x,v.y+y,v.z+z); n.push(u.x,u.y,u.z);
    }
  }
  const box = (x,y,z,a,b,c,m) => part(UNIT_BOX,x,y,z,a,b,c,m);
  const cyl = (x,y,z,a,b,m) => part(UNIT_CYLINDER,x,y,z,a,b,a,m);
  function beam(a,b,t,m) {
    const va=new THREE.Vector3(...a), vb=new THREE.Vector3(...b), dir=vb.clone().sub(va);
    const mid=va.clone().addScaledVector(dir,0.5);
    const len=dir.length();
    part(UNIT_BOX,mid.x,mid.y,mid.z,t,len,t,m,new THREE.Quaternion().setFromUnitVectors(Y,dir.normalize()));
  }
  function label(text, x,y,z, width, height, bg = DARK, ink = WHITE, options) {
    const canvas=paintHarborSign(document.createElement("canvas"),text,width,height,bg,ink,spec.brand,options);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.magFilter=THREE.LinearFilter;
    map.minFilter=THREE.LinearMipmapLinearFilter;
    if (options?.wayfinding) map.anisotropy=4;
    // Keep the lettering readable under moonlight without treating an entire
    // painted sign as a bright lamp. The colored spill is a separate fixture.
    const material=new THREE.MeshBasicMaterial({map,color:"#d1d3ce",toneMapped:false});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),material);
    mesh.position.set(x,y,z); group.add(mesh);return mesh;
  }
  function wayfinding(text,x,y,front,width,height,bg) {
    const depth=.14;
    box(x,y,front+depth/2,width+.10,height+.10,depth,STEEL);
    label(text,x,y,front+depth+.008,width,height,bg,WHITE,{wayfinding:true});
  }
  function illustratedBillboard(spec,x,y,z,width,height){
    const canvas=document.createElement("canvas");canvas.width=768;canvas.height=256;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle=spec.color;ctx.fillRect(0,0,768,256);
    ctx.strokeStyle="#f5e5ba";ctx.lineWidth=4;ctx.strokeRect(8,8,752,240);
    const icon=(coords,paint)=>{ctx.fillStyle=paint;ctx.beginPath();ctx.moveTo(...coords[0]);for(const p of coords.slice(1))ctx.lineTo(...p);ctx.closePath();ctx.fill();};
    ctx.fillStyle="#f3ce82";ctx.beginPath();ctx.arc(598,120,75,0,Math.PI*2);ctx.fill();
    if(spec.bill==="sands"){
      icon([[522,199],[693,199],[676,157],[602,139],[537,161]],"#efe0b3");
      icon([[510,186],[701,186],[671,208],[503,208]],"#5d9e9b");
      icon([[562,140],[601,92],[649,142]],"#ae6957");
      ctx.fillStyle="#72a29f";ctx.fillRect(603,139,5,56);
    }else if(spec.bill==="cargo"){
      icon([[495,161],[707,161],[680,202],[521,202]],"#355960");
      for(let j=0;j<4;j++){ctx.fillStyle=["#718d85","#e2ba6c","#9b8878","#688a9f"][j];ctx.fillRect(518+j*41,133,38,25);}
      ctx.fillStyle="#a9b3a0";ctx.fillRect(627,102,25,30);
    }else if(spec.bill==="diner"){
      ctx.fillStyle="#f7ebca";ctx.fillRect(548,130,89,61);ctx.fillRect(630,136,25,31);
      ctx.fillStyle="#6b6881";ctx.fillRect(638,143,10,15);
      icon([[582,120],[607,111],[589,91],[607,80],[597,64],[615,52],[600,83],[592,92],[609,108]],"#f0e3bf");
    }else{
      icon([[518,197],[549,141],[567,141],[565,99],[576,99],[578,141],[637,141],[639,93],[650,93],[650,141],[686,197]],"#385a64");
      icon([[512,198],[689,198],[692,211],[508,211]],"#efdfba");
    }
    const [title,tag]=spec.sign.split(" / ");
    const colors=harborSignColors(spec.color,"#fff1c9");
    ctx.fillStyle=colors.face;ctx.fillRect(18,43,467,168);
    ctx.fillStyle=colors.accent;ctx.fillRect(26,203,451,4);
    ctx.textBaseline="alphabetic";ctx.fillStyle=colors.title;
    fitSignType(ctx,title,430,87);ctx.fillText(title,34,125);
    if(tag){ctx.fillStyle=colors.subtitle;fitSignType(ctx,tag,429,32,750);ctx.fillText(tag,34,177);}
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.LinearFilter;
    const mat=new THREE.MeshBasicMaterial({map,color:"#d1d3ce",toneMapped:false});
    const face=new THREE.Mesh(new THREE.PlaneGeometry(width,height),mat);
    face.position.set(x,y,z);group.add(face);
    const back=face.clone();back.rotation.y=Math.PI;back.position.z=-z;group.add(back);
  }
  const terrace = (paint, height=0.075) => box(0,height/2,0,w,height,d,paint);
  const sill = (x,y,z,a,b) => {
    box(x,y,z,a+.22,b+.23,.21,CONCRETE);
    box(x,y,z+.125,a,b,.09,rng()<.24?AMBER:GLASS);
    box(x,y,z+.18,.10,b,.05,STEEL);
    box(x,y-b*.5,z+.20,a+.37,.11,.22,WHITE);
  };
  if(kind==="shed") {
    box(0,h*.5,0,w,h,d,color);
    box(0,.5,0,w+.2,1,d+.25,CONCRETE);
    const count=Math.max(2,Math.round(w/8));
    for(let j=0;j<=count;j++) box(-w/2+j*w/count,h*.54,d/2+.075,.33,h*.89,.18,STEEL);
    for(let j=0;j<count;j++){
      const x=-w/2+(j+.5)*w/count, door=Math.min(4.8,w/count*.74);
      box(x,1.85,d/2+.14,door+.4,3.7,.28,DARK);
      box(x,1.95,d/2+.30,door,3.35,.10,j%3===0?"#6f7068":STEEL);
      for(let y=.65;y<3.56;y+=.38) box(x,y,d/2+.36,door,.045,.035,CONCRETE);
      box(x,4.0,d/2+.31,door+.45,.26,.44,LINE);
      if(j%2===0) sill(x,h*.72,d/2,door*.7,.72);
      box(x,4.6,d/2+.29,.52,.26,.57,AMBER);
    }
    for (const side of [-1,1]) {
      for(let z=-d/2+1;z<d/2;z+=1) box(side*(w/2+.05),h*.55,z,.12,h*.8,.1,STEEL);
      for(let z=-d/2+2;z<d/2;z+=4)
        box(side*(w/2+.12),h*.75,z,.24,.78,2.8,GLASS);
    }
    if(spec!==HARBOR_ASSETS.drydock) for(let j=0;j<4;j++) {
      const z=-d/2+(j+.5)*d/4;
      box(0,h+.10+j%2*.30,z,w+.65,.35,d/4+.2,STEEL);
      box(0,h+.41+j%2*.30,z,w*.71,.20,.74,"#677e78");
    }
    box(0,h-.37,d/2+.09,w,.29,.20,LINE);
    label(spec.sign,0,h-.96,d/2+.3,Math.min(w*.55,15),1.75);
  } else if(kind==="brick" || kind==="duplex"){
    box(0,h*.5,0,w,h,d,color);
    box(0,.32,0,w+.35,.64,d+.35,CONCRETE);
    const floors=kind==="duplex"?1:Math.floor(h/3.1), bays=Math.max(3,Math.floor(w/2.65));
    for(let j=0;j<floors;j++){
      const y=1.9+j*3.02;
      for(let i=0;i<bays;i++) {
        const x=(i+.5)*w/bays-w/2;
        if(j===0 && i===Math.floor(bays/2)) box(x,1.25,d/2+.16,1.2,2.5,.27,DARK);
        else sill(x,y,d/2,1.53,1.58);
      }
      box(0,y+1.18,0,w+.28,.18,d+.3,CONCRETE);
    }
    if(kind==="duplex") {
      for(const x of [-w*.25,w*.25]) box(x,.2,d/2+.42,2.5,.4,1.1,CONCRETE);
    } else {
      box(0,h+.11,0,w+.36,.38,d+.36,DARK);
      for (let j=-1;j<=1;j++) box(j*w*.23,h+.55,0,1.45,.9,1.35,STEEL);
      box(w*.27,h+.65,-d*.26,1.1,1.1,1.12,CONCRETE);
      label(spec.sign,0,Math.min(3.35,h*.46),d/2+.27,Math.min(7,w*.52),.92);
    }
  } else if(["shop","fuel"].includes(kind)){
    box(0,h*.5,0,w,h,d,color);
    box(0,h,0,w+.55,.35,d+.61,STEEL);
    box(0,h-.8,d/2+.16,w+.1,.55,.33,color);
    if(spec===HARBOR_ASSETS.gate){
      sill(-1.31,1.67,d/2,2.09,1.66);
      sill(2.09,1.67,d/2,.96,1.66);
    }else for(const x of [-w*.32,-w*.08,w*.30]) sill(x,1.67,d/2,Math.min(2.5,w*.19),1.66);
    box(w*.12,1.20,d/2+.14,1.1,2.4,.24,DARK);
    box(0,2.78,d/2+.49,w+.19,.17,1.14,STEEL);
    const mount=spec.signMount;
    if(spec.sign==="SECURITY") {
      wayfinding(spec.sign,0,h-.64,d/2+1.08,w*.82,.91,DARK);
      for(const x of [-w*.32,w*.32])box(x,h-.73,d/2+.57,.13,.34,1.15,STEEL);
    }else if(kind!=="fuel") {
      label(spec.sign,mount?.x??0,h-(mount?.belowRoof??.68),d/2+.37,w*(mount?.widthFraction??.84),
        mount?.height??1.27,DARK,color==="#634c74"?"#f2a9db":WHITE);
    }
    if(kind==="fuel"){
      const cz=d/2+7.1;
      box(-10.5,.23,cz+4.4,2.2,.46,1.4,CONCRETE);
      box(-10.5,3.36,cz+4.4,.53,6.7,.50,STEEL);
      box(-10.5,6.09,cz+4.4,3.4,1.45,.49,"#a2533a");
      label("BURNOFF / SERVICE", -10.5,6.09,cz+4.68,3.30,1.32,"#8c412d");
      box(0,.045,cz,21,.09,12.4,CONCRETE);
      box(0,4.45,cz,20,.48,8.2,STEEL);
      for(const z of [cz-4.12,cz+4.12]) box(0,4.53,z,20.1,.37,.15,"#d06d40");
      wayfinding(spec.sign,0,4.59,cz+4.20,8.6,1.02,"#9f4b31");
      for(const x of [-7.6,0,7.6]){
        box(x,2.13,cz,.27,4.26,.27,STEEL);
        box(x,.13,cz,1.65,.26,3.15,LINE);
        for(const z of [cz-.83,cz+.83]) {
          box(x,.75,z,.72,1.5,.58,"#b45a40");box(x,1.06,z+.31,.45,.33,.09,GLASS);
          box(x-.41,.84,z,.12,.68,.12,STEEL);
        }
      }
    }
  } else if(["sliphouse","showroom","atelier"].includes(kind)){
    const restaurant=kind==="sliphouse", gallery=kind==="showroom";
    const face=d/2, bays=kind==="atelier"?3:5;
    const metal=restaurant?"#626c66":"#484e4c";
    const stone="#b8ad96", inside=restaurant?"#bba273":"#af9074";
    box(0,h*.50,0,w,h,d,color);
    box(0,.31,0,w+.2,.62,d+.30,stone);
    box(0,h-.23,0,w+.49,.46,d+.44,metal);
    box(0,h+.14,0,w*.89,.26,d*.82,STEEL);
    box(w*.28,h+.6,-d*.28,1.5,.97,1.8,metal);
    for(const front of [-1,1]){
      const z=front*(face+.12), gap=w/bays;
      for(let i=0;i<bays;i++){
        const x=(i+.5)*gap-w*.5, middle=i===Math.floor(bays/2);
        box(x,2.10,z,gap*.86,3.17,.24,metal);
        box(x,middle?1.83:2.05,z+front*.14,gap*.74,middle?3.12:2.65,.10,inside);
        box(x,2.18,z+front*.24,gap*.68,2.48,.045,i%3===0?"#526965":"#566b66");
        box(x,1.14,z+front*.29,gap*.74,.14,.10,stone);
        box(x,2.24,z+front*.27,.085,2.63,.106,STEEL);
        if(middle)box(x,1.63,z+front*.36,.16,.12,.10,LINE);
        else{
          box(x,1.36,z+front*.30,gap*.55,.09,.15,inside);
          for(const j of [-1,1])box(x+j*(gap*.16),1.54,z+front*.30,.23,.25,.095,i%2===0?"#d1b788":"#94a092");
        }
        if(gallery){
          sill(x,5.85,face,gap*.60,1.75);
          box(x,4.59,z+front*.08,gap*.92,.16,.14,stone);
        } else box(x,3.86,z+front*.28,gap*.72,.16,.28,AMBER);
      }
      box(0,4.39,z,w,.48,.30,metal);
    }
    const awningD=restaurant?2.6:1.25;
    box(0,4.34,face+awningD*.47,w+.2,.18,awningD,restaurant?"#d7c096":metal);
    if(restaurant){
      for(const x of [-w*.44,w*.44])box(x,2.17,face+awningD*.89,.12,4.31,.13,metal);
      box(0,4.26,face+awningD*.98,w+.16,.23,.11,metal);
      box(0,.09,face+.75,w+.35,.18,2.12,stone);
    }
    wayfinding(spec.sign,0,4.54,face+awningD*.99+.08,Math.min(13,w*.89),1.08,metal);
    for(const x of [-w*.16,w*.16]){
      box(x,3.12,face+.18,.21,.54,.30,metal);
      box(x,3.03,face+.38,.16,.18,.16,AMBER);
    }
  } else if(kind==="bistro"){
    for(const x of [-w*.23,w*.23]){
      const z=x>0?.28:-.23;
      cyl(x,.78,z,1.15,.14,color);
      cyl(x,1.37,z,.075,2.71,STEEL);
      const top=new THREE.ConeGeometry(1,1.0,8);
      part(top,x,2.61,z,1.29,.44,1.29,spec.bright ? (x>0?"#cf7756":"#529b99") : x>0?"#a98267":"#d1bea1");
      top.dispose();
      for(const side of [-1,1]){
        box(x+side*.79,.38,z,.37,.095,.43,STEEL);
        box(x+side*.96,.60,z,.09,.43,.44,color);
      }
    }
  } else if(kind==="mascotdiner"){
    const croc=spec.mascot==="gator";
    const stone=croc?"#dfd4b1":"#d3c7b9", fascia=croc?"#57968f":"#635078";
    const trim=croc?"#bf727b":"#bd7858", accent=croc?"#8ac7b1":"#d49ab4";
    const face=d/2, bays=croc?7:6;
    box(0,h*.47,0,w,h*.91,d,color);
    box(0,.46,0,w+.52,.92,d+.47,stone);
    box(0,h-.25,0,w+1.07,.51,d+1.19,fascia);
    box(0,h+.12,0,w+.28,.30,d+.46,trim);
    box(0,h-.60,0,w+.86,.19,d+1.07,accent);
    for(const faceSide of [-1,1]){
      const z=faceSide*(face+.07);
      const modules=w/(bays+1);
      for(let i=0;i<bays;i++){
        const x=(i+.5)*modules-w*.43;
        box(x,2.43,z,modules*.92,2.86,.33,stone);
        box(x,2.50,z+faceSide*.19,modules*.77,2.46,.079,croc?"#3e7476":"#465868");
        box(x,2.45,z+faceSide*.24,.107,2.5,.108,fascia);
        box(x,1.91,z+faceSide*.25,modules*.8,.11,.10,trim);
        for(const u of [-1,1])box(x+u*modules*.22,1.75,z+faceSide*.27,.38,.27,.071,i%2===0?AMBER:accent);
      }
      box(0,4.42,z+faceSide*.24,w-.18,.20,.28,trim);
    }
    const doorX=croc?-w*.32:w*.35;
    box(doorX,1.64,face+.29,3.16,3.11,.44,stone);
    box(doorX,1.68,face+.55,2.43,3.16,.13,GLASS);
    box(doorX,1.58,face+.62,.11,3.05,.12,fascia);
    box(doorX,3.44,face+.86,4.8,.25,2.05,trim);
    for(const x of [-w*.44,w*.44]){
      box(x,2.60,face+1.22,.18,5.13,.20,fascia);
      box(x,5.21,face+.72,.84,.33,1.74,stone);
    }
    box(0,5.58,face+.30,w-.36,1.29,.31,fascia);
    label(spec.sign,0,5.58,face+.50,w*.82,1.43,fascia,stone);
    box(0,4.96,face+.59,w-.21,.11,.18,trim);
    const mascot=harborMascot(spec.mascot,croc?9.2:8.5,croc?8.7:8.5);
    mascot.position.set(croc?-5.5:5.7,h+4.17,face*.30);group.add(mascot);
    for(const x of [mascot.position.x-2.1,mascot.position.x+2.1]){
      box(x,h+1.6,face*.30-.20,.22,3.29,.22,STEEL);
      box(x,h+.15,face*.30-.20,.52,.23,.5,CONCRETE);
    }
    if(croc){
      for(const x of [-w*.46,w*.46])for(let i=0;i<4;i++){
        box(x+(x<0?-1:1)*.17,3.66-i*.31,face-.72-i*.87,.22,.20,1.18, i%2?accent:trim);
      }
    }else{
      for(const x of [-w*.41,w*.41])beam([x,h-.69,face+.55],[x*.91,h+.45,face+.54],.17,AMBER);
    }
  } else if(kind==="dinercanopy"){
    for(const x of [-w*.44,0,w*.44])for(const z of [-d*.36,d*.36]){
      box(x,.18,z,.75,.36,.79,CONCRETE);
      box(x,2.43,z,.31,4.36,.31,STEEL);
    }
    box(0,4.36,0,w,.52,d,color);
    box(0,4.63,0,w+.3,.16,d+.23,"#de957b");
    box(0,4.33,d*.51,w,.17,.13,"#f2e2bc");
    for(const x of [-w*.37,0,w*.37])box(x,4.05,d*.28,.99,.13,.43,AMBER);
    label(seed%2?"DRIVE-IN / PARK • ORDER":"PICK-UP / SHAKES & FRIES",0,4.37,d*.522,w*.83,.62,"#5b617c",WHITE);
  } else if(kind==="dinerflags"){
    for(const x of [-w*.48,w*.48])box(x,1.65,0,.12,3.3,.12,STEEL);
    const pos=[],colors=[];
    const c=new THREE.Color();
    for(let i=0;i<12;i++){
      const x=-w*.46+i*w*.077,y=3.27-Math.sin(i/11*Math.PI)*.57;
      pos.push(x,y,0,x+w*.063,y-.03,0,x+w*.031,y-.49,.14);
      c.set(["#d18c61","#65a6a0","#c3778a","#e1c394"][i%4]);
      for(let n=0;n<3;n++)colors.push(c.r,c.g,c.b);
    }
    const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
    const flags=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));group.add(flags);
  } else if(kind==="securitypanel"||kind==="securitygate"){
    const gate=kind==="securitygate",base=2.85,wire="#969f9b",galv="#6f7e7d";
    const bounds=[-w/2+.085,w/2-.085], segments=gate?5:7;
    for(const x of [bounds[0],...(gate?[0]:[]),bounds[1]]){
      box(x,.14,0,.39,.28,.38,CONCRETE);
      box(x,base*.53,0,.15,base*1.06,.17,galv);
      beam([x,base-.08,0],[x,base+.49,.25],.071,STEEL);
      box(x,base+.22,0,.185,.13,.12,LINE);
    }
    for(const y of [.24,base-.10])box(0,y,0,w,.077,.093,galv);
    // Tightly spaced, low-poly diagonal strands let the skyline remain visible.
    for(let i=-segments;i<segments*2;i++){
      const x=-w/2+(i+.3)*w/segments;
      for(const dir of [-1,1]){
        const x1=x+dir*1.32, l=Math.max(0,Math.min(1,((dir<0?w*.5:-w*.5)-x)/(x1-x)));
        const r=Math.max(0,Math.min(1,((dir<0?-w*.5:w*.5)-x)/(x1-x)));
        if(r-l>.047)beam([x+(x1-x)*l,.23+(base-.37)*l,.011*dir],[x+(x1-x)*r,.23+(base-.37)*r,.011*dir],.039,wire);
      }
    }
    if(gate){
      for(const x of [-w*.23,w*.23]){
        box(x,1.46,0,w*.43,.16,.15,STEEL);
        beam([x-w*.20,.32,0],[x+w*.20,2.74,0],.075,galv);
      }
      box(0,1.4,.11,.30,.28,.13,LINE);
      label(spec.sign,0,2.02,.086,w*.70,.60,"#5d6968","#eee5ca");
    }
    // Silhouette of coiled wire and regular outriggers, stylized for this map.
    for(let i=0,N=Math.ceil(w*5);i<N;i++){
      function point(j){
        const t=j/N,a=t*w*8.1;
        return [-w/2+t*w,base+.28+Math.sin(a)*.218,.11+Math.cos(a)*.22];
      }
      beam(point(i),point(i+1),.036,wire);
      if(i%3===1){
        const [x,y,z]=point(i);
        beam([x-.049,y-.057,z-.02],[x+.054,y+.063,z+.032],.031,wire);
      }
    }
  } else if(kind==="securitylabel"){
    box(0,2.15,-.055,w,.83,.16,color);
    label(spec.sign,0,2.15,.039,w*.96,.78,color,"#ece1b8");
  } else if(kind==="lotpicket"||kind==="lotwire"||kind==="lotwall"||kind==="lothedge"){
    const pieces=Math.round(w/.65);
    if(kind==="lotpicket"){
      const paint=seed%4===0?"#9d9f93":seed%4===1?"#98917d":color;
      for(let i=0;i<pieces;i++){
        const x=(i+.5)*w/pieces-w*.5,hv=h*(.88+.09*Math.sin(seed+i*.91));
        box(x,hv/2,0,w/pieces*.63,hv,.12,paint);
        box(x,hv-.04,.04,w/pieces*.54,.081,.17,"#c7ba9b");
      }
      for(const y of [.35,.72])box(0,y,-.065,w,.115,.13,STEEL);
      for(const x of [-w*.48,0,w*.48])box(x,h*.54,0,.22,h*1.08,.24,paint);
    }else if(kind==="lotwire"){
      for(const z of [-.03,.03]){
        for(let i=0;i<pieces+2;i++){
          const x=(i-1)*w/pieces-w*.5;
          if(x<-w*.5+.1||x>w*.5-.3)continue;
          const f=(i%2===0?1:-1);
          beam([x,.10,z],[x+f*.45,h-.13,z],.043,color);
        }
      }
      for(const x of [-w*.48,-w*.24,0,w*.24,w*.48]){
        cyl(x,h*.46,0,.13,h*.92,STEEL);
        cyl(x,.10,0,.31,.23,CONCRETE);
      }
      for(const y of [.21,h*.94])box(0,y,0,w,.077,.075,color);
    }else if(kind==="lotwall"){
      box(0,h*.45,0,w,h*.9,d,color);
      box(0,h*.94,0,w+.06,.16,d+.11,CONCRETE);
      for(const x of [-w*.43,-w*.14,w*.16,w*.44])box(x,h*.48,0,.2,h*.94,d+.07,STEEL);
    }else{
      const bush=new THREE.DodecahedronGeometry(.50,0);
      const leaves=["#728951","#879756","#637846","#a3985e"];
      for(let i=0;i<pieces;i++){
        const x=(i+.5)*w/pieces-w*.5;
        const r=.72+rng()*.47;
        part(bush,x,.57+rng()*.12,(rng()-.5)*.16,1.01,r*1.16,1.19,leaves[(i+seed)%4]);
      }
      bush.dispose();
    }
  } else if(kind==="dockstack"||kind==="dockreefer"||kind==="docktanks"||kind==="dockcrates"){
    const shades=["#bf654e","#ba8d4e","#53848a","#648575","#6689a1","#a27772","#9b9b77","#b8a68f"];
    for(let row=0;row<2;row++){
      const z=(row-.5)*d*.54, reef=kind==="dockreefer", tanks=kind==="docktanks", crates=kind==="dockcrates";
      const tiers=crates?1:reef||tanks?2:((seed+row)%3===0?3:2);
      for(let t=0;t<tiers;t++){
        const y=1.32+t*2.68, length=w*(t===2?.72:row===1?.91:.95), depth=d*.45, face=z+depth/2;
        const paint=reef?(row===0?"#d0d0b8":"#b3bec1"):tanks?"#9da897":shades[(seed+row*3+t*5)%shades.length];
        if(crates){
          box(0,.35,z,length,.68,depth,STEEL);
          for(let j=0;j<5;j++){
            const x=(j/5-.4)*length;
            const h=.85+rng()*1.40;
            box(x,.63+h/2,z,length*.155,h,depth*.80,j%2?paint:color);
            for(const q of [-.31,.31]) box(x+q,.65+h/2,face-.14,.10,h+.03,.11,CONCRETE);
          }
          box(0,.59,face,length,.16,.20,LINE);
        }else if(tanks){
          const rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI/2);
          part(UNIT_CYLINDER,0,y,z,2.06,length*.88,depth*.82,paint,rotation);
          for(const x of [-length*.46,length*.46]){
            for(const q of [-1,1])box(x,y,z+q*depth*.48,.18,2.48,.20,color);
            box(x,y+1.19,z,.24,.17,depth,color);box(x,y-1.18,z,.23,.16,depth,color);
          }
          for(const zSide of [-1,1]){
            box(0,y+1.21,z+zSide*depth*.48,length,.17,.15,STEEL);
            box(0,y-1.20,z+zSide*depth*.48,length,.19,.19,STEEL);
            beam([-length*.45,y-1.06,z+zSide*depth*.49],[-length*.33,y+1.06,z+zSide*depth*.49],.15,color);
          }
        }else{
          const shift=t===2?length*.11:0;
          box(shift,y,z,length,2.65,depth,paint);
          for(let x=-length*.469;x<length*.47;x+=reef?.82:.53){
            box(x+shift,y,face+.015,.09,2.34,.12,reef?"#a5aaa7":STEEL);
          }
          box(shift,y+1.28,face+.02,length,.14,.12,paint);
          box(shift,y-1.26,face+.02,length,.14,.11,STEEL);
          if(reef){
            box(-length*.42,y,face+.18,2.03,2.10,.27,"#727f81");
            for(let n=-.68;n<.75;n+=.19)box(-length*.42,y+n,face+.34,1.57,.051,.10,DARK);
          }
          if(row===1 || t===tiers-1){
            const brands=reef?["ICEWATER / REFRIGERATED","GREYSIDE / COLD CHAIN"]:
              ["NORTHSTAR / COAST LINE","RUST COAST / INTERMODAL","11-BELT / FREIGHT","MERIDIAN / PACIFIC","SEALANE / SHIPPING","ATLANTIC / LINE 88"];
            // The inboard faces are hidden by the other row; mark the exposed sides.
            const side=row===0?-1:1;
            const plaqueZ=z+side*(depth/2+.14);
            box(shift,y+.20,plaqueZ-side*.045,Math.min(8.1,length*.46+.1),.88,.18,STEEL);
            const plate=label(brands[(seed+row+t)%brands.length],shift,y+.20,plaqueZ+side*.055,
              Math.min(8,length*.46),.81,paint,reef?"#3c565c":"#eadbbd");
            if(side<0)plate.rotation.y=Math.PI;
          }
        }
      }
    }
  } else if(kind==="docklift"){
    box(0,1.13,0,w,1.75,d,color);
    box(-w*.24,2.47,.45,2.4,1.82,2.1,STEEL);
    box(-w*.27,2.67,d*.39,1.72,1.12,.17,GLASS);
    for(const x of [-w*.32,w*.31])for(const z of [-d*.44,d*.44]) {
      const r=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2);
      part(UNIT_CYLINDER,x,.77,z,1.64,.68,1.64,DARK,r);
      part(UNIT_CYLINDER,x,.77,z+(z<0?-.36:.36),.85,.11,.85,STEEL,r);
    }
    beam([-w*.14,2.55,0],[w*.55,7.1,0],.55,color);
    beam([w*.55,7.1,0],[w*.81,7.12,0],.39,STEEL);
    box(w*.81,6.85,0,.57,.37,d+.41,STEEL);
    for(const z of [-d*.49,d*.49])box(w*.81,6.51,z,.33,.50,.20,color);
  } else if(kind==="watertower"){
    for(const x of [-5.6,5.6])for(const z of [-5.6,5.6]){
      box(x,.33,z,2.15,.66,2.15,CONCRETE);
      beam([x,.55,z],[x*.61,23.8,z*.61],.53,STEEL);
    }
    for(let y=2.5;y<22;y+=5.3){
      const at=5.6*(1-.39*y/24),top=5.6*(1-.39*(y+5.3)/24);
      for(const v of [-1,1]){
        beam([-at,y,v*at],[top,y+5.3,v*top],.24,color);
        beam([at,y,v*at],[-top,y+5.3,v*top],.24,STEEL);
        beam([v*at,y,-at],[v*top,y+5.3,top],.22,STEEL);
        beam([v*at,y,at],[v*top,y+5.3,-top],.22,color);
      }
    }
    cyl(0,24.4,0,14.8,1.24,STEEL);
    cyl(0,28.73,0,14.2,7.4,color);
    cyl(0,31.84,0,14.41,.40,CONCRETE);
    cyl(0,26.28,0,14.34,.28,STEEL);
    const cap=new THREE.ConeGeometry(.5,1,24);
    part(cap,0,33.07,0,14.62,2.5,14.62,"#5e767d");cap.dispose();
    cyl(0,13.3,0,1.8,24.5,STEEL);
    for(let y=1.0;y<25;y+=.61)box(-2.9,y,4.29,.47,.087,.13,LINE);
    for(const x of [-3.15,-2.65])beam([x,0,4.29],[x,25,4.29],.06,STEEL);
    // Each nameplate sits tangent to the tank, with standoffs where the shell curves away.
    const signY=29.14, signZ=7.24;
    for(const side of [-1,1]) {
      for(const x of [-3.65,3.65])box(x,signY,side*6.64,.33,1.96,1.20,STEEL);
      box(0,signY,side*signZ,9.66,2.68,.19,STEEL);
      const plate=label(spec.sign,0,signY,side*(signZ+.11),9.5,2.55,"#526f78","#f0eee0",{wayfinding:true});
      if(side<0)plate.rotation.y=Math.PI;
    }
  } else if(kind==="expressgantry"){
    for(const x of [-w*.46,w*.46]){
      box(x,.36,0,.78,.72,.84,CONCRETE);
      box(x,4.51,0,.34,9.02,.35,STEEL);
      box(x,8.86,0,.58,.28,.54,STEEL);
    }
    for(const z of [-.39,.39]){
      box(0,8.67,z,w,1.18,.13,STEEL);
      for(let i=0;i<12;i++){
        const x=-w*.48+i*w*.081;
        beam([x,8.16+i%2,z],[x+w*.081,9.16-i%2,z],.085,"#929894");
      }
    }
    const destinations=seed%3===0?["← HARROW WARD","H-6  WEST","↓ WEST SHORE"]:
      seed%3===1?["H-6  EAST","GRAYSIDE →","↓ STATION ROW"]:["← WORKING PORT","H-6  WEST","↓ CINDER EXCHANGE"];
    for(let i=0;i<3;i++){
      const x=(i-1)*6.25, paint=i===1?"#385f8b":"#326b57";
      box(x,8.59,0,5.86,2.2,1.0,STEEL);
      label(destinations[i]+" / HARBOR COAST EXPRESSWAY",x,8.59,.516,5.69,2.05,paint,"#f2ebd4",{wayfinding:true});
      const back=label((i===1?"H-6  COAST":i?"NORTHSTAR →":"← GRAYSIDE")+" / RUST HARBOR",x,8.59,-.516,5.69,2.05,paint,"#f2ebd4",{wayfinding:true});
      back.rotation.y=Math.PI;
    }
  } else if(kind==="billboard"){
    box(0,.4,0,w,.80,d,CONCRETE);
    cyl(0,4.90,0,1.17,9.8,STEEL);
    cyl(0,8.12,0,1.26,.31,CONCRETE);
    box(0,11.8,0,13.2,4.62,.49,STEEL);
    box(0,9.18,.42,13.4,.25,1.24,STEEL);
    for(const x of [-4.5,.1,4.45]){
      beam([0,8.21,0],[x,9.18,.64],.21,STEEL);
      box(x,9.39,.91,.49,.30,.53,AMBER);
    }
    illustratedBillboard(spec,0,11.79,.26,12.95,4.34);
  } else if(kind==="driftwood"){
    beam([-w*.45,.19,-.22],[w*.46,.27,.20],.37,color);
    beam([-w*.14,.24,-.08],[w*.40,.52,-.78],.22,color);
    beam([-w*.35,.22,-.14],[-w*.22,.41,.51],.19,CONCRETE);
    for(let j=0;j<7;j++)box((rng()-.5)*w,.055,(rng()-.5)*d,.12+.25*rng(),.11,.16,"#afa08a");
  } else if(kind==="glassrail"){
    for(let x=-w/2;x<=w/2+.01;x+=w/6){
      box(x,.57,0,.085,1.14,.08,STEEL);
      if(x<w/2)box(x+w/12,.60,0,w/6-.09,.72,.035,"#7c8e89");
    }
    box(0,1.22,0,w,.075,.103,color);
  } else if(kind==="art"){
    box(0,.38,0,w,.76,d,"#b3a48e");
    const a=[[-.72,.71,-.69],[.77,.77,-.62],[.66,.78,.69],[-.73,.78,.61]];
    const b=[[.31,3.2,-.55],[.82,4.22,.32],[-.39,4.53,.48],[-.76,2.78,.42]];
    for(let i=0;i<4;i++){beam(a[i],b[i],.25,color);beam(b[i],b[(i+1)%4],.24,STEEL);}
    beam(a[0],b[2],.21,color);beam(a[2],b[0],.17,STEEL);
  } else if(["cornerhall","stepshop","taproom","signalbox"].includes(kind)) {
    const tall=kind==="cornerhall"||kind==="taproom";
    const accent=kind==="stepshop"?"#5a9c91":kind==="taproom"?"#a9624e":kind==="signalbox"?"#6b7d70":"#be8c55";
    box(0,h/2,0,w,h,d,color);
    box(0,.41,0,w+.18,.82,d+.21,CONCRETE);
    box(0,h-.23,0,w+.62,.57,d+.58,"#625c56");
    box(0,h+.18,0,w*.91,.25,d*.88,STEEL);
    if(tall){
      box(w*.25,h+.76,-d*.21,3.15,1.36,2.7,"#6d726a");
      box(-w*.32,h+.69,-d*.28,1.08,1.37,1.26,color);
      for(const z of [-d*.24,d*.29]) box(-w*.23,h+.22,z,w*.46,.21,.11,STEEL);
    }
    const face=d/2;
    const bays=tall?5:3;
    const span=w/bays;
    for(let i=0;i<bays;i++){
      const x=(i+.5)*span-w/2;
      const entry=(kind==="cornerhall"?i===1||i===4:i===Math.floor(bays/2));
      const xp=span*.82;
      const border=kind==="stepshop"?"#729f92":"#8b775f";
      box(x,1.47,face+.14,xp,2.72,.29,border);
      if(entry){
        box(x,1.41,face+.31,xp*.57,2.62,.14,DARK);
        box(x,1.69,face+.40,xp*.44,1.30,.04,i===1?"#496766":"#666c59");
        box(x+.18,1.10,face+.45,.085,.25,.12,LINE);
      }else{
        box(x,1.70,face+.31,xp*.87,1.43,.19,GLASS);
        box(x,1.73,face+.43,.11,1.47,.06,STEEL);
        box(x,1.43,face+.43,xp*.86,.12,.07,STEEL);
        box(x,.93,face+.43,xp,.12,.24,CONCRETE);
        for(let j=-1;j<=1;j++) {
          const dye=["#ae8056","#6d8a77","#b0807d"];
          box(x+j*xp*.21,1.21+j%2*.11,face+.43,.23,.33,.056,dye[(i+j+3)%3]);
        }
      }
      if(i%2===0 && kind!=="signalbox"){
        for(let j=0;j<9;j++){
          const xx=x+xp*(j/9-.444);
          const color=j%3===1?WHITE:accent;
          beam([xx,3.07,face+.18],[xx,2.70,face+1.56],xp*.112,color);
          box(xx,2.62,face+1.61,xp*.112,.16,.08,color);
        }
      }
    }
    label(spec.sign,0,3.72,face+.40,w*.87,1.23,DARK,kind==="stepshop"?"#a7ddd1":WHITE);
    for(const faceSide of [-1,1]){
      const zz=faceSide*(face+.065);
      for(let y=5.22;y<h-1.15;y+=2.35){
        for(let i=0;i<bays;i++){
          const x=(i+.5)*span-w/2;
          if(faceSide===1)sill(x,y,zz,span*.52,1.21);
          else box(x,y,zz,span*.48,1.11,.2,(i+seed)%6===0?AMBER:GLASS);
        }
        box(0,y-.77,zz,w+.2,.11,.15,CONCRETE);
      }
    }
    for(const side of [-1,1]){
      for(let z=-d*.29;z<d*.38;z+=2.5) {
        const x=side*(w/2+.09);
        box(x,h>6?4.77:2.10,z,.18,1.45,1.12,STEEL);
        box(x+side*.10,h>6?4.77:2.1,z,.08,1.17,.8,GLASS);
      }
      beam([side*(w*.46),1.0,-face-.15],[side*(w*.46),h-.5,-face-.15],.12,STEEL);
    }
    // Outdoor tables at the pub; utility step and delivery ramp on two shop fronts.
    if(kind==="taproom"){
      for(const x of [-w*.33,w*.32]){
        cyl(x,.77,face+1.24,1.31,.13,"#78745e"); box(x,.34,face+1.24,.13,.68,.13,STEEL);
        box(x-.84,.44,face+1.24,.42,.09,.53,accent);box(x+.84,.44,face+1.24,.42,.09,.53,accent);
      }
    }
    if(kind==="signalbox"){
      box(0,5.65,face+.6,w*.95,1.42,.33,GLASS);
      for(let x=-w*.45;x<=w*.46;x+=w*.14)box(x,5.65,face+.79,.105,1.5,.1,STEEL);
      box(0,6.45,face+.67,w+1.2,.23,.83,STEEL);
    }
  } else if(kind==="fishhut") {
    box(0,1.63,-.43,w,3.26,d-.84,color);
    box(0,3.32,0,w+.37,.18,d+.45,STEEL);
    box(0,1.65,d*.43,w*.84,1.50,.21,DARK);
    box(0,1.01,d*.49,w*.91,.17,.63,"#9f866c");
    for(const x of [-w*.36,w*.31]){
      box(x,2.12,d*.52,.09,2.1,.09,STEEL);
      box(x,.61,d*.55,.50,.43,.47,"#bda564");
    }
    wayfinding(spec.sign,0,2.79,d*.52+.055,w*.88,.79,"#4d685f");
    box(w*.31,.34,-d*.25,1.63,.66,.69,"#879479");
  } else if(kind==="lookout"){
    box(0,.23,0,w,.46,d,CONCRETE);
    box(0,2.33,0,w*.53,4.57,d*.57,color);
    box(0,h-1.2,0,w,1.92,d,CONCRETE);
    box(0,h-.24,0,w+.33,.21,d+.35,DARK);
    const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#443e39";ctx.fillRect(0,0,128,128);
    ctx.fillStyle="#e3cf9d";ctx.beginPath();ctx.arc(64,64,55,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#403d37";
    for(let i=0;i<12;i++){let a=i*Math.PI/6;ctx.fillRect(63+Math.sin(a)*44,62-Math.cos(a)*44,4,4);}
    ctx.strokeStyle="#4c4135";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(83,92);
    ctx.lineTo(64,64);ctx.lineTo(21,77);ctx.stroke();
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.NearestFilter;
    for(const r of [0,Math.PI,Math.PI/2,-Math.PI/2]){
      const f=new THREE.Mesh(new THREE.PlaneGeometry(1.61,1.61),new THREE.MeshBasicMaterial({map}));
      f.position.set(Math.sin(r)*(w/2+.02),h-1.20,Math.cos(r)*(d/2+.02));
      f.rotation.y=r;group.add(f);
    }
    label(spec.sign,0,1.72,d*.292,1.35,.53,"#5e554b",WHITE);
  } else if(kind==="payphone"){
    box(0,1.27,-d*.34,w*.86,h,d*.21,color);
    for(const x of [-w*.42,w*.42])box(x,1.27,0,.10,h,d*.81,STEEL);
    box(0,h-.08,0,w+.12,.22,d+.13,"#9f694b");
    box(0,1.46,-d*.17,.50,.72,.18,STEEL);
    box(.13,1.53,-d*.05,.11,.56,.12,DARK);
    wayfinding(spec.sign,0,h-.35,d*.41,w*.77,.36,color);
  } else if(kind==="bench"||kind==="planter"){
    if(kind==="bench"){
      const seat=HARBOR_BENCH_SEAT,length=w*seat.widthRatio;
      for(const x of [-length*.36,length*.36])box(x,.25,0,.12,seat.centerY,seat.depth,STEEL);
      for(const z of [-.18,0,.18])box(0,seat.centerY,z,length,seat.thickness,.12,color);
      for(const y of [.70,.91])box(0,y,-.23,length,.119,.105,color);
      cyl(w*.40,.38,.02,.47,.76,STEEL);cyl(w*.40,.78,.02,.49,.14,DARK);
    }else{
      box(0,.25,0,w,.50,d,color);
      box(0,.50,0,w-.29,.061,d-.27,"#5f5540");
      for(const x of [-w*.34,w*.33])box(x,.42,0,.06,.08,d,CONCRETE);
    }
  } else if(kind==="servicebin"){
    box(0,.63,0,w,1.05,d,color);
    box(0,1.20,0,w+.08,.16,d+.11,DARK);
    for(const x of [-w*.35,w*.35])box(x,.73,d/2,.132,.89,.11,STEEL);
    box(0,.82,d*.521,w*.65,.17,.073,LINE);
    box(.32,.93,d*.57,.16,.39,.10,WHITE);
  } else if(kind==="bollards"||kind==="rustgate"){
    for(const x of [-w*.43,w*.43]){
      box(x,.16,0,.36,.32,.30,CONCRETE);
      cyl(x,kind==="bollards"?.54:1.31,0,.17,kind==="bollards"?.85:2.5,color);
    }
    if(kind==="rustgate"){
      box(0,2.48,0,w,.38,.21,STEEL);
      label(seed%2?"TOWPATH / WALK THROUGH":"CUT THROUGH / TO HARROW",0,2.48,.116,w*.86,.34,"#6b6953",WHITE);
    }
  } else if(kind==="rooftop"){
    const galvanized="#697877", tankPaint="#8aaca6", palePaint="#b2c5b5";
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
    const leg=([x,z],y)=>{
      const t=(y-.12)/1.25;
      return [x*w*(.325-.07*t),y,z*d*(.33-.055*t)];
    };
    for(const corner of corners){
      const [x,,z]=leg(corner,.12);
      box(x,.04,z,.44,.16,.40,CONCRETE);
      box(x,.125,z,.28,.055,.26,galvanized);
      beam(leg(corner,.13),leg(corner,1.42),.178,STEEL);
    }
    // Every brace and hanger terminates on its own post, not in midair.
    for(let i=0;i<4;i++){
      const a=corners[i], b=corners[(i+1)%4];
      beam(leg(a,1.32),leg(b,1.32),.18,STEEL);
      beam(leg(a,.40),leg(b,.40),.085,galvanized);
      beam(leg(a,.31),leg(b,1.24),.086,galvanized);
      beam(leg(b,.31),leg(a,1.24),.075,STEEL);
    }
    box(0,1.39,0,w*.59,.13,d*.67,DARK);
    cyl(0,1.47,0,w*.72,.16,STEEL);
    cyl(0,2.08,0,w*.77,1.17,tankPaint);
    cyl(0,1.62,0,w*.79,.13,galvanized);
    cyl(0,2.19,0,w*.779,.072,palePaint);
    cyl(0,2.68,0,w*.825,.135,STEEL);
    cyl(0,2.77,0,w*.785,.079,tankPaint);
    cyl(-.40,2.85,-.18,.58,.14,galvanized);
    cyl(-.40,2.945,-.18,.51,.075,palePaint);
    // Off-centre breather, fill hose and fixed access ladder.
    cyl(.45,3.00,.24,.19,.45,galvanized);
    cyl(.45,3.258,.24,.30,.105,DARK);
    cyl(.45,3.316,.24,.34,.035,galvanized);
    for(const x of [.29,.63]) {
      beam([x,.15,1.24],[x,2.89,1.14],.055,STEEL);
      beam([x,2.58,1.14],[x,2.58,.96],.068,galvanized);
      beam([x,.39,1.23],[x,.39,.87],.065,galvanized);
    }
    for(let y=.30;y<2.80;y+=.225)box(.46,y,1.245-(y-.15)*.037,.41,.045,.056,galvanized);
    beam([-1.17,.19,-.35],[-1.17,1.91,-.35],.115,STEEL);
    beam([-1.17,1.91,-.35],[-.99,1.91,-.35],.12,galvanized);
    box(-1.245,.55,-.35,.10,.16,.23,WHITE);
  } else if (kind === "arrivalMark") {
    // Diegetic pavement paint: no walls, collision or floating markers.
    const paint = (x, z, sx, sz, angle = 0) => {
      part(UNIT_BOX,x,.135,z,sx,.013,sz,color,angle ? new THREE.Quaternion().setFromAxisAngle(Y,angle) : null);
    };
    if (spec.marking === "walk") {
      for (let i = -2; i <= 2; i++) paint(0,i*.57,w,.20);
      for (const x of [-.74,.74]) paint(x,0,.043,d*.95);
    } else if (spec.marking === "chevron") {
      paint(-.28,-.06,.15,.81,-.74);
      paint(.28,-.06,.15,.81,.74);
      paint(0,.44,.17,.64);
    } else {
      paint(0,.63,w,.16);
      for (const x of [-2.25,2.25]) paint(x,-.04,.13,1.34);
    }
  } else if(kind==="paving"){
    // A fine grid lets paint and concrete follow graded roads without clipping.
    const nonflat = new THREE.BoxGeometry(1,1,1,Math.ceil(w/2.4),1,Math.ceil(d/2.4));
    const slab=(x,z,a,b,y,paint)=>part(nonflat,x,y,z,a,.055,b,paint);
    slab(0,0,w,d,.047,color);
    const parking=w===18, loading=w===26;
    if (spec.stalls === 2) {
      const ink = "#efeadf";
      for (const x of [-w * .44, 0, w * .44]) slab(x, -.22, .105, d * .77, .080, ink);
      slab(0, -d * .42, w * .88, .105, .080, ink);
    } else if(parking || loading) {
      const ink=parking?"#c8bfa0":"#c19358";
      for(let j=-w/2+.8;j<w/2-.6;j+=parking?2.65:3.45){
        slab(j,.25,.13,d*.82,.080,ink);
        if(loading)slab(j+.48,-d*.38,.73,.21,.081,ink);
      }
      slab(0,d*.42,w*.93,.12,.080,ink);
    }else{
      for(let j=-w/2+.4;j<w/2-.25;j+=2.35)slab(j,0,.072,d,.079,STEEL);
      slab(0,-d*.43,w,.084,.080,CONCRETE);
    }
    nonflat.dispose();
  } else if(kind==="depot"){
    box(0,h*.50,-1.25,w,h,d-2.5,color);
    box(0,h+.04,0,w+.55,.29,d+.5,STEEL);
    for(const x of [-w*.42,-w*.15,w*.15,w*.42]) {
      box(x,2.0,d*.40,.28,4.0,.25,STEEL);
      sill(x,2.31,d*.27,2.4,2.2);
      box(x,3.78,d*.46,2.35,.14,.33,AMBER);
    }
    label(spec.sign,0,4.62,d*.53,w*.76,.95,"#394f55");
    box(0,.13,d*.36,w+.3,.26,d*.39,CONCRETE);
    box(-4.35,.49,d*.46,3.8,.16,.61,STEEL);
    box(4.0,.49,d*.46,4.3,.16,.61,STEEL);
  } else if(kind==="kiosk"){
    box(0,1.38,0,w,2.76,d,color);
    box(0,2.82,0,w+.46,.31,d+.4,STEEL);
    box(0,1.57,d*.515,w*.77,1.15,.13,GLASS);
    box(0,1.03,d*.58,w*.87,.12,.69,CONCRETE);
    label(spec.sign,0,2.29,d*.567,w*.92,.65,"#514338");
    for(const x of [-.92,.14,.94])box(x,1.23,d*.593,.28,.38,.26,colors[(seed+Math.round(x+3))%colors.length]);
  } else if(kind==="shelter"){
    for(const x of [-w*.46,w*.46]) for(const z of [-d*.37,d*.37]) box(x,1.32,z,.13,2.64,.12,STEEL);
    box(0,2.66,0,w,.18,d,color);
    box(0,1.38,-d*.35,w*.89,1.34,.12,"#657e79");
    box(0,.56,-d*.17,w*.72,.14,.65,"#9b815d");
    label(spec.sign,0,2.46,d*.47,w*.85,.29,"#43575a");
  } else if(kind==="districtsign"){
    for(const x of [-.85,.85]){
      box(x,.14,0,.68,.28,.66,CONCRETE);
      box(x,1.86,0,.15,3.72,.12,STEEL);
    }
    const morrow=spec.sign.startsWith("MORROW /");
    if(morrow) {
      wayfinding(spec.sign,0,3.46,-.064,w*1.10,1.52,color);
    } else {
      box(0,3.42,0,w,1.19,.17,color);
      box(0,3.42,-.106,w*.91,.95,.06,STEEL);
      label(spec.sign,0,3.42,.093,w*.987,1.16,color);
      box(0,2.78,.09,1.74,.14,.09,LINE);
    }
  } else if(kind==="boardwalk"){
    for(let x=-w/2+1.92;x<w/2;x+=3.84){
      box(x,.23,0,3.80,.55,d,color);
      box(x,.57,0,3.80,.12,d+.09,CONCRETE);
      box(x,1.01,-d*.35,.13,.86,.15,STEEL);
    }
    box(0,1.35,-d*.35,w,.11,.12,STEEL);
    box(0,.98,-d*.35,w,.072,.085,STEEL);
  } else if(kind==="hoarding"){
    for(let x=-w/2+1;x<w/2;x+=2){
      box(x,.24,0,1.96,.48,.58,CONCRETE);
      box(x,1.44,0,1.96,2.09,.16,x<0?color:"#555c58");
      box(x,1.49,.13,1.85,.12,.13,LINE);
      box(x,1.50,-.06,.12,2.36,.18,STEEL);
    }
    // Stand the plaque proud of the yellow rail rather than drawing it through the face.
    wayfinding(seed%2 ? "HARD HATS / CINDER" : "KEEP CLEAR / CINDER",-.65,1.79,.20,5.65,1.34,"#775346");
  } else if(kind==="pallets"){
    for(let i=0;i<3;i++){
      const x=w*(i/3-1/3);
      box(x,.13,0,1.37,.26,d*.94,STEEL);
      const a=.68+rng()*.62;
      box(x,.25+a/2,0,1.22,a,d*.82,i===1?color:"#8d785d");
      for(const b of [-.47,.47]) box(x+b,.23+a*.49,d*.43,.12,a,.17,CONCRETE);
    }
  } else if(kind==="mural"){
    box(0,h/2,0,w,h,d,color);
    box(0,h,.025,w+.14,.18,d+.11,CONCRETE);
    const canvas=document.createElement("canvas");canvas.width=384;canvas.height=128;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#555852";ctx.fillRect(0,0,384,128);
    const paint=["#d5a053","#a56048","#638387","#a39472"];
    for(let i=0;i<12;i++){
      const x=i*37-50,y=24+(i%3)*17;ctx.fillStyle=paint[i%4];ctx.beginPath();
      ctx.moveTo(x,y);ctx.lineTo(x+83,y-27);ctx.lineTo(x+58,y+81);ctx.lineTo(x-20,y+109);ctx.closePath();ctx.fill();
    }
    ctx.strokeStyle="#3f4548";ctx.lineWidth=7;ctx.font="900 48px sans-serif";
    ctx.strokeText("SHIFT CHANGE",12,83,356);ctx.fillStyle="#dfc495";ctx.fillText("SHIFT CHANGE",12,83,356);
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.NearestFilter;
    const picture=new THREE.Mesh(new THREE.PlaneGeometry(w*.96,h*.83),new THREE.MeshBasicMaterial({map}));
    picture.position.set(0,h*.51,d*.502);group.add(picture);
  } else if (kind==="panel" || kind==="prison") {
    const prison=kind==="prison";
    const concrete=prison?"#79766d":"#8e8d7e";
    // Set the living rooms back behind continuous balcony decks. The
    // stair towers stay on the original entry line on both street faces.
    const gallery=!prison && seed%2===0;
    const setback=gallery ? .78 : 0;
    box(0,h/2,0,w,h,d-2*setback,color);
    box(0,.32,0,w+.3,.64,d+.3,CONCRETE);
    box(0,h+.12,0,w+.38,.34,d+.38,STEEL);
    const floors=Math.floor(h/2.9), bays=Math.round(w/(prison?3.3:3.0));
    for(const face of [-1,1]){
      for(let a=0;a<bays;a++) {
        const x=w*((a+.5)/bays-.5), stair=!prison && a%5===2;
        if(gallery){
          const pitch=w/bays;
          if(stair){
            box(x,h/2,face*(d/2-setback/2),pitch,h,setback,color);
            box(x,h+1.12,face*(d/2-1.12),pitch,2.24,2.24,concrete);
            box(x,h+2.28,face*(d/2-1.12),pitch+.32,.18,2.58,STEEL);
            box(x,h+1.48,face*(d/2+.04),pitch*.69,.53,.1,DARK);
          }else{
            box(x-pitch/2,h/2,face*(d/2-.03),.14,h,1.54,concrete);
          }
        }
        for(let b=0;b<floors;b++) {
          const y=1.63+b*2.84, z=face*(d/2+.12-(stair?0:setback));
          if(stair && b===0) {
            box(x,1.2,z,1.55,2.4,.28,DARK);
            box(x,2.56,z+face*.35,2.4,.22,1.0,concrete);
          } else {
            const width=prison?1.0:stair?.68:1.73, height=prison?.82:1.28;
            box(x,y,z,width+.22,height+.18,.29,concrete);
            box(x,y,z+face*.17,width,height,.08,rng()<.17&&!prison?AMBER:GLASS);
            for(const bar of prison?[-.30,0,.30]:[.29]) box(x+bar,y,z+face*.23,.075,height,.07,STEEL);
            if(gallery && !stair){
              const pitch=w/bays, yDeck=y-.81;
              box(x,yDeck,face*(d/2+.04),pitch,.18,1.66,concrete);
              const paint=(b<2 || b>=floors-2)?"#627775":"#8e6753";
              box(x,yDeck+.42,face*(d/2+.77),pitch-.12,.68,.12,paint);
              box(x,yDeck+.8,face*(d/2+.77),pitch,.09,.16,STEEL);
            }else if(!prison && !stair && (a+b+seed)%3!==0) {
              box(x,y-.81,z+face*.46,2.16,.17,.93,concrete);
              box(x,y-.52,z+face*.90,2.11,.55,.10,a%6<3?"#627775":"#8e6753");
            }
          }
        }
        if(!gallery)box(x-w/(2*bays),h*.5,face*(d/2+.03),.13,h,.10,concrete);
      }
    }
    if(gallery){
      for(const side of [-1,1]){
        box(side*(w/2-.08),h/2,0,.18,h,d,concrete);
        box(0,h+.44,side*(d/2+.36),w+.36,.34,1.09,STEEL);
      }
    }
    for(const x of [-w*.27,0,w*.30]) box(x,h+.43,-.85,1.45,.65,2.16,concrete);
    if(!prison){
      for(const x of [-w*.31,w*.28]){
        beam([x,h,0],[x,h+2.5,0],.085,STEEL);
        beam([x-.8,h+2,0],[x+.8,h+2,0],.08,STEEL);
      }
    }
    if(spec.sign) {
      box(0,1.45,d/2+.20,4,2.9,.45,DARK);
      if(prison) {
        // The bars reach 0.385 m past the facade; the solid nameplate covers them.
        wayfinding(spec.sign,0,4.55,d/2+.41,Math.min(w*.51,14),1.95,"#39494b");
      } else {
        label(spec.sign,0,4.4,d/2+.29,w*.58,1.55);
      }
    }
  } else if(kind==="wall") {
    box(0,h/2,0,w,h,d,color);
    box(0,h,0,w+.12,.24,d+.22,STEEL);
    for(let i=-2;i<=2;i++)box(i*w/5,2.35,0,.36,4.7,d+.26,CONCRETE);
    for(const zz of [-.31,.31]){
      beam([-w*.5,h+.38,zz],[w*.5,h+.38,zz],.045,STEEL);
      beam([-w*.5,h+.64,zz],[w*.5,h+.64,zz],.044,STEEL);
      for(let i=-2;i<=2;i++) beam([i*w/5,h,zz*.38],[i*w/5,h+.66,zz],.061,STEEL);
    }
  } else if(kind==="watch"){
    box(0,h*.38,0,w*.53,h*.76,d*.53,color);
    box(0,h-2.3,0,w,2.0,d,CONCRETE);
    box(0,h-1.21,0,w*.96,1.24,d*.96,GLASS);
    for(const x of [-w*.43,0,w*.43])for(const z of [-d*.49,d*.49])box(x,h-1.2,z,.14,1.38,.18,STEEL);
    box(0,h-.43,0,w+.45,.45,d+.45,DARK);
    box(0,h+.07,0,1.1,.59,1.1,STEEL);
  } else if (kind==="playcourt"){
    box(0,.045,0,w,.09,d,color);
    box(0,.095,0,w-1,.02,d-1,"#707d6e");
    for(const xx of [-w*.43,w*.43,0]) box(xx,.12,0,.105,.019,d*.83,WHITE);
    for(const zz of [-d*.42,d*.42]) box(0,.12,zz,w*.86,.019,.105,WHITE);
    for(const x of [-w*.38,w*.38]){
      box(x,1.64,0,.14,3.28,.14,STEEL);
      box(x,2.98,0,.12,.88,1.68,WHITE);
      box(x*.95,2.71,0,.39,.09,.49,"#a46045");
    }
  } else if (kind==="frame"){
    const step=3.17, floors=Math.floor(h/step);
    // The hoist stays against the solid core side as the decks step back.
    const phase=(seed>>>0)%3, side=seed%2?1:-1, rust="#9c624b";
    for(let floor=0;floor<floors;floor++){
      const y=floor*step, partial=floor>=floors-1-phase;
      const inset=floor===floors-1 && phase===2;
      const width=inset?w*.38:partial?w*.69:w;
      const center=side*(width-w)/2;
      box(center,y+.19,0,width,.37,d,color);
      for(const x of [-w*.43,-w*.14,w*.16,w*.43])for(const z of [-d*.41,0,d*.41]){
        if(Math.abs(x-center)>width/2)continue;
        box(x,y+1.55,z,.58,3.10,.58,CONCRETE);
        if(floor===floors-1 || (floor===floors-2-phase && x*side>w*.19))for(const dx of [-.19,.19])
          beam([x+dx,y+3,z-.16],[x+dx,y+4.2,z-.16],.047,"#774834");
      }
      if(floor<3) {
        box(-w*.43,y+1.51,0,.22,2.44,d*.75,"#9c624b");
        for(let j=0;j<3;j++)box(-w*.28+j*w*.29,y+.86,-d*.42,2.2,1.51,.17,"#9c624b");
      }
      if(floor>0){
        box(center,y+.98,d*.5,width-.4,.14,.12,LINE);
        for(let x=.42;x<width;x+=3.65)box(center-width/2+x,y+.69,d*.5,.09,.71,.09,rust);
      }
      // Temporary diagonal braces and a mesh-clad hoist tower.
      const hx=-side*w*.31, z=d/2+.42;
      for(const dir of [-1,1])box(hx+dir*1.21,y+1.6,z,.19,3.23,.65,rust);
      beam([hx-1.21,y,z+.31],[hx+1.21,y+step,z+.31],.13,LINE);
      beam([hx+1.21,y,z+.31],[hx-1.21,y+step,z+.31],.13,LINE);
      if(floor===4+phase){
        box(hx,y+1.28,z,2.29,2.41,1.57,LINE);
        box(hx,y+1.47,z+.79,1.86,1.47,.14,STEEL);
        for(let i=-2;i<=2;i++)box(hx+i*.34,y+1.47,z+.89,.07,1.48,.07,LINE);
      }
      if(floor>1 && !partial && floor%2===phase%2){
        box(side*5.39,y+.44,d/2+.96,6.7,.16,2.13,rust);
        for(const x of [2.43,8.36])beam([side*x,y+.44,d/2+1.95],[side*x,y-1.64,d/2],.15,STEEL);
        box(side*5.39,y+1.04,d/2+1.94,6.7,1.08,.12,LINE);
      }
    }
    const core=-side*w*.25;
    box(core,h*.52,0,4.38,h*1.04,4.72,"#766b5c");
    box(core,h*1.04,0,4.86,.42,5.17,CONCRETE);
    for(const dx of [-1.6,0,1.6])box(core+dx,h*1.04+.73,1.93,.11,1.46,.11,rust);
  } else if (kind==="crane"){
    const boom=56, left=-16, right=40, base=1.5, top=h-3;
    box(0,.22,0,w,.44,d,CONCRETE);
    for(const x of [-base,base]) for(const z of [-base,base])beam([x,0,z],[x,top,z],.24,color);
    for(let y=0;y<top-3;y+=3.4)for(const z of [-base,base]){
      beam([-base,y,z],[base,y+3.4,z],.18,color);
      beam([base,y,z],[-base,y+3.4,z],.18,color);
    }
    for(const z of [-.81,.81]){
      beam([left,top,z],[right,top,z],.23,color);
      beam([left,top+2,z],[right,top+2,z],.21,color);
      for(let i=0;i<14;i++)beam([left+i*4,top+(i%2)*2,z],[left+(i+1)*4,top+(1-i%2)*2,z],.13,color);
    }
    box(-12,top-1.5,0,4.7,3,2.6,CONCRETE);
    box(2.2,top-1.21,0,3.2,2.56,2.4,STEEL);
    box(2.5,top-.94,1.32,2.25,1.25,.15,GLASS);
    beam([boom*.53,top,0],[boom*.53,top-19,0],.058,STEEL);
    box(boom*.53,top-19,0,.42,.77,.4,DARK);
  } else if (kind==="reactor") {
    cyl(0,6,0,w,12,color);
    cyl(0,12,0,w*1.015,.46,CONCRETE);
    const dome=new THREE.SphereGeometry(.5,24,12,0,Math.PI*2,0,Math.PI/2);
    part(dome,0,12,0,w*.98,21,w*.98,color); dome.dispose();
    box(0,2,d*.44,w*.30,4,d*.17,STEEL);
    box(0,2,d*.53,w*.16,3.5,.16,DARK);
    box(0,4.1,d*.53,w*.32,.27,.26,LINE);
  } else if (kind==="cooling") {
    const count=20, radius=t=>w/2*(.575+.425*((t-.66)/.66)**2);
    for(let i=0;i<count;i++){
      const a=i/count,b=(i+1)/count, height=h/count;
      const ring=new THREE.CylinderGeometry(radius(b),radius(a),height,32,1,true);
      part(ring,0,(a+b)*h/2,0,1,1,1,i%5===0?"#797c76":color);
      ring.dispose();
    }
    const rim=new THREE.CylinderGeometry(radius(1)*.93,radius(1)*.95,1.2,32,1,true);
    part(rim,0,h-.55,0,1,1,1,STEEL,new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI));
    rim.dispose();
    cyl(0,h*.46,0,radius(.48)*1.95,.19,DARK);
    for(let j=0;j<20;j++){
      const a=j/20*Math.PI*2,b=(j+.5)/20*Math.PI*2;
      beam([Math.cos(a)*w*.48,0,Math.sin(a)*w*.48],[Math.cos(b)*w*.47,5,Math.sin(b)*w*.47],.48,CONCRETE);
    }
  } else if (kind==="switchgear"){
    terrace("#6d7167",.13);
    for(const x of [-w*.35,0,w*.35]){
      box(x,1.33,0,3.6,2.66,5.6,color);
      for(const z of [-5,5])for(const dx of [-2.2,2.2])box(x+dx,2.52,z,.21,5.04,.21,STEEL);
      for(const z of [-5,5])beam([x-2.2,4.99,z],[x+2.2,4.99,z],.24,STEEL);
      for(const z of [-5,5])beam([x,4.84,z],[x,3.14,0],.069,DARK);
      for(const z of [-1.5,0,1.5])cyl(x,2.95,z,.45,.62,CONCRETE);
    }
  } else if(kind==="tank"){
    const style=Math.abs(seed)%5, dome=style===2;
    cyl(0,.32,0,w, .64, CONCRETE);
    cyl(0,h*.51-(dome ? .15 : 0),0,w*.85,h*.93-(dome ? .30 : 0),color);
    cyl(0,h*.95,0,w*.88,.32,STEEL);
    for(const y of [2,5,8,11]) cyl(0,y,0,w*.867,.23,STEEL);
    if(dome){
      tankCap ??= new THREE.SphereGeometry(.5,16,5,0,Math.PI*2,0,Math.PI/2);
      part(tankCap,0,h*.95,0,w*.866,1.65,w*.866,color);
      cyl(0,h+.21,0,.88,.23,STEEL);
      for(const x of [-.08,.49]){
        beam([x,h-.05,d*.45],[x,h,d*.36],.08,STEEL);
        for(const y of [1,4,7,10])box(x,y,d*.43,.08,.09,d*.04,STEEL);
      }
    }else cyl(0,h,0,w*.69,.65,STEEL);
    if(style===3){
      // Twin risers with flange collars and returns over the roof.
      for(const x of [-1.95,-1.31]){
        cyl(x,h*.52,5.14,.31,h*.94,STEEL);
        for(const y of [1.4,6,10.7])cyl(x,y,5.14,.47,.13,color);
        beam([x,h*.98,5.14],[x,h*.98,3.54],.31,STEEL);
      }
      for(const y of [2,5,8,11])box(-1.63,y,4.98,1.15,.14,.58,STEEL);
    }
    for(let y=.6;y<h;y+=.5) box(.21,y,d*.45,.52,.055,.08,STEEL);
    for(const x of [-.08,.49]) box(x,h/2,d*.45,.08,h,.09,STEEL);
  } else if(kind==="stack"){
    const foot=.64, shoulder=h-.57, radius=y=>THREE.MathUtils.lerp(w*.423,w*.292,(y-foot)/(shoulder-foot));
    // One textured, tapered shaft; contrasting bands are colored portions of
    // the same surface rather than overlaid geometry.
    const points=[foot,h*.73,h*.785,h*.84,h*.895,shoulder];
    const paints=["#98674f","#cab79b","#a3614b","#cab79b","#775747"];
    const pos=[], norm=[], uv=[], rgb=[];
    for(let j=0;j<paints.length;j++){
      const lo=points[j], hi=points[j+1], shade=new THREE.Color(paints[j]);
      const strip=new THREE.CylinderGeometry(radius(hi),radius(lo),hi-lo,24,1,true);
      const {position,normal,uv:tex}=strip.attributes;
      for(let k=0;k<strip.index.count;k++){
        const i=strip.index.getX(k), y=position.getY(i)+(lo+hi)/2;
        pos.push(position.getX(i),y,position.getZ(i));
        norm.push(normal.getX(i),normal.getY(i),normal.getZ(i));
        uv.push(tex.getX(i)*5,y/2.15);
        rgb.push(shade.r,shade.g,shade.b);
      }
      strip.dispose();
    }
    const shaftGeo=new THREE.BufferGeometry();
    for(const [key,values,size] of [["position",pos,3],["normal",norm,3],["uv",uv,2],["color",rgb,3]]){
      shaftGeo.setAttribute(key,new THREE.Float32BufferAttribute(values,size));
    }
    const shaft=new THREE.Mesh(shaftGeo,new THREE.MeshLambertMaterial({vertexColors:true,map:harborFinish("brick")}));
    shaft.castShadow=shaft.receiveShadow=true;group.add(shaft);

    cyl(0,.23,0,w,.46,CONCRETE);
    cyl(0,.53,0,w*.91,.24,"#9d9480");
    cyl(0,.74,0,w*.88,.22,"#6d5549");
    for(const y of [h*.22,h*.47,h*.72])cyl(0,y,0,2*radius(y)+.105,.165,"#66534b");
    const rim=new THREE.LatheGeometry([
      [radius(shoulder),shoulder-.02],[w*.334,shoulder+.055],[w*.334,h-.08],
      [w*.315,h],[w*.244,h],[w*.24,h-.14],[w*.236,shoulder-.34],
    ].map(([r,y])=>new THREE.Vector2(r,y)),24);
    part(rim,0,0,0,1,1,1,STEEL);
    rim.dispose();
    cyl(0,shoulder-.37,0,w*.477,.10,DARK);
    const ladderZ=y=>radius(Math.max(y,foot))+.115;
    for(const x of [-.26,.26]){
      beam([x,1.24,ladderZ(1.24)],[x,shoulder+.03,ladderZ(shoulder)+.04],.085,STEEL);
      for(let y=1.65;y<shoulder-1;y+=3.5)beam([x,y,ladderZ(y)-.23],[x,y,ladderZ(y)+.025],.07,STEEL);
    }
    for(let y=1.40;y<shoulder-.12;y+=.52)box(0,y,ladderZ(y)+.013,.57,.065,.081,STEEL);
    box(0,.96,w*.422,.86,.72,.22,STEEL);
    box(0,.96,w*.453,.64,.51,.11,DARK);
    box(.16,.96,w*.47,.18,.055,.055,WHITE);
  } else if(kind==="container") {
    const cargo=Math.floor(Math.abs(seed)/3)%3;
    function freightBox(base,width,depth,height,paint,isTop){
      const reefer=cargo===1&&!isTop, worn=cargo===0&&!isTop;
      if(reefer)paint="#ced3c3";
      const hw=width/2, hd=depth/2, rail=.153;
      const shade=(factor)=>"#"+new THREE.Color(paint).multiplyScalar(factor).getHexString();
      const frame=shade(.69), bevel=shade(.83), seam=shade(.50), shell=shade(.92);
      const low=base+rail, high=base+height-rail;
      const roof=base+height-.047;
      // Fold a door back against the rusty single units. A shallow dark
      // cargo bay keeps the visual opening within the solid lot boundary.
      const open=worn && seed%3===0;
      const recess=open ? .72 : 0;
      box(recess/2,base+height*.5,0,width-.25-recess,height-.135,depth-.25,shell);
      // True trapezoidal folds use a strip of quads, not full boxes for every rib.
      const corrugation=(count,reach,wall,side,alongX)=>{
        const point=(u,y,r)=>alongX?[u,y,side*r]:[-side*r,y,u];
        const quad=(a,b,c,d,paint)=>{
          if(side<0)[a,b,c,d]=[b,a,d,c];
          const dx=b[0]-a[0], dz=b[2]-a[2], k=Math.hypot(dx,dz);
          if(!batches.has(paint))batches.set(paint,{p:[],n:[]});
          const {p,n}=batches.get(paint);
          for(const v of [a,b,c,a,c,d]){p.push(...v);n.push(-dz/k,0,dx/k);}
        };
        const step=reach*2/count;
        for(let i=0;i<count;i++){
          const start=-reach+i*step;
          const xs=[start,start+step*.22,start+step*.67,start+step*.83,start+step];
          const dent=worn&&alongX&&(i===6||i===7||i===18);
          const zs=[wall-.09,wall-(dent ? .08 : .017),wall-.017,wall-.09,wall-.09];
          if(worn&&alongX&&i%5===0){
            const length=.26+rng()*.68;
            box(xs[1]+.056,high-length/2,side*(wall-.016),.107,length,.009,"#854731");
            box(xs[1]+.09,high-.082,side*(wall-.01),.18,.164,.008,"#ad6943");
          }
          for(let j=0;j<4;j++){
            quad(point(xs[j],low,zs[j]),point(xs[j+1],low,zs[j+1]),
              point(xs[j+1],high,zs[j+1]),point(xs[j],high,zs[j]),j===1?paint:j===3?shell:bevel);
          }
        }
      };
      const folds=Math.max(1,Math.round((width-.28)/.47));
      for(const side of [-1,1])corrugation(folds,hw-.14,hd,side,true);
      // Doors face local -X; the opposite end is a ribbed bulkhead.
      if(reefer){
        box(hw-.098,base+height/2,0,.082,high-low,depth-.29,STEEL);
        box(hw-.042,high-.48,0,.031,.85,depth-.48,DARK);
        for(let i=0;i<6;i++)box(hw-.016,high-.14-i*.13,0,.03,.054,depth-.53,galvanizedPaint);
        for(const side of [-1,1]){
          box(hw-.042,low+.60,side*.65,.031,1.08,1.21,paint);
          box(hw-.016,low+.79,side*.65,.03,.12,.36,DARK);
          box(hw*.76,high-.21,side*hd,1.32,.29,.022,"#36748b");
        }
      }else corrugation(6,hd-.14,hw,-1,false);
      for(const z of [-hd+.068,hd-.068])for(const y of [base+rail*.5,base+height-rail*.5]){
        box(0,y,z,width,rail,.136,frame);
      }
      for(const x of [-hw+.07,hw-.07])for(const y of [base+rail*.5,base+height-rail*.5]){
        box(x,y,0,.14,rail,depth-.272,frame);
      }
      for(const x of [-hw+.076,hw-.076])for(const z of [-hd+.076,hd-.076]){
        box(x,base+height/2,z,.152,height,.152,frame);
        for(const y of [base+.096,base+height-.096])box(x,y,z,.157,.19,.157,STEEL);
      }
      for(let i=1;i<=10;i++)box(-hw+width*i/11,roof,0,.074,.042,depth-.29,bevel);
      const end=-hw;
      box(end+.052+recess,base+height*.5,0,.099,height-rail*2,depth-.29,open?DARK:seam);
      if(open){
        box(end+.41,low,0,.85,.08,depth-.28,frame);
        box(end+.41,high,0,.85,.08,depth-.28,frame);
        box(end+.79,base+height*.5,-hd-.056,hd-.18,height-rail*2,.08,paint);
        for(const x of [.34,1.21])box(end+x,base+height*.5,-hd-.12,.06,height-.39,.06,STEEL);
        box(end+.47,low+.27,-.48,.54,.54,.73,"#947251");
      }
      for(const side of [-1,1]){
        if(open && side<0)continue;
        const z=(hd-.15)*.5*side;
        box(end+.034,base+height*.5,z,.081,height-rail*2-.058,hd-.18,paint);
        for(const y of [low+.25,high-.25])box(end+.002,y,z,.052,.102,hd-.245,frame);
        for(const y of [low+.16,base+height*.51,high-.16]){
          box(end+.004,y,side*(hd-.19),.082,.095,.27,STEEL);
        }
        for(const z of [side*.29,side*.87]){
          box(end-.025,base+height*.5,z,.055,height-.38,.055,STEEL);
          for(const y of [low+.34,high-.34])box(end-.008,y,z,.092,.083,.139,galvanizedPaint);
        }
        box(end-.043,base+.82,side*.42,.049,.056,.37,STEEL);
      }
      // Opaque recessed-looking slot plates and a compact safety marking.
      for(const side of [-1,1])for(const x of [-1.09,1.09])box(x,base+.08,side*(hd+.004),.48,.10,.019,DARK);
      box(end-.011,base+.48,hd*.65,.018,.18,.29,WHITE);
      box(end-.023,base+.48,hd*.65,.014,.056,.24,LINE);
      if(isTop)label("NORTHSTAR",0,base+height*.55,hd+.062,3.7,.62);
      else label("RH / "+(100+Math.abs(seed)%800),width*.31,base+height*.70,hd+.062,2.3,.53);
    }
    const galvanizedPaint="#85908a";
    freightBox(0,w,d,2.74,color,false);
    if(seed%3!==0)freightBox(2.74,w*.99,d*.99,2.59,colors[(Math.abs(seed)+2)%colors.length],true);
  } else if(kind==="gantry" || kind==="jib"){
    const gold=color, height=h-4;
    if(kind==="gantry"){
      for(const z of [-d/2,d/2]) {
        for(const side of [-1,1]){
          const x=side*w*.45;
          box(x,.45,z,2.2,.9,2.6,CONCRETE);
          beam([x,.8,z],[x*.82,height,z],1.12,STEEL);
          beam([x,7,z],[x*.66,height,z],.6,gold);
        }
        beam([-w*.49,height,z],[w*.49,height,z],1.26,gold);
        for(let j=0;j<8;j++){
          const x=-w*.46+j*w*.115;
          beam([x,height,z],[x+w*.115,h-1,z],.48,STEEL);
        }
        beam([-w*.49,h-1,z],[w*.49,h-1,z],.61,gold);
      }
      box(w*.35,height-.8,d/2,3.3,2.2,2.6,GLASS);
      box(0,height-.8,0,2.8,.74,d+1,STEEL);
      for(const x of [-.8,.8]) beam([x,height-1,0],[x,8,0],.09,DARK);
      box(0,7.9,0,4.2,.44,2.1,gold);
    } else {
      box(0,.52,0,w,1.05,d,CONCRETE);
      for(const x of [-1.4,1.4]) for(const z of [-1.4,1.4]) beam([x,.9,z],[x*.65,height,z*.65],.48,STEEL);
      for(let y=1;y<height-2;y+=3.3){
        for(const z of [-1.3,1.3]) beam([-1.34,y,z],[1.32,y+3.2,z],.26,gold);
      }
      box(0,height,0,3.4,2.4,3.2,gold);
      beam([0,height,0],[0,h+4,24],.83,gold);
      beam([0,height+2,0],[0,h+5,24],.43,STEEL);
      for(let z=2;z<22;z+=4) beam([0,height+z*.33,z],[0,height+2+z*.28,z+3],.25,gold);
      beam([0,h+4,24],[0,8,24],.095,DARK);
      box(0,7.8,24,.8,.6,1.2,gold);
    }
  } else if(kind==="yard"||kind==="gravel"||kind==="quay"||kind==="hardstand"){
    terrace(color,kind==="quay"?.2:.072);
    if(kind==="quay"){
      box(0,.14,-d*.46,w,.29,.29,CONCRETE);
      for(let x=-w*.46;x<=w*.47;x+=4.6){cyl(x,.29,-d*.32,.42,.55,DARK);box(x,.54,-d*.32,.62,.17,.31,LINE);}
    }else{
      for(let i=0;i<60;i++){
        const x=(rng()-.5)*w*.94,z=(rng()-.5)*d*.92;
        box(x,.041,z,rng()*1.5+.21,.013,rng()*.38+.11,i%2?CONCRETE:"#625f55");
      }
      if(kind==="hardstand") {
        for(let x=-w*.42;x<w*.43;x+=4.5){
          box(x,.052,-d*.26,.105,.022,d*.24,LINE);
          box(x,.052,d*.26,.105,.022,d*.24,LINE);
        }
        for (const z of [-d*.4,d*.4]) box(0,.052,z,w*.88,.022,.10,CONCRETE);
      }
      if(kind==="yard") for(const z of [-d*.42,d*.42]) for(let x=-w*.39;x<w*.40;x+=4.6) box(x,.050,z,2.45,.018,.10,LINE);
    }
  } else if(kind==="rail"){
    for(let x=-w/2+.3;x<w/2;x+=.67) box(x,.045,0,.20,.09,d,color);
    for(const z of [-.81,.81]) box(0,.098,z,w,.10,.14,STEEL);
  } else if(kind==="fence"){
    const {bay,post,rails,railHeight,railDepth,wire,steel,wireOffset} = INDUSTRIAL_FENCE;
    for(let x=-w/2;x<w/2+.1;x+=bay) box(x,h/2,0,post,h,post,steel);
    for(const y of rails) box(0,y,0,w,railHeight,railDepth,steel);
    forEachIndustrialFenceWire(w,(a,ya,b,yb)=>{
      const z=ya>yb?wireOffset:0;
      beam([a-w/2,ya,z],[b-w/2,yb,z],wire,color);
    });
  } else if(kind==="wreck"){
    for(let i=0;i<3;i++){
      const x=(i-1)*1.65,y=.44+(.96*(i===1)),z=(i%2-.5)*.56;
      box(x,y,z,1.66,.66,3.85,i?color:"#65554c");
      box(x,y+.56,z-.18,1.52,.61,1.99,STEEL);
      box(x,y+.86,z-.24,1.61,.14,1.61,color);
      box(x,y+.03,z+1.97,1.68,.13,.18,CONCRETE);
      for(const dx of [-.69,.69]) box(x+dx,y+.1,z+1.94,.31,.15,.045,LINE);
    }
  } else if(kind==="mast" || kind==="beacon"){
    cyl(0,.19,0,w,.38,CONCRETE);
    const head=kind==="beacon"?1:Math.abs(seed)%3;
    if(head===2){
      for(const side of [-1,1]){
        box(side*.32,h*.48,0,.12,h*.94,.18,color);
        for(let j=0;j<5;j++){
          const y=.32+j*2.17;
          beam([side*.32,y,0],[-side*.32,y+2.17,0],.07,STEEL);
        }
      }
    }else cyl(0,h*.49,0,kind==="beacon"?w*.54:.26,h*.96,color);
    if(head===1){
      box(0,h-.42,0,kind==="beacon"?2.0:3,.19,.45,STEEL);
      for (const x of [-.92,0,.92]) box(x,h-.56,.28,.47,.26,.45,kind==="beacon"?"#f6a087":AMBER);
    }else if(head===2){
      box(0,h-.89,0,1.86,1.12,.32,STEEL);
      for(const y of [h-.64,h-1.14])for(const x of [-.57,0,.57]){
        box(x,y,.29,.45,.37,.29,AMBER);
      }
    }else{
      for(const side of [-1,1]){
        const x=side*1.04;
        beam([0,h-1.82,0],[x,h-.58,0],.18,STEEL);
        box(x,h-.65,0,.89,.62,.43,STEEL);
        box(x,h-.71,.31,.74,.42,.26,AMBER);
      }
    }
  } else if(kind==="ship"){
    // Hard chine, stepped bow, white bridge, and a deck full of short cans.
    box(-2,1.1,0,w*.84,3.5,d,STEEL);
    box(1,.23,0,w*.88,1.25,d+.18,"#934431");
    for (let i=0;i<8;i++) {
      box(w*.37+i*.91,1.06,0,4.9,3.25,d-i*1.45,STEEL);
      box(w*.37+i*.91,.32,0,4.92,1,d+.08-i*1.46,"#934431");
    }
    box(-2,2.91,0,w*.84,.37,d*.97,"#6e775f");
    box(-18,4.45,0,10,3.1,d*.82,WHITE);
    box(-19,7,0,8.8,2.05,d*.69,"#d4c9ad");
    box(-19,7.35,0,9.05,.83,d*.74,GLASS);
    box(-19,8.22,0,9.57,.36,d*.79,WHITE);
    box(-23.4,9.12,-2.25,1.75,2.9,1.8,"#8c4b3a");
    box(-23.4,10.49,-2.25,1.85,.27,1.85,DARK);
    beam([-16,8.2,0],[-16,12.5,0],.22,STEEL);
    beam([-16,11.3,-2.15],[-16,11.3,2.15],.16,STEEL);
    for(let i=0;i<5;i++)for(let j=-1;j<=1;j++){
      const paint=colors[(i*3+j+7)%colors.length],x=-9+i*6.4,z=j*3.1;
      box(x,4.05,z,6.10,2.16,2.87,paint);
      for(let n=-2.6;n<2.89;n+=.61)box(x+n,4.05,z+1.45,.10,1.92,.10,STEEL);
      if ((i+j+3)%3!==0) box(x,6.10,z,6.08,2.02,2.86,colors[(i+j+4)%colors.length]);
    }
    label("NORTHSTAR / PORT FEEDER",15,2.26,d/2+.05,10.9,.86,STEEL);
    for(const x of [-26,23])for(const z of [-4.4,4.4])cyl(x,3.37,z,.51,.63,AMBER);
  } else if(kind==="barge"){
    box(0,-.34,0,w,1.24,d,DARK);
    box(0,.30,0,w*.96,.47,d*.93,color);
    for(const z of [-d*.43,d*.43]) box(0,.95,z,w*.95,.95,.37,STEEL);
    for(let i=0;i<16;i++) box((rng()-.5)*w*.77,.83+rng()*.55,(rng()-.5)*d*.65,1+rng()*3,.45+rng(),1.45,colors[i%colors.length]);
    box(w*.37,1.19,0,4.4,1.9,3.5,STEEL); box(w*.37,2.39,0,3.4,.52,2.6,GLASS);
  }
  const detail = kind === "duplex" ? detailDuplex : exteriorDetails.get(spec);
  if (detail) detail({spec, batches, box, beam, cyl, w, d, h, color, seed, STEEL, DARK, WHITE, GLASS, AMBER, CONCRETE, LINE});

  const wallStyle=({brick:"brick",duplex:"brick",shop:"brick",prison:"brick",shed:"metal",
    panel:"concrete",frame:"concrete",wall:"concrete",cooling:"concrete",reactor:"concrete",
    depot:"brick",cornerhall:"brick",taproom:"brick",stepshop:"brick",lookout:"concrete",
    sliphouse:"concrete",showroom:"brick",atelier:"concrete",lotwall:"brick",
    signalbox:"brick",paving:"pavement",hardstand:"asphalt",yard:"asphalt",gravel:"gravel"})[kind];
  if(kind==="rooftop" || kind==="stack" || kind==="container"){
    // Preserve one opaque draw for the entire colored assembly irrespective
    // of the number of trim colors. Only the chimney shell and cargo labels
    // use a separate textured mesh.
    const length=[...batches.values()].reduce((sum,batch)=>sum+batch.p.length,0);
    const positions=new Float32Array(length), normals=new Float32Array(length), colors=new Float32Array(length);
    let offset=0;
    for(const [paint,{p,n}] of batches){
      const {r,g,b}=new THREE.Color(paint);
      positions.set(p,offset);normals.set(n,offset);
      for(let i=offset;i<offset+p.length;i+=3){
        colors[i]=r;colors[i+1]=g;colors[i+2]=b;
      }
      offset+=p.length;
    }
    const geometry=new THREE.BufferGeometry();
    for(const [key,values] of [["position",positions],["normal",normals],["color",colors]]){
      geometry.setAttribute(key,new THREE.BufferAttribute(values,3));
    }
    const mesh=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true}));
    mesh.castShadow=!spec.flat || kind==="rooftop";mesh.receiveShadow=true;group.add(mesh);
    return group;
  }
  for(const [paint,{p,n}] of batches){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
    geometry.setAttribute("normal",new THREE.Float32BufferAttribute(n,3));
    const finish=wallStyle && (paint===color || paint===CONCRETE && !spec.flat) ? wallStyle : null;
    if(finish){
      const uv=[];
      for(let i=0;i<p.length;i+=3){
        const nx=Math.abs(n[i]),ny=Math.abs(n[i+1]),nz=Math.abs(n[i+2]);
        const top=ny>nx && ny>nz;
        const sideways=nx>nz;
        const scale=top?4:finish==="brick"?2.4:4.8;
        uv.push(p[i+(top?0:sideways?2:0)]/scale+seed*.389,(top?p[i+2]:p[i+1])/scale);
      }
      geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    }
    const map=finish?harborFinish(finish):null;
    const streetPaint=(kind==="mascotdiner"||kind==="dinercanopy"||spec.brand&&kind==="shop") &&
      ![GLASS,DARK,STEEL,CONCRETE,AMBER].includes(paint);
    const material=new THREE.MeshLambertMaterial({color:paint,map,
      emissive:paint===AMBER?AMBER:streetPaint?paint:"#000000",emissiveIntensity:paint===AMBER?.16:streetPaint?.125:0});
    if(streetPaint)material.userData.nightGlow={seed,intensity:.025,dayBase:.125,flicker:false};
    if(paint===AMBER && ["panel","brick","duplex","cornerhall","taproom","signalbox"].includes(kind)){
      material.userData.nightWindowGlow=true;
    }
    const mesh=new THREE.Mesh(geometry,material);
    mesh.castShadow=!spec.flat;mesh.receiveShadow=true;group.add(mesh);
  }
  return group;
}

// Harrow's paired stair cores carry their balcony colors up to the lift rooms.
// Stay within the existing balcony projection and antenna height.
function detailPanel({box,beam,w,d,h,seed,STEEL,DARK,GLASS,AMBER,CONCRETE}) {
  const teal = "#627775", oxide = "#8e6753";
  const accent = seed % 2 ? teal : oxide;
  const bays = Math.round(w/3);
  for (let bay=2; bay<bays; bay+=5) {
    const x = w*((bay+.5)/bays-.5);
    const paint = bay%6<3 ? teal : oxide;
    for (const face of [-1,1]) {
      const z = offset => face*(d/2+offset);
      // The original stair windows and front door project through this infill.
      box(x,h/2,z(.06),2.52,h,.12,paint);
      for (const side of [-1,1]) {
        box(x+side*1.17,h/2,z(.26),.19,h,.56,CONCRETE);
        box(x+side*.35,1.48,z(.28),.56,1.39,.06,GLASS);
      }
      box(x,2.61,z(.86),2.55,.17,.34,STEEL);
      box(x,2.6,z(1.04),1.93,.075,.04,AMBER);
      box(x,h-.32,z(.34),2.64,.47,.72,paint);
    }
    if(seed%2===0) continue;
    // Put the lift housings behind the antenna masts and existing vent row.
    box(x,h+1.04,3.85,3.75,1.56,3.65,CONCRETE);
    box(x,h+1.82,3.85,4.08,.2,3.99,STEEL);
    box(x,h+1.12,5.7,2.73,.81,.1,DARK);
    for (const dy of [-.18,.18]) box(x,h+1.12+dy,5.79,2.77,.09,.19,paint);
  }
  for (const side of [-1,1]) {
    box(0,h+.51,side*(d/2-.05),w,.49,.26,CONCRETE);
    box(side*(w/2-.085),h+.51,0,.26,.49,d-.4,CONCRETE);
    // Relief on the otherwise windowless gables echoes the port's chevrons.
    const x = offset => side*(w/2+offset);
    box(x(.056),h/2,0,.13,h-.12,5.6,accent);
    for (const s of [-1,1]) {
      box(x(.11),h/2,s*3.06,.25,h,.28,STEEL);
      for (const level of [5.9,8.9,11.9]) {
        beam([x(.16+s*.012),level,0],[x(.16+s*.012),level+1.69,s*2.48],.4,CONCRETE);
      }
    }
    box(x(.14),2.02,0,.19,2.48,3.45,DARK);
    for (let i=0;i<5;i++) box(x(.24),1.16+i*.42,0,.14,.21,3.26,STEEL);
  }
}

// Point blocks share the slab's oxidized balcony paints and port chevrons.
// The long gables have glazed galleries flanking a ribbed service shaft.
function detailHighrise({box,beam,w,d,h,seed,STEEL,DARK,GLASS,AMBER,CONCRETE}) {
  const teal = "#627775", rust = "#8e6753";
  const accent = seed % 2 ? teal : rust;
  const floors = Math.floor(h/2.9);
  const stair = w*(2.5/Math.round(w/3)-.5);
  for (const side of [-1,1]) {
    const x = offset => side*(w/2+offset);
    const z = offset => side*(d/2+offset);
    box(x(.06),h/2,0,.14,h,4.84,accent);
    for (const sign of [-1,1]) {
      box(x(.13),h/2,sign*2.53,.29,h,.29,STEEL);
      box(x(.11),h/2,sign*6.88,.25,h,.26,CONCRETE);
      for (let floor=0; floor<floors; floor++) {
        const y = 1.63+floor*2.84;
        const glass = (floor+side*sign+seed)%7===0 ? AMBER : GLASS;
        box(x(.045),y,sign*4.7,.11,1.44,3.72,glass);
        box(x(.13),y,sign*4.7,.09,1.49,.13,STEEL);
        box(x(.145),y-.81,sign*4.7,.31,.19,4.23,CONCRETE);
      }
      for (const y of [18,20.4,22.8]) {
        beam([x(.18),y,0],[x(.18),y+1.6,sign*2.05],.38,CONCRETE);
      }
      // Keep the original narrow stair windows exposed between the fins.
      box(stair+sign*1.08,h/2,z(.29),.28,h,.61,teal);
      box(stair+sign*.35,1.44,z(.28),.56,1.51,.06,GLASS);
      box(stair+sign*.1,1.1,z(.33),.045,.37,.05,STEEL);
    }
    box(stair,h/2,z(.06),1.92,h,.13,STEEL);
    box(stair,2.58,z(.92),2.53,.24,.29,teal);
    box(stair,2.58,z(1.075),2.08,.08,.045,AMBER);
    box(0,h-.56,z(.23),w+.32,.38,.48,accent);
    box(x(.07),h-.56,0,.38,.38,d-.04,accent);
    box(0,h+.51,z(-.09),w,.48,.22,CONCRETE);
    box(x(-.1),h+.51,0,.22,.48,d-.41,CONCRETE);
  }

  if(seed%2===0){
    // Rear mechanical penthouse under a deep cantilevered sunshade.
    box(0,h+1.55,-4.8,11.8,2.58,4.2,CONCRETE);
    box(0,h+2.94,-4.8,13.5,.26,5.6,STEEL);
    for(const side of [-1,1]){
      box(0,h+1.83,-4.8+side*2.11,10.9,1.13,.14,GLASS);
      for(let i=-3;i<=3;i++) box(i*1.52,h+1.83,-4.8+side*2.2,.13,1.32,.26,accent);
    }
    return;
  }
  // Stepped lift overrun forward of the existing vent bank and aerials.
  box(stair,h+1.14,4.1,5.7,1.74,4.6,CONCRETE);
  box(stair,h+2.07,4.1,6.14,.21,5,STEEL);
  box(stair,h+2.28,4.1,4.45,.23,3.49,accent);
  box(stair,h+1.22,6.43,4.55,1.04,.11,DARK);
  for (const y of [.9,1.22,1.54]) box(stair,h+y,6.55,4.61,.11,.19,teal);
}

// The converted boiler works keeps its riveted tank and factory glazing.
function detailLoft({box,beam,cyl,w,d,h,color,STEEL,DARK,WHITE,GLASS,CONCRETE}) {
  const front=d/2;
  for (const side of [-1,1]) {
    const edge=side*w/2;
    for (const z of [-3.85,0,3.85]) {
      box(edge,6.6,z,.18,11.7,2.6,STEEL);
      for (let j=0;j<4;j++) {
        const y=1.9+j*3.02;
        box(edge+side*.09,y,z,.07,1.94,2.32,GLASS);
        box(edge+side*.14,y+.37,z,.05,.09,2.34,DARK);
      }
      box(edge+side*.15,6.6,z,.07,11.68,.1,DARK);
    }
    box(0,h+.49,side*(front-.12),w,.42,.32,color);
    box(0,h+.74,side*(front-.12),w+.16,.13,.47,CONCRETE);
    box(edge-side*.16,h+.49,0,.32,.42,d-.56,color);
    box(edge-side*.16,h+.74,0,.47,.13,d-.7,CONCRETE);
  }

  // Paired bays with projecting piers and limestone capitals.
  for (const x of [-8.68,-3,3,8.68]) {
    box(x,7.19,front+.09,.54,13.16,.31,color);
    box(x,13.68,front+.14,.83,.35,.45,CONCRETE);
    box(x,13.91,front+.14,.94,.12,.5,WHITE);
  }
  box(0,h+.93,front-.09,6.58,.65,.47,color);
  box(0,h+1.29,front-.09,6.87,.14,.58,WHITE);
  for (let j=-2;j<=2;j++) box(j*.68,h+.97,front+.16,.34,.4,.12,CONCRETE);

  box(1.5,1.36,front+.3,.93,1.88,.06,GLASS);
  box(1.5,1.36,front+.35,.07,1.91,.07,STEEL);
  box(1.5,2.65,front+.58,2.72,.18,1.23,STEEL);
  box(1.5,2.67,front+1.2,2.76,.1,.07,WHITE);
  for (const x of [.48,2.52]) beam([x,2.04,front],[x,2.58,front+1.04],.09,DARK);

  const x=-5.4,z=-3.4;
  for (const side of [-1,1]) {
    for (const end of [-1,1]) box(x+side, h+1,z+end,.17,1.44,.17,STEEL);
    beam([x+side,h+.32,z+1],[x-side,h+1.61,z+1],.1,DARK);
    beam([x+1,h+.32,z+side],[x+1,h+1.61,z-side],.1,DARK);
  }
  box(x,h+1.71,z,3.3,.21,3.3,STEEL);
  cyl(x,h+3.14,z,3,2.7,CONCRETE);
  for (const y of [2,3.14,4.28]) cyl(x,h+y,z,3.09,.11,DARK);
  cyl(x,h+4.55,z,3.32,.2,STEEL);
}

// Morrow's street entrance, with a glazed control gallery above the intake desk.
function detailIntake({box, beam, w, d, h, STEEL, DARK, GLASS, CONCRETE}) {
  const front = d / 2;
  const stone = "#79766d";

  // Keep the original lettering plane clear between the canopy and gallery.
  box(0, 3.13, front + .84, 8.4, .35, 1.78, stone);
  box(0, 3.32, front + .84, 8.56, .10, 1.87, STEEL);
  box(0, 3.06, front + 1.74, 8.14, .09, .06, DARK);
  for (const side of [-1, 1]) {
    const x = side * 2.48;
    box(x, 1.48, front + .30, .68, 2.96, .72, CONCRETE);
    beam([x, 2.12, front + .58], [x, 2.98, front + 1.49], .15, STEEL);
    box(side * .97, 1.43, front + .43, 1.82, 2.79, .10, STEEL);
    box(side * .97, 1.94, front + .49, 1.32, .56, .05, DARK);
    box(side * .97, 1.94, front + .53, 1.13, .39, .04, GLASS);
    box(side * .23, 1.21, front + .55, .09, .43, .13, stone);

    // Paired full-height buttresses and deep returns frame the window bays.
    for (const offset of [6.4, 12.8, w / 2 - .34]) {
      const px = side * offset;
      box(px, h / 2, front + .22, .66, h, .58, stone);
      box(px, 1.1, front + .28, .85, 2.2, .69, CONCRETE);
      box(px, h - .28, front + .27, .87, .48, .69, STEEL);
    }
    for (const y of [3.18, 6.06, 8.92]) {
      box(side * 11.3, y, front + .11, 9.4, .32, .38, stone);
      box(side * (w / 2 + .08), y, 0, .28, .32, d + .25, stone);
    }
    // Louver stacks on the otherwise solid end elevations.
    for (const z of [-4.7, 4.7]) {
      box(side * (w / 2 + .07), 7.53, z, .16, 1.82, 3.4, DARK);
      for (let i = 0; i < 4; i++) {
        box(side * (w / 2 + .19), 6.94 + i * .41, z, .21, .15, 3.58, STEEL);
      }
    }
  }

  // Wrap the gallery glass around both ends and give the roof a stepped profile.
  box(0, 5.99, front + .51, 13.7, .57, 1.23, stone);
  box(0, 6.35, front + .53, 13.9, .15, 1.31, DARK);
  box(0, 7.37, front + .49, 13.25, 1.92, 1.06, GLASS);
  for (let i = -5; i <= 5; i++) {
    box(i * 1.32, 7.37, front + 1.04, .13, 1.93, .17, STEEL);
  }
  box(0, 8.49, front + .63, 14.13, .34, 1.39, STEEL);
  box(0, 9.47, front + .32, 13.23, 1.61, .76, CONCRETE);
  box(0, h + .69, front - 1.65, 13.23, .83, 4.7, CONCRETE);
  box(0, h + 1.18, front - 1.65, 13.64, .21, 5.09, STEEL);

  // Recessed grilles on the stock roof plant.
  for (const x of [-w * .27, 0, w * .30]) {
    box(x, h + .77, -.85, 1.28, .06, 1.92, DARK);
    for (let i = -2; i <= 2; i++) {
      box(x, h + .82, -.85 + .34 * i, 1.32, .06, .14, STEEL);
    }
  }
}

// The cell ranges sit between two enclosed stair cores. The upper patrol
// gallery overlooks both yards, with the original plant behind it.
function detailPrison({box, w, d, h, STEEL, GLASS, CONCRETE}) {
  const stone = "#79766d";
  const bay = w / Math.round(w / 3.3);
  for (const side of [-1, 1]) {
    const front = d / 2;
    for (let i = 0; i < 5; i++) {
      const y = 3.06 + 2.84 * i;
      box(0, y, side * (front + .11), w, .26, .36, stone);
      box(side * (w / 2 + .08), y, 0, .24, .26, d, stone);
    }
    // Tie the ribs to every third joint between cell windows.
    for (const k of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) {
      const x = k * bay;
      box(x, h / 2, side * (front + .12), .51, h, .68, CONCRETE);
      box(x, 1.13, side * (front + .16), .79, 2.26, .87, stone);
      box(x, h - .31, side * (front + .17), .75, .63, .8, STEEL);
    }

    const end = w / 2;
    box(side * (end - 1.58), h / 2 + .94, 0, 4, h + 1.88, 5.3, CONCRETE);
    box(side * (end + .46), h / 2 + .74, 0, .14, h - .25, 2.88, GLASS);
    for (const z of [-1.49, 0, 1.49]) {
      box(side * (end + .55), h / 2 + .74, z, .26, h - .22, .19, STEEL);
    }
    for (let i = 0; i < 6; i++) {
      box(side * (end + .54), 1.1 + i * 2.84, 0, .37, .62, 3.24, stone);
    }
    box(side * (end - 1.58), h + 2, 0, 4.57, .3, 5.86, STEEL);
    for (const z of [-5.55, 5.55]) {
      box(side * (end + .08), 12.93, z, .18, 1.69, 3.73, STEEL);
      for (let i = -1; i <= 1; i++) {
        box(side * (end + .23), 12.93 + i * .46, z, .24, .17, 3.91, stone);
      }
    }

    const z = side * (front - 1.68);
    const span = 3 * bay;
    box(0, h + .62, z, span, .69, 4.19, CONCRETE);
    box(0, h + 1.55, z, span - .32, 1.2, 3.92, GLASS);
    for (let i = -3; i <= 3; i++) {
      box(i * (span - .39) / 6, h + 1.55, z + side * 1.96, .15, 1.2, .15, STEEL);
    }
    box(0, h + 2.28, z, span + .54, .28, 4.62, STEEL);
    box(0, h + 2.49, z, span - .16, .16, 3.96, stone);
  }
}

// Black Kettle's furnace vents and riveted loading gallery share the shed finishes.
function detailFoundry({box,beam,w,d,h,color,STEEL,DARK,GLASS,AMBER,CONCRETE,LINE}) {
  const front=d/2;
  // Glazed roof monitors follow the two raised strips of the stepped roof.
  for(const z of [-d/8,3*d/8]) {
    box(0,h+.89,z,w*.74,.66,2.66,color);
    box(0,h+1.75,z,w*.73,1.1,2.44,GLASS);
    for(let i=-4;i<=4;i++) box(i*w*.09,h+1.76,z,.22,1.15,2.6,STEEL);
    box(0,h+2.34,z,w*.76,.27,3.05,DARK);
    box(0,h+2.51,z,w*.75,.11,2.92,"#677e78");
  }
  for(const side of [-1,1]) {
    // Paired flues with brass collars, shadowed mouths and slab rain caps.
    const x=side*(w/2-2.7), z=-d*.29;
    box(x,h+.92,z,3.74,1.34,6.8,CONCRETE);
    for(const offset of [-1.58,1.58]) {
      const f=z+offset;
      box(x,h+3.6,f,2.18,4.2,2.18,color);
      for(const y of [2,4.95]) box(x,h+y,f,2.32,.27,2.32,LINE);
      box(x,h+5.91,f,1.94,.51,1.94,DARK);
      box(x,h+6.23,f,2.66,.22,2.66,STEEL);
    }
    // The side truss fits beneath the stock window ribbon.
    const edge=side*(w/2+.19);
    for(const y of [2.1,7.7]) box(edge,y,0,.36,.38,d,STEEL);
    for(let j=0;j<4;j++) {
      const start=-front+j*d/4;
      beam([edge,2.1,start],[edge,7.7,start+d/8],.26,LINE);
      beam([edge,7.7,start+d/8],[edge,2.1,start+d/4],.26,LINE);
    }
    box(side*7.72,h-.96,front+.22,.28,1.86,.22,LINE);
    box(side*7.72,h-.96,front+.35,.15,1.42,.08,AMBER);
  }

  // Continuous loading canopy with a trussed fascia and suspended outer lip.
  box(0,5.14,front+.91,w+.12,.28,2.12,STEEL);
  box(0,5.16,front+2,w+.18,.2,.14,LINE);
  box(0,6.63,front+.21,w,.31,.43,DARK);
  const bays=Math.round(w/8);
  for(let i=0;i<=bays;i++) {
    const x=w*(i/bays-.5);
    beam([x,6.64,front+.28],[x,5.21,front+1.91],.15,STEEL);
    if(i===bays) break;
    const mid=x+w/(2*bays);
    for(const side of [-1,1]) {
      beam([mid,6.63,front+.24],[mid+side*w/(2*bays),5.25,front+.24],.16,LINE);
    }
  }
}

// Burnoff's enamel fascia, folded steel supports and roof-scale bolt all
// share the station's existing paint batches, including the pump housings.
function detailFuel({box,beam,w,d,h,STEEL,DARK,WHITE,GLASS,CONCRETE,LINE}) {
  const z=d/2+7.1, red="#a2533a", orange="#d06d40";

  // A stepped crown and a pair of racing stripes wrap the forecourt.
  box(0,4.73,z,20.18,.12,8.42,WHITE);
  box(0,4.85,z,19.92,.16,8.14,red);
  box(0,4.94,z,19.55,.08,7.79,CONCRETE);
  for(const s of [-1,1]){
    box(s*10,4.52,z,.14,.34,8.18,orange);
    box(s*10.02,4.29,z,.16,.12,8.35,WHITE);
    box(0,4.29,z+s*4.13,20.06,.12,.17,WHITE);
    box(s*6,5,z,6.95,.06,.51,red);
    box(s*6,5,z+.49,6.95,.06,.17,WHITE);
    for(let i=0;i<3;i++){
      const x=s*(8.9-i*.39);
      beam([x,4.37,z+4.22],[x+s*.18,4.66,z+4.22],.11,WHITE);
    }
    for(const x of [-3.8,3.8]) {
      box(x,4.16,z+s*2.25,2.5,.13,.63,DARK);
      box(x,4.08,z+s*2.25,2.21,.07,.42,WHITE);
    }
  }
  box(0,5,z,4.51,.08,4.51,red);
  beam([1.37,5.08,z-1.79],[-.89,5.08,z],.44,WHITE);
  box(0,5.09,z,1.88,.45,.46,WHITE);
  beam([.89,5.08,z],[-1.37,5.08,z+1.79],.44,WHITE);

  for(const x of [-7.6,0,7.6]){
    box(x,1.6,z,.47,3.13,.47,red);
    box(x,2.8,z,.49,.31,.49,WHITE);
    box(x,4.08,z,.36,.29,7.96,DARK);
    for(const side of [-1,1]){
      beam([x,2.95,z],[x,4.12,z+side*2.28],.21,orange);
      const p=z+side*.83;
      box(x,.39,p,.86,.28,.71,DARK);
      box(x,1.48,p,.85,.18,.66,WHITE);
      box(x,.81,p+.30,.51,.08,.05,LINE);
      // Hanging rubber hose, on the same side as the stock nozzle.
      beam([x-.38,1.39,p],[x-.68,.57,p],.067,DARK);
      beam([x-.68,.57,p],[x-.43,.53,p],.067,DARK);
    }
  }

  // Match the pylon to the canopy and carry the trim onto the shop.
  const post=z+4.4;
  box(-10.5,6.86,post,3.65,.13,.63,WHITE);
  box(-10.5,5.29,post,3.55,.19,.61,orange);
  for(const y of [1,4.77]) box(-10.5,y,post,.63,.31,.58,red);
  box(0,h+.23,0,w+.36,.15,d+.4,WHITE);
  box(0,2.8,d/2+1.08,w+.25,.23,.12,red);
  box(w*.12,1.41,d/2+.27,.86,1.73,.05,GLASS);
  box(w*.12+.32,1.13,d/2+.33,.07,.51,.09,WHITE);
  for(const s of [-1,1]){
    box(s*w/2,3.8,0,.12,.55,d,red);
    box(s*w/2,3.43,0,.14,.16,d,WHITE);
    box(s*(w/2-.19),1.37,d/2+.09,.35,2.73,.24,STEEL);
    const x=s*4.52;
    box(x,h+.59,-1,2.65,.68,1.86,CONCRETE);
    box(x,h+.95,-1,2.76,.12,1.97,WHITE);
    for(let i=0;i<4;i++) box(x,h+.41+i*.12,-.05,2.29,.07,.07,STEEL);
  }
}

// Low Tide's Deco marquee follows the existing shop canopy and sign plane.
function detailClub({box,beam,w,d,h,color,STEEL,DARK,WHITE,GLASS,AMBER}) {
  const z=d/2, edge=w/2, rose="#f2a9db";
  const door=w*.12;
  box(door,1.5,z+.27,.86,1.42,.045,GLASS);
  box(door-.31,1.18,z+.32,.06,.54,.08,AMBER);
  for(const side of [-1,1]) {
    box(door+side*.62,1.29,z+.17,.14,2.58,.36,WHITE);
    // Corner fins project past the canopy ends only above the eaves.
    const x=side*(edge-.48);
    box(x,1.33,z+.16,.74,2.66,.34,DARK);
    box(x,1.49,z+.35,.18,1.78,.065,AMBER);
    box(x,4.88,z+.19,.82,4.02,.56,DARK);
    for(let i=-1;i<=1;i++) {
      const height=3.64-.53*Math.abs(i);
      box(x+i*.22,3.08+height/2,z+.51,.105,height,.09,i?rose:AMBER);
    }
    // Side gallery with paired transoms and a continuous projecting eyebrow.
    const wall=side*edge;
    box(wall,4.08,0,.21,1.76,d-.84,DARK);
    for(let i=-2;i<=2;i++) {
      const bay=i*1.78;
      box(wall+side*.11,4.08,bay,.08,1.4,1.59,GLASS);
      box(wall+side*.18,4.39,bay,.085,.075,1.61,AMBER);
      box(wall+side*.105,2.19,bay-.86,.24,4.38,.14,STEEL);
    }
    box(wall,4.99,0,.66,.15,d-.48,STEEL);
    box(wall+side*.34,4.99,0,.055,.08,d-.47,rose);
    box(wall, h+.23,0,.36,.16,d+.32,color);
  }

  box(0,2.8,z+1.07,w+.24,.34,.12,DARK);
  for(const y of [2.7,2.90]) box(0,y,z+1.15,w+.25,.055,.05,rose);
  box(0,h-.68,z+.17,w*.85,1.46,.34,DARK);
  for(const y of [h-1.38,h+.02]) box(0,y,z+.36,w*.85,.072,.065,AMBER);

  // A setting sun reflected between two runs of folded-metal waves.
  box(0,4,z+.06,12.25,1.94,.16,DARK);
  for(let i=-4;i<=4;i++){
    const angle=i*Math.PI/8;
    beam([.49*Math.sin(angle),3.94+.49*Math.cos(angle),z+.24],
         [.91*Math.sin(angle),3.94+.91*Math.cos(angle),z+.24],.105,AMBER);
  }
  for(let i=0;i<3;i++) box(0,3.86-i*.24,z+.22,2.26-i*.56,.09,.12,rose);
  for(const side of [-1,1]) for(let i=0;i<6;i++){
    const x=1.22+i*.8;
    for(const y of [3.78,4.19]){
      beam([side*x,y+(i%2)*.33,z+.25],[side*(x+.8),y+((i+1)%2)*.33,z+.25],.095,rose);
    }
  }
  for(let i=0;i<3;i++){
    box(0,h+.28+i*.27,z-.24,8-i*2,.27,.97,DARK);
    box(0,h+.31+i*.27,z+.27,7.86-i*2,.09,.08,i===1?AMBER:rose);
  }
}

// Night Shift's enamel coffee cup sits on a stepped, streamlined roofline.
function detailDiner({box,beam,cyl,w,d,h,color,STEEL,DARK,WHITE,GLASS,AMBER,CONCRETE}) {
  const front=d/2, side=w/2;
  box(0,h+.22,0,w+.64,.12,d+.7,WHITE);
  box(0,h+.35,0,w+.26,.15,d+.22,color);
  box(0,h+.44,0,w-.36,.06,d-.36,STEEL);
  box(0,2.94,front+.48,w+.36,.16,1.24,WHITE);
  box(0,3.07,front+.47,w+.22,.10,1.16,color);
  box(0,2.78,front+1.07,w+.18,.07,.05,AMBER);
  const door=w*.12;
  box(door,1.48,front+.27,.88,1.54,.05,GLASS);
  box(door,1.04,front+.32,.96,.09,.06,WHITE);
  for (const sign of [-1,1]) {
    const x=side*sign;
    const span=side-sign*door-.56, mid=x-sign*span/2;
    box(mid,.32,front+.04,span,.62,.14,STEEL);
    box(mid,.65,front+.09,span,.12,.18,WHITE);
    box(x,1.65,0,.14,1.98,d-.62,STEEL);
    for (let bay=-2;bay<=2;bay++) {
      box(x+sign*.09,1.69,bay*1.4,.08,1.63,1.3,bay===-1?AMBER:GLASS);
    }
    box(x+sign*.14,2.13,0,.06,.08,7,WHITE);
    box(x,2.84,0,.47,.23,d+.03,WHITE);
    box(x,.68,0,.38,.14,d+.02,WHITE);
    for (const y of [3.68,4.07,4.46]) {
      box(x,y,0,.16,.10,d,WHITE);
      box(sign*(side-.68),y,front+.19,1.24,.10,.33,WHITE);
    }
    cyl(sign*(side-.23),1.39,front+.21,.38,2.72,WHITE);
    // Paired extractor stacks above the kitchen.
    cyl(sign*4.93,h+.78,-1.83,.85,.67,CONCRETE);
    cyl(sign*4.93,h+1.15,-1.83,.76,.18,DARK);
    cyl(sign*4.93,h+1.31,-1.83,1.06,.17,WHITE);
  }

  const z=front-1.29, y=h+.64;
  cyl(0,y-.09,z,2.62,.18,WHITE);
  cyl(0,y+.54,z,1.82,1.1,WHITE);
  cyl(0,y+.26,z,1.86,.13,color);
  cyl(0,y+1.12,z,1.97,.16,WHITE);
  cyl(0,y+1.21,z,1.67,.04,DARK);
  beam([.85,y+.93,z],[1.48,y+.93,z],.18,WHITE);
  beam([1.48,y+.93,z],[1.48,y+.5,z],.18,WHITE);
  beam([1.48,y+.5,z],[.85,y+.17,z],.18,WHITE);
  for (const x of [-.42,0,.42]) {
    beam([x,y+1.21,z],[x-.16,y+1.59,z],.10,AMBER);
    beam([x-.16,y+1.59,z],[x+.04,y+2.02,z],.10,AMBER);
  }
}

// Harrow's canvas valance, pendant lanterns and raised market hall skylight.
function detailMarket({box,beam,w,d,h,color,STEEL,DARK,WHITE,GLASS,AMBER}) {
  const face=d/2, coral="#c94e39";
  const pitch=w/29;
  for(let i=-14;i<=14;i++) {
    const x=i*pitch, paint=i%2 ? WHITE : coral;
    beam([x,3.95,face+.08],[x,3.12,face+1.13],pitch,paint);
    box(x,2.97,face+1.335,pitch,.35,.09,paint);
  }
  box(0,4.27,face+.19,w+.12,.14,.49,STEEL);
  box(0,h+.22,0,w+.28,.11,d+.32,coral);
  box(0,h+.31,0,w+.1,.09,d+.12,DARK);
  box(w*.12,1.53,face+.26,.83,1.42,.055,GLASS);
  box(w*.12-.34,1.16,face+.32,.07,.53,.08,WHITE);

  for(const side of [-1,1]) {
    const edge=side*w/2;
    box(edge,2.85,face,.47,5.7,.58,STEEL);
    box(edge,4.98,face+.31,.28,1.17,.13,AMBER);
    box(edge,3.14,0,.23,1.58,d-.9,DARK);
    for(let i=-2;i<=2;i++) {
      const z=i*1.8;
      box(edge+side*.12,3.14,z,.09,1.27,1.62,GLASS);
      box(edge+side*.17,3.49,z,.05,.09,1.62,AMBER);
    }
    box(edge,4.04,0,.82,.19,d-.38,coral);
    box(edge,2.33,0,.52,.13,d-.5,WHITE);
  }

  for(const x of [-7.55,-3.4,.56,3.34,7.55]) {
    box(x,2.69,face+.78,.07,.12,.07,STEEL);
    box(x,2.46,face+.78,.42,.44,.42,coral);
    box(x,2.46,face+.78,.46,.30,.46,AMBER);
    box(x,2.20,face+.78,.12,.10,.12,DARK);
  }

  box(0,h+.83,0,w*.69,1.02,3.14,color);
  for(const side of [-1,1]) {
    for(let i=-3;i<=3;i++) box(i*1.61,h+.86,side*1.58,1.47,.67,.09,GLASS);
  }
  box(0,h+1.4,0,w*.74,.21,3.78,WHITE);
  box(0,h+1.56,0,w*.72,.14,3.55,STEEL);
}

// Counterclockwise planar triangle or quad, in the same flat batches as boxes.
function harborFace(batches,paint,a,b,c,d) {
  if (!batches.has(paint)) batches.set(paint,{p:[],n:[]});
  const {p,n}=batches.get(paint);
  const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2];
  const vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
  const x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx;
  const length=Math.hypot(x,y,z);
  if (!length) return;
  p.push(...a,...b,...c);
  if (d) p.push(...a,...c,...d);
  for (let i=0;i<(d?6:3);i++) n.push(x/length,y/length,z/length);
}

// Three workers' cottages: saltbox, paired gables, and a sawtooth clerestory.
function detailDuplex({spec,batches,box,beam,w,d,h,color,seed,STEEL,DARK,WHITE,CONCRETE}) {
  const style=spec.duplexStyle ?? (seed>>>0)%3, edge=w/2, front=d/2;
  const ridge=seed%2 ? -w*.18 : w*.18;
  const profile=style===0 ? [[-edge,.16],[ridge,2.22],[edge,.16]]
    : style===1 ? [[-edge,.16],[-w*.25,1.83],[0,.27],[w*.25,1.83],[edge,.16]]
    : [[-edge,.16],[0,1.98],[0,.32],[edge,.16]];
  const roof=style===1 ? DARK : STEEL;
  const eave=front+.36;
  for(let i=1;i<profile.length;i++) {
    const [x,l]=profile[i-1], [u,r]=profile[i];
    if (x===u) {
      box(x,h+(l+r)/2,0,.12,l-r,d,STEEL);
      for (const side of [-1,1]) box(x+side*.04,h+(l+r)/2,0,.09,l-r-.23,d-.24,DARK);
      for (const z of [-2,0,2]) box(x,h+(l+r)/2,z,.2,l-r,.09,WHITE);
      continue;
    }
    const y=h+l, v=h+r;
    harborFace(batches,color,[x,h,front],[u,h,front],[u,v,front],[x,y,front]);
    harborFace(batches,color,[x,y,-front],[u,v,-front],[u,h,-front],[x,h,-front]);
    // Extend the slope through the eaves so the gable meets the soffit.
    const slope=(r-l)/(u-x);
    const a=x===-edge ? x-.25 : x;
    const b=u===edge || (style===2 && u===0) ? u+.25 : u;
    const low=y+(a-x)*slope, high=v+(b-u)*slope;
    harborFace(batches,roof,[a,low+.18,eave],[b,high+.18,eave],[b,high+.18,-eave],[a,low+.18,-eave]);
    harborFace(batches,DARK,[a,low,-eave],[b,high,-eave],[b,high,eave],[a,low,eave]);
    for (const z of [eave,-eave]) {
      const left=[a,low,z], right=[b,high,z], topL=[a,low+.18,z], topR=[b,high+.18,z];
      if (z>0) harborFace(batches,WHITE,left,right,topR,topL);
      else harborFace(batches,WHITE,topL,topR,right,left);
    }
    if (a<x) box(a,low+.09,0,.10,.18,eave*2,WHITE);
    if (b>u) box(b,high+.09,0,.10,.18,eave*2,WHITE);
  }
  for (const side of [-1,1]) {
    box(side*edge,h+.07,0,.08,.18,d-.02,color);
    const x=side*w*.25;
    // Narrow knee braces cantilever the porch shades clear of the paths.
    const span=style===0 && x*ridge>0 ? 4.95 : style===1 ? 4.35 : 3.4;
    box(x,2.92,front+.55,span,.13,1.04,roof);
    box(x,2.90,front+1.06,span+.06,.14,.085,WHITE);
    for (const end of [-1,1]) {
      const px=x+end*1.07;
      beam([px,2.55,front],[px,2.86,front+.87],.095,STEEL);
    }
    box(side*edge,1.87,0,.15,1.49,2.38,CONCRETE);
    box(side*(edge+.08),1.87,0,.08,1.22,2.16,DARK);
    box(side*(edge+.13),1.87,0,.075,1.24,.09,WHITE);
    if (style===1) {
      box(x,h+.52,front+.02,1.02,.61,.12,DARK);
      for(const y of [.37,.52,.67]) box(x,h+y,front+.104,1.08,.055,.09,WHITE);
    }
  }
  if (style===0) {
    box(ridge,h+.83,front+.05,1.9,.82,.16,DARK);
    box(ridge,h+.83,front+.16,.11,.85,.09,WHITE);
    box(ridge,h+.39,front+.14,2.16,.11,.29,WHITE);
  } else if (style===2) {
    box(w*.32,h+.78,-1.6,.91,1.49,.95,CONCRETE);
    box(w*.32,h+1.56,-1.6,1.09,.15,1.13,DARK);
  }
  box(w/8,1.62,front+.30,.84,1.06,.06,STEEL);
  box(w/8,1.62,front+.34,.07,1.06,.05,WHITE);
}

// The dock's clear-span vault has a glazed crown and exposed steel ribs.
function detailDrydock({batches,box,beam,w,d,h,color}) {
  const arch=(i,z,r=0)=>[Math.sin(i*Math.PI/16)*(w/2+r),h+Math.cos(i*Math.PI/16)*(6+r),z];
  for(let i=-8;i<8;i++){
    const z=d/2;
    harborFace(batches,Math.abs(i+.5)<2?GLASS:"#677e78",
      arch(i,z),arch(i+1,z),arch(i+1,-z),arch(i,-z));
    for(const side of [-1,1]){
      const a=arch(i,z*side), b=arch(i+1,z*side);
      const center=[0,h,z*side];
      harborFace(batches,color,center,side===1?b:a,side===1?a:b);
      beam(a,b,.31,STEEL);
    }
    for(const rib of [-.25,0,.25])beam(arch(i,rib*d),arch(i+1,rib*d),.23,STEEL);
  }
  for(let i=-2;i<=2;i++)beam(arch(i,d/2),arch(i,-d/2),.24,STEEL);
  for(let i=-5;i<=5;i++){
    const height=4.3-Math.abs(i)*.42;
    box(i*1.76,h+.42+height/2,d/2+.04,1.51,height,.13,GLASS);
  }
  box(0,h+.3,d/2+.12,20,.23,.44,LINE);
  for(const side of [-1,1]){
    for(const z of [-12,-7,0,7,12]){
      const x=side*(w/2+.22);
      box(x,h/2,z,.48,h,.48,STEEL);
      beam([x,6,z],[x,9,z+1.84],.21,LINE);
    }
    box(side*8.5,5.28,d/2+.92,16.62,.25,2.24,STEEL);
    box(side*8.5,5.31,d/2+2.04,16.66,.18,.11,LINE);
    for(const x of [1,15.9])beam([x*side,5.35,d/2+1.9],[x*side,7.32,d/2],.15,STEEL);
  }
}

// Customs: a stepped harbour clock tower set between low masonry wings.
function detailCustoms({batches,box,beam,w,d,h,color}) {
  const z=d/2;
  for(const side of [-1,1]){
    for(const x of [2.875,5.75,8.625,11.22]){
      box(side*x,h*.5,z+.16,.46,h,.44,CONCRETE);
      box(side*x,h-.26,z+.19,.64,.52,.54,WHITE);
    }
    for(const u of [-4.5,0,4.5]){
      box(side*(w/2+.04),6.42,u,.16,8.74,2.74,GLASS);
      for(const y of [3.1,6.12,9.14])box(side*(w/2+.1),y,u,.25,.33,2.86,WHITE);
    }
    box(side*7.4,h+.54,z-.73,8.28,.54,1.61,color);
    box(side*7.4,h+.89,z-.73,8.38,.17,1.69,WHITE);
    box(side*2.49,7.12,z+.39,.43,14.24,.89,WHITE);
    box(side*2.49,1.04,z+.47,.71,2.08,1.1,STEEL);
  }
  box(0,2.69,z+.61,5.72,.24,1.97,STEEL);
  box(0,2.82,z+.61,5.82,.11,2.02,WHITE);
  box(0,9.73,z+.22,4.44,11.5,.54,color);
  for(const x of [-1.39,0,1.39]){
    box(x,7.55,z+.52,1.03,6.56,.12,GLASS);
    for(const y of [6.1,9.12])box(x,y,z+.6,1.1,.19,.14,LINE);
  }
  for(let i=0;i<3;i++){
    const span=6.7-i*1.22, y=h+.89+i*1.38;
    box(0,y,z-2.41,span,1.55,5.75-i*.16,color);
    box(0,y+.74,z-2.41,span+.22,.2,5.9-i*.16,WHITE);
  }
  const dial=(i,r)=>[Math.sin(i*Math.PI/6)*r,13.24+Math.cos(i*Math.PI/6)*r,z+.68];
  for(let i=0;i<12;i++){
    harborFace(batches,WHITE,dial(0,0),dial(i+1,1.56),dial(i,1.56));
    beam(dial(i,1.56),dial(i+1,1.56),.14,STEEL);
    beam(dial(i,1.19),dial(i,1.42),.09,DARK);
  }
  for(const i of [10,2])beam([0,13.24,z+.74],dial(i,i===10?.81:1.11),.12,DARK);
}

// A flared observation cabin and a cantilevered visor over the security desk.
function detailGate({batches,box,beam,w,d,h}) {
  const ring=(y,a,b)=>[[-a,y,b],[a,y,b],[a+.27,y,b-.44],[a+.27,y,-b],[-a,y,-b],[-a-.27,y,b-.44]];
  const base=ring(h+.17,1.83,1.42),top=ring(h+1.52,2.25,1.8);
  for(let i=0;i<6;i++){
    const j=(i+1)%6;
    harborFace(batches,GLASS,base[i],base[j],top[j],top[i]);
    harborFace(batches,STEEL,[0,h+1.52,0],top[i],top[j]);
    beam(base[i],top[i],.13,STEEL);
    beam(top[i],top[j],.24,WHITE);
  }
  for(const side of [-1,1]){
    beam([side*.67,h+.17,1.42],[side*.85,h+1.52,1.8],.09,STEEL);
    box(side*w/2,1.68,0,.12,1.56,d-.69,GLASS);
    box(side*w/2,2.58,0,.6,.15,d-.12,STEEL);
    for(const z of [-1.97,0,1.97])box(side*w/2,1.68,z,.2,1.74,.16,STEEL);
    box(side*2.63,2.96,d/2+.42,.48,.27,1.4,AMBER);
  }
  box(0,h+.21,0,w+.62,.12,d+.66,WHITE);
  box(0,2.75,d/2+1.05,w+.2,.12,.12,AMBER);
}

// Deadbolt's folded canopy rises to a cut-glass diamond above the corner.
function detailPawn({box,beam,batches,w,d,h,STEEL,DARK,WHITE,GLASS,AMBER}) {
  const z=d/2, edge=w/2, violet="#685480", cx=-3.43;
  const left=-edge-.14, right=edge+.14;
  const high=h+2.18, low=h+.41, back=-z+.04;
  const a=[left,high,z+.24], b=[right,low,z+.24], c=[right,low,back], e=[left,high,back];
  harborFace(batches,violet,a,b,c,e);
  harborFace(batches,DARK,[left,h+.15,z+.24],[right,h+.15,z+.24],b,a);
  harborFace(batches,STEEL,[right,h+.15,back],[left,h+.15,back],e,c);
  harborFace(batches,violet,[left,h+.15,back],[left,h+.15,z+.24],a,e);
  harborFace(batches,violet,[right,h+.15,z+.24],[right,h+.15,back],c,b);
  beam(a,b,.18,AMBER);
  beam(a,e,.18,AMBER);
  for(let i=0;i<3;i++){
    const x0=-.85+i*.33, x1=right-2.2*i;
    beam([x0,h+.44+i*.31,z+.28],[x1,h+.44+i*.31,z+.28],.08,violet);
  }
  // The front facets fan out from a raised point. The back is enclosed too.
  const contour=[[-1.92,0], [0,-1.62], [1.92,0], [1.17,.97],[-1.17,.97]];
  const gem=(i,depth)=>[cx+contour[i][0],h+2.02+contour[i][1],z+depth];
  for(let i=0;i<5;i++){
    const j=(i+1)%5;
    harborFace(batches,[violet,AMBER,WHITE,AMBER,STEEL][i],gem(i,.63),gem(j,.63),[cx-.31,h+2.22,z+1.07]);
    harborFace(batches,STEEL,gem(i,.63),gem(i,-.09),gem(j,-.09),gem(j,.63));
    harborFace(batches,violet,gem(j,-.09),gem(i,-.09),[cx,h+2,z-.09]);
    beam(gem(i,.67),gem(j,.67),.105,WHITE);
  }
  for(const s of [-1,1]){
    box(s*(edge-.38),2.66,z+.15,.65,5.32,.42,violet);
    box(s*(edge-.38),2.65,z+.38,.11,4.88,.065,AMBER);
    box(s*edge,2.17,0,.17,2.64,d-.86,GLASS);
    for(let j=-2;j<=2;j++){
      const y=2.17, x=s*(edge+.13);
      beam([x,y-1.32,j*1.16-.58],[x,y+1.32,j*1.16+.58],.11,STEEL);
      beam([x,y+1.32,j*1.16-.58],[x,y-1.32,j*1.16+.58],.11,STEEL);
    }
    box(s*edge,3.58,0,.41,.18,d-.5,violet);
  }
  box(0,2.86,z+1.06,w+.26,.19,.11,AMBER);
  box(w*.12,1.49,z+.27,.83,1.52,.07,GLASS);
  for(const x of [-w*.32,-w*.08,w*.30]){
    box(x,.43,z+.12,2.48,.74,.38,violet);
    for(const dx of [-.8,-.4,.4,.8])box(x+dx,1.67,z+.23,.045,1.68,.06,STEEL);
  }
}

// Gasket & Sons. Three north-light roof bays, inspection shutters and a steel cog.
function detailParts({box,beam,batches,w,d,h,color,STEEL,DARK,WHITE,GLASS,AMBER}) {
  const z=d/2, edge=w/2, y=h+.16;
  for(let i=0;i<3;i++){
    const x=-edge+i*w/3, end=x+w/3, top=y+1.88;
    const front=z+.23, back=-z-.23;
    const a=[x,y,front], b=[end,y,front], c=[end,top,front];
    const u=[x,y,back], v=[end,y,back], t=[end,top,back];
    harborFace(batches,color,a,b,c);
    harborFace(batches,color,t,v,u);
    harborFace(batches,STEEL,a,c,t,u);
    harborFace(batches,GLASS,b,v,t,c);
    beam(a,c,.17,WHITE);
    beam(c,t,.19,AMBER);
    for(let n=-2;n<=2;n++) box(end,y+.92,n*2,.13,1.84,.12,STEEL);
    box(end-.12,h-.79,z+.11,.16,1.6,.21,DARK);
  }
  // Open cog, with a hub and three radial spokes.
  const x=4.55, cy=h+1.62;
  const point=(i,r)=>[x+r*Math.cos(i*Math.PI/6),cy+r*Math.sin(i*Math.PI/6),z+.47];
  for(let i=0;i<12;i++){
    beam(point(i,.96),point(i+1,.96),.31,AMBER);
    beam(point(i,1.02),point(i,1.36),.31,AMBER);
    if(i%4===0)beam(point(i,.1),point(i,.92),.15,STEEL);
  }
  box(x,cy,z+.47,.41,.41,.38,WHITE);
  box(x,cy-.69,z+.24,.25,1.39,.33,STEEL);
  for(const s of [-1,1]){
    const wall=s*edge;
    for(const p of [-1.9,1.9]){
      box(wall,1.84,p,.24,3.68,3.36,DARK);
      box(wall+s*.13,1.74,p,.07,3.31,3.12,STEEL);
      box(wall+s*.18,2.6,p,.06,.51,3.03,GLASS);
      for(let i=0;i<5;i++)box(wall+s*.17,.39+i*.43,p,.07,.06,3.11,color);
      box(wall,3.75,p,.54,.19,3.46,AMBER);
    }
    box(wall-s*.36,2.55,z+.15,.52,5.1,.4,DARK);
    for(let i=0;i<4;i++)box(wall-s*.36,.41+i*.42,z+.37,.5,.17,.06,AMBER);
  }
  box(0,2.82,z+1.06,w+.26,.22,.13,color);
  box(w*.12,1.47,z+.28,.86,1.55,.06,GLASS);
  box(w*.12,1.05,z+.34,.94,.08,.06,WHITE);
}

// Salvage hall. A ribbed boathouse vault spans a half-moon fanlight.
function detailSurplus({box,beam,batches,w,d,h,STEEL,DARK,WHITE,GLASS,AMBER}) {
  const z=d/2, sea="#48726e", edge=w/2, y=h+.16;
  const arch=(i,depth)=>[Math.sin(i*Math.PI/16)*(edge+.13),y+Math.cos(i*Math.PI/16)*2.93,depth];
  const front=z+.25, back=-z-.24;
  for(let i=-8;i<8;i++){
    const a=arch(i,front), b=arch(i+1,front), c=arch(i+1,back), e=arch(i,back);
    harborFace(batches,sea,a,b,c,e);
    harborFace(batches,GLASS,[0,y,front],b,a);
    harborFace(batches,STEEL,[0,y,back],e,c);
    beam(a,b,.19,WHITE);
    if(i%2===0){
      beam(a,e,.105,STEEL);
      beam(arch(i,front+.03),[0,y,front+.03],.115,WHITE);
    }
  }
  box(0,y,z+.26,w+.33,.16,.19,WHITE);
  // Anchor on the fanlight, with the flukes turned back toward the stock.
  const anchor=(x,t)=>[x,y+t,z+.54];
  box(0,y+1.22,z+.38,.14,1.76,.33,DARK);
  beam(anchor(0,.32),anchor(0,2.22),.17,AMBER);
  beam(anchor(-.68,1.73),anchor(.68,1.73),.16,AMBER);
  for(const s of [-1,1]){
    beam(anchor(0,.31),anchor(s*.88,.68),.17,AMBER);
    beam(anchor(s*.88,.66),anchor(s*1.1,1.16),.17,AMBER);
    beam(anchor(s*1.1,1.15),anchor(s*.72,1.04),.15,AMBER);
    beam(anchor(0,2.02),anchor(s*.24,2.27),.12,AMBER);
    beam(anchor(s*.24,2.27),anchor(0,2.52),.12,AMBER);
    const x=s*edge;
    box(x,2.42,0,.21,1.85,d-.58,GLASS);
    for(let j=-2;j<=2;j++)box(x,2.55,j*2,.43,5.1,.24,sea);
    for(const t of [1.48,3.38])box(x,t,0,.48,.16,d-.4,WHITE);
    box(x-s*.33,1.33,z+.12,.57,2.66,.44,sea);
    for(let j=0;j<3;j++)box(x-s*.33,.75+j*.25,z+.12,.62,.11,.48,WHITE);
  }
  box(0,2.78,z+1.06,w+.26,.18,.14,WHITE);
  box(0,2.94,z+.51,w+.27,.16,1.15,sea);
  box(w*.12,1.5,z+.27,.85,1.51,.07,GLASS);
}

// Switchyard's iron escape runs along the gable, leaving the shopfront clear.
function detailTenement({box,beam,w,d,h,color}) {
  const z=d/2, edge=w/2;
  for(const side of [-1,1]){
    for(const x of [2.99,5.78]){
      box(side*x,4.54,z+.07,.36,8.98,.32,color);
      box(side*x,8.92,z+.12,.56,.39,.54,WHITE);
    }
    for(const bay of [-3,0,3]){
      for(const y of [1.89,4.91,7.57]){
        box(side*(edge+.04),y,bay,.12,1.62,1.42,GLASS);
        box(side*(edge+.11),y,bay,.08,1.63,.08,STEEL);
        box(side*(edge+.09),y-.85,bay,.24,.14,1.66,WHITE);
      }
    }
    box(side*(edge-.14),h+.45,0,.31,.42,d,color);
    box(side*(edge-.14),h+.72,0,.46,.14,d,CONCRETE);
    box(0,h+.47,side*(z-.09),w,.55,.36,color);
    box(0,h+.82,side*(z-.09),w+.12,.16,.46,WHITE);
  }
  // A staggered crown over the entry hides the central mechanical unit.
  for(let i=0;i<3;i++){
    const width=6.22-i*1.38;
    box(.42,h+1.09+i*.44,z-.18,width,.51,.64,color);
    box(.42,h+1.36+i*.44,z-.18,width+.12,.11,.77,CONCRETE);
  }
  for(const x of [-4.62,4.62]){
    box(x,h+.98,-2.9,.89,1.42,1.25,color);
    box(x,h+1.76,-2.9,1.08,.17,1.43,CONCRETE);
  }
  for(const x of [.58,2.42])box(x,1.31,z+.2,.24,2.62,.53,CONCRETE);
  box(1.5,2.68,z+.49,2.64,.21,1.13,STEEL);
  box(1.5,1.51,z+.31,.88,1.45,.08,GLASS);
  // Landings and two alternating flights, entirely above street level.
  for(let level=0;level<3;level++){
    const y=3.44+2.96*level;
    box(edge+.55,y,0,1.21,.13,7.64,DARK);
    box(edge+1.12,y+.94,0,.09,.09,7.64,STEEL);
    for(let i=-3;i<=3;i++)box(edge+1.12,y+.48,i*1.24,.07,.97,.07,STEEL);
    if(level===2)break;
    const dir=level?1:-1;
    for(const offset of [.15,1.02]){
      beam([edge+offset,y,-2.47*dir],[edge+offset,y+2.96,2.47*dir],.13,STEEL);
    }
    for(let i=1;i<11;i++)box(edge+.58,y+i*2.96/11,dir*(i/11-.5)*4.94,.96,.1,.39,STEEL);
  }
}
