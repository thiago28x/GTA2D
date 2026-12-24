import {serviceRoom, serviceProp as prop, segment, zone} from "./service-room-layout.js";

// Redban's existing boat shed is a cramped working compound: 5.2 x 7.6
// warehouse plus its attached office. The interior pocket gives the office
// its own visible corner, with a narrow but continuous service aisle.
export const redbanRoom = serviceRoom({
  label:"Redban Marina & Boatyard",
  width:6.5, depth:8.5, wallHeight:3.15,
  entryX:.77, entryWidth:2.10, previewElevation:.92,
  style:"corrugated",
  palette:{
    wall:"#899e92", trim:"#536469", accent:"#a36442",
    floor:"#777b76", wood:"#8d6847", textile:"#526a63",
  },
  exterior:{presetKey:"redban", siteId:"added-1-house-redban"},
  partitions:[
    segment(.28,-4.25,.28,-1.5),
    segment(.28,-1.5,.99,-1.5),
    segment(2.57,-1.5,3.25,-1.5),
  ],
  zones:[
    zone(-1.79,.71,2.75,4.5,"concrete","#686f6d"),
    zone(1.765,-2.875,2.97,2.75,"wood","#997753"),
  ],
  props:[
    // One recognizable skiff occupying the cradle; clear access on its
    // starboard/service side with working engine fixtures nearby.
    prop("boatCradle",-1.99,.70,0,{color:"#c47e53"}),
    prop("garageMat",-1.87,.70,0,{w:2.43,d:4.13}),
    prop("floorDrain",-.22,.12),
    prop("palletStack",-2.52,3.51,0,{tiers:2}),
    prop("dockCrate",-1.46,3.77,0),
    prop("oilDrum",-2.91,-2.66,0,{color:"#a66343"}),
    prop("plasticTotes",-2.84,-1.91,0,{color:"#59766f",w:.57,d:.47}),
    // Rear fabrication / rigging bench and tall, loaded reusable shelving.
    prop("workbench",-2.36,-3.86,0,{w:1.48,color:"#8a694a"}),
    prop("steelShelf",-.76,-3.86,0,{w:1.46,h:1.92,color:"#667a72"}),
    prop("tackleRack",-3.05,-.21,Math.PI/2,{y:1.39,w:.88,h:1.04,solid:false}),
    prop("workbench",2.88,-.12,-Math.PI/2,{color:"#8e6e51"}),
    prop("steelCabinet",2.96,1.27,-Math.PI/2,{color:"#72847f"}),
    prop("engineStand",2.79,2.42,-Math.PI/2),
    prop("handTruck",2.83,3.57,-Math.PI/2),
    prop("noticeBoard",3.11,-.12,-Math.PI/2,{y:1.88}),
    prop("wallVent",-3.14,-2.00,Math.PI/2,{y:2.36}),
    prop("serviceStrip",-1.62,-4.11,0,{y:2.69}),
    prop("serviceStrip",3.10,.68,-Math.PI/2,{y:2.64}),
    prop("serviceStrip",-3.10,1.31,Math.PI/2,{y:2.64}),
    // Redban's small office: one rough ledger desk, old vinyl chair,
    // paper-filled drawers, and a warm practical lamp on the desktop.
    prop("officeDesk",1.28,-3.76,0,{w:1.35,d:.69,color:"#997251"}),
    prop("officeChair",1.16,-2.86,Math.PI,{color:"#874c3e"}),
    prop("fileCabinet",2.79,-3.89,0,{color:"#73776b"}),
    prop("tableLamp",.83,-3.78,0,{y:.76,color:"#e6b779"}),
    prop("rug",1.97,-2.90,0,{w:1.42,d:1.46,color:"#8e7159"}),
    prop("boatingBoard",1.76,-4.12,0,{y:1.37,w:1.07}),
    prop("snakePlant",2.91,-2.07,0,{color:"#ae835f"}),
    prop("wallSconce",3.10,-2.78,-Math.PI/2,{y:2.03}),
  ],
  signs:[
    {text:"REDBAN BOATYARD",x:-1.52,z:-4.12,y:2.32,heading:0,w:2.80,h:.36},
    {text:"ENGINE SERVICE",x:3.10,z:.10,y:2.40,heading:-Math.PI/2,w:1.52,h:.24},
    {text:"OFFICE",x:1.77,z:-4.11,y:2.41,heading:0,w:1.25,h:.30},
  ],
  regions:[
    {label:"Loading entrance",x:.77,z:3.13},
    {label:"Boat service aisle",x:-.28,z:1.05},
    {label:"Rear rigging bench",x:-1.45,z:-2.75},
    {label:"Engine workbench",x:1.86,z:-.12},
    {label:"Redban office",x:2.17,z:-2.65},
  ],
});
