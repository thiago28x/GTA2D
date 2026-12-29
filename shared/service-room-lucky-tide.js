import { serviceRoom, serviceProp as p, segment as wall, zone } from "./service-room-layout.js";
import { LUCKY_TIDE_CASINO } from "./lucky-tide-casino.js";

const PI=Math.PI, width=32, depth=22;
const deck={x:0,z:-4.95,w:22,d:11.70,y:2.72};
const stair={x:5.94,z:deck.z+deck.d/2+2.10,w:1.73,d:4.20,h:deck.y};
const upper=(type,x,z,heading=0,extra={})=>p(type,x,z,heading,{
  ...extra,y:deck.y+(extra.y??0),level:"mezzanine",
});

const cabinets=["flamingo","pearl","moon"];
const slots=(slotBank,points,phase=0)=>points.map(([x,z,heading],i)=>
  p("casinoSlot",x,z,heading,{slotBank,variant:cabinets[(i+phase)%cabinets.length],h:[1.63,1.53,1.80][(i+phase)%cabinets.length]}));
const west=slots("tidepool",Array.from({length:11},(_,i)=>[-9.15,-4.78+i*.88,PI/2]));
const islands=slots("island",[-6.61,-5.79,-4.97,-4.15,-3.33].flatMap(x=>[
  [x,-2.95,PI],[x,-2.13,0],[x,2.52,PI],
]),1);
const east=slots("pearl",Array.from({length:5},(_,i)=>[9.11,-4.57+i*.91,-PI/2]),2);

