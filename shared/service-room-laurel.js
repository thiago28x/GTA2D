// Laurel Bay's street-front hotel lobby is a small 1930s coastal reception,
// not a generic apartment. The staff linen/receiving nook reuses industrial
// furniture; the passenger arrival area stays open in front of reception.
import {serviceRoom,serviceProp as p,segment as wall,zone} from "./service-room-layout.js";

const cream="#f0dfc4", teal="#326d67", brass="#c5a16b", coral="#c2786a";
const stone="#c9b79c", green="#6c9990", walnut="#7c5140";

export const laurelRoom=serviceRoom({
  label:"Laurel Bay Art Deco Hotel · Lobby",
  width:11.4, depth:7.1, wallHeight:3.08, entryX:1.10, entryWidth:1.82,
  previewElevation:.86, style:"hotel",
  palette:{
    wall:cream, trim:brass, accent:teal, floor:stone, wood:walnut,
    textile:coral, floorTile:stone, floorCarpet:"#7d9d91",
  },
  exterior:{presetKey:"colony_deco_street",siteId:"laurel-inn"},
  // A discreet linen room; only the short return wall and split frontage.
  // Full-size 1.4m doorway, usable from the lobby's service aisle.
  partitions:[
    wall(3.42,-3.55,3.42,-1.40),
    wall(3.42,-1.40,4.03,-1.40),
    wall(5.46,-1.40,5.70,-1.40),
  ],
  zones:[
    // Decorative dark perimeter band and pale terrazzo center.
    zone(0,0,11.38,7.08,"tile","#487470"),
    zone(0,0,10.88,6.57,"tile","#c9b79c"),
    zone(0,0,10.61,6.30,"tile","#decab0"),
    // Framed lounge carpet and an illuminated corridor toward reception.
    zone(-3.22,-.93,4.53,4.79,"carpet","#648e83"),
    zone(-3.22,-.93,4.28,4.54,"carpet","#abc1ad"),
    zone(-3.22,-.93,4.02,4.28,"carpet","#688f84"),
    zone(1.10,1.64,2.0,2.87,"tile","#50817a"),
    zone(1.10,1.64,1.78,2.87,"tile","#e4d3bd"),
    // Stockroom floor is practical, worn concrete instead of the public
    // tilework: the distinct finish helps it read through the cutaway.
    zone(4.56,-2.46,2.25,2.06,"concrete","#858f8b"),
  ],
  props:[
    // The lounge: rich, muted salmon upholstery, warm brass and sea glass.
    p("sofa",-3.16,-2.88,0,{w:2.28,color:coral}),
    p("loungeChair",-4.98,-.67,Math.PI/2,{color:"#397b71"}),
    p("loungeChair",-1.30,-.67,-Math.PI/2,{color:"#397b71"}),
    p("coffeeTable",-3.16,-1.20,0,{w:1.08,d:.52,color:"#ac875f"}),
    p("floorLamp",-4.72,-2.89,0,{color:"#e3b76e"}),
    p("floorLamp",-1.58,-2.89,0,{color:"#e3b76e"}),
    p("artwork",-3.15,-3.44,0,{w:1.18,h:.76,y:1.34,color:"#8f9b7b"}),
    p("entryBench",-3.70,3.06,Math.PI,{w:1.62,d:.36,color:"#bf8a70"}),
    p("parlorPalm",-5.06,2.88,0,{color:"#729e79"}),
    p("parlorPalm",2.91,2.97,0,{color:"#729e79"}),
    p("hotelReception",1.60,-.65,0,{color:teal}),
    p("officeChair",1.60,-1.62,Math.PI,{color:"#6a756b"}),
    p("fileCabinet",.35,-3.12,0,{color:"#6f8276"}),
    p("noticeBoard",1.78,-3.39,0,{y:1.10}),
    p("wallSconce",-.56,-3.40,0,{y:1.72,color:"#ffd5a6"}),
    p("wallSconce",2.75,-3.40,0,{y:1.72,color:"#ffd5a6"}),
    p("wallSconce",-5.56,1.48,Math.PI/2,{y:1.48,color:"#ffd5a6"}),
    p("wallSconce",5.54,1.18,-Math.PI/2,{y:1.48,color:"#ffd5a6"}),
    p("luggageCart",4.99,2.73,-Math.PI/2,{color:brass}),
    p("plant",5.18,.22,-Math.PI/2),
    // Staff hardware is shared with the packing warehouse and boatyard.
    // Different paint and linen-coloured stock make this an actual hotel
    // receiving/storage space instead of a garage full of automotive parts.
    p("steelShelf",4.56,-3.19,0,{w:1.68,d:.48,color:"#a3a69c",variant:"linen"}),
    p("plasticTotes",3.91,-2.24,Math.PI/2,{w:.54,d:.42,h:.56,color:"#8da39b"}),
    p("serviceStrip",4.57,-3.39,0,{w:1.22,y:2.32}),
    p("noticeBoard",5.55,-2.55,-Math.PI/2,{w:.81,h:.54,y:1.27}),
  ],
  signs:[
    {text:"LAUREL BAY",x:1.13,z:-3.43,y:2.60,heading:0,w:3.08,h:.37},
    {text:"RECEPTION",x:1.13,z:-3.41,y:2.16,heading:0,w:1.85,h:.26},
    {text:"GUEST LOUNGE",x:-3.16,z:-3.43,y:2.60,heading:0,w:2.60,h:.25},
    {text:"LINEN",x:4.66,z:-3.42,y:2.83,heading:0,w:1.20,h:.22},
  ],
  regions:[
    {label:"Arrival / vestibule",x:1.10,z:2.46},
    {label:"Reception guest approach",x:1.15,z:.50},
    {label:"Guest lounge",x:-3.16,z:.48},
    {label:"Luggage approach",x:4.12,z:2.70},
    {label:"Reception staff aisle",x:.35,z:-2.25},
    {label:"Staff receiving / linen",x:4.73,z:-2.32},
  ],
});
