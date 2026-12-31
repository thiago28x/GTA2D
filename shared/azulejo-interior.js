import { spec } from "./estate-azulejo.js";
import { expandResidentialGarage,residentialInteriorBays,RESIDENTIAL_GARAGE_SPACE } from "./residential-garage-space.js";
import { homePropCollisionSpec } from "./home-prop-catalog.js";

export const AZULEJO_PRESET = "mansion_azulejo";
const [main,tower,exteriorGarage,porch]=spec.parts;
const garage=expandResidentialGarage({...exteriorGarage,interiorDoorHeight:2.38},main);
const edges=({x,z,w,d})=>({l:x-w/2,r:x+w/2,n:z-d/2,s:z+d/2});
const a=edges(main), b=edges(tower), g=edges(garage), p=edges(porch);
const {doorOffsetX,doorWidth,loggia}=spec.entry;
const entryX=main.x+doorOffsetX, q=Math.PI/2;
const H=2.68, towerHeight=2.76, garageHeight=2.63;
const wall=(x1,z1,x2,z2,options={})=>({x1,z1,x2,z2,kind:"outer",height:H,...options});
const line=(x,z,xx,zz,options)=>wall(x,z,xx,zz,options);
const partition={kind:"partition",height:2.48};
const clay="#b16b50", ivory="#ebdfc3", cobalt="#346394", oldBlue="#263f69";
const clayTiles={ceramic:true};
const floor=(l,r,n,s,role,finish,room,color)=>({
  x:(l+r)/2,z:(n+s)/2,w:r-l,d:s-n,polygon:[[l,n],[r,n],[r,s],[l,s]],
  role,finish,room,space:(role==="main"&&room!=="bathroom")||role==="porch" ? "living" : room,...(color?{color}:{}),
});

// Nonoverlapping ground-floor zones: tower, loggia and garage own their
// overlaps with the main footprint. Nothing is built on the forecourt or roof.
const bathX=-4.95,bathZ=-3.76, livingX=-1.65, livingZ=-3.48;
const floors=[
  floor(b.l,b.r,b.n,b.s,"wing","wood","towerBedroom","#936650"),
  floor(a.l,bathX,a.n,bathZ,"main","tile","bathroom","#d7c5a9"),
  floor(a.l,bathX,bathZ,b.n,"main","terracotta","gallery",clay),
  floor(b.r,bathX,b.n,a.s,"main","terracotta","gallery",clay),
  floor(bathX,livingX,a.n,-4.24,"main","tile","kitchen","#d6c5ac"),
  floor(bathX,livingX,-4.24,-3.02,"main","terracotta","gallery","#b47b5d"),
  floor(bathX,livingX,-3.02,a.s,"main","azulejo","entry",ivory),
  floor(livingX,g.l,a.n,livingZ,"main","terracotta","dining","#b88762"),
  floor(livingX,g.l,livingZ,a.s,"main","wood","salon","#a67856"),
  floor(p.l,p.r,a.s,p.s,"porch","azulejo","loggia",ivory),
  floor(g.l,g.r,g.n,g.s,"garage","concrete","carriage"),
];

const walls=[],arches=[];
function openingX(z,l,r,center,width,options,archProperties){
  walls.push(line(l,z,center-width/2,z,options),line(center+width/2,z,r,z,options));
  if(archProperties) arches.push({x:center,z,heading:0,width,...archProperties});
}
function openingZ(x,n,s,center,width,options,archProperties){
  walls.push(line(x,n,x,center-width/2,options),line(x,center+width/2,x,s,options));
  if(archProperties) arches.push({x,z:center,heading:-q,width,...archProperties});
}

// Rear bench-height windows and the continuous tower/house silhouette.
walls.push(
  line(a.l,a.n,bathX,a.n,{window:true,privacyWindow:true}),
  line(bathX,a.n,livingX,a.n,{window:true,...clayTiles}),
  line(livingX,a.n,g.l,a.n,{window:true}),
  line(g.l,a.n,g.l,g.n),
  line(a.l,a.n,a.l,b.n,{window:true}),
  line(a.l,b.n,b.r,b.n,{...partition,color:"#d5c3a6"}),
  line(b.l,b.n,a.l,b.n,{height:towerHeight}),
  // The common portion of the tower's north edge is already partitioned above.
  line(b.l,b.n,b.l,b.s,{height:towerHeight,window:true}),
  line(b.l,b.s,b.r,b.s,{height:towerHeight,window:true}),
  line(b.r,a.s,b.r,b.s,{height:towerHeight}),
);
const towerDoorZ=(b.n+a.s)/2;
openingZ(b.r,b.n,a.s,towerDoorZ,1.36,partition,
  {spring:1.50,rise:.64,color:ivory,accent:cobalt});