// The footprint widens as a private interior; the exterior entrance and stair
// landing stay centered on the same positions. All partition gaps are walkable.
const southSlots=slots("moon",Array.from({length:9},(_,i)=>[-13.38+i*.92,9.50,PI]),1);
const divider=(x1,z1,x2,z2,finish="teal",level)=>wall(x1,z1,x2,z2,{
  finish,height:finish==="stall"?1.72:2.29,...(level?{level}:{}),
});
const staffWalls=[
  divider(-16,-6.31,-11.40,-6.31,"service"),
  divider(-16,-2.68,-11.40,-2.68,"service"),
  ...[[-11,-9.31],[-7.89,-5.25],[-3.83,-2.68]].map(([a,b])=>divider(-11.40,a,-11.40,b,"service")),
];
const bathWalls=[
  divider(10.65,-8.40,16,-8.40,"bath"),
  divider(10.65,-2.40,16,-2.40,"bath"),
  divider(10.65,-8.40,10.65,-4.27,"bath"),
  divider(10.65,-2.83,10.65,-2.40,"bath"),
  ...[12.45,14.18].map(x=>divider(x,-8.34,x,-6.21,"stall")),
  ...[10.78,12.56,14.29].map(x=>divider(x,-6.21,x+.45,-6.21,"stall")),
];
const pokerRooms=[
  {label:"Pearl Room",x:-7.20,min:-10.79,max:-3.60,color:"#65969a",light:"#ffcd97"},
  {label:"Coral Room",x:0,min:-3.60,max:3.60,color:"#986383",light:"#ffb1c7"},
  {label:"Moon Room",x:7.20,min:3.60,max:10.79,color:"#5e7894",light:"#99dfda"},
];
// Visibility is authored separately from collision and routines. Only the
// staff suites can drop the far public wing, and only at a pulled-back view.
const viewRooms=[
  {id:"cleaning",level:"ground",minX:-16,maxX:-11.40,minZ:-11,maxZ:-6.31,ceiling:2.33,perimeter:"left",
    far:[{minX:5.7,maxX:16,minZ:-11,maxZ:11}],surface:"#8e8a8c"},
  {id:"supplies",level:"ground",minX:-16,maxX:-11.40,minZ:-6.31,maxZ:-2.68,ceiling:2.33,perimeter:"left",
    far:[{minX:5.7,maxX:16,minZ:-11,maxZ:11}],surface:"#9d9090"},
  {id:"restroom",level:"ground",minX:10.65,maxX:16,minZ:-8.40,maxZ:-2.40,ceiling:2.33,perimeter:"right",
    surface:"#b8c7bd"},
  ...pokerRooms.map((r,i)=>({id:["pearl","coral","moon"][i],level:"mezzanine",
    minX:r.min,maxX:r.max,minZ:-10.79,maxZ:-6.40,ceiling:deck.y+2.33,
    collection:"private-poker",surface:["#8293a7","#a9869d","#879eb0"][i]})),
];
const pokerWall=(x1,z1,x2,z2)=>divider(x1,z1,x2,z2,"poker","mezzanine");
const pokerWalls=[
  ...[-10.79,-3.60,3.60,10.79].map(x=>pokerWall(x,-10.79,x,-6.40)),
  pokerWall(-10.79,-10.79,10.79,-10.79),
  ...pokerRooms.flatMap(({min,max,x})=>[pokerWall(min,-6.40,x-.77,-6.40),pokerWall(x+.77,-6.40,max,-6.40)]),
];
const sign=(text,x,z,y,heading,w,color)=>({text,x,z,y,heading,w,h:.31,color});
const privatePokerSigns=pokerRooms.map(({label,x,light})=>({
  ...sign(label.toUpperCase(),x-1.58,-6.36,deck.y+1.98,0,1.48,light),
  level:"mezzanine",
}));
const sconce=(make,x,z,heading,y,color,radius=2.75,strength=.84)=>make("wallSconce",x,z,heading,{
  y,color,light:{y:.24,radius,strength,color,forward:.09,halo:[.64,.36]},
});
const pendant=(make,x,z,color="#ffc179",reach=3.15)=>make("casinoPendant",x,z,0,{
  y:2.23,color,light:{y:.04,radius:reach,strength:1.13,color,floorRadius:reach*.94,floorPower:.43,halo:[.89,.46]},
});
const uplight=(make,x,z,color="#57e6bd")=>make("casinoUplight",x,z,0,{
  color,light:{y:.119,radius:1.97,strength:.91,color,floorPower:.32,halo:[.55,.38]},
});
const groundLamps=[
  ...[-1,1].map(side=>p("casinoLantern",LUCKY_TIDE_CASINO.canopyX+side*1.64,10.32,0,{
    color:"#ffb367",light:{y:.204,radius:2.60,strength:1.15,color:"#ffae61",floorPower:.47,halo:[.91,.47]},
  })),
  ...[[-2.36,4.80],[3.68,4.88],[8.85,8.76],[14.83,4.68]].map(([x,z])=>uplight(p,x-.30,z+.18)),
  pendant(p,-.77,-2.64),
  pendant(p,2.78,-2.64,"#ffd192"),
  pendant(p,-1.02,1.64,"#ffb473",2.85),
  pendant(p,6.08,-2.58,"#ffc18a"),
  pendant(p,-5.65,-7.25,"#ffbf75"),
  pendant(p,6.86,-7.32,"#ffce87"),
  pendant(p,-5.48,6.46,"#ffc68d",3.48),
  pendant(p,2.78,-9.40,"#ffc783"),
  pendant(p,13.40,6.65,"#ffab80",2.88),
  pendant(p,13.40,8.94,"#f9aa92",2.71),
  ...[-8.22,-4.12,.18,5.07,9.44].map((z,i)=>sconce(p,-15.86,z,PI/2,i<2?1.75:2.05,i%2?"#82deda":"#ffc48d")),
  ...[-7.36,-4.98,-.24,4.41,8.96].map((z,i)=>sconce(p,15.86,z,-PI/2,i<2?1.76:2.00,i%2?"#f9b0cc":"#8de4d6")),
  ...[-8.1,-4.5,-1.0,3.7,8.0].map((x,i)=>sconce(p,x,-10.86,0,2.04,i%2?"#fbb3c9":"#ffcc98")),
  ...[[-10.5,-3.15,"#ffca98"],[-7.75,4.23,"#f7a9ce"],[-3.1,8.3,"#ffcb9e"],[4.19,6.83,"#ffd49e"],
       [7.88,-4.01,"#a2e6d5"],[10.02,3.05,"#ffb1cf"],[4.35,-7.51,"#ffbe93"]]
    .map(([x,z,color])=>p("floorLamp",x,z,0,{color,light:{y:1.42,radius:3.03,strength:.86,color}})),
];
const supportRooms=[
  p("steelShelf",-14.65,-10.45,0,{color:"#72847b"}),
  p("storageShelf",-15.53,-8.88,PI/2),
  p("utilitySink",-13.04,-10.46),
  p("serviceCart",-13.32,-6.87,0,{color:"#879284"}),
  p("floorDrain",-13.79,-8.22),
  p("noticeBoard",-13.20,-10.86,0,{y:1.42}),
  p("steelCabinet",-14.83,-5.73,0),
  p("storageShelf",-15.54,-4.36,PI/2),
  p("plasticTotes",-13.26,-5.78),
  p("handTruck",-15.29,-3.27),
  ...[-8.62,-4.43].map(z=>p("serviceStrip",-14.00,z,0,{y:2.06,color:"#cdede7"})),
  ...[11.60,13.31,15.02].map(x=>p("toilet",x,-7.86,0)),
  ...[-5.40,-4.34,-3.29].map(z=>p("vanity",15.59,z,-PI/2,{color:"#b4d1cd"})),
  p("entryBench",13.48,-2.77,PI,{color:"#789f9b"}),
  p("floorDrain",13.42,-5.87),
  p("serviceStrip",13.12,-5.79,0,{y:2.06,color:"#d5f2e7"}),
];
const privatePokerFurniture=pokerRooms.flatMap(({x,color,light})=>[
  upper("casinoPokerTable",x,-8.54,0,{color}),
  pendant((type,lx,lz,rot,extra)=>upper(type,lx,lz,rot,{...extra,y:1.91}),x,-8.54,"#ffd494",2.86),
  ...[-.74,.74].flatMap((dx)=>[-1.09,1.09].map(dz=>upper("casinoStool",x+dx,-8.54+dz,0,{color:"#8f5d7b"}))),
  ...[-1.50,1.50].map(dx=>upper("casinoStool",x+dx,-8.54,0,{color:"#a67086"})),
  upper("coffeeTable",x-2.21,-9.99,0,{w:.96,color:"#997674"}),
  upper("tableLamp",x-2.21,-9.99,0,{y:.39,color:light,light:{y:.46,radius:2.94,strength:.96,color:light}}),
  upper("loungeChair",x+2.34,-9.80,-PI/2,{color}),
  sconce(upper,x+.95,-10.64,0,1.67,light,2.90,1.06),
]);
const upperLamps=[
  pendant(upper,-4.08,-3.69,"#ffc684"),
  pendant(upper,-1.02,-3.69,"#f9b78f"),
  pendant(upper,2.21,-3.74,"#ffcf8d"),
  pendant(upper,5.70,-3.75,"#ffc28e"),
  uplight(upper,3.26,.57),
  uplight(upper,-5.70,.60,"#6dd5e4"),
  ...[-8.13,-3.77,2.08,8.93].map((x,i)=>sconce(upper,x,-6.23,0,1.67,i%2?"#9ee1d8":"#ffd3a5")),
  ...[[-8.86,-1.43,"#ffbc95"],[-1.72,-1.82,"#fcc6d4"],[3.19,-2.26,"#aee9d6"],[8.42,-1.80,"#ffc8a2"]]
    .map(([x,z,color])=>upper("floorLamp",x,z,0,{color,light:{y:1.42,radius:2.94,strength:.84,color}})),
];

