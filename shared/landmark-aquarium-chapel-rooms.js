import {serviceRoom,serviceProp as p,segment as wall,zone} from "./service-room-layout.js";
import {AQ_JUNGLE_GALLERY,AQ_JUNGLE_SHARK} from "./landmark-aquarium-jungle.js";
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
const aquariumGallery={
  label:"Deep End Aquarium",width:30,depth:24,wallHeight:4.23,entryWidth:2.46,
  previewElevation:.87,previewAzimuth:.24,style:"landmark",
  exterior:{presetKey:"deepEndAquarium"},
  palette:{wall:"#233639",trim:"#233e3d",accent:"#577465",floor:"#4a5b4e",wood:"#886f51",textile:"#75a8ae"},
  zones:[
    zone(0,8.45,29.8,6.78,"rainstone","#788565"),
    zone(0,4.00,9.0,2.30,"rainstone","#627c6b"),
    zone(-9.60,3.83,10.68,6.60,"rainstone","#627c5e"),
    zone(11.25,7.37,7.30,8.85,"rainstone","#7a8870"),
    zone(-11.6,-4.65,6.18,6.98,"rainstone","#517971"),
    zone(10.45,-2.0,8.74,8.03,"grotto","#575372"),
    zone(0,-3.82,11.93,6.72,"rainstone","#527d6d"),
    zone(0,-9.54,15.99,4.38,"rainstone","#425e61"),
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
    ...lighting,...AQ_JUNGLE_GALLERY,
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
};

// The old coordinates are preserved relative to the entrance. A new rear
// wing extends north, and recentering the larger pocket moves every old
// prop/light/sign together without changing the original gallery circulation.
const rearDepth=16.8,shift=rearDepth/2,formerRear=-aquariumGallery.depth/2;
const atRear=p=>({...p,z:p.z+shift});
const wallRear=p=>({...p,z1:p.z1+shift,z2:p.z2+shift});
const dividerWall=(x1,z1,x2,z2,height=4.23)=>
  wall(x1,z1,x2,z2,{finish:"basalt",height});
const exhibitDoorZ=formerRear;
const reefRearWall=[[-15,-8.18],[-5.72,5.72],[8.18,15]]
  .map(([a,b])=>dividerWall(a,exhibitDoorZ,b,exhibitDoorZ));
const tankZ=-23.55,viewZ=-18.42;
const sharkZone=[
  zone(0,-16.68,29.8,8.99,"sharkbed","#536978"),
  zone(0,-18.67,25.5,1.48,"sharkbed","#648b8b"),
  zone(0,-16.14,20.9,3.69,"sharkbed","#465d66"),
  zone(-6.95,-13.31,2.33,2.81,"rainstone","#647c64"),
  zone(6.95,-13.31,2.33,2.81,"rainstone","#647c64"),
];
const viewingMarks=[-10.23,-8.37,-6.50,-4.63,-2.74,-.88,1.07,2.96,4.84,6.79,8.67,10.52]
  .map((x,i)=>p("landmarkActivity",x,viewZ+(Math.abs(x)>9?.35:.035*(i%3)),PI,{
    spots:[mark(i%4===2?"point":"viewTank",0,0,0,{focus:{x:0,z:1.9}})],
  }));
const sharkBenches=[[-10.50,-14.95,.22],[-5.62,-16.23,.08],[5.62,-16.23,-.08],[10.50,-14.95,-.22]]
  .map(([x,z,a])=>p("aqOceanBench",x,z,PI+a,{w:2.73,color:"#67999d",spots:[
    mark("viewTank",-.67,.02,0,{seat:.50,approach:{x:-.67,z:.84}}),
    mark("watch",.67,.02,0,{seat:.50,approach:{x:.67,z:.84}}),
  ]}));
const sharkProps=[
  p("aqSharkTank",0,tankZ,0),
  ...AQ_JUNGLE_SHARK,
  ...viewingMarks,...sharkBenches,
  p("aqEducationBoard",-12.13,-15.77,PI/2,{w:1.55,variant:"shark",spots:[mark("read",0,.86,PI)]}),
  p("aqEducationBoard",12.24,-15.68,-PI/2,{w:1.55,variant:"shark",spots:[mark("read",0,.86,PI)]}),
  p("aqExhibitPlinth",-11.67,-13.28,PI/2,{variant:"sharkTooth",spots:[mark("read",0,.91,PI)]}),
  p("aqExhibitPlinth",11.67,-13.28,-PI/2,{variant:"sharkTooth",spots:[mark("point",0,.91,PI)]}),
  p("landmarkActivity",-2.35,-17.69,0,{spots:[mark("point",0,0,PI,{role:"Shark Guide",focus:{x:0,z:-4.20}})]}),
  ...[-6.95,6.95].map(x=>p("aqOceanPendant",x,-13.10,0,{
    y:3.15,color:"#c3cab0",light:{y:.06,radius:2.78,strength:.99,color:"#c3cab0",halo:[.67,.29],floorPower:.35},
  })),
  ...[-10.18,-6.52,-2.76,2.76,6.52,10.18].map(x=>p("aqOceanPendant",x,-16.96,0,{
    y:3.15,color:"#8cced5",light:{y:.10,radius:3.33,strength:.80,color:"#86cdda",halo:[.63,.29],floorPower:.32},
  })),
  ...[-9.24,-4.56,0,4.56,9.24].map((x,i)=>p("casinoUplight",x,-18.78,0,{
    solid:false,color:i%2?"#4cabd0":"#70ccc9",light:{y:.12,radius:2.95,strength:.65,color:i%2?"#4cabd0":"#70ccc9",halo:[.46,.28],floorPower:.40},
  })),
];
const sharkSigns=[
  ...[-6.95,6.95].map(x=>({...sign("SHARK GALLERY",x,exhibitDoorZ+.38,3.38,0,2.11,"#b9e9e6"),face:"roundModern"})),
  {...sign("THE BLUE DROP",0,tankZ+4.43,3.93,0,3.79,"#cff3e8"),face:"roundModern"},
  ...[[-8.39,"BLACKTIP"],[0,"SANDBAR"],[8.39,"HAMMERHEAD"]].map(([x,text])=>
    sign(text,x,tankZ+4.43,.27,0,2.52,"#d9ecdf")),
];
const sharkRegions=[
  {label:"Shark gallery west passage",x:-6.97,z:-12.90,w:2.36,d:2.2},
  {label:"Shark gallery east passage",x:6.93,z:-12.92,w:2.36,d:2.2},
  {label:"The Blue Drop",x:0,z:-17.04,w:10.0,d:3.55},
  {label:"Shark viewing bench",x:-9.1,z:-14.47,w:2.9,d:2.1},
  {label:"Open-ocean viewing bench",x:9.1,z:-14.47,w:2.9,d:2.1},
];

export const deepEndAquariumRoom=serviceRoom({
  ...aquariumGallery,depth:aquariumGallery.depth+rearDepth,
  previewElevation:.94,previewAzimuth:.34,
  partitions:[...aquariumGallery.partitions,...reefRearWall].map(wallRear),
  props:[...aquariumGallery.props,...sharkProps].map(atRear),
  signs:[...aquariumGallery.signs,...sharkSigns].map(atRear),
  regions:[...aquariumGallery.regions,...sharkRegions].map(atRear),
  zones:[...aquariumGallery.zones,...sharkZone].map(atRear),
});
export const AQUARIUM_CHAPEL_ROOMS=Object.freeze({deepEndAquarium:deepEndAquariumRoom});
