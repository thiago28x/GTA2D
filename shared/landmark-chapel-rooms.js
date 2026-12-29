import {serviceRoom,serviceProp as p,segment as wall,zone} from "./service-room-layout.js";

const PI=Math.PI;
const width=21.80,depth=23.60,hw=width/2,hd=depth/2;
const spot=(kind,x=0,z=0,heading=0,extra={})=>({kind,x,z,heading,...extra});
const action=(kind,x,z,heading=0,extra={})=>p("landmarkActivity",x,z,heading,{spots:[spot(kind,0,0,0,extra)]});
const divide=(x1,z1,x2,z2,finish="service",height=2.40)=>wall(x1,z1,x2,z2,{finish,height});
const sign=(text,x,z,y,heading,w)=>({text,x,z,y,heading,w,h:.28,color:"#f3d9b2",face:"oldStyleSerif"});
const lamp=(x,z,y,color="#ffdcad",radius=2.92,strength=.87)=>p("chapelHangingLantern",x,z,0,{
  y,color,light:{y:.20,radius,strength,color,halo:[.52,.27],floorPower:.32},
});
const seat=(kind,x)=>spot(kind,x,.084,0,{seat:.46});
const pews=[];
for(let r=0;r<7;r++)for(const s of [-1,1]){
  pews.push(p("chapelPew",s*3.30,-4.36+r*1.36,PI,{
    w:4.18,color:r%3?"#9a7457":"#966c53",
    spots:[seat("pray",-1.26),seat(r%2?"read":"watch",0),seat("pray",1.26)],
  }));
}
const aisles=[];
for(const s of [-1,1]){
  for(const z of [-4.97,-1.40,2.17,5.74]) {
    aisles.push(p("chapelArcadeColumn",s*6.19,z,0,{color:"#d2b79c"}));
  }
  for(const z of [-3.185,.385,3.955])
    aisles.push(p("chapelArcadeArch",s*6.19,z,PI/2,{y:2.47,color:"#e3c7a2"}));
}
const glassWindows=[];
for(const s of [-1,1])for(const [i,z] of [-4.79,-1.65,1.48,4.81,7.93].entries()){
  const color=["#b79bb6","#8fbad1","#d2aaa2","#c6b381","#95beb9"][i];
  glassWindows.push(p("chapelStainedWindow",s*(hw-.26),z,-s*PI/2,{
    y:1.47,color,variant:i%3,
    light:{y:1.08,radius:2.42,strength:.50,color,forward:.14,halo:[.61,.32],floorPower:.22},
  }));
}
const sacristy=[
  p("chapelSacristyCabinet",-10.47,-9.93,PI/2,{color:"#9a775d"}),
  p("chapelMissalShelf",-10.61,-7.40,PI/2,{color:"#b28a68"}),
  p("officeDesk",-8.62,-11.20,0,{color:"#967154",
    spots:[spot("read",0,.82,PI,{role:"Clergy",seat:.45})]}),
  p("nightCafeChair",-8.62,-10.38,PI,{color:"#9d775d"}),
  p("storageShelf",-7.16,-11.32,0,{color:"#c4b697"}),
  p("chapelFontTable",-7.10,-7.28,0,{color:"#b48b71"}),
  p("entryBench",-7.14,-8.65,-PI/2,{w:1.30,color:"#98765e"}),
  p("chapelHangingLantern",-8.48,-8.86,0,{y:2.12,w:.32,d:.32,h:.56,color:"#e8c99b",
    light:{y:.12,radius:2.65,strength:.80,color:"#ffdda7"}}),
  action("clean",-8.41,-7.62,PI/2,{role:"Staff"}),
];
const prayerRoom=[
  p("chapelStatueNiche",8.88,-11.48,0,{color:"#e0c6a5",light:{y:1.3,radius:2.21,strength:.82,color:"#ffcf95"}}),
  p("chapelVotiveStand",7.19,-10.16,PI/2,{w:1.40,color:"#c6a06f",
    spots:[spot("candle",-.37,.62,PI),spot("candle",.37,.62,PI)]}),
  p("chapelPew",10.03,-9.06,-PI/2,{w:2.58,color:"#9a775b",spots:[seat("pray",-.66),seat("pray",.66)]}),
  p("chapelMissalShelf",10.57,-7.01,-PI/2,{color:"#ab8d73",spots:[spot("read",0,.53,PI)]}),
  p("chapelFontTable",7.18,-6.98,PI/2,{color:"#b09f7a"}),
  lamp(8.83,-8.96,2.42,"#ffd6ac",2.46,.78),
  action("pray",8.64,-10.41,PI),action("kneel",8.61,-9.92,PI),
];
const altar=[
  p("chapelSanctuarySteps",0,-9.20,0,{w:12.03,d:4.78,color:"#d0af8c"}),
  p("chapelRetablo",0,-11.49,0,{y:.84,w:6.10,h:3.14,color:"#cfb18a"}),
  p("chapelRoseWindow",0,-11.48,0,{y:4.09,w:1.36,h:1.36,color:"#b3cdd2"}),
  p("chapelAltar",0,-8.91,0,{color:"#e8d3b3",
    spots:[spot("pray",0,-.91,0,{role:"Clergy"}),spot("clean",.90,.90,PI,{role:"Staff"})]}),
  p("chapelLectern",-3.85,-7.67,.17,{color:"#a47a56",spots:[spot("read",0,-.56,0,{role:"Clergy"})]}),
  p("chapelStatueNiche",-4.77,-11.31,0,{color:"#d7bc9a"}),
  p("chapelStatueNiche",4.77,-11.31,0,{color:"#d7bc9a"}),
  p("chapelFontTable",-2.67,-9.54,0,{color:"#c29c7d"}),
  p("chapelFontTable",2.67,-9.54,0,{color:"#c29c7d"}),
  p("chapelMissalShelf",4.28,-10.52,-PI/2,{color:"#b9926c"}),
  ...[-1,1].flatMap(s=>[p("chapelFloralBasin",s*5.43,-6.79,0,{color:"#ab7855"}),
    lamp(s*3.39,-8.27,3.49,"#ffdfac",3.19,.96)]),
  lamp(0,-9.08,4.25,"#ffe0b4",3.82,1.03),
  action("kneel",-2.30,-6.11,PI),action("kneel",2.30,-6.11,PI),
  action("pray",0,-6.15,PI),
];
const chapel=serviceRoom({
  label:"Santa Paloma Chapel",width,depth,wallHeight:5.46,entryWidth:2.40,
  previewElevation:.83,previewAzimuth:.19,style:"landmark",exterior:{presetKey:"santaPalomaChapel"},
  palette:{wall:"#d7c09e",trim:"#9d8064",accent:"#b39b74",floor:"#b9a38b",wood:"#9a7558",textile:"#b08a75"},
  zones:[
    zone(0,-9.11,12.87,5.29,"tile","#d1b79a"),
    zone(0,.22,10.98,13.29,"tile","#c1ad90"),
    zone(0,9.24,12.12,4.40,"tile","#b69c7f"),
    ...[-1,1].map(s=>zone(s*8.50,.08,4.18,12.21,"tile","#bda68b")),
    zone(-8.76,-9.08,4.22,5.38,"wood","#a98263"),
    zone(8.80,-9.08,4.19,5.37,"tile","#bda78c"),
  ],
  partitions:[
    divide(-6.58,-hd,-6.58,-6.46,"service",2.50),
    divide(-hw,-6.46,-9.39,-6.46,"service",2.50),
    divide(-7.80,-6.46,-6.58,-6.46,"service",2.50),
    divide(6.58,-hd,6.58,-6.46,"teal",2.50),
    divide(6.58,-6.46,7.65,-6.46,"teal",2.50),
    divide(9.33,-6.46,hw,-6.46,"teal",2.50),
  ],
  signs:[
    sign("SACRISTÍA",-9.94,-6.31,1.97,0,1.24),
    sign("CAPILLA",10.08,-6.31,1.97,0,1.25),
    sign("SANTA PALOMA",0,-11.36,4.02,0,2.90),
    sign("VOTIVOS",10.62,.21,2.55,-PI/2,1.38),
    sign("PAZ",-.12,11.49,2.55,PI,1.63),
  ],
  regions:[{label:"Sanctuary",x:0,z:-8.4},{label:"Nave",x:0,z:-.21},
    {label:"West aisle",x:-8.15,z:.30},{label:"Prayer alcove",x:8.80,z:-9.25},
    {label:"Votive candles",x:8.55,z:2.12},{label:"Sacristy",x:-8.65,z:-9.18},{label:"Vestibule",x:0,z:9.25}],
  props:[
    ...pews,...aisles,...glassWindows,...sacristy,...prayerRoom,...altar,
    p("chapelRunner",0,.37,0,{w:1.64,d:12.39,color:"#a97a60"}),
    p("chapelConfessional",-9.88,4.53,PI/2,{color:"#a27b5b",spots:[spot("kneel",-.82,.76,PI),spot("pray",.82,.68,PI)]}),
    p("chapelVotiveStand",9.80,1.64,-PI/2,{w:1.79,color:"#b99c74",spots:[spot("candle",-.55,.64,PI),spot("candle",.55,.64,PI)]}),
    p("chapelStatueNiche",10.59,-.81,-PI/2,{color:"#ddc1a0"}),
    p("chapelPew",9.87,4.37,-PI/2,{w:2.21,color:"#a27e60",spots:[seat("pray",-.51),seat("pray",.51)]}),
    p("chapelMissalShelf",-10.53,-2.76,PI/2,{color:"#a98a6e",spots:[spot("read",0,.60,PI)]}),
    p("chapelFontTable",-10.16,1.42,PI/2,{color:"#ae8e68"}),
    ...[-1,1].flatMap(s=>[
      p("chapelFont",s*2.10,10.32,0,{color:"#dabf9f"}),
      p("chapelFloralBasin",s*5.32,10.41,PI,{color:"#b28262"}),
      p("entryBench",s*8.85,10.70,PI,{color:"#a48364"}),
      p("chapelMissalShelf",s*6.73,8.75,-s*PI/2,{color:"#ba997d"}),
    ]),
    ...[-4.82,-.95,3.47,7.58].map(z=>lamp(0,z,3.76,"#ffe0af",3.85,.97)),
    ...[-1,1].flatMap(s=>[-4.97,1.86,7.86].map(z=>p("wallSconce",s*10.64,z,-s*PI/2,{
      y:1.76,color:"#ffd6a2",light:{y:.25,radius:2.55,strength:.82,color:"#ffdaae",forward:.13,halo:[.49,.29]},
    }))),
    action("read",-8.57,-4.05,PI/2),
    action("walk",-7.64,6.91,PI),action("walk",7.68,6.98,PI),
    action("pray",-5.08,8.41,PI),action("pray",5.08,8.41,PI),
    action("clean",8.03,7.76,0,{role:"Staff"}),
  ],
});

export const CHAPEL_ROOMS=Object.freeze({santaPalomaChapel:chapel});
