import * as THREE from "three";
import { PROFILES } from "../cars3d/show-models/profiles.js";
import { buildShowCar } from "../cars3d/show-models/coachwork.js";
import { CARS, getOption } from "./catalog.js";
import { paintFinishSettings, roadFinishSettings } from "../cars3d/paint-finish.js";
import { buildCaminbroShopCar } from "./el-camino-shop.js";
import { animatedNeonMaterial } from "./neon-preview.js";

const makeCanvas=(w,h)=>Object.assign(document.createElement("canvas"),{width:w,height:h});
const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.55,...extra});
function mesh(group, geometry, material, x=0,y=0,z=0){
  const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);group.add(m);return m;
}
const box=(group,m,w,h,d,x,y,z)=>mesh(group,new THREE.BoxGeometry(w,h,d),m,x,y,z);
const basic=(color,extra={})=>new THREE.MeshBasicMaterial({color,...extra});
function shade(hex, amount){return "#"+new THREE.Color(hex).multiplyScalar(amount).getHexString();}
function partColor(slot,id,fallback){return getOption(slot,id)?.color??fallback;}

// Layered bolts, drawn in car units so the pinstripes stay the same width
// on a tall door, a shallow fender, and a wide hood.
function paintArcFlash(ctx,{name,width,length,boltBand}) {
  if(name==="deck")return;
  const side=name==="side";
  const branches=side?[
    [.115,[[98,.31],[94,.21],[92,.34],[88,.15],[85,.26],[82,.21],[80,.35],[77,.21],[74,.28],[72,.15],[70,.39],[68,.38],[66,.19],[63,.33],[59,.27],[57,.43],[54,.22],[51,.30],[48,.27],[46,.47],[42,.41],[39,.63],[37,.52],[34,.76],[32,.71],[30,.94]]],
    [.082,[[68,.38],[66,.49],[63,.46],[60,.60],[57,.56],[54,.72],[51,.67],[48,.88],[46,.84],[43,.99]]],
    [.047,[[46,.47],[44,.27],[43,.32],[41,.13],[40,.28],[37,.35],[37,.52]]],
    [.059,[[89,.18],[88,.40],[86,.44],[85,.62],[82,.56],[80,.72],[78,.65],[75,.89]]],
    [.032,[[58,.56],[57,.46],[55,.43],[54,.31],[52,.33]]],
    [.025,[[73,.30],[72,.14],[70,.17],[69,.05],[67,.10]]],
    [.030,[[34,.76],[34,.50],[32,.61],[30,.47],[27,.57]]],
  ]:name==="hood"?[
    [.117,[[84,.97],[78,.83],[81,.76],[72,.63],[74,.53],[63,.49],[66,.39],[57,.32],[60,.23],[50,.18],[46,.07],[37,.04]]],
    [.070,[[72,.63],[64,.73],[58,.66],[51,.76],[45,.69],[41,.83],[33,.81],[28,.96]]],
    [.067,[[63,.49],[54,.50],[47,.41],[42,.48],[37,.37],[31,.42],[26,.31],[21,.35],[12,.28]]],
    [.034,[[47,.41],[48,.30],[44,.29],[43,.17],[37,.13]]],
    [.028,[[78,.83],[85,.73],[84,.61],[91,.50]]],
    [.035,[[37,.37],[36,.27],[29,.20],[25,.12],[22,.14]]],
  ]:[
    [.063,[[66,.94],[61,.73],[66,.64],[59,.51],[61,.36],[53,.28],[55,.17],[45,.09]]],
    [.035,[[59,.51],[52,.57],[49,.45],[44,.49],[36,.39]]],
  ];
  const project=([u,v])=>{
    const q=side&&boltBand?boltBand(u,v):v;
    return [u*width/100,q*length];
  };
  const strokes=branches.map(([size,path])=>{
    const points=path.map(project);
    return points.map(([x,y],i)=>{
      const [ax,ay]=points[Math.max(0,i-1)], [bx,by]=points[Math.min(i+1,points.length-1)];
      const dx=bx-ax,dy=by-ay;
      // Taper tips and alternate thickness along the branch, avoiding a tube-shaped edge.
      const weight=i===0?.44:i===points.length-1?.11:[.98,.71,1.06,.85][i%4];
      const radius=weight*size/(2*Math.max(.001,Math.hypot(dx,dy)));
      return [x,y,-dy*radius,dx*radius];
    });
  });
  ctx.save();
  ctx.scale(100/width,50/length);
  const layers=[[1.0,"#1b0b45"],[.82,"#43219d"],[.62,"#663be2"],[.36,"#a092ff"],[.15,"#eee8ff"]];
  for(const [scale,ink] of layers){
    ctx.fillStyle=ink;
    for(const points of strokes){
      ctx.beginPath();
      for(const [i,[x,y,dx,dy]] of points.entries()){
        const px=x+dx*scale,py=y+dy*scale;
        if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
      }
      for(let i=points.length-1;i>=0;i--){
        const [x,y,dx,dy]=points[i];
        ctx.lineTo(x-dx*scale,y-dy*scale);
      }
      ctx.closePath();ctx.fill();
    }
  }
  ctx.restore();
}

