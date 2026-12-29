import {serviceProp as p,segment,zone} from "./service-room-layout.js";

const PI=Math.PI;
export const MATINEE_SCREEN_WALL=-13.86;
export const MATINEE_WING=Object.freeze({
  x1:-21.20,x2:-13,spine:-15.46,z1:-4.74,z2:13.34,height:2.74,
  houseDoor:[3.84,5.36],lobbyDoor:[9.91,12.02],
  rooms:[
    {id:"utility",z1:-4.74,z2:2.62,door:[-.37,1.19]},
    {id:"projection",z1:2.62,z2:7.76,door:[4.58,6.18]},
    {id:"restrooms",z1:7.76,z2:13.34,door:[9.68,11.43]},
  ],
});
const a=MATINEE_WING;
const wall=(x1,z1,x2,z2,finish,height=a.height,extra={})=>segment(x1,z1,x2,z2,{finish,height,...extra});

// An L-shaped pocket: the side wing has its own short exterior walls and
// an actual continuous collision boundary. No wasted playable area behind
// the screen and no change to the street-side facade or door coordinates.
export const MATINEE_PERIMETER=[
  segment(-13,MATINEE_SCREEN_WALL,13,MATINEE_SCREEN_WALL,{side:"rear"}),
  segment(13,MATINEE_SCREEN_WALL,13,16,{side:"right"}),
  segment(-13,MATINEE_SCREEN_WALL,-13,a.z1,{side:"left"}),
  segment(-13,a.z2,-13,16,{side:"left"}),
  wall(a.x1,a.z1,a.x2,a.z1,"cinemaWingOuter"),
  wall(a.x1,a.z1,a.x1,a.z2,"cinemaWingOuter"),
  wall(a.x1,a.z2,a.x2,a.z2,"cinemaWingOuter"),
  // The public entrance remains the normal cutaway/exit ring.
  segment(-13,16,-1.38,16,{side:"front"}),
  segment(1.38,16,13,16,{side:"front"}),
  segment(-1.38,16,1.38,16,{side:"front",threshold:true}),
];
const [h0,h1]=a.houseDoor,[l0,l1]=a.lobbyDoor;
export const MATINEE_WING_PARTITIONS=[
  ...[[a.z1,h0],[h1,l0],[l1,a.z2]].map(([z1,z2])=>wall(a.x2,z1,a.x2,z2,"cinemaWingTall",5.58)),
  ...a.rooms.flatMap(r=>[
    ...[[r.z1,r.door[0]],[r.door[1],r.z2]].map(([z1,z2])=>wall(a.spine,z1,a.spine,z2,"cinemaWingJoin",a.height,{room:r.id})),
    ...(r.id==="utility"?[]:[wall(a.x1,r.z1,a.spine,r.z1,"cinemaWingRoom",a.height,{room:r.id})]),
  ]),
  // Partitioned accessible washroom, with one generous turning bay and
  // open stall entrances on the public side of the tiled privacy screens.
  wall(-18.52,7.80,-18.52,9.79,"cinemaWingStall",1.85,{room:"restrooms"}),
  wall(-16.10,7.82,-16.10,9.76,"cinemaWingStall",1.85,{room:"restrooms"}),
  wall(-21.19,9.79,-20.68,9.79,"cinemaWingStall",1.85,{room:"restrooms"}),
  wall(-19.05,9.79,-18.52,9.79,"cinemaWingStall",1.85,{room:"restrooms"}),
  wall(-18.52,9.79,-18.08,9.79,"cinemaWingStall",1.85,{room:"restrooms"}),
  wall(-16.77,9.79,-16.10,9.79,"cinemaWingStall",1.85,{room:"restrooms"}),
];
const mid=([x,y])=>(x+y)/2;
const lamp=(x,z,color="#efcfad",h=2.37)=>p("serviceStrip",x,z,0,{y:h,color,
  light:{y:.035,radius:2.35,strength:.84,color,halo:[.52,.24],floorPower:.29}});
