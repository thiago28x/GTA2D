import {serviceRoom, serviceProp as prop, zone} from "./service-room-layout.js";

// Expanded art-only warehouse pocket. The existing exterior on Vice Key is
// deliberately unchanged until the location author picks a matching shell.
// Floor 166.1 m² (previously 55.25); double-height 5.67 m. The upper deck is
// explicit metadata and model geometry, not an extra ground collision layer.
const width=11.3,depth=14.7,height=5.67,deckY=2.745;
const deck={x:2.72,z:-4.78,w:5.30,d:4.60,y:deckY};
const stairDepth=4.275;
const stair={x:4.50,z:deck.z+deck.d/2+stairDepth/2,w:1.45,d:stairDepth,h:deckY,heading:0};
const upper=(type,x,z,heading=0,extra={})=>prop(type,x,z,heading,{...extra,y:deckY+(extra.y??0),level:"mezzanine"});

export const redbanRoom = serviceRoom({
  label:"Redban Marina & Boatyard",
  width,depth,wallHeight:height,entryX:.15,entryWidth:3.35,
  previewElevation:.78,previewAzimuth:.37,
  style:"corrugated",
  palette:{wall:"#778b81",trim:"#3d4c50",accent:"#a16442",
    floor:"#787b74",wood:"#8d6847",textile:"#526a63"},
  exterior:{presetKey:"redban",siteId:"added-1-house-redban"},
  mezzanine:{
    ...deck,stairs:stair,
    // A shared walkable platform with local target anchors; the preview
    // uses the existing stilt-deck movement contract, not mission logic.
    upperRegions:[{label:"Redban office",x:4.27,z:-5.05,y:deckY},
                  {label:"Mezzanine landing",x:4.50,z:-3.05,y:deckY}],
  },
  zones:[
    zone(-4.02,-.65,2.75,4.8,"concrete","#6b736c"),
    zone(deck.x,deck.z,deck.w,deck.d,"concrete","#666b65"),
    zone(-2.1,-5.4,3.3,3.2,"concrete","#737d73"),
  ],
  props:[
    // Full-height exposed steelwork and two girders. The tall clear center
    // reads as a working boat hangar, not a residential cutaway.
    ...[[-3.65,-3.75],[5.33,-3.75],[-3.65,2.70],[3.65,2.70]].map(([x,z])=>
      prop("steelColumn",x,z,0,{h:height-.16,color:"#48595b"})),
    prop("steelGirder",.84,-3.75,0,{w:9.46,y:height-.38,level:"overhead",color:"#425151"}),
    prop("steelGirder",0,2.70,0,{w:7.78,y:height-.38,level:"overhead",color:"#425151"}),
    // Deck front supports and actual staircase. Deck is raised, and its
    // furniture must not affect the shared ground-level movement.
    prop("steelColumn",.27,-2.58,0,{w:.34,d:.34,h:deckY-.25,color:"#536563"}),
    prop("steelColumn",5.14,-2.58,0,{w:.34,d:.34,h:deckY-.25,color:"#536563"}),
    prop("steelColumn",.27,-6.92,0,{w:.34,d:.34,h:deckY-.25,color:"#536563"}),
    prop("mezzanineDeck",deck.x,deck.z,0,{w:deck.w,d:deck.d,y:deckY,level:"mezzanine",
      railGapX:stair.x-deck.x,railGapW:stair.w+.15,color:"#586c6a"}),
    prop("steelStair",stair.x,stair.z,0,{w:stair.w,d:stair.d,h:stair.h,color:"#647675"}),

    // Marine assembly and ordinary warehouse storage, reused catalog pieces.
    prop("boatCradle",-4.12,-.85,0,{color:"#bd744b",w:1.78,d:3.95,h:1.38}),
    prop("garageMat",-4.05,-.85,0,{w:2.52,d:4.45}),
    prop("palletStack",-4.65,5.55,0,{w:1.68,d:1.48,h:3.18,tiers:6,variant:108}),
    prop("palletStack",-1.75,4.75,Math.PI/2,{w:1.72,d:1.35,h:2.72,tiers:5,variant:804}),
    prop("palletStack",-1.9,-5.70,0,{w:1.70,d:1.52,h:3.37,tiers:6,variant:31}),
    prop("palletStack",-4.52,-5.8,0,{w:1.62,d:1.40,h:2.72,tiers:5,variant:19}),
    prop("palletStack",1.23,-5.78,0,{w:1.35,d:1.26,h:2.20,tiers:4,variant:12}),
    prop("palletStack",2.28,5.90,0,{w:1.58,d:1.32,h:2.63,tiers:5,variant:62}),
    prop("steelShelf",-3.00,-6.93,0,{w:1.72,h:2.1,color:"#62756d"}),
    prop("steelShelf",4.85,-6.72,0,{w:1.12,h:2.0,color:"#6c7c75",variant:2}),
    prop("workbench",-5.25,-3.36,Math.PI/2,{color:"#8a694a",w:1.62}),
    prop("workbench",5.25,4.28,-Math.PI/2,{color:"#8e6e51"}),
    prop("engineStand",4.91,5.70,-Math.PI/2),
    prop("plasticTotes",-5.04,3.64,0,{color:"#567b75"}),
    prop("dockCrate",-3.50,6.75,0),
    prop("handTruck",3.85,6.69,0),
    prop("oilDrum",-5.21,-4.63,0,{color:"#a66343"}),
    prop("oilDrum",4.85,-4.20,0,{color:"#5e7474"}),
    prop("floorDrain",-1.24,.98,0),
    prop("floorDrain",1.28,-3.18,0),
    // Lower and upper wall lighting; no roof geometry masking the open room.
    prop("serviceStrip",-2.6,-7.19,0,{y:height-1.4,w:2.1}),
    prop("serviceStrip",2.14,-7.19,0,{y:height-.71,w:1.85}),
    prop("serviceStrip",-5.49,-.2,Math.PI/2,{y:height-1.70,w:1.75}),
    prop("serviceStrip",5.49,2.95,-Math.PI/2,{y:height-1.70,w:1.65}),
    prop("serviceStrip",2.1,-7.19,0,{y:deckY-.63,w:1.4}),
    prop("wallVent",-5.51,-2.22,Math.PI/2,{y:height-1.31,w:1.1}),
    prop("wallVent",5.51,4.52,-Math.PI/2,{y:height-1.32,w:1.1}),
    prop("shutterPanel",-2.22,-7.23,0,{w:3.13,h:3.50,color:"#637471"}),
    prop("noticeBoard",5.50,4.30,-Math.PI/2,{y:1.88}),
    // Real office furniture, all sitting on the elevated deck; the rug,
    // timber desk and warm practical lamp contrast with the cool hangar.
    upper("officeDesk",3.20,-6.25,0,{w:1.55,d:.73,color:"#997251"}),
    upper("officeChair",3.15,-5.28,Math.PI,{color:"#874c3e"}),
    upper("fileCabinet",4.85,-6.74,0,{color:"#73776b"}),
    upper("tableLamp",2.76,-6.28,0,{y:.80,color:"#e6b779"}),
    upper("rug",3.21,-5.32,0,{w:2.0,d:1.98,color:"#8e7159"}),
    upper("boatingBoard",3.10,-7.19,0,{y:1.42,w:1.34}),
    upper("snakePlant",.81,-6.54,0,{color:"#ae835f"}),
    upper("loungeChair",.91,-4.39,Math.PI/2,{color:"#55746e"}),
    upper("wallSconce",5.49,-5.47,-Math.PI/2,{y:1.62}),
  ],
  signs:[
    {text:"REDBAN BOATYARD",x:-1.55,z:-7.20,y:height-.93,heading:0,w:3.65,h:.48},
    {text:"MARINE SERVICE",x:-5.49,z:-3.4,y:3.55,heading:Math.PI/2,w:2.02,h:.31},
    {text:"OFFICE",x:3.95,z:-7.19,y:deckY+2.22,heading:0,w:1.55,h:.35},
    {text:"STORE & PARTS",x:2.2,z:-7.20,y:deckY-.90,heading:0,w:1.83,h:.26},
  ],
  regions:[
    {label:"Loading entrance",x:.15,z:6.05},
    {label:"Main hangar",x:0,z:1.2},
    {label:"Boat work area",x:-2.4,z:-.85},
    {label:"Rear storage",x:-.6,z:-5.15},
    {label:"Lower parts room",x:3.35,z:-5.05},
    {label:"Stair foot",x:stair.x,z:stair.z+stair.d/2+.64},
  ],
});