// These paint jobs share the fitted panel atlas. Small details are sized in
// car units, while the larger blocks deliberately follow the panel's outline.
function paintWorkshopPattern(ctx,kind,{name,width,length}) {
  const side=name==="side", toX=100/width, toY=50/length;
  const cut=(points,ink)=>{
    ctx.fillStyle=ink;ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();ctx.fill();
  };
  const trace=(points,size,ink,pad)=>{
    ctx.save();ctx.scale(toX,toY);
    ctx.lineCap="square";ctx.lineJoin="bevel";ctx.strokeStyle=ink;ctx.lineWidth=size;ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x/toX,y/toY):ctx.moveTo(x/toX,y/toY));
    ctx.stroke();
    if(pad){
      const [x,y]=points.at(-1);
      ctx.fillStyle=ink;ctx.beginPath();ctx.arc(x/toX,y/toY,pad,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  };
  ctx.save();
  if(kind==="circuit-breaker"){
    cut(side?[[0,44],[22,44],[36,30],[55,30],[63,23],[84,23],[91,16],[100,16],[100,50],[0,50]]
      :[[13,0],[74,0],[74,9],[86,19],[86,50],[29,50],[29,37],[13,25]],"#18262c");
    const board=side?[
      [[0,47],[23,47],[34,36],[57,36],[67,27],[86,27],[94,20],[100,20]],
      [[23,49],[34,42],[47,42],[56,46],[66,46],[72,39],[84,39]],
      [[47,32],[54,32],[62,25],[72,25]],
      [[70,48],[77,43],[88,43],[94,38]],
    ]:[
      [[19,0],[19,13],[41,24],[41,41],[50,46]],
      [[30,0],[30,11],[50,20],[50,29],[60,34],[60,50]],
      [[53,0],[53,13],[65,18],[65,28],[80,38],[80,48]],
      [[70,4],[70,14],[79,20],[79,29]],
    ];
    board.forEach((path,i)=>trace(path,i===0?.028:.016,i%2?"#64dfae":"#aeffe3",i===0?0:.026));
  }else if(kind==="rip-current"){
    if(side){
      cut([[0,18],[13,18],[24,10],[37,13],[32,21],[50,15],[46,25],[67,18],[60,30],[77,26],[74,33],[91,31],[100,38],[100,50],[0,50]],"#10333d");
      cut([[0,24],[13,24],[25,14],[33,14],[28,24],[46,20],[42,29],[58,23],[52,35],[67,30],[62,39],[82,34],[100,42],[100,50],[0,50]],"#108c89");
      cut([[8,50],[24,33],[35,33],[30,38],[47,32],[45,37],[59,33],[70,37],[48,50]],"#fb7140");
      cut([[20,50],[32,43],[50,42],[54,39],[65,39],[61,43],[50,47],[50,50]],"#f9ba71");
      trace([[3,43],[16,43],[24,38],[30,38]],.025,"#fff0d5");
    }else{
      cut([[0,0],[76,0],[67,9],[73,12],[57,20],[61,24],[44,31],[49,35],[27,44],[34,50],[0,50]],"#123f4d");
      cut([[0,9],[59,1],[54,8],[61,9],[36,22],[43,24],[25,33],[31,36],[10,47],[16,50],[0,50]],"#10998e");
      cut([[18,50],[47,36],[43,34],[69,22],[65,19],[82,12],[94,11],[84,18],[97,17],[78,26],[80,30],[55,42],[60,44],[47,50]],"#f47242");
      cut([[42,50],[76,33],[72,33],[92,25],[96,26],[91,30],[94,31],[62,46],[65,50]],"#fac583");
    }
  }else{
    // Square-screened ink breaks into hand-placed pixels at the edge of the gradient.
    const bloom=[
      "...b.....p......",
      "....bb..pp..p...",
      "..b..bbppvpp.p..",
      "....bbbvvvpp....",
      ".b.bbbvvvppcp...",
      "....bbvvppcc.p..",
      "...bbvvppcpc....",
      "..bbvvppppc.c...",
      ".bbvvpp.c.p.....",
      "bbvvpp.p........",
    ];
    const ink={b:"#3a246b",v:"#7147cf",p:"#f057aa",c:"#ffc691"};
    const size=Math.min(side?.065:.082,length*(side?.074:.081),width*.065), dx=size*toX,dy=size*toY;
    cut(side?[[0,37],[27,37],[41,22],[53,22],[55,29],[45,50],[0,50]]
      :[[0,0],[46,0],[53,11],[42,20],[61,32],[32,50],[0,50]],"#282044");
    cut(side?[[0,39],[28,39],[41,26],[48,26],[45,30],[32,42],[0,42]]
      :[[6,0],[18,0],[44,18],[23,34],[38,50],[25,50],[13,35],[34,18]],"#7847cb");
    bloom.forEach((row,j)=>[...row].forEach((pixel,i)=>{
      if(!ink[pixel])return;
      ctx.fillStyle=ink[pixel];
      ctx.fillRect((side?48:54)+(i-6)*dx,(side?25:24)+(j-5)*dy,dx+.045,dy+.045);
    }));
  }
  ctx.restore();
}
// Transparent image vinyls, authored facing the nose (canvas right).
// Loaded only when a car uses the artwork; previews rebuild on arrival.
// Hood gets matching slashes only; the artwork itself stays on the doors.
const IMAGE_VINYLS={
  "itasha-ember":{src:new URL("./itasha-ember-vinyl.webp",import.meta.url).href,
    hood:[[8,34,72,"#d63c14"],[14,27,66,"#f06423"],[22,20,54,"#ff8a3d"],[34,13,38,"#fff3e0"]]},
  "tora-tiger":{src:new URL("./tora-tiger-vinyl.webp",import.meta.url).href,place:[0,-7,86,54],
    hood:[[8,34,72,"#1c140e"],[14,27,66,"#d96a12"],[22,20,54,"#f07d18"],[34,13,38,"#fff3e0"]]},
  "plasma-surge":{src:new URL("./plasma-surge-vinyl.webp",import.meta.url).href,place:[1,-4,98,58],
    hood:[[8,34,72,"#2a0a6e"],[14,27,66,"#5b21d6"],[22,20,54,"#8b5cf6"],[34,13,38,"#f2eaff"]]},
  "sakura-wink":{src:new URL("./sakura-wink-vinyl.webp",import.meta.url).href,place:[2,-2,96,54],
    hood:[[8,34,72,"#d6337a"],[14,27,66,"#ff5fa2"],[22,20,54,"#29a7e8"],[34,13,38,"#fff0f7"]]},
  "teal-diva":{src:new URL("./teal-diva-vinyl.webp",import.meta.url).href,place:[3,-13,97,68],
    hood:[[8,34,72,"#0e7d76"],[14,27,66,"#17b8ad"],[22,20,54,"#ff2e88"],[34,13,38,"#eafffc"]]},
  "ghost-maid":{src:new URL("./ghost-maid-vinyl.webp",import.meta.url).href,place:[1,-4,98,58],
    hood:[[8,34,72,"#14532d"],[14,27,66,"#2e8b6e"],[22,20,54,"#9fb3ad"],[34,13,38,"#f4f7f7"]]},
  // Hood-art vinyl: artwork on the hood panel, matching slashes on the sides.
  "straw-captain":{hoodSrc:new URL("./straw-captain-hood.webp",import.meta.url).href,hoodPlace:[0,-6,100,62],
    side:[[8,34,72,"#2e7fb8"],[14,27,66,"#5db9e8"],[22,20,54,"#bfe6f7"],[34,13,38,"#ffffff"]]},
};
const imageVinylWaiters=new Set();
export async function waitForVinylArt(kind){
  const entry=IMAGE_VINYLS[kind];
  if(!entry)return true;
  const pending=[];
  for(const [key,src] of [["image",entry.src],["hoodImage",entry.hoodSrc]]){
    if(!src)continue;
    if(!entry[key]){
      const img=entry[key]=new Image();entry[key+"Ready"]=false;
      entry[key+"Promise"]=new Promise(resolve=>{
        img.onload=()=>{
          entry[key+"Ready"]=true;resolve(true);
          for(const fn of imageVinylWaiters)fn();
        };
        img.onerror=()=>resolve(false);
      });
      img.src=src;
    }
    pending.push(entry[key+"Promise"]);
  }
  return (await Promise.all(pending)).every(Boolean);
}
function paintImageVinyl(ctx,kind,{name}) {
  const entry=IMAGE_VINYLS[kind];
  const slashes=rows=>{ctx.save();
    for(const [x,y,w,ink] of rows){
      ctx.fillStyle=ink;ctx.beginPath();
      ctx.moveTo(x,y);ctx.lineTo(x+w,y-7);ctx.lineTo(x+w-9,y-2);ctx.lineTo(x+7,y+4);ctx.closePath();ctx.fill();
    }
    ctx.restore();};
  if(name==="hood"){
    if(entry.hoodImageReady){ctx.drawImage(entry.hoodImage,...entry.hoodPlace);return;}
    if(entry.hood)slashes(entry.hood);
    return;
  }
  if(name!=="side")return;
  if(entry.imageReady){ctx.drawImage(entry.image,...(entry.place??[5,-3,90,56]));return;}
  if(entry.side)slashes(entry.side);
}

