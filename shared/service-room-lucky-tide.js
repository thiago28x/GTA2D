import { serviceRoom, serviceProp as p, zone } from "./service-room-layout.js";
import { LUCKY_TIDE_CASINO } from "./lucky-tide-casino.js";

const PI=Math.PI, width=19.6, depth=11.76;
const deck={x:1.0,z:-2.41,w:13.70,d:6.64,y:2.72};
const stair={x:5.94,z:deck.z+deck.d/2+2.10,w:1.73,d:4.20,h:deck.y};
const upper=(type,x,z,heading=0,extra={})=>p(type,x,z,heading,{
  ...extra,y:deck.y+(extra.y??0),level:"mezzanine",
});

const cabinets=["flamingo","pearl","moon"];
const slots=(points,phase=0)=>points.map(([x,z,heading],i)=>
  p("casinoSlot",x,z,heading,{variant:cabinets[(i+phase)%cabinets.length]}));
const west=slots(Array.from({length:11},(_,i)=>[-9.15,-4.78+i*.88,PI/2]));
const islands=slots([-6.61,-5.79,-4.97,-4.15,-3.33].flatMap(x=>[
  [x,-2.95,PI],[x,-2.13,0],[x,2.52,PI],
]),1);
const east=slots(Array.from({length:5},(_,i)=>[9.11,-4.57+i*.91,-PI/2]),2);

export const luckyTideCasinoRoom=serviceRoom({
  label:LUCKY_TIDE_CASINO.label,
  width,depth,wallHeight:5.33,
  entryX:LUCKY_TIDE_CASINO.canopyX,entryWidth:3.50,
  previewElevation:.88,previewAzimuth:.13,
  style:"casino",
  exterior:{presetKey:"luckyTideCasino"},
  palette:{wall:"#76c3bb",trim:"#28545f",accent:"#dc7488",floor:"#4e3c50",wood:"#745058",textile:"#77526a"},
  mezzanine:{
    ...deck,stairs:stair,stairType:"casinoStair",floorCutaway:true,
    upperRegions:[
      {label:"High Tide Club landing",x:stair.x,z:-.22,y:deck.y},
      {label:"Poker lounge",x:-2.75,z:-2.01,y:deck.y},
      {label:"Card tables",x:3.83,z:-2.12,y:deck.y},
      {label:"Cocktail lounge",x:1.35,z:-.59,y:deck.y},
    ],
  },
  zones:[
    zone(-5.54,-.30,8.10,9.70,"carpet","#4a425e"),
    zone(2.90,-2.41,9.12,6.20,"carpet","#653f55"),
    zone(.91,4.44,5.62,2.73,"tile","#b89284"),
    zone(1.12,3.06,2.60,3.42,"carpet","#76505f"),
    zone(5.96,3.16,2.18,4.62,"carpet","#67445a"),
  ],
  props:[
    ...west,...islands,...east,
    // The middle entrance promenade stays clear; machines face broad aisles.
    p("casinoRouletteTable",-.77,-2.64),
    p("casinoRouletteTable",2.78,-2.64,PI,{color:"#426e6a"}),
    p("casinoRouletteTable",-1.02,1.64,0,{color:"#875669"}),
    p("casinoCrapsTable",6.08,-2.58,0,{color:"#57735e"}),
    p("casinoCashier",2.78,-4.80,0,{w:3.02}),
    p("casinoStool",-6.61,1.66),
    p("casinoStool",-4.97,1.66,0,{color:"#506e80"}),
    p("casinoStool",-8.19,-.43),
    p("casinoStool",-8.19,2.22,0,{color:"#506e80"}),
    p("casinoStool",8.20,-3.63,0,{color:"#506e80"}),
    p("casinoStool",-.78,-1.56,0,{color:"#935b76"}),
    p("casinoStool",3.25,-1.56,0,{color:"#935b76"}),
    p("parlorPalm",-2.36,4.80,0,{h:1.63}),
    p("parlorPalm",3.68,4.88,0,{h:1.63}),
    p("artwork",-7.85,-5.74,0,{y:2.29,w:1.32,h:.71,color:"#e2ae96"}),
    p("casinoMezzanine",deck.x,deck.z,0,{w:deck.w,d:deck.d,y:deck.y,level:"mezzanine",
      railGapX:stair.x-deck.x,railGapW:stair.w+.14}),
    p("casinoStair",stair.x,stair.z,0,{w:stair.w,d:stair.d,h:stair.h}),
    // Posts stop at the deck. Upper props collide only on their own floor.
    p("steelColumn",-5.74,.77,0,{w:.27,d:.27,h:deck.y-.08,color:"#a38475"}),
    p("steelColumn",7.71,.77,0,{w:.27,d:.27,h:deck.y-.08,color:"#a38475"}),
    p("steelColumn",-5.74,-5.46,0,{w:.27,d:.27,h:deck.y-.08,color:"#a38475"}),
    p("steelColumn",7.71,-5.46,0,{w:.27,d:.27,h:deck.y-.08,color:"#a38475"}),
    p("wallSconce",-9.68,-3.37,PI/2,{y:2.48,color:"#ffa897"}),
    p("wallSconce",-9.68,1.63,PI/2,{y:2.48,color:"#ffc79e"}),
    p("wallSconce",9.67,-2.73,-PI/2,{y:2.39,color:"#80ead5"}),
    p("wallSconce",9.67,3.49,-PI/2,{y:2.39,color:"#ffa3b9"}),
    p("wallSconce",2.73,-5.77,0,{y:2.06,color:"#ffce93"}),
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
    upper("wallSconce",-3.92,-5.73,0,{y:1.65,color:"#ffbb99"}),
    upper("wallSconce",.61,-5.73,0,{y:1.65,color:"#ffce98"}),
    upper("wallSconce",5.52,-5.73,0,{y:1.65,color:"#ffd8ad"}),
  ],
  signs:[
    {text:"LUCKY TIDE",x:-.13,z:-5.78,y:2.01,heading:0,w:2.30,h:.45,color:"#f9d0d9"},
    {text:"CASHIER",x:2.78,z:-5.77,y:2.13,heading:0,w:2.24,h:.32,color:"#fff0bb"},
    {text:"SLOTS",x:-9.70,z:.41,y:2.54,heading:PI/2,w:1.54,h:.38,color:"#ffc4d7"},
    {text:"ROULETTE",x:-1.74,z:-5.77,y:1.38,heading:0,w:1.47,h:.26,color:"#a4e7d6"},
    {text:"HIGH TIDE CLUB",x:.94,z:-5.77,y:4.59,heading:0,w:3.36,h:.43,color:"#f9d9a0",level:"mezzanine"},
    {text:"POKER",x:-3.78,z:-5.76,y:4.09,heading:0,w:1.46,h:.31,color:"#ffccdf",level:"mezzanine"},
    {text:"BLACKJACK",x:2.78,z:-5.76,y:4.10,heading:0,w:1.65,h:.28,color:"#a8efdb",level:"mezzanine"},
    {text:"BACCARAT",x:5.74,z:-5.76,y:4.12,heading:0,w:1.58,h:.26,color:"#ffe1b8",level:"mezzanine"},
  ],
  regions:[
    {label:"Valet entrance",x:.95,z:4.01},
    {label:"Slot bank",x:-5.31,z:.03},
    {label:"Roulette pit",x:1.09,z:-.95},
    {label:"Cashier",x:2.79,z:-3.95},
    {label:"Stair foot",x:stair.x,z:5.28},
  ],
});
