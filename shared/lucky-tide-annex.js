import {serviceProp as p,segment as wall,zone} from "./service-room-layout.js";

const PI=Math.PI;
const west=-23,east=-16,north=-8.65,south=3.65,spine=-18.42,height=2.48;
const [entryN,entryS]=[-.38,1.80],entryZ=(entryN+entryS)/2;
const wing={minX:west,maxX:east,minZ:north,maxZ:south,baseFinish:"terrazzo"};

const rooms=[
  {id:"cleaning",minZ:north,maxZ:-5.05,door:[-7.36,-5.93],surface:"#879592",finish:"service"},
  {id:"supplies",minZ:-5.05,maxZ:-1.20,door:[-3.14,-1.68],surface:"#968b8c",finish:"service"},
  {id:"restroom",minZ:-1.20,maxZ:south,door:[1.03,2.64],surface:"#a9c2b8",finish:"bath"},
];
const [cleaning,supplies,restroom]=rooms;
const hallGate="west-hall-wall",roomGate=r=>"annex-"+r.id+"-front";
const inner=(x1,z1,x2,z2,finish="service",h=height,cutawayGroup)=>wall(x1,z1,x2,z2,{height:h,finish,cutawayGroup});
const outer=(x1,z1,x2,z2,side,finish="service")=>
  wall(x1,z1,x2,z2,{side,height,finish,annexWall:true});
const mainWest=(a,b)=>wall(east,a,east,b,{side:"left",focusBoundary:true,cutawayGroup:hallGate});
const mid=(a,b)=>(a+b)*.5;
const boundary=[
  outer(west,north,east,north,"rear"),
  ...rooms.map(r=>outer(west,r.minZ,west,r.maxZ,"left",r.finish)),
  outer(west,south,spine,south,"front","bath"),
  outer(spine,south,east,south,"front"),
  // The hall wall survives behind the short annex. Its doorway is the
  // only through connection; the hall ceiling itself does not extend west.
  mainWest(-11,north),mainWest(north,entryN),
  mainWest(entryS,south),mainWest(south,11),
];
const partitions=[
  wall(east,entryN,east,entryS,{height:2.87,elevation:2.46,finish:"teal",collision:false,cutawayGroup:hallGate}),
  ...rooms.flatMap((r,i)=>[
    inner(spine,r.minZ,spine,r.door[0],r.finish,height,roomGate(r)),
    inner(spine,r.door[1],spine,r.maxZ,r.finish,height,roomGate(r)),
    ...(i?[inner(west,r.minZ,spine,r.minZ,r.finish)]:[]),
  ]),
  // Two compact stalls and a larger third bay. Offsetting the public
  // entry from the annex portal means the toilets don't face the slot bank.
  ...[.29,1.61].map(z=>inner(west+.07,z,-21.18,z,"stall",1.78)),
  ...[[-1.13,-.88],[.08,.28],[.32,.56],[1.40,1.60],[1.64,1.95]]
    .map(([a,b])=>inner(-21.18,a,-21.18,b,"stall",1.78)),
];