function drawGraphic(ctx, kind, color, number, panel) {
  const { name, width, length, badge, run=[0,100], reverseText=false }=panel;
  const top=name!=="side";
  const ux=100/width, uy=50/length;
  if(kind==="stock")return;
  if(kind==="arc-flash"){paintArcFlash(ctx,panel);return;}
  if(["circuit-breaker","rip-current","pixel-bloom"].includes(kind)){
    paintWorkshopPattern(ctx,kind,panel);return;
  }
  if(IMAGE_VINYLS[kind]){paintImageVinyl(ctx,kind,panel);return;}
  ctx.save();
  ctx.fillStyle=color; ctx.strokeStyle=color;
  ctx.lineWidth=1.65;
  function poly(points, fill=color){
    ctx.fillStyle=fill;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
  }
  // Scale symbols back into world units before drawing: the side atlas
  // spans a whole car, but a race roundel is a circle on the actual door.
  function symbol(x,y,r,fill,drawLabel=false){
    ctx.save();
    ctx.translate(x,y);ctx.scale(ux,uy);
    ctx.fillStyle=fill;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=drawLabel?"#344051":"#cc8149";
    ctx.lineWidth=r*(drawLabel?.088:.043);ctx.stroke();
    if(drawLabel){
      if(reverseText)ctx.scale(-1,1);
      // Canvas fonts use pixel sizing; draw in a 100-unit space within the motif.
      ctx.scale(r/48,r/48);
      ctx.font="900 54px monospace";ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.fillStyle="#1a2127";ctx.fillText(String(number).padStart(2,"0"),0,2);
    }
    ctx.restore();
  }
  function checkerboard(){
    const tile=top?.072:.078, dx=tile*ux,dy=tile*uy;
    const y=top?50-2*dy-2:50-2*dy-7;
    const [a,b]=top?[9,91]:run;
    const count=Math.floor((b-a)/dx), start=(a+b-count*dx)/2;
    for(let row=0;row<2;row++)for(let col=0;col<count;col++){
      ctx.fillStyle=(row+col)%2?"#17232b":color;
      ctx.fillRect(start+col*dx,y+row*dy,dx+.035,dy+.035);
    }
  }
  if(kind==="twin"){
    if(top){ctx.fillRect(41,0,6,50);ctx.fillRect(53,0,6,50);}
    else {ctx.fillRect(1,33,98,3.7);ctx.fillRect(1,39,98,1.5);}
  }else if(kind==="afterhours"){
    if(top){for(let i=0;i<4;i++){poly([[6+i*10,50],[19+i*10,50],[78+i*8,0],[65+i*8,0]],["#f8588c",color,"#f9b361","#f3ddd0"][i]);} }
    else{
      for(let i=0;i<4;i++)poly([[i*7,44],[i*7+5,44],[i*7+33,12],[i*7+27,12]],["#f8588c",color,"#f9b361","#f3ddd0"][i]);
      symbol(badge.x,badge.y,badge.r,"#f6efe2",true);
    }
  }else if(kind==="storm"){
    if(!top)poly([[0,42],[100,33],[100,50],[0,50]],"#142533");
    poly([[0,26],[50,12],[44,23],[100,13],[58,33],[62,24],[14,39],[27,28]]);
  }else if(kind==="sunset"){
    const hot=["#fde48d",color,"#f78368","#ef526f","#a655a9"];
    if(!top)symbol(badge.x,badge.y-2,badge.r*1.02,hot[0]);
    const startY=top?7:badge.y+badge.r*uy*.56;
    for(let i=0;i<5;i++){
      ctx.fillStyle=hot[i];
      ctx.fillRect(top?14:0,startY+i*(top?3.8:2.4),top?72:100,top?2.25:1.45);
    }
  }else if(kind==="checker"){
    checkerboard();
    if(badge)symbol(badge.x,badge.y,badge.r,"#f6efe2",true);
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
function environment(renderer){
  const room=new THREE.Scene();room.background=new THREE.Color("#6a7186");
  const soft=basic("#ffffed"), dim=basic("#a5e4ff"), pink=basic("#e36b91");
  for(const [x,y,z,w,h,d,m] of [[0,3,1,5,.07,2,soft],[1,1,-4,4,1,.08,dim],[-4,1,2,.09,2,5,pink],[3,.6,3,4,.7,.09,soft]]){
    box(room,m,w,h,d,x,y,z);
  }
  const pmrem=new THREE.PMREMGenerator(renderer), env=pmrem.fromScene(room,.03);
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
  wrap: { az: 1.2, el: .43, distance: 8.0 },
  glow: { az: 1.12, el: .37, distance: 9.4 },
};

function buildCustomModel(car,setup,onRoad=false){
    const caminbro=car.id==="elCamino", o=setup.options;
    void waitForVinylArt(o.vinyl);
    const p=caminbro?{paint:car.color,accent:car.stripeColor,rim:"#c9d3dc"}:PROFILES[car.id];
    const paint=o.paint==="custom"?setup.baseColor:partColor("paint",o.paint,car.livePaint??p.paint);
    const accent=o.accent==="custom"?setup.accentColor:partColor("accent",o.accent,p.accent);
    const glass={stock:"#182b43",smoke:"#27303f",night:"#080c13",rose:"#733755",ice:"#286079"}[o.glass];
    const rim=o.rimColor==="stock"?p.rim:partColor("rimColor",o.rimColor,"#d3d9df");
    const lens=partColor("headlights",o.headlights,"#fff1c8");
    const plate=badgeTexture(setup.plateText,({stock:["#eadab6","#253338"],night:["#19202e","#ffd671"],show:["#ef71b1","#104850"]})[o.plate]);
    const styles={paint,accent,glass,rim,lens,finish:(onRoad ? roadFinishSettings : paintFinishSettings)(o.finish,accent)};
    const built=caminbro
      ? buildCaminbroShopCar(setup,styles,drawGraphic,plate)
      : buildShowCar(car.id,setup,styles,drawGraphic,plate);
    return {built,lens};
}

export function buildRoadCustoms(id,setup,color){
  const {built}=buildCustomModel({...CARS.find(car => car.id === id),id,livePaint:color},setup,true);
  built.lights(true);
  built.ride={stock:0,sport:-.025,track:-.044,slam:-.075,lift:.105}[setup.options.suspension];
  const neon=getOption("neon",setup.options.neon);
  if(neon.id!=="stock"){
    const material=neon.effect?animatedNeonMaterial(neon.effect)
      :basic(neon.color,{map:glowTexture(),transparent:true,opacity:.72,depthWrite:false,blending:THREE.AdditiveBlending});
    // Road asphalt sits around .08–.11 m above terrain, while vehicle root
    // clearance is .04–.05 m. Keep the projected glow above the road.
    const pool=mesh(built.group,new THREE.PlaneGeometry(built.length*1.27,built.width*2.16),material,0,.09,0);
    pool.rotation.x=-Math.PI/2;
    if(neon.effect)pool.onBeforeRender=()=>{material.uniforms.elapsed.value=performance.now()*.001;};
  }
  built.pendingVinyl=setup.options.vinyl;
  built.waitingForArt=!artReady(built.pendingVinyl);
  return built;
}
// Every authored image vinyl has its own asynchronous asset readiness.
export const artReady=kind=>{
  if(kind===undefined)return Object.keys(IMAGE_VINYLS).every(artReady);
  const entry=IMAGE_VINYLS[kind];
  return !entry||(!entry.src||entry.imageReady)&&(!entry.hoodSrc||entry.hoodImageReady);
};

export class Garage {
  constructor(canvas){
    this.canvas=canvas;
    this.artListener=()=>{
      if(this.disposed)return;
      this.onArtReady?.();
      const entry=IMAGE_VINYLS[this.current?.setup.options.vinyl];
      if(entry&&(entry.imageReady||entry.hoodImageReady)&&this.pendingImageVinyl===this.current.setup.options.vinyl){
        this.pendingImageVinyl=null;this.setCar(this.current.car,this.current.setup);
      }
    };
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
    this.reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
    this.glowVisible=true;
    this.neonFrame=0;
    this.neonLastDraw=0;
    this.neonTick=now=>{
      this.neonFrame=0;
      // A frame already queued when the OS preference flips must not reschedule itself.
      if(!this.canAnimateNeon()){
        if(this.animatedNeon&&this.reducedMotion.matches)this.draw(false);
        return;
      }
      this.neonFrame=requestAnimationFrame(this.neonTick);
      if(now-this.neonLastDraw<32)return;
      this.neonLastDraw=now;
      this.draw(false);
    };
    this.events=new AbortController();
    const listener={signal:this.events.signal};
    const updateMotion=()=>{this.updateNeonMotion();if(!document.hidden)this.draw();};
    this.reducedMotion.addEventListener("change",updateMotion,listener);
    document.addEventListener("visibilitychange",updateMotion,listener);
    this.intersectionObserver=new IntersectionObserver(([entry])=>{
      this.glowVisible=entry.isIntersecting;
      this.updateNeonMotion();
    });
    this.intersectionObserver.observe(canvas);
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
    canvas.addEventListener("pointerdown",e=>{if(p||e.button!==0)return;canvas.setPointerCapture(e.pointerId);p={id:e.pointerId,x:e.clientX,y:e.clientY};},listener);
    canvas.addEventListener("pointermove",e=>{if(p?.id!==e.pointerId)return;this.az-=(e.clientX-p.x)*.009;this.el=THREE.MathUtils.clamp(this.el+(e.clientY-p.y)*.009,.05,1.25);p={id:e.pointerId,x:e.clientX,y:e.clientY};this.queueDraw();},listener);
    for(const event of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(event,e=>{if(p?.id===e.pointerId)p=null;},listener);
    canvas.addEventListener("wheel",e=>{
      e.preventDefault();
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
      const step=THREE.MathUtils.clamp(pixels*.001,-.22,.22);
      this.distance=THREE.MathUtils.clamp(this.distance*Math.exp(step),5,13);
      this.queueDraw();
    },{...listener,passive:false});
    this.resizeObserver=new ResizeObserver(()=>this.queueDraw());
    this.resizeObserver.observe(canvas);
    imageVinylWaiters.add(this.artListener);
  }
  queueDraw(){
    if(this.disposed||this.drawFrame)return;
    this.drawFrame=requestAnimationFrame(()=>{this.drawFrame=0;this.draw();});
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    for(const f of [this.drawFrame,this.neonFrame,this.frame])cancelAnimationFrame(f);
    this.events.abort();this.resizeObserver.disconnect();this.intersectionObserver.disconnect();
    imageVinylWaiters.delete(this.artListener);this.onArtReady=null;
    if(this.built){this.scene.remove(this.built.group);this.built.dispose();this.built=null;}
    // Remaining meshes are owned exclusively by this preview bay.
    const geometries=new Set(),materials=new Set(),textures=new Set([this.glow]);
    this.scene.traverse(obj=>{
      if(obj.geometry)geometries.add(obj.geometry);
      for(const mat of (Array.isArray(obj.material)?obj.material:[obj.material]))if(mat){
        materials.add(mat);
        for(const value of Object.values(mat))if(value?.isTexture)textures.add(value);
      }
    });
    for(const g of geometries)g.dispose();
    for(const m of materials)m.dispose();
    for(const tex of textures)tex.dispose();
    this.key.shadow.map?.dispose();this.roomEnv.dispose();
    this.renderer.dispose();this.renderer.forceContextLoss();
  }
  canAnimateNeon(){
    return !this.disposed&&this.animatedNeon&&this.glowVisible&&!document.hidden&&!this.reducedMotion.matches;
  }
  updateNeonMotion(){
    if(this.canAnimateNeon()){
      if(!this.neonFrame)this.neonFrame=requestAnimationFrame(this.neonTick);
    }else{
      cancelAnimationFrame(this.neonFrame);
      this.neonFrame=0;
    }
  }
  draw(refreshShadows=true){
    if(this.disposed)return;
    const width=this.captureSize?.width ?? this.canvas.clientWidth;
    const height=this.captureSize?.height ?? this.canvas.clientHeight;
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
    if(this.animatedNeon)this.pool.material.uniforms.elapsed.value=this.reducedMotion.matches?0:(performance.now()-this.neonStart)*.001;
    this.renderer.shadowMap.autoUpdate=refreshShadows;
    this.renderer.render(this.scene,this.camera);
  }
  // Reuse the preview renderer and identical lighting for both views.
  // Copy each frame immediately, before WebGL clears its drawing buffer.
  compare(car, before, after, angle, left, right){
    const {az,el,distance,current}=this;
    this.captureSize={width:left.clientWidth,height:left.clientHeight};
    const zoom=this.camera.zoom;
    this.camera.zoom=Math.min(1.35,Math.max(1,left.clientWidth/left.clientHeight*0.85));
    this.camera.updateProjectionMatrix();
    try {
      Object.assign(this,ORBIT_VIEWS[angle]);
      for(const [setup,canvas] of [[before,left],[after,right]]){
        this.setCar(car,setup);
        canvas.width=this.canvas.width;
        canvas.height=this.canvas.height;
        canvas.getContext("2d").drawImage(this.canvas,0,0);
      }
    } finally {
      this.captureSize=null;
      this.camera.zoom=zoom;
      this.camera.updateProjectionMatrix();
      Object.assign(this,{az,el,distance});
      if(current)this.setCar(current.car,current.setup);
    }
  }
  angle(name){
    Object.assign(this,ORBIT_VIEWS[name]??ORBIT_VIEWS.front);
    this.draw();
  }
  setLights(night,lit){this.night=night;this.lit=lit;this.ambient.intensity=night?.42:2;this.key.intensity=night?.64:2.4;
    this.updateLights();this.draw();}
  updateLights(){
    if(!this.parts)return;
    this.built.lights(this.lit);
    this.headGlow.visible=this.lit;
    this.neonLamp.intensity=this.hasNeon?(this.night?16:6):0;
    if(this.animatedNeon)this.pool.material.uniforms.strength.value=this.night?.91:.67;
    else this.pool.material.opacity=this.hasNeon?(this.night?.85:.64):0;
  }
  setCar(car,setup){
    if(this.disposed)return;
    this.current={car,setup};
    const _e=IMAGE_VINYLS[setup.options.vinyl];this.pendingImageVinyl=_e&&!(_e.imageReady||_e.hoodImageReady)?setup.options.vinyl:null;
    if(this.built){this.scene.remove(this.built.group);this.built.dispose();this.built=null;}
    if(this.frame){cancelAnimationFrame(this.frame);this.frame=0;}
    for(const x of [...this.fx.children]){this.fx.remove(x);x.geometry.dispose();x.material.dispose();}
    const o=setup.options;
    const {built,lens}=buildCustomModel(car,setup);
    this.wheels=built.wheels;
    this.parts={lensColor:lens,cx:0};
    const spec=built;
    const ride={stock:0,sport:-.025,track:-.044,slam:-.075,lift:.105}[o.suspension];
    this.bodyY=ride;built.bodyGroup.position.y=ride;
    this.scene.add(built.group);this.built=built;
    const neon=getOption("neon",o.neon), neonColor=neon?.color??"#ff43a5";
    this.hasNeon=o.neon!=="stock";
    this.animatedNeon=Boolean(neon?.effect);
    this.neonStart=performance.now();
    this.neonLamp.color.set(neonColor);
    const poolMaterial=this.animatedNeon?animatedNeonMaterial(neon.effect)
      :basic(neonColor,{map:this.glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    this.pool=mesh(this.fx,new THREE.PlaneGeometry(spec.length*1.27,spec.width*2.16),poolMaterial,0,.024,0);
    this.pool.rotation.x=-Math.PI/2;
    if(this.hasNeon)for(const side of [-1,1])box(built.bodyGroup,basic(neonColor),spec.length*.56,.023,.024,this.parts.cx,.145,side*(spec.width*.4));
    this.headGlow=mesh(this.fx,new THREE.PlaneGeometry(2.75,2.15),basic(this.parts.lensColor,{map:this.glow,transparent:true,opacity:.26,depthWrite:false,blending:THREE.AdditiveBlending}),spec.length*.60+.58,.026,0);
    this.headGlow.rotation.x=-Math.PI/2;
    this.updateLights();this.updateNeonMotion();this.draw();
  }
  bounce(){
    if(!this.built)return;
    cancelAnimationFrame(this.frame);const t0=performance.now();
    const tick=t=>{const a=(t-t0)/1000, body=this.built.bodyGroup;body.position.y=this.bodyY+Math.max(0,Math.sin(a*14))*.43*Math.exp(-a*1.7);body.rotation.z=Math.sin(a*17)*.19*Math.exp(-a*2.1);this.draw();
      if(a<1.8)this.frame=requestAnimationFrame(tick);else{body.position.y=this.bodyY;body.rotation.z=0;this.draw();}};
    this.frame=requestAnimationFrame(tick);
  }
}
