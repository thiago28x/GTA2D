import * as THREE from "three";
import { CAR_SPECS, buildCar, buildCarFromSpec } from "../cars3d/builders.js";
import { createExtrudedCarBody } from "../cars3d/geometry.js";
import { WRAP_BANDS } from "../cars3d/textures.js";
import { getOption } from "./catalog.js";

const V=THREE.Vector3;
const makeCanvas=(w,h)=>Object.assign(document.createElement("canvas"),{width:w,height:h});
const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.55,...extra});
function mesh(group, geometry, material, x=0,y=0,z=0){
  const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);group.add(m);return m;
}
const box=(group,m,w,h,d,x,y,z)=>mesh(group,new THREE.BoxGeometry(w,h,d),m,x,y,z);
const basic=(color,extra={})=>new THREE.MeshBasicMaterial({color,...extra});
function shade(hex, amount){return "#"+new THREE.Color(hex).multiplyScalar(amount).getHexString();}
function partColor(slot,id,fallback){return getOption(slot,id)?.color??fallback;}

function drawGraphic(ctx, kind, color, number, top=false) {
  if(kind==="stock")return;
  ctx.save();
  ctx.fillStyle=color; ctx.strokeStyle=color;
  ctx.lineWidth=1.65;
  function poly(points, fill=color){
    ctx.fillStyle=fill;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
  }
  function numeral(x,y,r){
    ctx.fillStyle="#f6efe2";ctx.beginPath();ctx.ellipse(x,y,r,r,0,0,Math.PI*2);ctx.fill();
    ctx.font="900 "+(r*1.13)+"px monospace";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillStyle="#1a2127";ctx.fillText(String(number).padStart(2,"0"),x,y+.5);
  }
  if(kind==="twin"){
    if(top){ctx.fillRect(41,0,6,50);ctx.fillRect(53,0,6,50);}
    else {ctx.fillRect(1,33,98,3.7);ctx.fillRect(1,39,98,1.5);}
  }else if(kind==="afterhours"){
    if(top){for(let i=0;i<4;i++){poly([[6+i*10,50],[19+i*10,50],[78+i*8,0],[65+i*8,0]],["#f8588c",color,"#f9b361","#f3ddd0"][i]);} }
    else{
      for(let i=0;i<4;i++)poly([[i*7,44],[i*7+5,44],[i*7+33,12],[i*7+27,12]],["#f8588c",color,"#f9b361","#f3ddd0"][i]);
      numeral(51,30,9);
    }
  }else if(kind==="storm"){
    if(!top)poly([[0,42],[100,33],[100,50],[0,50]],"#142533");
    poly([[0,26],[50,12],[44,23],[100,13],[58,33],[62,24],[14,39],[27,28]]);
  }else if(kind==="sunset"){
    const hot=["#fde48d",color,"#f78368","#ef526f","#a655a9"];
    if(!top){ctx.fillStyle=hot[0];ctx.beginPath();ctx.ellipse(37,25,12,12,0,0,Math.PI*2);ctx.fill();}
    for(let i=0;i<5;i++){ctx.fillStyle=hot[i];ctx.fillRect(top?14:0,(top?7:26)+i*3.8,top?72:100,2.25);}
  }else if(kind==="checker"){
    for(let row=0;row<2;row++)for(let col=0;col<19;col++){
      ctx.fillStyle=(row+col)%2?"#17232b":color;ctx.fillRect(col*5.3,top?row*5.3+37:row*4+34,5.3,top?5.3:4);
    }
    numeral(top?50:48,top?20:23,top?11:8);
  }else if(kind==="ghost"){
    for(let i=0;i<3;i++){
      ctx.fillStyle=[shade(color,.57),color,"#ffdc9f"][i];
      ctx.beginPath();ctx.moveTo(100,7+i*6);ctx.bezierCurveTo(58,7+i*2,79,17+i*4,27+i*8,12+i*8);
      ctx.bezierCurveTo(32+i*11,29+i*2,57+i*4,23+i*4,12+i*8,39+i*2);
      ctx.bezierCurveTo(64,37+i*3,74,33+i*5,100,36+i*3);ctx.fill();
    }
  }else if(kind==="topo"){
    ctx.strokeStyle=color;
    for(let i=0;i<7;i++){
      const q=i*4;
      ctx.beginPath();ctx.moveTo(0,8+q);ctx.bezierCurveTo(21,3+q,19,34+q,42,25+q);
      ctx.bezierCurveTo(64,16+q,62,37+q,100,11+q);ctx.stroke();
    }
  }
  ctx.restore();
}