const strip=(x,z,color="#e8d0b6")=>p("serviceStrip",x,z,0,{y:2.18,color,
  light:{y:.07,radius:2.64,strength:.92,color,halo:[.67,.22],floorPower:.43},
});
const corridorLight=(z,color)=>p("wallSconce",-16.145,z,-PI/2,{y:1.73,color,cutawayGroup:hallGate,
  light:{y:.25,radius:2.31,strength:1.13,color,forward:.16,halo:[.50,.28],floorPower:.41},
});
const portal=(x,z,w,h,cutawayGroup)=>p("cinemaPortal",x,z,PI/2,{w,h,d:.35,color:"#ac805d",cutawayGroup});
const portals=[
  portal(east,entryZ,2.30,2.46,hallGate),
  ...rooms.map(r=>portal(spine,mid(...r.door),r.door[1]-r.door[0]+.13,2.43,roomGate(r))),
];
// The jambs and lintel can eclipse a player even though the opening itself
// is walkable. These outlines are view blockers only, not extra walls.
const portalCuts=portals.flatMap(({x,z,w,h,cutawayGroup})=>[
  [-.503,.503,h*.858],[-.541,-.405,.12],[.405,.541,.12],
].map(([lo,hi,bottom])=>({x1:x,z1:z+lo*w,x2:x,z2:z+hi*w,bottom,top:h,cutawayGroup})));
const props=[
  // Cleaning: mop sink, loading shelves, cart and drain.
  p("steelShelf",-21.53,-8.29,0,{color:"#72847b"}),
  p("storageShelf",-22.58,-6.77,PI/2),
  p("utilitySink",-19.76,-8.26),
  p("serviceCart",-20.30,-5.52,PI,{color:"#879284"}),
  p("floorDrain",-20.60,-6.73),
  p("noticeBoard",-19.74,-8.50,0,{y:1.43}),
  // Supplies: crates and stock kept off the corridor.
  p("steelCabinet",-22.50,-3.85,PI/2),
  p("storageShelf",-20.83,-4.69,0),
  p("plasticTotes",-22.26,-1.76),
  p("handTruck",-19.09,-4.61),
  strip(-20.49,-6.78,"#cfe7dd"),strip(-20.44,-2.89,"#e7d1b1"),
  // Real stall access and a separate tiled wash counter.
  ...[-.48,.94,2.45].map(z=>p("toilet",-22.53,z,PI/2)),
  ...[-20.65,-19.78,-18.90].map(x=>p("vanity",x,-.86,0,{color:"#a4c7bb"})),
  p("entryBench",-19.69,3.35,PI,{w:1.36,color:"#739894"}),
  p("floorDrain",-20.28,2.31),
  strip(-20.42,1.56,"#d8f3e7"),
];
// Keep the original 21 support fixture indices in the prop array so
// the upstairs gaming machines and tables retain their fixture indices.
const trim=[
  ...portals,
  ...[[-7.66,"#ead3ac"],[-5.00,"#f3bd98"],[-2.01,"#e2cf9f"],[2.80,"#9dd9c9"]]
    .map(([z,color])=>corridorLight(z,color)),
  strip(-20.17,-.36,"#bfe4de"),
];
const print=(text,x,z,y,heading,w,color,cutawayGroup,h=.25)=>({text,x,z,y,heading,w,h,color,cutawayGroup,face:"decoCondensed",bgColor:"#483a4e"});
const signs=[
  print("RESTROOMS",east+.018,entryZ,2.70,PI/2,1.77,"#f8dcaa",hallGate),
  print("GAMING FLOOR",east-.018,entryZ,2.70,-PI/2,1.80,"#f8dcaa",hallGate),
  ...[[cleaning,"CLEANING"],[supplies,"SUPPLIES"],[restroom,"RESTROOMS"]].map(([r,t])=>
    // Plaque backing rests in front of the brass fascia, not in the beam.
    print(t,spine+.141,mid(...r.door),2.286,PI/2,r===restroom?1.26:1.03,r===restroom?"#b7eadb":"#ead5af",roomGate(r),.185)),
];
const width=spine-west,hallWidth=east-spine;
const zones=[
  zone(mid(spine,east),mid(north,south),hallWidth,south-north,"terrazzo","#8b7980"),
  zone(mid(spine,east),mid(north,south),hallWidth-.47,south-north-.34,"carpet","#705168"),
  ...rooms.map((r,i)=>zone(mid(west,spine),mid(r.minZ,r.maxZ),width,r.maxZ-r.minZ,"tile",["#879590","#8a8984","#82b5ab"][i])),
  zone(east+.46,entryZ,.92,entryS-entryN,"terrazzo","#987c80"),
];
const focusRooms=[
  ...rooms.map(r=>({...r,minX:west,maxX:spine,level:"ground",ceiling:height,followDistance:3.30})),
  {id:"west-passage",level:"ground",minX:spine,maxX:east,minZ:north,maxZ:south,ceiling:height,surface:"#ad9291",followDistance:3.55},
];
const regions=[
  {label:"Restroom",x:-20.00,z:1.46},
  {label:"West passage",x:-17.19,z:-.86},
  {label:"Cleaning",x:-20.07,z:-6.49},
  {label:"Supplies",x:-20.51,z:-2.53},
];

export const luckyTideAnnex={wing,boundary,partitions,props,trim,signs,zones,focusRooms,regions,portalCuts,hallGate};