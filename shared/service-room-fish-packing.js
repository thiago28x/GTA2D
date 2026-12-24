// Citrus Fish Packing. The 9.2 x 5.4m room follows the existing warehouse's
// main shell. A receiving desk occupies the front corner; the back room has
// insulated storage and the main floor contains a working fish-packing bench.
import {serviceRoom,serviceProp as p,segment as wall,zone} from "./service-room-layout.js";

const PI=Math.PI;
export const fishPackingRoom=serviceRoom({
  label:"Citrus Fish Packing Warehouse",
  width:9.2,depth:5.4,wallHeight:2.95,
  entryX:-.95,entryWidth:1.65,previewElevation:.86,
  style:"industrial",
  exterior:{presetKey:"viceFishPacking",siteId:"vk-lot-91"},
  palette:{
    wall:"#929b96",trim:"#39464c",accent:"#477b79",
    floor:"#737c80",wood:"#8d7156",textile:"#778b83",
  },
  zones:[
    zone(-3.1,0,3.0,5.24,"concrete","#85817a"),
    zone(.05,-1.49,3.15,2.34,"tile","#899797"),
    zone(3.23,-1.42,2.62,2.42,"tile","#99a8a9"),
    zone(3.23,1.77,2.62,1.62,"concrete","#8b8274"),
  ],
  // A broad opening separates chilled storage from the packing/loading
  // aisle. Low-cutaway foreground reveals the receiving desk in preview.
  partitions:[
    wall(1.90,-2.7,1.90,-.68),
    wall(1.90,1.02,1.90,2.7),
  ],
  props:[
    // Loading apron: tired shipping pallets, reusable totes and scales.
    p("palletStack",-3.78,-1.82,0,{tiers:3}),
    p("palletStack",-3.78,1.84,PI/2,{tiers:2,color:"#99785e"}),
    p("fishCrates",-2.32,-2.17,0,{color:"#69858a"}),
    p("plasticTotes",-4.13,.12,PI/2,{w:.85,d:.55,h:.88,color:"#647e75"}),
    p("handTruck",-2.65,2.26,PI,{w:.48,d:.46,h:1.07}),

    // Real packing surface, scale, sink and shelf of consumables. Central
    // aisle remains clear from the front apron to both work stations.
    p("steelShelf",-.73,-2.35,0,{w:1.34,d:.52,h:1.90,color:"#737d86"}),
    p("utilitySink",.90,-2.32,0,{w:.90,d:.60,color:"#a7b8b9"}),
    p("packingTable",-.21,-.80,0,{w:1.48,d:.70,h:1.08,variant:"fish"}),
    p("floorDrain",-.20,.06,0,{color:"#46565b"}),
    p("plasticTotes",.20,-2.31,0,{w:.48,d:.52,h:.67,color:"#5c7c78"}),

    // Cool storage and receiving station: cream desk top visually separates
    // office use from the slate blue cold cabinets at the back.
    p("coldCabinet",3.59,-2.25,0,{w:.86,d:.70,h:2.05,color:"#82999e"}),
    p("steelShelf",4.22,-1.12,-PI/2,{w:1.42,d:.47,h:1.88,color:"#758a92"}),
    p("fishCrates",2.49,-2.12,0,{w:.80,d:.72,h:.66,color:"#607f89"}),
    p("officeDesk",3.78,2.16,PI,{w:1.34,d:.64,h:1.12,color:"#a68b6d"}),
    p("officeChair",3.70,1.46,0,{w:.51,d:.51,h:.91,color:"#557478"}),
    p("fileCabinet",4.22,.62,-PI/2,{w:.46,d:.53,h:1.18,color:"#72787b"}),

    // Wall lights, grilles and papers; all integrated with the common catalog.
    p("serviceStrip",-3.20,-2.56,0,{y:2.54}),
    p("serviceStrip",.15,-2.56,0,{y:2.54}),
    p("serviceStrip",3.29,-2.55,0,{y:2.54,w:1.25}),
    p("utilityLamp",4.46,1.90,-PI/2,{y:2.08,color:"#ffdc9f"}),
    p("wallVent",-4.49,-.27,PI/2,{y:2.00,w:.82,h:.45}),
    p("wallVent",4.48,-.42,-PI/2,{y:2.19,w:.66,h:.37}),
    p("noticeBoard",4.46,1.27,-PI/2,{y:1.38,w:.77,h:.56}),
    p("floorDrain",2.68,-1.00,0,{color:"#53646b"}),
  ],
  signs:[
    {text:"RECEIVING",x:-3.20,z:-2.60,y:2.14,heading:0,w:1.54,h:.26,color:"#d8c99e"},
    {text:"CITRUS FISH",x:.04,z:-2.60,y:2.13,heading:0,w:1.78,h:.28,color:"#e5eedd"},
    {text:"COLD ROOM",x:3.32,z:-2.60,y:2.19,heading:0,w:1.65,h:.25,color:"#c4e5e4"},
    {text:"OFFICE",x:4.48,z:1.95,y:2.39,heading:-PI/2,w:.84,h:.23,color:"#e4d3af"},
  ],
  regions:[
    {label:"Loading aisle",x:-2.16,z:.85},
    {label:"Packing bench",x:-.20,z:.35},
    {label:"Cold storage",x:3.1,z:-.55},
    {label:"Receiving desk",x:2.60,z:1.60},
  ],
});
