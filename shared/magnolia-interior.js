import { spec } from "./estate-magnolia.js";
import { homePlanColliders } from "./home-interior-plans.js";
import { expandResidentialGarage, residentialInteriorBays, RESIDENTIAL_GARAGE_SPACE } from "./residential-garage-space.js";

export const MAGNOLIA_PRESET = "mansion_magnolia";
const [main,,carriage] = spec.parts;
const q = Math.PI / 2, back = -5.8, front = 5.8, side = 9.5;
const green = "#37665c", rose = "#b65f51", linen = "#f9eacf", honey = "#d69b59";

// The pocket is centered on the entrance axis. Keep the real door on the
// center of the main block, under the portico, even on rotated placements.
const garage = expandResidentialGarage({...carriage, interiorDoorHeight:2.38},main);
const bays = residentialInteriorBays(garage);
const rear = back + (carriage.z-carriage.d/2) - (main.z-main.d/2);
const right = side+garage.w, apron = rear+garage.d, passage = -1.12;
const mats = bays.map(bay => ({
  x:side+garage.w/2+bay.x, z:rear+garage.d/2+RESIDENTIAL_GARAGE_SPACE.matZ,
  w:RESIDENTIAL_GARAGE_SPACE.matWidth, d:RESIDENTIAL_GARAGE_SPACE.matDepth, heading:0,
}));

function floor(room,l,r,n,s,finish="wood",role="main",color) {
  const space=role==="main"&&!["bedroom","bathroom"].includes(room)?"living":room;
  return {room,space,role,finish,color,x:(l+r)/2,z:(n+s)/2,w:r-l,d:s-n,
    polygon:[[l,n],[r,n],[r,s],[l,s]]};
}
const floors = [
  floor("gardenRoom",-13,-side,-4,2,"tile","wing","#bdcec1"),
  floor("bedroom",-side,-4.4,back,-1.5),
  floor("bathroom",-4.4,-1.8,back,-1.5,"tile","main","#b4d1cb"),
  floor("drawingRoom",-side,-1.8,-1.5,front),
  floor("musicHall",-1.8,1.8,back,front,"magnoliaMarble","main",linen),
  floor("diningRoom",1.8,5.9,back,-.65),
  floor("kitchen",5.9,side,back,-.65,"tile","main","#e7d4b4"),
  floor("library",1.8,side,-.65,front),
  floor("carriageHouse",side,right,rear,apron,"concrete","garage"),
];

const walls = [];
function wall(x1,z1,x2,z2,options) {
  walls.push({x1,z1,x2,z2,kind:"outer",height:2.86,...options});
}
const sash = {window:true}, partition = {kind:"partition"}, utility = {role:"garage"};
for (const sign of [-1,1]) {
  wall(sign*1.22,front,sign*side,front,sash);
  wall(sign*.92,back,sign*side,back,sash);
}
wall(-1.22,front,1.22,front,{entryDoor:true});
wall(-.92,back,.92,back,{window:true,fanlight:true});

// A projecting glazed reading room opens directly off the drawing room.
wall(-side,back,-side,-4);
wall(-13,-4,-side,-4,sash);
wall(-13,-4,-13,2,sash);
wall(-13,2,-side,2,sash);
wall(-side,-4,-side,-1.5);
wall(-side,-1.5,-side,-.74,partition);
wall(-side,1.48,-side,2,partition);
wall(-side,2,-side,front);
// Enter the suite on the bedroom side, with a private opening to the bath.
wall(-side,-1.5,-5.78,-1.5,partition);
wall(-4.4,-1.5,-1.8,-1.5,{...partition,inside:1});
wall(-4.4,back,-4.4,-3.66,partition);
wall(-4.4,-2.32,-4.4,-1.5,partition);
wall(-1.8,back,-1.8,-1.5,{...partition,inside:-1});
// Short returns frame the two wide openings on either side of the hall.
for (const x of [-1.8,1.8]) {
  wall(x,front,x,3.65,partition);
  wall(x,-1.5,x,.18,partition);
}
wall(1.8,back,1.8,-4.12,partition);
wall(1.8,-.65,3.28,-.65,partition);
wall(5.8,-.65,7.38,-.65,partition);
wall(side,back,side,rear);
wall(side,rear,side,passage-.91,{...partition,role:"garage"});
wall(side,passage+.91,side,apron,{...partition,role:"garage"});
wall(side,apron,side,front);
wall(side,rear,right,rear,{...utility,window:true});
wall(right,rear,right,apron,{...utility,window:true});
let edge = side;
for (const bay of bays) {
  const x = side+garage.w/2+bay.x;
  wall(edge,apron,x-bay.w/2,apron,utility);
  wall(x-bay.w/2,apron,x+bay.w/2,apron,{...utility,garageDoor:true,doorHeight:bay.h});
  edge=x+bay.w/2;
}
wall(edge,apron,right,apron,utility);