// The real recessed cedar front doorway, flanked by the original French
// doors. In the cutaway its double doors read open onto the covered loggia.
const frontOffsets=[-3.57,.99,3.27].map(u=>main.x+u);
let front=b.r;
for (const {x,width,entry} of [
  ...frontOffsets.map(x=>({x,width:1.25,entry:false})),
  {x:entryX,width:doorWidth,entry:true},
].sort((u,v)=>u.x-v.x)){
  const l=Math.max(front,x-width/2),r=x+width/2;
  if(l-front>.01)walls.push(line(front,a.s,l,a.s,clayTiles));
  if(entry) arches.push({x,z:a.s,heading:0,width,spring:1.76,rise:.56,color:ivory,accent:cobalt,door:true,front:true});
  else walls.push(line(l,a.s,r,a.s,{slider:true,door:true}));
  front=r;
}
walls.push(line(front,a.s,g.l,a.s,{...clayTiles}));

// The arcade is an open-air walk. Its low floor edge is the cutaway
// boundary; front arches are hidden on front-facing cameras (same as walls).
walls.push(
  line(p.l,a.s,p.l,p.s,{kind:"sill"}),
  line(p.l,p.s,p.r,p.s,{kind:"sill"}),
  line(p.r,p.s,p.r,a.s,{kind:"sill"}),
);
for(let i=0;i<loggia.count;i++) arches.push({
  x:porch.x+(i-(loggia.count-1)/2)*loggia.pitch,z:p.s-.06,heading:0,
  width:loggia.opening,spring:1.70,rise:.75,color:ivory,accent:cobalt,front:true,
});

// A modest enclosed bath. Leave the large gallery, dining and lounge open.
walls.push(line(a.l,bathZ,bathX,bathZ,{...partition,...clayTiles}));
openingZ(bathX,a.n,bathZ,-4.57,1.42,{...partition,...clayTiles},
  {spring:1.53,rise:.60,color:ivory,accent:cobalt});

const carriageZ=-3.08;
openingZ(g.l,g.n,a.s,carriageZ,1.52,{...partition,role:"garage"},
  {spring:1.56,rise:.58,color:"#ddcaac",accent:"#9e763f"});
walls.push(
  line(g.l,a.s,g.l,g.s,{role:"garage",height:garageHeight}),
  line(g.l,g.n,g.r,g.n,{role:"garage",height:garageHeight,window:true}),
  line(g.r,g.n,g.r,g.s,{role:"garage",height:garageHeight,window:true}),
);
const garageBays=residentialInteriorBays(garage);
let start=g.l;
for(const bay of garageBays){
  const x=garage.x+bay.x,l=x-bay.w/2,r=x+bay.w/2;
  walls.push(line(start,g.s,l,g.s,{role:"garage",height:garageHeight}));
  walls.push(line(l,g.s,r,g.s,{role:"garage",height:garageHeight,garageDoor:true,doorHeight:bay.h}));
  start=r;
}
walls.push(line(start,g.s,g.r,g.s,{role:"garage",height:garageHeight}));

// Existing prop types preserve wardrobe interaction and let later home-life
// affordances discover the same seats, kitchen, plants, TV and refrigerator.
const prop=(type,x,z,options={})=>({type,x,z,...options});
const props=[
  prop("entryBench",-4.91,-1.07,{heading:q,w:.84,d:.34,color:"#a35644"}),
  prop("wallSconce",-4.14,-.58,{heading:Math.PI,color:"#ffe3b4"}),
  prop("wallSconce",-2.06,-.58,{heading:Math.PI,color:"#ffe3b4"}),
  prop("snakePlant",-5.39,.66,{w:.34,d:.34,color:"#a45e44"}),
  prop("parlorPalm",2.26,.68,{w:.55,d:.55,color:"#a86148"}),
  prop("kitchenRun",-3.07,-6.04,{w:2.82,d:.67}),
  prop("fridge",-1.09,-5.98,{w:.74,d:.70,color:"#e8dcc3"}),
  prop("wallSconce",-3.05,-6.34,{color:"#ffe1a2"}),
  prop("diningSet",1.26,-4.91,{heading:q,w:1.90,d:1.55,color:"#a76b46"}),
  prop("rug",1.26,-4.91,{heading:q,w:2.44,d:1.88,color:"#a25341",variant:1}),
  prop("bookshelf",2.88,-5.94,{w:.98,d:.34}),
  prop("parlorPalm",3.09,-4.03,{w:.48,d:.48,color:"#ab6349"}),
  prop("sofa",.25,-1.70,{heading:q,w:2.27,d:.86,color:"#3e6493"}),
  prop("rug",1.72,-1.69,{heading:q,w:2.25,d:1.95,color:"#b9654f",variant:2}),
  prop("coffeeTable",1.62,-1.69,{heading:q,w:1.05,d:.48}),
  prop("mediaConsole",3.20,-1.37,{heading:-q,w:1.25,d:.40}),
  prop("floorLamp",.46,-.70,{w:.26,d:.26,color:"#ffcf98"}),
  prop("bed",-8.23,-1.56,{w:1.65,d:1.95,color:"#325b86"}),
  prop("rug",-7.73,-.74,{w:2.58,d:1.78,color:"#b97150",variant:0}),
  prop("nightstand",-7.20,-2.36,{w:.43,d:.38}),
  prop("tableLamp",-7.20,-2.36,{y:.49,color:"#ffcb88"}),
  prop("wardrobe",-8.96,.28,{heading:q,w:1.14,d:.60}),
  prop("dresser",-6.69,.64,{heading:Math.PI,w:.99,d:.45}),
  prop("artwork",-8.24,-2.74,{w:1.12}),
  prop("shower",-6.71,-5.89,{w:.91,d:.88}),
  prop("toilet",-6.79,-4.70,{heading:q}),
  prop("vanity",-5.54,-6.06,{w:.91,d:.56}),
  prop("wallSconce",-5.65,-6.35,{color:"#ffdda8"}),
  ...garageBays.map(({x})=>prop("garageMat",garage.x+x,garage.z+RESIDENTIAL_GARAGE_SPACE.matZ,{w:RESIDENTIAL_GARAGE_SPACE.matWidth,d:RESIDENTIAL_GARAGE_SPACE.matDepth})),
  prop("workbench",6.39,g.n+.37,{w:1.55,d:.58}),
  prop("garageRack",8.58,-5.84,{w:1.18,d:.44}),
  prop("washerDryer",g.r-1.0,g.n+.44,{w:1.24,d:.62}),
  prop("utilityLamp",6.42,-6.10),
  prop("utilityLamp",8.80,-6.10),
  prop("wallSconce",g.r-.18,g.n+1.45,{heading:-q,color:"#ffe0a5"}),
];