function repaintTexture(texture,{side,spec,opt,accent,number}) {
  const src=texture.image;
  if(!src?.width||!src?.height)return null;
  const size=4, c=makeCanvas(src.width*size,src.height*size), ctx=c.getContext("2d");
  ctx.imageSmoothingEnabled=false; ctx.drawImage(src,0,0,c.width,c.height);
  const ink=makeCanvas(c.width,c.height), p=ink.getContext("2d");
  if(side){
    const span=spec.bounds.yMax-spec.bounds.yMin;
    const belt=1-((spec.beltlineY??spec.bounds.yMin+.48)-spec.bounds.yMin)/span;
    p.translate(0,Math.max(.31,belt-.09)*c.height);p.scale(c.width/100,Math.min(.58,1-belt+.10)*c.height/50);
    drawGraphic(p,opt.vinyl,accent,number);
  }else{
    const bands=["hood","roof","trunk"];
    for(const key of bands){
      const band=WRAP_BANDS[key], y=band.y0*size, h=(band.y1-band.y0)*size;
      p.save();p.beginPath();p.rect(0,y,c.width,h);p.clip();
      if(key==="hood" && opt.hood==="carbon"){
        p.fillStyle="#252d38";p.fillRect(0,y,c.width,h);
        for(let px=0;px<c.width;px+=5)for(let py=0;py<h;py+=5){
          p.fillStyle=((px+py)/5)%2?"#394654":"#171e26";p.fillRect(px,y+py,4,4);
        }
      }
      p.translate(0,y);p.scale(c.width/100,h/50);
      drawGraphic(p,opt.vinyl,accent,number,true);
      p.restore();
    }
  }
  ctx.drawImage(ink,0,0);
  const result=texture.clone();result.image=c;result.needsUpdate=true;
  return result;
}

