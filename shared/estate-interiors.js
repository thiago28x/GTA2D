// Individual ground floors in expanded interior coordinates. Only the exterior
// door and the carriage-house dimensions use the outdoor coordinate system.
import { spec as maravilla } from "./estate-maravilla.js";
import { spec as tidelens } from "./estate-tidelens.js";
import { spec as aurelia } from "./estate-aurelia.js";
import { homePlanColliders } from "./home-interior-plans.js";
import { expandResidentialGarage, residentialInteriorBays, RESIDENTIAL_GARAGE_SPACE as space } from "./residential-garage-space.js";

const pi=Math.PI, q=pi/2;
const sash={window:true}, divider={kind:"partition"}, sill={kind:"sill"};
const privacy={...divider,inside:1};

function estate(spec,style,label,palette,side,front,doorX,passage,wing) {
  const main=spec.parts[0], shell=spec.parts.find(p=>p.role==="garage");
  const garage=expandResidentialGarage({...shell,interiorDoorHeight:2.38},main);
  const rear=-front+(shell.z-shell.d/2)-(main.z-main.d/2);
  const right=side+garage.w, apron=rear+garage.d;
  const floors=[], walls=[], props=[], arches=[];
  function floor(room,l,r,n,s,finish="wood",role="main",color) {
    const space=role==="main"&&!["suite","bedroom","bath","wetRoom"].includes(room)?"living":room;
    floors.push({room,space,role,finish,color,x:(l+r)/2,z:(n+s)/2,w:r-l,d:s-n,
      polygon:[[l,n],[r,n],[r,s],[l,s]]});
  }
  function wall(x1,z1,x2,z2,options) {
    if(Math.hypot(x1-x2,z1-z2)>.001)walls.push({x1,z1,x2,z2,kind:"outer",height:2.88,...options});
  }
  function put(type,x,z,options) { props.push({type,x,z,...options}); }
  function arch(x,z,width,heading=0,front=false) {
    arches.push({x,z,width,heading,front,spring:1.73,rise:.72,color:palette.trim,accent:palette.wood});
  }
  if(wing) {
    const {left,n,s,from,to}=wing;
    wall(-side,-front,-side,n,sash);
    wall(left,n,-side,n,sash);
    wall(left,n,left,s,sash);
    wall(left,s,-side,s,sash);
    wall(-side,n,-side,from,divider);
    wall(-side,to,-side,Math.min(s,front),divider);
    wall(-side,Math.min(s,front),-side,Math.max(s,front),sash);
  } else wall(-side,-front,-side,front,sash);

  // Keep the aisle to the service door outside both full-size parking mats.
  const utility={role:"garage"};
  floor("garage",side,right,rear,apron,"concrete","garage");
  wall(side,-front,side,rear);
  wall(side,rear,side,passage-.9,{...divider,...utility});
  wall(side,passage+.9,side,Math.min(apron,front),{...divider,...utility});
  wall(side,Math.min(apron,front),side,Math.max(apron,front),utility);
  wall(side,rear,right,rear,{...utility,window:true});
  wall(right,rear,right,apron,{...utility,window:true});
  let edge=side;
  const garageMats=residentialInteriorBays(garage).map(bay=>{
    const x=side+garage.w/2+bay.x;
    wall(edge,apron,x-bay.w/2,apron,utility);
    wall(x-bay.w/2,apron,x+bay.w/2,apron,{...utility,garageDoor:true,doorHeight:bay.h});
    edge=x+bay.w/2;
    const mat={x,z:rear+garage.d/2+space.matZ,w:space.matWidth,d:space.matDepth,heading:0};
    props.push({type:"garageMat",...mat});
    return mat;
  });
  wall(edge,apron,right,apron,utility);
  put("workbench",side+1.5,rear+.43,{w:2.24});
  put("toolChest",side+3.14,rear+.36,{color:palette.textile});
  put("garageRack",side+4.84,rear+.36,{w:1.71});
  put("washerDryer",right-3.28,rear+.48);
  put("storageShelf",right-1.28,rear+.4,{w:1.62});
  for(const x of [side+1.6,side+4.84,right-2.01])put("utilityLamp",x,rear+.16);

  function finish(entryX,entryZ=front) {
    const points=floors.flatMap(f=>f.polygon);
    const left=Math.min(...points.map(([x])=>x)), south=Math.max(...points.map(([,z])=>z));
    return Object.freeze({style,label,palette,localCutaway:true,wallHeight:2.88,previewAzimuth:.15,previewElevation:1.05,
      floors,walls,arches,props,rooms:floors.map(f=>({role:f.room})),colliders:homePlanColliders(walls,props),
      width:right-left,depth:south+front,centerX:(right+left)/2,centerZ:(south-front)/2,
      exteriorEntry:{x:doorX,z:main.z+main.d/2},
      spawn:{x:entryX,z:entryZ-1.36,heading:pi},exit:{x:entryX,z:entryZ-.24,radius:.89},
      garageMats,garageBays:garageMats.length,garageSpawn:{x:side+.58,z:passage,heading:q}});
  }
  return {floor,wall,arch,put,finish};
}