const portal=(x,z,w)=>p("cinemaPortal",x,z,PI/2,{w,d:.27,h:2.70,color:"#b08a63",variant:"annex"});
const print=(text,x,z,y,w,color="#f3d8aa",heading=PI/2)=>({text,x,z,y,w,color,heading,h:.24,face:"decoCondensed",bgColor:"#624657"});
export const MATINEE_WING_PROPS=[
  portal(-13,mid(a.lobbyDoor),2.19),portal(-13,mid(a.houseDoor),1.64),
  ...a.rooms.map(r=>portal(a.spine,mid(r.door),r.door[1]-r.door[0]+.11)),
  ...[-3.55,.77,4.84,8.41,12.24].map(z=>lamp(-14.17,z)),
  // One consolidated staff room: prep, storage and paperwork together.
  p("kitchenRun",-18.68,-4.34,0,{w:3.18,color:"#969b89"}),
  p("steelShelf",-20.82,-2.97,PI/2,{w:1.72}),
  p("steelCabinet",-20.82,-.91,PI/2,{w:1.26}),
  p("utilitySink",-16.00,-2.4,-PI/2),p("floorDrain",-17.02,-2.38),
  p("officeDesk",-19.22,1.54,PI),p("officeChair",-19.23,.63,0),
  p("fileCabinet",-20.61,1.94,PI),p("noticeBoard",-19.26,2.52,PI,{y:1.46}),
  p("plasticTotes",-16.05,-3.80,0),lamp(-19.04,-2.35,"#d5d3bd"),lamp(-18.37,1.07,"#e1cbbc"),
  // Reel cabinets and a staffed console are separated from the public
  // corridor, with the digital projector head above the auditorium entry.
  p("cinemaProjector",-18.48,3.94,.18,{spots:[{kind:"serve",x:0,z:.92,heading:PI,role:"Projectionist"}]}),
  p("steelShelf",-20.80,4.17,PI/2,{w:1.93}),p("steelCabinet",-20.77,6.32,PI/2),
  p("packingTable",-18.63,7.20,PI,{w:2.54}),p("noticeBoard",-18.79,7.67,PI,{y:1.43}),
  lamp(-18.85,4.16,"#c9ddd4"),lamp(-18.48,6.35,"#ffe2bc"),
  // Wash counter and a second accessible stall. Leave the entry turn free.
  p("toilet",-20.22,8.48,0),p("toilet",-17.35,8.46,0),
  p("vanity",-20.84,10.66,PI/2),p("vanity",-20.84,11.79,PI/2),
  p("wallSconce",-21.06,11.29,PI/2,{y:1.62,color:"#f2daa7"}),
  p("entryBench",-17.64,12.77,PI,{w:1.67}),
  p("floorDrain",-18.66,11.79),lamp(-18.38,11.83,"#e5dfc7"),
];
export const MATINEE_WING_SIGNS=[
  print("RESTROOMS",-12.77,mid(a.lobbyDoor),2.98,1.8,"#f8d9a4"),
  print("AUDITORIUM",-13.28,mid(a.houseDoor),2.98,1.57,"#f2d0ab",-PI/2),
  print("STAFF",-15.22,mid(a.rooms[0].door),2.46,1.22),
  print("PROJECTION",-15.22,mid(a.rooms[1].door),2.46,1.48),
  print("RESTROOMS",-15.22,mid(a.rooms[2].door),2.46,1.47),
];
export const MATINEE_WING_ZONES=[
  zone(-14.22,4.30,2.48,18.08,"terrazzo","#8d827e"),
  zone(-14.09,4.25,1.37,17.69,"carpet","#7a5063"),
  zone(-18.35,-1.06,5.73,7.36,"concrete","#87877d"),
  zone(-18.35,5.19,5.73,5.14,"wood","#886a62"),
  zone(-18.35,10.55,5.73,5.58,"tile","#8fa8a0"),
];