// Expand the salon/dining wing only; leave the tower bedroom, bath,
// kitchen and the already roomy garage at their original sizes.
const salonScale=1.40;
const interiorX=x=>x>=g.l?x:x>=livingX?g.l+(x-g.l)*salonScale:x-(g.l-livingX)*(salonScale-1);
for(const f of floors){
  const l=interiorX(f.x-f.w/2),r=interiorX(f.x+f.w/2);
  f.x=(l+r)/2;f.w=r-l;f.polygon=f.polygon.map(([x,z])=>[interiorX(x),z]);
}
for(const w of walls){w.x1=interiorX(w.x1);w.x2=interiorX(w.x2);}
for(const arch of arches){
  if(!arch.heading){const l=interiorX(arch.x-arch.width/2),r=interiorX(arch.x+arch.width/2);arch.width=r-l;arch.x=(l+r)/2;}
  else arch.x=interiorX(arch.x);
}
for(const p of props){
  p.x=interiorX(p.x);
  // Reorient the dining table so the path from the kitchen to the garage
  // goes past its long edge rather than squeezing around the chair ends.
  if(p.type==="diningSet"){p.heading=0;p.d=1.44;p.x-=.72;p.z+=.48;}
  if(p.type==="coffeeTable")p.z-=.60;
  if(p.type==="rug"&&p.heading===q&&p.z===-4.91){p.heading=0;p.x-=.72;p.z+=.48;}
  if(p.type==="rug"&&p.heading===q&&p.z===-1.69)p.z-=.25;
}

function collider(x,z,halfW,halfD,rotY=0){
  return {x,z,halfW,halfD,rotY,body:{halfW,halfD,offsetZ:0}};
}
const colliders=[
  ...walls.filter(w=>Math.hypot(w.x2-w.x1,w.z2-w.z1)>1e-5).map(w=>collider(
    (w.x1+w.x2)/2,(w.z1+w.z2)/2,Math.hypot(w.x2-w.x1,w.z2-w.z1)/2,.079,
    Math.atan2(w.z1-w.z2,w.x2-w.x1))),
  ...props.flatMap(p=>{
    const {w,d,solid}=homePropCollisionSpec(p);
    return solid?[collider(p.x,p.z,w/2,d/2,p.heading??0)]:[];
  }),
];

export const AZULEJO_INTERIOR = Object.freeze({
  label:"Casa del Azulejo",style:"azulejo",localCutaway:true,
  width:g.r-interiorX(b.l), depth:Math.max(p.s,g.s)-a.n, centerX:(interiorX(b.l)+g.r)/2, centerZ:(a.n+Math.max(p.s,g.s))/2,
  wallHeight:H, previewAzimuth:.16, previewElevation:1.02,
  palette:{wall:"#ecdec2",trim:"#f3e4c6",wood:"#815139",accent:cobalt,textile:"#bb805c",
    floorWood:"#ab7754",floorTile:"#dcc8a9",floorCeramic:ivory,ceramicBlue:cobalt,ceramicInk:oldBlue,terracotta:clay},
  floors,walls,arches,props,colliders,rooms:[...new Set(floors.map(f=>f.room))].map(role=>({role})),
  exteriorEntry:{x:entryX,z:a.s},
  spawn:{x:interiorX(entryX),z:a.s-1.00,heading:Math.PI},
  exit:{x:interiorX(entryX),z:a.s+.18,radius:.91},
  garageBays:garageBays.length,
  garageMats:props.filter(p=>p.type==="garageMat").map(({x,z,w,d})=>({x,z,w,d,heading:0})),
  garageSpawn:{x:g.l+.55,z:carriageZ,heading:q},
});