function doubleBed(put,x,z,color,rug) {
  put("rug",x,z+.61,{w:3.42,d:2.83,color:rug,variant:3});
  put("bed",x,z,{w:1.94,d:2.13,color});
  for(const sign of [-1,1]){
    put("nightstand",x+sign*1.34,z-.79);
    put("tableLamp",x+sign*1.34-.09,z-.79,{y:.49,color:"#ffdeae"});
  }
  put("artwork",x,z-1.12,{w:1.31});
}

function orchardVilla(label) {
  const jade="#397569", clay="#b75034", wheat="#e7af60";
  const palette={wall:"#f5ce9c",wood:"#874833",trim:"#ffe6bc",accent:jade,textile:clay,
    terracotta:"#cf7852",floorTile:"#efcba6",floorWood:"#c18459"};
  const door=maravilla.parts.find(p=>p.role==="porch").x;
  const {floor,wall,arch,put,finish}=estate(maravilla,"maravilla",label,palette,8,6,door,.28,
    {left:-13.2,n:-3,s:6.65,from:.16,to:3.2});
  floor("orchardDining",-13.2,-8,-3,6.65,"terracotta","wing");
  floor("bedroom",-8,-3.3,-6,-1.5);
  floor("bath",-3.3,-.7,-6,-1.5,"tile");
  floor("salon",-8,-.7,-1.5,6,"terracotta");
  floor("fountainHall",-.7,2.72,-6,6,"cottoStar","main","#ffc982");
  floor("kitchen",2.72,8,-6,-.6,"tile");
  floor("breakfastRoom",2.72,8,-.6,6,"terracotta");
  floor("loggia",-4.69,3.41,6,8.64,"cottoStar","porch","#ffc982");
  wall(-8,-6,-3.3,-6,sash);
  wall(-3.3,-6,2.72,-6);
  wall(2.72,-6,8,-6);
  wall(-8,-1.5,-7.46,-1.5,divider);
  wall(-5.9,-1.5,-3.3,-1.5,divider);
  wall(-3.3,-1.5,-.7,-1.5,privacy);
  wall(-3.3,-6,-3.3,-3.94,divider);
  wall(-3.3,-2.46,-3.3,-1.5,divider);
  wall(-.7,-6,-.7,-1.5,{...privacy,inside:-1});
  wall(2.72,-6,2.72,-3.12,divider);
  wall(-8,6,-1.72,6,sash);
  wall(.44,6,8,6,sash);
  wall(-4.69,6,-4.69,8.64,sill);
  wall(-4.69,8.64,3.41,8.64,sill);
  wall(3.41,8.64,3.41,6,sill);
  for(const x of [-3.34,-.64,2.06])arch(x,8.55,2.4,0,true);
  arch(-.64,6,2.16,0,true);
  arch(-8,1.68,3.04,q);
  arch(-6.68,-1.5,1.56);
  put("orchardFountain",1,-5.44);
  for(const x of [-.34,2.32])put("wallSconce",x,-5.84);
  put("rug",1,-2.5,{w:2.34,d:2.61,color:jade,variant:0});
  put("entryBench",.98,5.63,{heading:pi,color:wheat});
  put("parlorPalm",-4.11,7.87);
  put("parlorPalm",2.81,7.87);
  put("patioSet",-2.86,7.22);
  put("snakePlant",1.54,6.5);
  doubleBed(put,-5.6,-4.62,jade,clay);
  put("wardrobe",-7.58,-3.34,{heading:q,w:1.56});
  put("dresser",-4.66,-1.88,{heading:pi,w:1.38});
  put("shower",-2.6,-5.26,{w:1.06,d:1.11});
  put("toilet",-1.37,-5.43);
  put("vanity",-1.1,-3.25,{heading:-q,w:1.29});
  put("plant",-1.23,-2.04);
  put("mediaConsole",-4.39,-1.16,{w:1.89});
  put("bookshelf",-2.19,-1.22,{w:1.42});
  put("rug",-4.34,1.99,{w:4.16,d:3.4,color:"#486e72",variant:2});
  put("sofa",-4.34,3.41,{heading:pi,w:2.55,color:wheat});
  put("coffeeTable",-4.34,1.84,{w:1.38});
  put("loungeChair",-2.55,1.52,{heading:-1.99,color:clay});
  put("floorLamp",-5.97,3.58);
  put("parlorPalm",-7.34,5.45);
  put("diningSet",-10.84,1.69,{heading:q,w:2.74,d:1.96,color:jade});
  put("rug",-10.84,1.69,{w:3.4,d:4.59,color:"#ab463b",variant:0});
  put("dresser",-10.63,-2.59,{w:2.23});
  put("tableLamp",-10.63,-2.59,{y:.86});
  for(const z of [-1.69,5.63])put("citrusTree",-12.24,z);
  put("entryBench",-10.14,6.22,{heading:pi,w:1.97,color:jade});
  put("wallSconce",-12.85,2.18,{heading:q});
  put("kitchenRun",4.82,-5.5,{w:3.45,d:.71});
  put("fridge",7.14,-5.49,{color:"#e0bd88"});
  put("storageShelf",7.67,-3.88,{heading:-q});
  put("nightCafeTable",5.17,2.97,{color:"#a85637"});
  for(const s of [-1,1])put("nightCafeChair",5.17+s*.83,2.97,{heading:-s*q,color:jade});
  put("rug",5.17,2.97,{w:3.19,d:2.32,color:wheat,variant:3});
  put("citrusTree",7,5.08);
  put("floorLamp",3.45,4.8);
  return finish(-.64,8.64);
}