const prop = (type,x,z,options) => ({type,x,z,...options});
const props = [
  prop("nightGrandPiano",-.25,-4.42,{heading:.27,color:"#271f2b",openKeyboard:true}),
  prop("entryBench",.04,-3.15,{heading:.27+Math.PI,color:green,h:.51,variant:"piano"}),
  prop("parlorPalm",-1.26,-5.15),
  prop("floorLamp",1.33,-4.91,{color:honey}),
  prop("entryBench",-1.48,4.68,{heading:q,w:1.4,color:rose}),
  prop("dresser",1.46,4.72,{heading:-q,w:1.35}),
  prop("tableLamp",1.46,4.72,{y:.86,color:linen}),
  ...[-1,1].map(s=>prop("wallSconce",s*1.55,5.63,{heading:Math.PI})),

  prop("magnoliaHearth",-7.04,-1.07),
  prop("bookshelf",-8.84,-1.24,{w:1.01}),
  prop("rug",-6.76,1.93,{w:4.36,d:3.04,color:"#a34341",variant:2}),
  prop("sofa",-6.76,3.37,{heading:Math.PI,w:2.65,color:green}),
  prop("coffeeTable",-6.76,1.88,{w:1.44,d:.73}),
  prop("loungeChair",-8.44,1.46,{heading:1.18,color:honey}),
  prop("loungeChair",-5.08,1.46,{heading:-1.18,color:honey}),
  prop("floorLamp",-8.57,3.38),
  prop("parlorPalm",-8.89,5.2),
  prop("dresser",-5.62,5.42,{heading:Math.PI,w:1.6}),
  prop("tableLamp",-5.62,5.42,{y:.86,color:honey}),
  prop("artwork",-9.36,3.96,{heading:q,w:1.45}),

  prop("rug",-11.25,-1.67,{w:2.7,d:3.4,color:"#517f78"}),
  prop("bookshelf",-9.81,-2.66,{heading:-q,w:1.86}),
  prop("loungeChair",-11.83,-2.76,{heading:.42,color:"#d69270"}),
  prop("floorLamp",-12.53,-2.84),
  prop("coffeeTable",-11.68,-1.52,{w:.84,d:.54}),
  prop("parlorPalm",-12.45,1.34),
  prop("snakePlant",-10.2,1.59),
  prop("plant",-10.32,-3.5),

  prop("rug",-7.07,-3.55,{w:3.32,d:2.72,color:"#668a80"}),
  prop("bed",-7.07,-4.54,{w:1.93,d:2.15,color:"#48858a"}),
  ...[-1,1].flatMap(s=>[
    prop("nightstand",-7.07+s*1.32,-5.38),
    prop("tableLamp",-7.16+s*1.32,-5.38,{y:.49,color:linen}),
  ]),
  prop("wardrobe",-9.07,-3.62,{heading:q,w:1.7}),
  prop("dresser",-7.52,-1.86,{heading:Math.PI,w:1.4}),
  prop("artwork",-7.07,-5.65,{w:1.35}),
  prop("shower",-3.73,-5.08,{w:1.04,d:1.08}),
  prop("toilet",-2.49,-5.24),
  prop("vanity",-2.2,-3.26,{heading:-q,w:1.22}),
  prop("snakePlant",-2.26,-2.02),

  prop("kitchenRun",7.14,-5.32,{w:2.77,d:.69}),
  prop("fridge",9.01,-5.28,{color:"#99b6a4",w:.73}),
  prop("storageShelf",9.14,-3.75,{heading:-q,w:1.17}),
  prop("diningSet",3.9,-3.28,{w:2.48,d:1.93,color:"#9d5b42"}),
  prop("rug",3.9,-3.28,{w:3.48,d:2.95,color:green,variant:1}),
  prop("dresser",3.83,-5.42,{w:1.77}),
  prop("tableLamp",3.83,-5.43,{y:.86,color:linen}),
  prop("wallSconce",5.14,-5.63),
  prop("plant",2.18,-5.26),

  prop("rug",5.66,2.72,{w:4.2,d:3.45,color:"#33575a",variant:1}),
  prop("sofa",4.02,2.72,{heading:q,w:2.56,color:rose}),
  prop("coffeeTable",5.55,2.72,{heading:q,w:1.4}),
  prop("mediaConsole",8.97,2.72,{heading:-q,w:1.72}),
  prop("bookshelf",6.59,-.39,{w:1.29}),
  prop("bookshelf",2.55,-.39,{w:1.25}),
  prop("loungeChair",6.64,4.61,{heading:2.55,color:honey}),
  prop("parlorPalm",2.49,5.1),
  prop("floorLamp",4.04,4.43),
  prop("floorLamp",8.81,1.27),
  prop("snakePlant",8.45,5.16),

  ...mats.map(m=>({type:"garageMat",...m})),
  prop("workbench",11.1,rear+.44,{w:2.3}),
  prop("toolChest",12.77,rear+.37),
  prop("garageRack",14.42,rear+.38,{w:1.62}),
  prop("washerDryer",16.42,rear+.48),
  prop("storageShelf",18.41,rear+.39,{w:1.56}),
  ...[11.17,14.42,17.57].map(x=>prop("utilityLamp",x,rear+.16)),
];

export const MAGNOLIA_INTERIOR = Object.freeze({
  label:"Magnolia Landing",style:"magnolia",localCutaway:true,wallHeight:2.86,
  width:right+13,depth:front-back,centerX:(right-13)/2,centerZ:0,
  previewAzimuth:.13,previewElevation:1.04,
  palette:{wall:"#e6d8b8",trim:linen,wood:"#87513c",accent:green,textile:rose,
    floorWood:"#b57d55",floorTile:"#decdb1"},
  floors,walls,props,colliders:homePlanColliders(walls,props),
  rooms:floors.map(({room})=>({role:room})),
  exteriorEntry:{x:main.x,z:main.z+main.d/2,elevY:spec.landing.top},
  spawn:{x:0,z:front-1.45,heading:Math.PI},exit:{x:0,z:front-.27,radius:.91},
  garageBays:bays.length,garageMats:mats,garageSpawn:{x:side+.58,z:passage,heading:q},
});