export const luckyTideCasinoRoom=serviceRoom({
  label:LUCKY_TIDE_CASINO.label,
  width,depth,wallHeight:5.33,
  entryX:LUCKY_TIDE_CASINO.canopyX,entryWidth:3.50,
  previewElevation:.88,previewAzimuth:.13,
  style:"casino",
  roomFocus:{rooms:viewRooms,farCamera:8.6},
  exterior:{presetKey:"luckyTideCasino"},
  palette:{wall:"#76c3bb",trim:"#28545f",accent:"#dc7488",floor:"#4e3c50",wood:"#745058",textile:"#77526a"},
  mezzanine:{
    ...deck,stairs:stair,stairType:"casinoStair",floorCutaway:true,
    floorColor:"#57445f",floorZones:pokerRooms.map((r,i)=>zone(r.x,-8.59,7.04,4.27,"carpet",["#485971","#654456","#3e505f"][i])),
    upperRegions:[
      {label:"High Tide Club landing",x:stair.x,z:-.22,y:deck.y},
      {label:"Poker lounge",x:-2.75,z:-2.01,y:deck.y},
      {label:"Card tables",x:3.83,z:-2.12,y:deck.y},
      {label:"Cocktail lounge",x:1.35,z:-.59,y:deck.y},
      ...pokerRooms.map(r=>({label:r.label,x:r.x,z:-7.28,y:deck.y})),
    ],
  },
  partitions:[...staffWalls,...bathWalls,...pokerWalls],
  zones:[
    zone(-5.54,-.30,8.10,9.70,"carpet","#4a425e"),
    zone(2.90,-2.41,9.12,6.20,"carpet","#653f55"),
    zone(.91,4.44,5.62,2.73,"tile","#b89284"),
    zone(1.12,3.06,2.60,3.42,"carpet","#76505f"),
    zone(5.96,3.16,2.18,4.62,"carpet","#67445a"),
    zone(1.05,7.86,6.1,6.20,"tile","#ad928d"),
    zone(-5.6,6.1,9.6,6.15,"carpet","#554660"),
    zone(-4.40,-8.11,12.8,4.70,"carpet","#4b4055"),
    zone(13.33,-5.40,5.35,6.0,"tile","#7da8a7"),
    zone(-13.70,-8.62,4.6,4.65,"tile","#7c8784"),
    zone(-13.70,-4.50,4.6,3.60,"tile","#748381"),
    zone(12.3,6.62,6.8,6.1,"carpet","#684760"),
  ],
  props:[
    ...west,...islands,...east,...southSlots,
    p("casinoRouletteTable",-5.65,-7.25,0,{color:"#42756d"}),
    p("casinoCrapsTable",6.86,-7.32,PI,{color:"#6a526a"}),
    p("casinoBlackjackTable",-3.65,6.46,PI,{color:"#42736d"}),
    p("casinoBlackjackTable",-7.12,6.46,PI,{color:"#805c74"}),
    p("sofa",14.72,6.65,-PI/2,{color:"#a05a77"}),
    p("sofa",14.72,8.94,-PI/2,{color:"#a05a77"}),
    p("coffeeTable",13.44,6.65,PI/2,{color:"#976d71"}),
    p("coffeeTable",13.44,8.94,PI/2,{color:"#976d71"}),
    p("parlorPalm",14.83,4.68,0,{h:1.68}),
    p("parlorPalm",8.85,8.76,0,{h:1.68}),
    // The middle entrance promenade stays clear; machines face broad aisles.
    p("casinoRouletteTable",-.77,-2.64),
    p("casinoRouletteTable",2.78,-2.64,PI,{color:"#426e6a"}),
    p("casinoRouletteTable",-1.02,1.64,0,{color:"#875669"}),
    p("casinoCrapsTable",6.08,-2.58,0,{color:"#57735e"}),
    p("casinoCashier",2.78,-9.62,0,{w:3.55}),
    p("casinoStool",-6.61,1.66),
    p("casinoStool",-4.97,1.66,0,{color:"#506e80"}),
    p("casinoStool",-8.19,-.43),
    p("casinoStool",-8.19,2.22,0,{color:"#506e80"}),
    p("casinoStool",8.20,-3.63,0,{color:"#506e80"}),
    p("casinoStool",-.78,-1.56,0,{color:"#935b76"}),
    p("casinoStool",3.25,-1.56,0,{color:"#935b76"}),
    p("parlorPalm",-2.36,4.80,0,{h:1.63}),
    p("parlorPalm",3.68,4.88,0,{h:1.63}),
    p("artwork",-7.85,-10.86,0,{y:2.29,w:1.32,h:.71,color:"#e2ae96"}),
    p("casinoMezzanine",deck.x,deck.z,0,{w:deck.w,d:deck.d,y:deck.y,level:"mezzanine",
      railGapX:stair.x-deck.x,railGapW:stair.w+.14}),
    p("casinoStair",stair.x,stair.z,0,{w:stair.w,d:stair.d,h:stair.h}),
    // Posts stop at the deck. Upper props collide only on their own floor.
    p("steelColumn",-10.76,.77,0,{w:.27,d:.27,h:deck.y-.08,color:"#a38475"}),
    p("steelColumn",10.76,.77,0,{w:.27,d:.27,h:deck.y-.08,color:"#a38475"}),
    p("steelColumn",-10.76,-10.52,0,{w:.27,d:.27,h:deck.y-.08,color:"#a38475"}),
    p("steelColumn",10.76,-10.52,0,{w:.27,d:.27,h:deck.y-.08,color:"#a38475"}),
    ...groundLamps,
    ...supportRooms,
    // High Tide Club: poker in the west, card pits in the east, and a
    // listening lounge on the rail. Leave the stair arrival in open space.
    upper("casinoPokerTable",-4.08,-3.69,0,{color:"#50707a"}),
    upper("casinoPokerTable",-1.02,-3.69,0,{color:"#745471"}),
    upper("casinoBlackjackTable",2.21,-3.74,0,{color:"#426e63"}),
    upper("casinoBaccaratTable",5.70,-3.75,0,{color:"#477471"}),
    upper("casinoBlackjackTable",-4.16,-.83,PI,{color:"#725166"}),
    upper("casinoStool",-4.08,-4.86,0,{color:"#7f546e"}),
    upper("casinoStool",-.97,-4.86,0,{color:"#7f546e"}),
    upper("casinoStool",2.21,-4.87,0,{color:"#7f546e"}),
    upper("casinoStool",5.70,-4.88,0,{color:"#7f546e"}),
    upper("sofa",.68,.17,PI,{w:2.65,color:"#915978"}),
    upper("coffeeTable",.68,-.75,0,{w:1.22,color:"#96746d"}),
    upper("casinoChips",.68,-.75,0,{y:.385}),
    upper("loungeChair",2.49,-.20,-PI/2,{color:"#5e7784"}),
    upper("parlorPalm",3.54,.43,0,{h:1.44}),
    upper("parlorPalm",-5.42,.45,0,{h:1.44}),
    ...privatePokerFurniture,
    ...upperLamps,
  ],
  signs:[
    ...privatePokerSigns,
    sign("RESTROOM",10.55,-4.98,2.19,-PI/2,1.48,"#c4eadd"),
    sign("CLEANING", -11.32,-9.95,2.13,PI/2,1.12,"#f4deac"),
    sign("SUPPLIES", -11.32,-5.49,2.13,PI/2,1.12,"#f4deac"),
    sign("COCKTAIL LOUNGE",15.84,7.74,2.15,-PI/2,2.45,"#ffb3d3"),
    {text:"LUCKY TIDE",x:-.13,z:-10.88,y:2.01,heading:0,w:2.30,h:.45,color:"#f9d0d9"},
    {text:"CASHIER",x:2.78,z:-10.88,y:2.13,heading:0,w:2.24,h:.32,color:"#fff0bb"},
    {text:"SLOTS",x:-15.87,z:.41,y:2.54,heading:PI/2,w:1.54,h:.38,color:"#ffc4d7"},
    {text:"ROULETTE",x:-5.48,z:-10.88,y:1.38,heading:0,w:1.47,h:.26,color:"#a4e7d6"},
    {text:"HIGH TIDE CLUB",x:.94,z:-10.88,y:4.82,heading:0,w:3.36,h:.43,color:"#f9d9a0",level:"mezzanine"},
  ],
  regions:[
    {label:"Valet entrance",x:LUCKY_TIDE_CASINO.canopyX,z:9.45},
    {label:"Restroom",x:12.46,z:-4.15},
    {label:"Janitor corridor",x:-10.38,z:-6.10},
    {label:"Guest lounge",x:12.38,z:7.38},
    {label:"Slot bank",x:-5.31,z:.03},
    {label:"Roulette pit",x:1.09,z:-.95},
    {label:"Cashier",x:2.79,z:-8.40},
    {label:"Stair foot",x:stair.x,z:5.28},
  ],
});