function glassPavilion(label) {
  const sea="#378b95",sand="#ebd9b9",ink="#304454";
  const palette={wall:"#d8e1dc",wood:"#946348",trim:"#f8eee0",accent:ink,textile:sea,
    floorWood:"#b88b6a",floorTile:"#d5d8cd"};
  const {floor,wall,put,finish}=estate(tidelens,"tidelens",label,palette,8,5.5,.14,.52);
  floor("suite",-8,-2.8,-5.5,-.9);
  floor("wetRoom",-2.8,.1,-5.5,-.9,"tile","main","#8bafb7");
  floor("kitchen",.1,8,-5.5,-.9,"tile");
  floor("reefLounge",-8,.1,-.9,5.5);
  floor("diningGallery",.1,4,-.9,5.5,"tile");
  floor("foyer",4,8,-.9,5.5,"lensStone","main","#dddcd3");
  wall(-8,-5.5,-2.8,-5.5,sash);
  wall(-2.8,-5.5,.1,-5.5,{window:true,privacyWindow:true});
  wall(.1,-5.5,3.38,-5.5,sash);
  wall(3.38,-5.5,8,-5.5);
  wall(-8,5.5,4.02,5.5,sash);
  wall(4.02,5.5,5.92,5.5,{entryDoor:true});
  wall(5.92,5.5,8,5.5);
  wall(-8,-.9,-7.48,-.9,divider);
  wall(-5.88,-.9,-2.8,-.9,divider);
  wall(-2.8,-.9,.1,-.9,privacy);
  wall(-2.8,-5.5,-2.8,-3.51,divider);
  wall(-2.8,-2.03,-2.8,-.9,divider);
  wall(.1,-5.5,.1,-.9,{...privacy,inside:-1});
  doubleBed(put,-5.39,-4.1,"#397284","#b8ab88");
  put("wardrobe",-7.55,-3.62,{heading:q,w:1.9});
  put("dresser",-4.23,-1.28,{heading:pi,w:1.97});
  put("shower",-2.02,-4.72,{w:1.19,d:1.21});
  put("toilet",-.57,-4.93);
  put("vanity",-.29,-2.78,{heading:-q,w:1.53});
  put("snakePlant",-2.28,-1.42);
  put("reefCabinet",-3.39,-.38);
  put("mediaConsole",-7.59,2.61,{heading:q,w:2.17,h:1.34});
  put("rug",-4.66,2.86,{w:4.84,d:3.77,color:"#417989",variant:1});
  put("sofa",-2.43,2.64,{heading:-q,w:2.67,color:sand});
  put("coffeeTable",-4.11,2.65,{heading:q,w:1.59,d:.7});
  put("loungeChair",-5.61,4.7,{heading:-2.81,color:"#c27b52"});
  put("floorLamp",-2.54,4.35,{color:"#a6e2e3"});
  put("parlorPalm",-7.37,4.82);
  put("bookshelf",-.69,-.61,{w:1.32});
  put("diningSet",1.83,2.34,{heading:q,w:2.39,d:1.79,color:ink});
  put("rug",1.83,2.34,{w:2.94,d:3.4,color:"#b99471",variant:3});
  put("plant",.66,4.97);
  put("kitchenRun",5.27,-5,{w:3.29,d:.7});
  put("fridge",7.44,-4.98,{color:"#617c84",w:.78});
  put("dresser",1.87,-5.08,{w:2.39});
  put("tableLamp",1.87,-5.1,{y:.86,color:sand});
  put("teakIsland",4.08,-2.24);
  for(const x of [3.27,4.89])put("nightCafeChair",x,-1.48,{heading:pi,color:ink});
  put("entryBench",7.62,3.37,{heading:-q,w:1.72,color:sea});
  put("parlorPalm",7.19,4.81);
  put("wallSconce",6.29,5.34,{heading:pi,color:"#b4f4ed"});
  return finish(4.97);
}