function finishSettings(finish, tint) {
  if(finish==="matte")return {metalness:.05,roughness:.84,clearcoat:0,envMapIntensity:.35};
  if(finish==="metallic")return {metalness:.60,roughness:.30,clearcoat:.55,clearcoatRoughness:.16,envMapIntensity:1.1};
  if(finish==="pearl")return {metalness:.30,roughness:.34,clearcoat:1,clearcoatRoughness:.10,iridescence:1,
    iridescenceIOR:1.7,iridescenceThicknessRange:[180,400],sheen:.65,sheenColor:new THREE.Color(tint),envMapIntensity:1.1};
  if(finish==="chrome")return {metalness:.88,roughness:.17,clearcoat:1,clearcoatRoughness:.10,envMapIntensity:1.85};
  return {metalness:.09,roughness:.54,clearcoat:.4,clearcoatRoughness:.26,envMapIntensity:.65};
}
// The native Impaled uses separate chrome trim and flat-colored body panels.
// Keep those native meshes; re-tag only its shell so it accepts the shop wraps.
const lowrider = {
  id:"lowrider", length:3.86, width:1.58, beltlineY:.6245,
  bounds:{xMin:-1.92,xMax:1.92,yMin:.26,yMax:1.04},
  palette:{body:"#8e1f6e",accent:"#e8b93c",glass:"#26394d"},
  wheels:[{x:-1.28,y:.25,radius:.25,archR:.29},{x:1.28,y:.25,radius:.25,archR:.29}],
  profilePoints:[
    [1.92,.34,"front"],[1.86,.62,"hood"],[1.15,.72,"windshield"],[.68,1.02,"roof"],
    [-.55,1.04,"rearWindow"],[-1.25,.76,"trunk"],[-1.88,.70,"rear"],[-1.92,.34,"underbody"],[.60,.26,"underbody"],
  ].map(([x,y,tag])=>({x,y,tag})),
};
function lowriderModel(spec,o,extra) {
  const built=buildCar("lowrider");
  const model=built.bodyGroup.parent;
  for (const wheel of built.wheels) model.add(wheel.pivot);
  const points=spec.profilePoints;
  const original=built.bodyGroup.children.find(child=>child.isMesh && child.material[0]?.color?.getHexString()==="8e1f6e");
  const sheet=(w,h,color,wrap=false)=>{
    const c=makeCanvas(w,h),ctx=c.getContext("2d");ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
    if(wrap){ctx.fillStyle=shade(color,.76);ctx.fillRect(0,0,w,8);}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;extra.push(t);return t;
  };
  const side=mat("#fff",{map:sheet(72,22,spec.palette.body)}),wrap=mat("#fff",{map:sheet(24,112,spec.palette.body,true)});
  const shell=createExtrudedCarBody(points,spec.width,side,wrap,{
    beltlineY:spec.beltlineY,cabinTaper:.18,roofCrown:.04,hoodCrown:0,noseTaper:.1,tailTaper:.1,noseRound:.02,
  });
  if(original){original.removeFromParent();original.geometry.dispose();for(const m of original.material)m.dispose();}
  for(const obj of built.bodyGroup.children){
    if(!obj.isMesh)continue;
    for(const material of Array.isArray(obj.material)?obj.material:[obj.material]){
      const hex=material.color?.getHexString();
      if(hex==="26394d"&&o.glass!=="stock")material.color.set(spec.palette.glass);
      if(hex==="2b1420")material.color.set(shade(spec.palette.body,.24));
      if(hex==="e8b93c"&&o.accent!=="stock")material.color.set(spec.palette.accent);
    }
  }
  built.bodyGroup.add(shell);
  return {built,body:shell};
}
const wheelFaceScale={stock:0,plus1:.045,plus2:.095,plus4:.16};
function fitWheels(built,spec,o){
  const pivots=built.wheels, moving=[];
  if(o.rim==="stock"&&o.diameter==="stock"&&o.rimColor==="stock"&&o.tires==="stock"&&o.camber==="stock"&&o.brakes==="stock"&&o.kit!=="wide"){
    return pivots.map(w=>w.mesh);
  }
  const tire=mat("#161b23",{roughness:.91}), groove=mat("#2a3037",{roughness:.92}),
    rim=mat(partColor("rimColor",o.rimColor,"#c1cad5"),{metalness:o.rimColor==="chrome"?.82:.60,roughness:.29}),
    inner=mat("#1d252d",{metalness:.28,roughness:.47}), white=mat("#eadfc9",{roughness:.76}),
    caliper=mat(o.brakes==="race"?"#fdc15a":o.brakes==="sport"?"#f4544a":"#39404a",{metalness:.3});
  const style=o.rim==="stock"?"five":o.rim;
  const camber={stock:0,sport:2,track:4,show:9}[o.camber]*Math.PI/180;
  for(const w of pivots){
    const sign=Math.sign(w.pivot.position.z), r=w.radius*(o.diameter==="plus4"?1.06:1);
    const width=o.tires==="drag"?.245:o.tires==="track"?.22:.185;
    const faceR=r*(.67+wheelFaceScale[o.diameter]);
    for(const node of w.pivot.children)node.visible=false;
    w.pivot.position.y+=r-w.radius;
    if(o.kit==="wide")w.pivot.position.z+=sign*.08;
    const axle=new THREE.Group();w.pivot.add(axle);
    axle.rotation.x=-camber*sign;
    const wheel=new THREE.Group();axle.add(wheel);moving.push(wheel);
    const cyl=(p,radius,depth,m,z)=>{const m0=mesh(p,new THREE.CylinderGeometry(radius,radius,depth,22),m,0,0,z);m0.rotation.x=Math.PI/2;return m0;};
    cyl(wheel,r,width,tire,0);
    for(const z of [-.31,-.11,.11,.31]){
      mesh(wheel,new THREE.TorusGeometry(r-.005,.008,4,24),groove,0,0,width*z);
    }
    const z=sign*(width/2+.008);
    cyl(wheel,faceR*.95,.014,inner,z);
    mesh(wheel,new THREE.TorusGeometry(faceR,.014,7,28),rim,0,0,z);
    if(o.tires==="white")mesh(wheel,new THREE.RingGeometry(r*.84,r*.94,28),white,0,0,z+sign*.002).rotation.y=sign<0?Math.PI:0;
    const spokes=style==="mesh"?12:style==="wire"?18:style==="star"?10:style==="disc"?0:5;
    if(style==="disc"){
      cyl(wheel,faceR*.86,.02,rim,z+sign*.016);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;const g=box(wheel,inner,.047,.03,.008,faceR*.66*Math.cos(a),faceR*.66*Math.sin(a),z+sign*.03);g.rotation.z=a;
      }
    }else for(let i=0;i<spokes;i++){
      const a=i*Math.PI*2/spokes, f=style==="wire"?.010:style==="mesh"?.016:style==="star"?.027:.056;
      const b=box(wheel,rim,faceR*.79,f,.022,faceR*.48*Math.cos(a),faceR*.48*Math.sin(a),z+sign*.018);
      b.rotation.z=a+(style==="mesh"||style==="wire"?(i%2?.34:-.34):style==="star"?(i%2?.19:-.19):.07);
    }
    cyl(wheel,faceR*(style==="wire"?.26:.23),.025,rim,z+sign*.034);
    if(o.brakes!=="stock")box(axle,caliper,.052,.080,.025,faceR*.65,faceR*.32,z-sign*.012);
  }
  return moving;
}

