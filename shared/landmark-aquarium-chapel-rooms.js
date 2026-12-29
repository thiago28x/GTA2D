import {serviceRoom,serviceProp as p,segment as wall,zone} from "./service-room-layout.js";
const PI=Math.PI;
const sign=(text,x,z,y,heading,w,color)=>({text,x,z,y,heading,w,h:.29,color});
const mark=(kind,x,z,heading=PI,extra={})=>({kind,x,z,heading,...extra});
const washrooms=[
  wall(-15,-8.25,-11.15,-8.25,{finish:"bath",height:2.36}),
  wall(-9.60,-8.25,-8.10,-8.25,{finish:"bath",height:2.36}),
  wall(-8.10,-12,-8.10,-8.25,{finish:"bath",height:2.36}),
  wall(-15,-10.25,-13.30,-10.25,{finish:"stall",height:1.68}),
  wall(-12.65,-12,-12.65,-10.5,{finish:"stall",height:1.68}),
];
const staff=[
  wall(8.15,-12,8.15,-8.25,{finish:"service",height:2.38}),
  wall(8.15,-8.25,9.15,-8.25,{finish:"service",height:2.38}),
  wall(10.75,-8.25,15,-8.25,{finish:"service",height:2.38}),
];
const reefSpots=[-3.18,-1.63,0,1.58,3.16].map((x,i)=>mark(i%2?"point":"viewTank",x,2.41,PI));
const deepSpots=[-4.9,-3.17,-1.4,.48,2.25,4.09].map((x,i)=>mark(i===3?"point":"viewTank",x,1.94,PI));
const tropicalSpots=[-.95,.95].map((x,i)=>mark(i?"point":"viewTank",x,1.67,PI));
const jellySpots=[0,1,2].map(i=>{const a=(i-1)*1.22;return mark(i%2?"point":"viewTank",Math.sin(a)*1.73,Math.cos(a)*1.73,a+PI);});
const benches=[
  p("aqOceanBench",-6.44,-.90,PI/2,{spots:[mark("watch",-.65,.02,0,{seat:.50,approach:{x:-.65,z:.89}}),mark("chat",.65,.02,0,{seat:.50,approach:{x:.65,z:.89}})]}),
  p("aqOceanBench",6.69,.70,-PI/2,{spots:[mark("viewTank",-.64,.02,0,{seat:.50,approach:{x:-.64,z:.86}}),mark("read",.64,.02,0,{seat:.50,approach:{x:.64,z:.86}})]}),
  p("aqOceanBench",2.83,-7.04,PI,{spots:[mark("watch",-.64,.02,0,{seat:.50,approach:{x:-.64,z:.86}}),mark("chat",.64,.02,0,{seat:.50,approach:{x:.64,z:.86}})]}),
];
const lighting=[
  ...[[-2.9,9.51],[3.4,9.51],[-10.8,8.2],[10.9,9.2],[-9.98,5.12],[9.90,5.1]].map(([x,z])=>p("aqLobbyPendant",x,z,0,{y:3.08})),
  ...[[-9.35,-5.8],[-9.35,-2.4],[-7.63,3.72],[0,-.72],[4.68,-.11],[8.49,-4.10],[10.35,-.50],
    [-4.57,-7.81],[4.70,-7.82],[7.58,-6.5],[-1.7,4.1],[3.8,3.8],[-5.0,4.48]].map(([x,z])=>p("aqOceanPendant",x,z,0,{y:3.21})),
  p("serviceStrip",11.85,-10.98,0,{y:2.53,color:"#8ecfd4"}),
  p("wallSconce",-12.83,-11.84,0,{y:1.83,color:"#d9e8ce"}),
  p("wallSconce",-9.28,-11.84,0,{y:1.83,color:"#d9e8ce"}),
];
export const deepEndAquariumRoom=serviceRoom({
  label:"Deep End Aquarium",width:30,depth:24,wallHeight:4.23,entryWidth:2.46,
  previewElevation:.87,previewAzimuth:.24,style:"landmark",
  exterior:{presetKey:"deepEndAquarium"},
  palette:{wall:"#345e73",trim:"#436e76",accent:"#639d9f",floor:"#506d73",wood:"#8cafa5",textile:"#75a8ae"},
  zones:[
    zone(0,8.45,29.8,6.78,"tile","#aab7a3"),
    zone(0,4.00,9.0,2.30,"tile","#6d9d9c"),
    zone(-9.60,3.83,10.68,6.60,"tile","#77a698"),
    zone(11.25,7.37,7.30,8.85,"tile","#aabda9"),
    zone(-11.6,-4.65,6.18,6.98,"tile","#517c8b"),
    zone(10.45,-2.0,8.74,8.03,"carpet","#394c70"),
    zone(0,-3.82,11.93,6.72,"tile","#547f8d"),
    zone(0,-9.54,15.99,4.38,"tile","#345675"),
    zone(-11.61,-10.10,6.72,3.57,"tile","#c3d7ca"),
    zone(11.57,-10.10,6.66,3.57,"concrete","#708585"),
  ],
  partitions:[...washrooms,...staff],
  props:[
    // Oceanarium arrival: queue lanes, family ticket desk and bright gift store.
    p("aqTicketDesk",-4.10,8.19,0,{spots:[mark("serve",-.72,-1.08,0,{role:"Staff"}),mark("queue",0,1.19,PI),mark("queue",.85,1.24,PI)]}),
    p("aqReefDivider",-6.19,10.02,PI/2),p("aqReefDivider",-2.08,10.02,PI/2),
    p("aqGiftRack",13.66,5.79,-PI/2,{spots:[mark("read",.0,.86,PI)]}),
    p("aqGiftRack",13.66,8.02,-PI/2,{variant:"plush"}),p("aqGiftRack",13.66,10.26,-PI/2,{variant:"books"}),
    p("aqGiftRack",9.63,8.55,PI,{variant:"plush",spots:[mark("read",.0,.86,PI)]}),
    p("serviceCounter",7.65,6.07,0,{w:2.07,d:.69,h:1.12,color:"#769b93",spots:[mark("serve",0,-.88,0,{role:"Staff"}),mark("queue",0,.92,PI)]}),
    p("parlorPalm",12.06,10.98),p("parlorPalm",-10.92,10.94),
    p("aqOceanBench",3.56,10.20,PI,{spots:[mark("chat",-.65,.02,0,{seat:.50,approach:{x:-.65,z:.92}}),mark("read",.65,.02,0,{seat:.50,approach:{x:.65,z:.92}})]}),
    // Fossil and coral education loop before the big habitats.
    p("aqEducationBoard",-1.94,3.48,0,{spots:[mark("read",0,.88,PI)]}),
    p("aqEducationBoard",1.93,3.48,0,{variant:"currents",spots:[mark("point",0,.88,PI,{role:"Guide"})]}),
    p("aqExhibitPlinth",3.66,5.33,0,{variant:"shell",spots:[mark("point",0,.98,PI)]}),
    p("aqExhibitPlinth",-3.64,5.33,0,{variant:"coral",spots:[mark("viewTank",0,.98,PI)]}),
    // Central coral reef, glass frontage and back-up lighting.
    p("aqGreatReefTank",0,-3.61,0,{spots:[...reefSpots,mark("viewTank",-3.08,-2.45,0),mark("viewTank",3.05,-2.49,0)]}),
    p("aqDeepRayTank",0,-10.20,0,{spots:deepSpots}),
    p("aqTropicalTank",-12.55,-5.11,PI/2,{variant:"yellow",spots:tropicalSpots}),
    p("aqTropicalTank",-12.55,-.36,PI/2,{variant:"clown",spots:tropicalSpots}),
    p("aqTropicalTank",12.97,-6.42,-PI/2,{variant:"blue",spots:tropicalSpots}),
    p("aqJellyTower",8.45,-3.61,0,{variant:"violet",spots:jellySpots}),
    p("aqJellyTower",12.00,-1.24,0,{variant:"pink",spots:jellySpots}),
    p("aqEducationBoard",-10.80,-7.29,PI/2,{variant:"reef",spots:[mark("read",0,.84,PI)]}),
    p("aqEducationBoard",9.37,-.58,-PI/2,{variant:"jelly",spots:[mark("read",0,.86,PI)]}),
    p("aqTouchPool",-8.88,4.02,0,{spots:[mark("point",-1.68,2.12,PI),mark("viewTank",0,2.12,PI),mark("point",1.72,2.12,PI,{role:"Aquarist"}),mark("viewTank",-1.71,-2.10,0),mark("point",1.6,-2.10,0)]}),
    ...benches,
    // Maintenance gallery visible through a real open service doorway.
    p("aqPumpStation",13.18,-10.64,PI,{spots:[mark("clean",.30,1.18,PI,{role:"Aquarist"})]}),
    p("steelShelf",9.21,-11.29,0,{w:1.29,d:.47,h:1.66}),
    p("utilitySink",9.10,-9.72,PI/2),p("steelCabinet",14.43,-9.42,-PI/2),
    p("serviceCart",11.28,-9.65,0),
    // Two stalls, access aisle and wash counter off the public gallery.
    p("toilet",-14.24,-11.23,0),p("toilet",-13.42,-11.14,0),
    p("vanity",-9.10,-11.46,0,{w:.91}),p("vanity",-10.08,-11.46,0,{w:.91}),
    p("floorDrain",-11.61,-9.94),
    ...lighting,
  ],
  signs:[
    sign("DEEP END AQUARIUM",0,11.83,3.45,PI,3.7,"#f5d79b"),
    sign("TICKETS",-4.12,8.52,2.05,0,1.85,"#f8e1b2"),
    sign("GIFT SHOP",14.83,8.05,2.90,-PI/2,1.80,"#f7ddb0"),
    sign("REEF GALLERY",0,-3.68,3.82,0,2.3,"#9ee7d6"),
    sign("RAYS & OPEN OCEAN",0,-11.86,3.80,0,3.82,"#cee9fb"),
    sign("JELLIES",14.83,-2.72,3.22,-PI/2,2.07,"#e4c8ff"),
    sign("TOUCH POOL",-14.84,4.48,2.90,PI/2,2.18,"#b5edc4"),
    sign("REEF LIFE",-14.84,-3.66,3.16,PI/2,2.0,"#a4dfca"),
    sign("RESTROOMS",-10.32,-8.26,2.70,0,2.14,"#e0eac9"),
    sign("STAFF ONLY",9.95,-8.26,2.63,0,2.0,"#d9e4e6"),
  ],
  regions:[
    {x:0,z:8.7,w:3.6,d:3.1},{x:-6.0,z:7.5,w:2,d:2},{x:7.0,z:2.83,w:2,d:2},
    {x:-6.80,z:-3.61,w:2,d:2},{x:6.8,z:-5.2,w:2,d:2},{x:0,z:-7.2,w:4,d:1.7},
    {x:-10.3,z:6.83,w:2,d:2},{x:11.25,z:3.4,w:2,d:2},
  ],
});
export const AQUARIUM_CHAPEL_ROOMS=Object.freeze({deepEndAquarium:deepEndAquariumRoom});