function lanternHouse(label) {
  const wine="#91364a",jade="#256259",gold="#ce9458";
  const palette={wall:"#e5c79e",wood:"#643b38",trim:"#f8db9d",accent:jade,textile:wine,
    floorWood:"#9d6246",floorTile:"#e6cba3"};
  const {floor,wall,put,finish}=estate(aurelia,"aurelia",label,palette,8.8,6.5,0,1.7,
    {left:-16.8,n:-5.85,s:5.85,from:.26,to:4.6});
  floor("ballroom",-16.8,-8.8,-5.85,5.85,"parquet","wing","#cc8859");
  floor("dining",-8.8,-2.1,-6.5,-.75);
  floor("cocktailSalon",-8.8,-2.1,-.75,6.5);
  floor("lanternHall",-2.1,2.1,-6.5,6.5,"deco","main","#f4d5a2");
  floor("bath",2.1,4.91,-6.5,-1.7,"tile");
  floor("suite",4.91,8.8,-6.5,-1.7);
  floor("cinema",2.1,8.8,-1.7,6.5);
  wall(-8.8,-6.5,-2.1,-6.5);
  wall(-2.1,-6.5,2.1,-6.5);
  wall(2.1,-6.5,4.91,-6.5);
  wall(4.91,-6.5,8.8,-6.5,sash);
  wall(-8.8,6.5,-1.2,6.5,sash);
  wall(-1.2,6.5,1.2,6.5,{entryDoor:true});
  wall(1.2,6.5,8.8,6.5,sash);
  wall(2.1,-6.5,2.1,-1.7,privacy);
  wall(2.1,-1.7,4.91,-1.7,privacy);
  wall(4.91,-1.7,5.19,-1.7,divider);
  wall(6.72,-1.7,8.8,-1.7,divider);
  wall(4.91,-6.5,4.91,-4.2,divider);
  wall(4.91,-2.68,4.91,-1.7,divider);
  wall(-2.1,-6.5,-2.1,-4.42,divider);
  wall(-2.1,-1.51,-2.1,.52,divider);
  for(const s of [-1,1])wall(s*2.1,4.89,s*2.1,6.5,divider);

  put("nightGrandPiano",-14.33,-4.19,{heading:.48,color:"#201d2c",openKeyboard:true});
  put("entryBench",-13.74,-3.03,{heading:pi+.48,color:wine,h:.51,variant:"piano"});
  put("nightStandingBass",-11.84,-4.49,{heading:-.34,color:"#b76139"});
  put("nightMicStand",-12.26,-3.28);
  put("nightVelvetBanquette",-15.82,1.67,{heading:q,color:jade});
  put("nightLowTable",-14.42,1.67,{heading:q,color:"#552e38"});
  put("nightVelvetBanquette",-12.51,4.87,{heading:pi,color:wine});
  put("nightLowTable",-12.51,3.44,{color:"#432731"});
  for(const z of [-1,4.41])put("nightDecoFan",-16.36,z,{heading:q,color:"#ffcb79"});
  put("parlorPalm",-15.99,-5.1);
  put("parlorPalm",-9.54,5.07);
  put("nightBottleWall",-9.17,-2.57,{heading:-q,w:4.02,color:"#5a3441",variant:"gold",openShelves:true});

  put("kitchenRun",-5.22,-5.98,{w:3.52,d:.72});
  put("fridge",-7.63,-5.99,{color:"#43695e",w:.84});
  put("storageShelf",-2.48,-5.41,{heading:-q,w:1.46});
  put("diningSet",-5.5,-3.06,{w:2.82,d:2.05,color:wine});
  put("rug",-5.5,-3.06,{w:4.29,d:3.33,color:"#b17d49",variant:0});
  put("bookshelf",-8.47,-2.66,{heading:q,w:2.13});
  put("sofa",-5.31,4.95,{heading:pi,w:2.91,color:wine});
  put("rug",-5.27,3.63,{w:4.28,d:3.96,color:jade,variant:2});
  put("nightLowTable",-5.29,3.53,{w:1.61,color:"#724238"});
  for(const s of [-1,1])put("loungeChair",-5.29+s*1.43,2.09,{heading:-s*.58,color:gold});
  put("floorLamp",-7.26,4.98);
  put("parlorPalm",-2.84,5.82);

  put("decoConsole",0,-6.02);
  for(const s of [-1,1]){
    put("nightDecoFan",s*1.6,-6.04,{color:"#ffc97b"});
    put("parlorPalm",s*1.53,5.61);
    put("wallSconce",s*1.62,6.35,{heading:pi});
    put("nightDecoColumn",-8.8,2.43+s*2.42,{h:2.86,color:jade});
  }
  put("rug",0,-3.83,{w:2.86,d:2.21,color:wine,variant:3});
  doubleBed(put,6.87,-5.03,wine,jade);
  put("wardrobe",8.39,-2.93,{heading:-q,w:1.59});
  put("shower",2.92,-5.69,{w:1.22,d:1.23});
  put("toilet",4.26,-5.94);
  put("vanity",2.51,-3.62,{heading:q,w:1.62});
  put("snakePlant",4.4,-2.26);
  put("mediaConsole",3.65,-1.33,{w:2.19,h:1.33});
  put("sofa",4.16,3.14,{heading:pi,w:2.79,color:jade});
  put("rug",4.28,1.94,{w:3.93,d:3.73,color:"#b16a4a",variant:1});
  put("coffeeTable",4.11,1.56,{w:1.35});
  put("loungeChair",6.59,3.38,{heading:-2.49,color:wine});
  put("floorLamp",2.46,3.37);
  put("dresser",5.57,6.07,{w:2.32,heading:pi});
  put("tableLamp",5.57,6.07,{y:.86});
  put("bookshelf",8.51,5.04,{heading:-q,w:1.92});
  put("plant",8.13,-1.01);
  return finish(0);
}

// Unplaced estates only build a shared plan when queried.
function plan(label,build) {
  let cached;
  return {label, get room(){ return cached ??= build(label); }};
}

export const estatePlans = Object.freeze({
  mansion_maravilla:plan("Maravilla Terrace",orchardVilla),
  mansion_tidelens:plan("Tidelens House",glassPavilion),
  mansion_aurelia:plan("Aurelia Estate",lanternHouse),
});