const heightPt=(spec,tag,fallback)=>{
  const hits=spec.profilePoints.filter(p=>p.tag===tag);
  return hits.length?hits[Math.floor(hits.length/2)]:fallback;
};
function badgeTexture(text, palette){
  const c=makeCanvas(128,52),ctx=c.getContext("2d");
  ctx.fillStyle=palette[0];ctx.fillRect(0,0,128,52);
  ctx.strokeStyle=palette[1];ctx.strokeRect(3,3,122,46);
  ctx.textAlign="center";ctx.fillStyle=palette[1];ctx.font="bold 26px monospace";ctx.fillText(text||"VICE",64,37,112);
  ctx.font="bold 8px monospace";ctx.fillText("TURBO VICE",64,12);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
function glowTexture(){
  const c=makeCanvas(96,96),g=c.getContext("2d"),r=g.createRadialGradient(48,48,2,48,48,48);
  r.addColorStop(0,"#fff");r.addColorStop(.3,"#fff9");r.addColorStop(1,"#fff0");g.fillStyle=r;g.fillRect(0,0,96,96);
  return new THREE.CanvasTexture(c);
}
function addParts(built,spec,setup,accent,extra){
  const o=setup.options,b=built.bodyGroup;
  const width=spec.width,cx=(spec.bounds.xMin+spec.bounds.xMax)/2,roof=spec.bounds.yMax;
  const front=spec.bounds.xMax,rear=spec.bounds.xMin, len=front-rear;
  const noseY=Math.max(.28,heightPt(spec,"front",{y:.4}).y-.04),
    tailY=Math.max(.30,heightPt(spec,"rear",{y:.43}).y),
    trim=mat("#1b222a",{metalness:.46,roughness:.36}), painted=mat(accent,{metalness:.45,roughness:.36});
  if(o.kit!=="stock"){
    const scale=o.kit==="track"?1.22:o.kit==="wide"?1.15:1.02;
    box(b,trim,.34,.065,width*scale,front-.10,.17,0);
    box(b,painted,.055,.027,width*scale,front+.06,.19,0);
    box(b,trim,.34,.085,width*scale,rear+.06,.19,0);
    for(const side of [-1,1]){
      box(b,trim,len*.65,.10,o.kit==="wide"?.26:.15,cx,.20,side*width*.48);
      box(b,painted,len*.62,.025,.045,cx,.16,side*width*(o.kit==="wide"?.56:.50));
      if(o.kit==="wide")for(const w of spec.wheels){
        const arch=new THREE.TorusGeometry(w.archR+.045,.075,6,16,Math.PI);
        mesh(b,arch,painted,w.x,w.y,side*(width/2+.015));
      }
      if(o.kit==="track"){
        const m=box(b,trim,.3,.22,.05,front-.2,.29,side*width*.55);m.rotation.z=.12;
      }
    }
  }
  const hood=heightPt(spec,"hood",{x:front-len*.22,y:roof*.6});
  const hx=THREE.MathUtils.clamp(hood.x,front-len*.34,front-len*.14),hy=hood.y;
  if(o.hood==="vents")for(const z of [-width*.16,width*.16]){
    box(b,trim,.30,.025,.19,hx,hy+.025,z);
    for(let i=0;i<4;i++)box(b,painted,.018,.025,.14,hx-.10+i*.067,hy+.04,z);
  }
  if(o.hood==="scoop"){
    const scoop=box(b,painted,.42,.13,width*.30,hx,hy+.06,0);scoop.rotation.z=-.07;
    box(b,trim,.021,.062,width*.22,hx+.216,hy+.079,0);
  }
  if(o.wing!=="stock"){
    const deck=heightPt(spec,"trunk",{x:rear+len*.13,y:roof*.68});
    const height=o.wing==="duck"?.13:o.wing==="gt"?.40:.52,x=Math.max(rear+.08,Math.min(deck.x,rear+len*.21));
    const y=deck.y;
    for(const z of [-width*.30,width*.30])box(b,trim,.08,height,.046,x,y+height/2,z);
    box(b,o.wing==="duck"?painted:trim,o.wing==="duck"?.17:.27,.057,width*.96,x,y+height,0).rotation.z=.10;
    for(const z of [-width*.49,width*.49])box(b,painted,.30,.12,.034,x,y+height,z);
    if(o.wing==="twin")box(b,painted,.23,.038,width*.9,x-.07,y+height+.14,0).rotation.z=.10;
  }
  const lensColor=partColor("headlights",o.headlights,"#ffe6b8");
  const lit=basic(lensColor), dark=mat(shade(lensColor,.22));
  const lightMeshes=[-.32,.32].map(q=>box(b,lit,.032,.063,width*.16,front+.012,noseY,q*width));
  const plate=badgeTexture(setup.plateText,({stock:["#eadab6","#253338"],night:["#19202e","#ffd671"],show:["#ef71b1","#104850"]})[o.plate]);extra.push(plate);
  const plateMesh=mesh(b,new THREE.PlaneGeometry(Math.min(width*.30,.49),.19),basic("#ffffff",{map:plate}),rear-.016,Math.max(.23,tailY-.12),0);
  plateMesh.rotation.y=-Math.PI/2;
  return {lit,dark,lightMeshes,lensColor,cx};
}

function environment(renderer){
  const room=new THREE.Scene();room.background=new THREE.Color("#6a7186");
  const soft=basic("#ffffed"), dim=basic("#a5e4ff"), pink=basic("#e36b91");
  for(const [x,y,z,w,h,d,m] of [[0,3,1,5,.07,2,soft],[1,1,-4,4,1,.08,dim],[-4,1,2,.09,2,5,pink],[3,.6,3,4,.7,.09,soft]]){
    box(room,m,w,h,d,x,y,z);
  }
  const pmrem=new THREE.PMREMGenerator(renderer), env=pmrem.fromScene(room,.055);
  pmrem.dispose();room.traverse(x=>{if(x.isMesh)x.geometry.dispose();});soft.dispose();dim.dispose();pink.dispose();
  return env;
}
function roomSign() {
  const c=makeCanvas(720,180), g=c.getContext("2d");
  g.fillStyle="#211e26";g.fillRect(0,0,c.width,c.height);
  g.fillStyle="#fa7194";g.fillRect(15,147,690,5);
  g.font="900 italic 72px sans-serif";g.fillText("AFTERHOURS",25,98);
  g.fillStyle="#e7ff8b";g.font="bold 23px monospace";g.fillText("CUSTOMS   /   TURBO VICE",31,129);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}

const ORBIT_VIEWS = {
  front: { az: 0, el: .24, distance: 6.6 },
  side: { az: Math.PI / 2, el: .19, distance: 9.7 },
  rear: { az: Math.PI, el: .24, distance: 6.6 },
};

export class Garage {
  constructor(canvas){
    this.canvas=canvas;
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.19;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color("#323343");
    this.scene.fog=new THREE.Fog("#27293a",14,33);
    this.roomEnv=environment(this.renderer);this.scene.environment=this.roomEnv.texture;
    this.camera=new THREE.PerspectiveCamera(34,1,.10,75);
    Object.assign(this, ORBIT_VIEWS.front);
    this.bayWalls = [];
    this.lit=true;this.night=false;
    this.glow=glowTexture();
    this.ambient=new THREE.HemisphereLight("#d5deff","#71607d",2.0);this.scene.add(this.ambient);
    this.key=new THREE.DirectionalLight("#fff0d9",2.4);this.key.position.set(2.5,6,4);this.key.castShadow=true;
    this.key.shadow.mapSize.set(1024,1024);Object.assign(this.key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.2,far:20});
    this.key.shadow.normalBias=.014;this.scene.add(this.key);
    const rim=new THREE.DirectionalLight("#f278a7",2.1);rim.position.set(-4,3,-2);this.scene.add(rim);
    const cyan=new THREE.DirectionalLight("#69d3f5",1.15);cyan.position.set(-1,2,5);this.scene.add(cyan);
    const floor=makeCanvas(256,256), ctx=floor.getContext("2d");
    ctx.fillStyle="#333845";ctx.fillRect(0,0,256,256);
    ctx.fillStyle="#292d38";ctx.fillRect(0,0,128,128);ctx.fillRect(128,128,128,128);
    ctx.strokeStyle="#464a57";ctx.strokeRect(0,0,256,256);ctx.strokeRect(0,0,128,128);ctx.strokeRect(128,128,128,128);
    // A deterministic floor texture, no external images or network dependencies.
    let seed=293;
    for(let i=0;i<950;i++){seed=(seed*16807)%2147483647;const x=seed%256;seed=(seed*16807)%2147483647;const y=seed%256;ctx.fillStyle=i%3?"#ffffff0b":"#0000002a";ctx.fillRect(x,y,2,1);}
    const floorMap=new THREE.CanvasTexture(floor);floorMap.colorSpace=THREE.SRGBColorSpace;floorMap.wrapS=floorMap.wrapT=THREE.RepeatWrapping;floorMap.repeat.set(16,16);
    const tile=mesh(this.scene,new THREE.PlaneGeometry(32,32),mat("#ffffff",{map:floorMap,roughness:.81}),0,-.045,0);
    tile.rotation.x=-Math.PI/2;tile.receiveShadow=true;
    const base=mesh(this.scene,new THREE.CylinderGeometry(3.28,3.33,.12,64),mat("#353947",{metalness:.23,roughness:.75}),0,-.055,0);base.receiveShadow=true;
    const ring=mesh(this.scene,new THREE.TorusGeometry(3.20,.014,6,80),basic("#d9fe64"),0,.012,0);ring.rotation.x=Math.PI/2;
    for(let i=0;i<48;i++){const a=Math.PI*2*i/48;const m=box(this.scene,basic(i%4===0?"#e8ecac":"#6d785a"),i%4===0?.16:.08,.005,.025,3.10*Math.cos(a),.009,3.10*Math.sin(a));m.rotation.y=-a;}
    const bayWall = (axis, at, innerFace) => {
      const group = new THREE.Group();
      this.scene.add(group);
      this.bayWalls.push({ group, axis, side: Math.sign(at), innerFace });
      return group;
    };
    for(const x of [-6.8,6.8]){
      const wall=bayWall("x",x,6.52);
      box(wall,mat("#303341"),.22,5.4,17,x,2.6,0);
      box(wall,basic(x<0?"#ff709d":"#7cdffc"),.11,.044,16,x*.983,1.1,0);
    }
    const sign=roomSign();
    for(const z of [-7.7,7.7]){
      const wall=bayWall("z",z,7.32);
      box(wall,mat("#252c37"),17,5.3,.24,0,2.6,z);
      box(wall,basic(z<0?"#ff619e":"#7cdffc"),16,.047,.1,0,1.1,z*.985);
      for(let x=-6;x<=6;x+=3)box(wall,mat("#3f4659"),.11,5,.12,x,2.48,z*.982);
      const plaque=mesh(wall,new THREE.PlaneGeometry(5.65,1.35),basic("#fff",{map:sign}),-1,2.66,z*.977);
      plaque.rotation.y=z>0?Math.PI:0;
    }
    this.neonLamp=new THREE.PointLight("#ff43a5",0,4,2);this.neonLamp.position.set(0,.23,0);this.scene.add(this.neonLamp);
    this.fx=new THREE.Group();this.scene.add(this.fx);
    let p;
    canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);p=[e.clientX,e.clientY];});
    canvas.addEventListener("pointermove",e=>{if(!p)return;this.az-=(e.clientX-p[0])*.009;this.el=THREE.MathUtils.clamp(this.el+(e.clientY-p[1])*.009,.05,1.25);p=[e.clientX,e.clientY];this.draw();});
    for(const event of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(event,()=>{p=null;});
    canvas.addEventListener("wheel",e=>{
      e.preventDefault();
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
      const step=THREE.MathUtils.clamp(pixels*.001,-.22,.22);
      this.distance=THREE.MathUtils.clamp(this.distance*Math.exp(step),5,13);
      this.draw();
    },{passive:false});
    new ResizeObserver(()=>this.draw()).observe(canvas);
  }
  draw(){
    const width=this.canvas.clientWidth,height=this.canvas.clientHeight;
    if(width<1||height<1)return;
    if(width!==this.width||height!==this.height){this.width=width;this.height=height;this.renderer.setSize(width,height,false);this.camera.aspect=width/height;this.camera.updateProjectionMatrix();}
    const c=Math.cos(this.el), y=.66;
    // Keep the same horizontal framing when the preview is in a narrow panel.
    const d=this.distance/Math.min(1,this.camera.aspect);
    this.camera.position.set(Math.cos(this.az)*c*d,Math.sin(this.el)*d+y,Math.sin(this.az)*c*d);
    this.camera.lookAt(0,y,0);
    // Cut away the near wall, including all trim, when the orbit passes it.
    for(const {group,axis,side,innerFace} of this.bayWalls){
      group.visible=this.camera.position[axis]*side<innerFace;
    }
    this.renderer.render(this.scene,this.camera);
  }
  angle(name){
    Object.assign(this,ORBIT_VIEWS[name]??ORBIT_VIEWS.front);
    this.draw();
  }
  setLights(night,lit){this.night=night;this.lit=lit;this.ambient.intensity=night?.42:2;this.key.intensity=night?.64:2.4;
    this.updateLights();this.draw();}
  updateLights(){
    if(!this.parts)return;
    for(const m of this.parts.lightMeshes)m.material=this.lit?this.parts.lit:this.parts.dark;
    this.headGlow.visible=this.lit;
    this.neonLamp.intensity=this.hasNeon?(this.night?16:6):0;
    this.pool.material.opacity=this.hasNeon?(this.night?.85:.64):0;
  }
  setCar(car,setup){
    if(this.built){this.scene.remove(this.built.group);this.built.dispose();for(const t of this.extra)t.dispose();this.parts.lit.dispose();this.parts.dark.dispose();}
    if(this.frame){cancelAnimationFrame(this.frame);this.frame=0;}
    for(const x of [...this.fx.children]){this.fx.remove(x);x.geometry.dispose();x.material.dispose();}
    this.extra=[];
    const raw=car.id==="lowrider"?lowrider:CAR_SPECS[car.id];
    if(!raw)throw Error("No native model: "+car.id);
    const o=setup.options;
    const accent=o.accent==="custom"?setup.accentColor:partColor("accent",o.accent,raw.palette.accent||"#f0cf7a");
    const baseColor=o.paint==="custom"?setup.baseColor:partColor("paint",o.paint,raw.palette.body);
    const tint={stock:[raw.palette.glass,raw.palette.glassHighlight],smoke:["#2d3748","#687887"],night:["#101521","#2e3a4a"],rose:["#79374f","#e898b0"],ice:["#286079","#89d8ee"]}[o.glass];
    const spec={...raw,palette:{...raw.palette,body:baseColor,
      bodyLight:o.paint==="stock"?raw.palette.bodyLight:shade(baseColor,1.23),bodyDark:o.paint==="stock"?raw.palette.bodyDark:shade(baseColor,.69),
      ...(o.accent==="stock"?{}:{accent}),glass:tint[0],glassHighlight:tint[1]}};
    const {built,body}=car.id==="lowrider"?lowriderModel(spec,o,this.extra):(()=>{
      const built=buildCarFromSpec(spec);return {built,body:built.bodyGroup.children[0]};
    })();
    body.material=body.material.map((m,i)=>{
      const map=repaintTexture(m.map,{side:i===0,spec,opt:o,accent,number:setup.number});
      if(map)this.extra.push(map);
      const p=new THREE.MeshPhysicalMaterial({map:map??m.map,...finishSettings(o.finish,accent)});
      m.dispose();return p;
    });
    this.wheels=fitWheels(built,spec,o);
    this.parts=addParts(built,spec,setup,accent,this.extra);
    const ride={stock:0,sport:-.045,track:-.095,slam:-.14,lift:.125}[o.suspension];
    this.bodyY=ride;built.bodyGroup.position.y=ride;
    built.group.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
    this.scene.add(built.group);this.built=built;
    this.built.group.position.x=-this.parts.cx;
    const neon=partColor("neon",o.neon,"#ff43a5");
    this.hasNeon=o.neon!=="stock";
    this.neonLamp.color.set(neon);
    this.pool=mesh(this.fx,new THREE.PlaneGeometry(spec.length*1.27,spec.width*2.16),basic(neon,{map:this.glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}),0,.024,0);
    this.pool.rotation.x=-Math.PI/2;
    if(this.hasNeon)for(const side of [-1,1])box(built.bodyGroup,basic(neon),spec.length*.56,.023,.024,this.parts.cx,.145,side*(spec.width*.4));
    this.headGlow=mesh(this.fx,new THREE.PlaneGeometry(2.75,2.15),basic(this.parts.lensColor,{map:this.glow,transparent:true,opacity:.26,depthWrite:false,blending:THREE.AdditiveBlending}),spec.length*.60+.58,.026,0);
    this.headGlow.rotation.x=-Math.PI/2;
    this.updateLights();this.draw();
  }
  bounce(){
    if(!this.built)return;
    cancelAnimationFrame(this.frame);const t0=performance.now();
    const tick=t=>{const a=(t-t0)/1000, body=this.built.bodyGroup;body.position.y=this.bodyY+Math.max(0,Math.sin(a*14))*.43*Math.exp(-a*1.7);body.rotation.z=Math.sin(a*17)*.19*Math.exp(-a*2.1);this.draw();
      if(a<1.8)this.frame=requestAnimationFrame(tick);else{body.position.y=this.bodyY;body.rotation.z=0;this.draw();}};
    this.frame=requestAnimationFrame(tick);
  }
}
