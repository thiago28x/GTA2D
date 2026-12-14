import * as THREE from "three";
import { harborFinish } from "../harbor-finishes.js";

const STEEL = "#414c4c", DARK = "#292f32", CONCRETE = "#88877c";
const GLASS = "#324f54", AMBER = "#e9b969", LINE = "#c4a86a", WHITE = "#e5d8bb";
const UNIT_BOX = new THREE.BoxGeometry();
const UNIT_CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const Y = new THREE.Vector3(0, 1, 0);

// Merge colored primitive parts into a single mesh for each finish. Putting
// detail into the silhouette need not mean hundreds of draw calls per shed.
export function buildHarborAsset(spec, seed = 1) {
  const { kind, w, d, h } = spec;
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
    for (let j=0;j<index.count;j++) {
      const i=index.getX(j);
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
  function label(text, x,y,z, width, height, bg = DARK, ink = WHITE) {
    const canvas=document.createElement("canvas");
    canvas.width=512; canvas.height=128;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle=bg; ctx.fillRect(0,0,512,128);
    ctx.strokeStyle=ink; ctx.lineWidth=4; ctx.strokeRect(6,6,500,116);
    const [top,bottom]=text.split(" / ");
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=ink;
    ctx.font="900 58px sans-serif";ctx.fillText(top,256,bottom?49:65,472);
    if(bottom) {ctx.font="bold 27px monospace";ctx.fillText(bottom,256,97,475);}
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.magFilter=THREE.NearestFilter;
    const lit=["stepshop","taproom","fishhut","cornerhall","depot","fuel","sliphouse","showroom","atelier"].includes(kind) ||
      text.includes("LOW TIDE") || text.includes("NIGHT SHIFT");
    const material=new THREE.MeshLambertMaterial({map,emissiveMap:lit?map:null,
      emissive:text.includes("HALF-LIGHT")?"#a2fff0":text.includes("LOW TIDE")?"#fba7cf":"#fff0d2",emissiveIntensity:lit?.06:0});
    if(lit)material.userData.nightGlow={seed,intensity:kind==="depot"?.56:.84,flicker:false};
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),material);
    mesh.position.set(x,y,z); group.add(mesh);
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
    for(let j=0;j<4;j++) {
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
    box(0,h+.11,0,w+.36,.38,d+.36,DARK);
    if(kind==="duplex") {
      beam([-w/2,h+.15,0],[w/2,h+.15,0],.42,STEEL);
      for(let j=0;j<4;j++) box(0,h+.20+(1.5-Math.abs(j-1.5))*.22,(j-1.5)*d/4,w+.6,.32,d/4+.24,STEEL);
      for(const x of [-w*.25,w*.25]) box(x,.2,d/2+.42,2.5,.4,1.1,CONCRETE);
    } else {
      for (let j=-1;j<=1;j++) box(j*w*.23,h+.55,0,1.45,.9,1.35,STEEL);
      box(w*.27,h+.65,-d*.26,1.1,1.1,1.12,CONCRETE);
      label(spec.sign,0,Math.min(3.35,h*.46),d/2+.27,Math.min(7,w*.52),.92);
    }
  } else if(["shop","fuel"].includes(kind)){
    box(0,h*.5,0,w,h,d,color);
    box(0,h,0,w+.55,.35,d+.61,STEEL);
    box(0,h-.8,d/2+.16,w+.1,.55,.33,color);
    for(const x of [-w*.32,-w*.08,w*.30]) sill(x,1.67,d/2,Math.min(2.5,w*.19),1.66);
    box(w*.12,1.20,d/2+.14,1.1,2.4,.24,DARK);
    box(0,2.78,d/2+.49,w+.19,.17,1.14,STEEL);
    label(spec.sign,0,h-.52,d/2+.36,w*.75,.93,kind==="fuel"?"#924737":DARK,kind==="shop"&&color==="#634c74"?"#f2a9db":WHITE);
    if(kind==="fuel"){
      const cz=d/2+7.1;
      box(-10.5,.23,cz+4.4,2.2,.46,1.4,CONCRETE);
      box(-10.5,3.36,cz+4.4,.53,6.7,.50,STEEL);
      box(-10.5,6.09,cz+4.4,3.4,1.45,.49,"#a2533a");
      label("BURNOFF / SERVICE", -10.5,6.09,cz+4.68,3.30,1.32,"#8c412d");
      box(0,.045,cz,21,.09,12.4,CONCRETE);
      box(0,4.45,cz,20,.48,8.2,STEEL);
      for(const z of [cz-4.12,cz+4.12]) box(0,4.53,z,20.1,.37,.15,"#d06d40");
      label("BURNOFF / 24 HOURS",0,4.52,cz+4.22,7.3,.36,"#9f4b31");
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
      label(spec.sign,0,4.26,face+awningD*1.02,Math.min(9,w*.66),.24,metal,"#ede3c7");
    }else label(spec.sign,0,4.46,face+.39,Math.min(13,w*.87),.84,metal,"#e6d6b4");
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
      part(top,x,2.61,z,1.29,.44,1.29,x>0?"#a98267":"#d1bea1");
      top.dispose();
      for(const side of [-1,1]){
        box(x+side*.79,.38,z,.37,.095,.43,STEEL);
        box(x+side*.96,.60,z,.09,.43,.44,color);
      }
    }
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
    label(spec.sign,0,3.63,face+.36,w*.80,.98,DARK,kind==="stepshop"?"#a7ddd1":WHITE);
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
    label(spec.sign,0,2.75,d*.43+.16,w*.87,.65,"#4d685f",WHITE);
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
    label(spec.sign,0,h-.39,d*.132,w*.72,.36,color,WHITE);
  } else if(kind==="bench"||kind==="planter"){
    if(kind==="bench"){
      const length=w*.68;
      for(const x of [-length*.36,length*.36])box(x,.25,0,.12,.49,.48,STEEL);
      for(const z of [-.18,0,.18])box(0,.49,z,length,.082,.12,color);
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
    for (const x of [-w*.37,w*.37])for(const z of [-d*.38,d*.38])box(x,.71,z,.16,1.42,.16,STEEL);
    cyl(0,2.01,0,w*.80,1.40,color);
    cyl(0,2.76,0,w*.86,.20,STEEL);
    beam([-w*.42,0,d*.36],[w*.42,1.54,d*.36],.092,STEEL);
    beam([w*.42,0,d*.36],[-w*.42,1.54,d*.36],.092,STEEL);
  } else if(kind==="paving"){
    // A fine grid lets paint and concrete follow graded roads without clipping.
    const nonflat = new THREE.BoxGeometry(1,1,1,Math.ceil(w/2.4),1,Math.ceil(d/2.4));
    const slab=(x,z,a,b,y,paint)=>part(nonflat,x,y,z,a,.055,b,paint);
    slab(0,0,w,d,.047,color);
    const parking=w===18, loading=w===26;
    if(parking || loading) {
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
    box(0,3.42,0,w,1.19,.17,color);
    box(0,3.42,-.106,w*.91,.95,.06,STEEL);
    label(spec.sign,0,3.42,.093,w*.987,1.16,color);
    box(0,2.78,.09,1.74,.14,.09,LINE);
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
    label(seed%2 ? "CINDER / HARD HATS" : "CINDER / KEEP CLEAR",-.65,1.84,.103,4.56,1.0,"#775346");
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
    box(0,h/2,0,w,h,d,color);
    box(0,.32,0,w+.3,.64,d+.3,CONCRETE);
    box(0,h+.12,0,w+.38,.34,d+.38,STEEL);
    const floors=Math.floor(h/2.9), bays=Math.round(w/(prison?3.3:3.0));
    for(const face of [-1,1]){
      for(let a=0;a<bays;a++) {
        const x=w*((a+.5)/bays-.5), stair=!prison && a%5===2;
        for(let b=0;b<floors;b++) {
          const y=1.63+b*2.84, z=face*(d/2+.12);
          if(stair && b===0) {
            box(x,1.2,z,1.55,2.4,.28,DARK);
            box(x,2.56,z+face*.35,2.4,.22,1.0,concrete);
          } else {
            const width=prison?1.0:stair?.68:1.73, height=prison?.82:1.28;
            box(x,y,z,width+.22,height+.18,.29,concrete);
            box(x,y,z+face*.17,width,height,.08,rng()<.17&&!prison?AMBER:GLASS);
            for(const bar of prison?[-.30,0,.30]:[.29]) box(x+bar,y,z+face*.23,.075,height,.07,STEEL);
            if(!prison && !stair && (a+b+seed)%3!==0) {
              box(x,y-.81,z+face*.46,2.16,.17,.93,concrete);
              box(x,y-.52,z+face*.90,2.11,.55,.10,a%6<3?"#627775":"#8e6753");
            }
          }
        }
        box(x-w/(2*bays),h*.5,face*(d/2+.03),.13,h,.10,concrete);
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
      label(spec.sign,0,4.4,d/2+.29,w*.58,1.55);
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
    for(let floor=0;floor<floors;floor++){
      const y=floor*step, partial=floor>=floors-2;
      box(partial?-w*.18:0,y+.19,0,partial?w*.64:w,.37,d,color);
      for(const x of [-w*.43,-w*.14,w*.16,w*.43])for(const z of [-d*.41,0,d*.41]){
        if(partial && x>w*.17)continue;
        box(x,y+1.55,z,.58,3.10,.58,CONCRETE);
        if(floor===floors-1 || (partial&&x>w*.14))for(const dx of [-.19,.19])
          beam([x+dx,y+3,z-.16],[x+dx,y+4.2,z-.16],.047,"#774834");
      }
      if(floor<3) {
        box(-w*.43,y+1.51,0,.22,2.44,d*.75,"#9c624b");
        for(let j=0;j<3;j++)box(-w*.28+j*w*.29,y+.86,-d*.42,2.2,1.51,.17,"#9c624b");
      }
      if(floor>0 && !partial)box(0,y+.84,d*.5,w-.4,.14,.12,LINE);
    }
    box(-w*.14,h*.41,0,3.3,h*.82,3.6,"#766b5c");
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
  } else if(kind==="tank" || kind==="stack"){
    cyl(0,.32,0,w, .64, CONCRETE);
    cyl(0,h*.51,0,w*.85,h*.93,color);
    cyl(0,h*.95,0,w*.88,.32,STEEL);
    for(const y of kind==="tank"?[2,5,8,11]:[h*.72,h*.79,h*.95]) cyl(0,y,0,w*.867,.23,kind==="stack"?WHITE:STEEL);
    if(kind==="tank") {
      cyl(0,h,0,w*.69,.65,STEEL);
      for(let y=.6;y<h;y+=.5) box(.21,y,d*.45,.52,.055,.08,STEEL);
      for(const x of [-.08,.49]) box(x,h/2,d*.45,.08,h,.09,STEEL);
    }
  } else if(kind==="container") {
    box(0,1.37,0,w,2.73,d,color);
    for(const z of [-d*.5,d*.5]) for(let x=-w*.48;x<w*.49;x+=.49) box(x,1.4,z,.17,2.44,.10,STEEL);
    for(const z of [-d*.5,d*.5]) for(const x of [-w*.48,w*.48]) box(x,1.37,z,.26,2.75,.22,STEEL);
    label("RH / " + (100+Math.abs(seed)%800),w*.31,1.90,d*.5+.08,2.3,.53);
    if(seed % 3 !== 0){
      const top=colors[(Math.abs(seed)+2)%colors.length];
      box(0,4.03,0,w*.99,2.6,d*.99,top);
      for(const z of [-d*.5,d*.5]) for(let x=-w*.47;x<w*.49;x+=.56) box(x,4.03,z,.14,2.43,.1,STEEL);
      label("NORTHSTAR",0,4.03,d*.5+.085,3.7,.63);
    }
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
    for(let x=-w/2;x<w/2+.1;x+=4) box(x,h/2,0,.15,h,.15,STEEL);
    for(const y of [.27,1.93]) box(0,y,0,w,.08,.13,STEEL);
    for(let x=-w/2+.18;x<w/2-1.75;x+=.52) beam([x,.28,0],[x+1.65,1.92,0],.032,color);
    for(let x=w/2-.18;x>-w/2+1.75;x-=.52) beam([x,.28,.035],[x-1.65,1.92,.035],.032,color);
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
    cyl(0,h*.49,0,kind==="beacon"?w*.54:.26,h*.96,color);
    box(0,h-.42,0,kind==="beacon"?2.0:3,.19,.45,STEEL);
    for (const x of [-.92,0,.92]) box(x,h-.56,.28,.47,.26,.45,kind==="beacon"?"#f6a087":AMBER);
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
  const wallStyle=({brick:"brick",duplex:"brick",shop:"brick",prison:"brick",shed:"metal",
    panel:"concrete",frame:"concrete",wall:"concrete",cooling:"concrete",reactor:"concrete",
    depot:"brick",cornerhall:"brick",taproom:"brick",stepshop:"brick",lookout:"concrete",
    sliphouse:"concrete",showroom:"brick",atelier:"concrete",
    signalbox:"brick",paving:"pavement",hardstand:"asphalt",yard:"asphalt",gravel:"gravel"})[kind];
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
    const material=new THREE.MeshLambertMaterial({color:paint,map,
      emissive:paint===AMBER?AMBER:"#000000",emissiveIntensity:paint===AMBER?.16:0});
    if(paint===AMBER && ["panel","brick","duplex","cornerhall","taproom","signalbox"].includes(kind)){
      material.userData.nightWindowGlow=true;
    }
    const mesh=new THREE.Mesh(geometry,material);
    mesh.castShadow=!spec.flat;mesh.receiveShadow=true;group.add(mesh);
  }
  return group;
}
