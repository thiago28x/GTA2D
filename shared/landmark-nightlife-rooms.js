import {serviceRoom,serviceProp as p,segment as wall,zone} from "./service-room-layout.js";

const PI=Math.PI, TAU=PI*2;
const spot=(kind,x=0,z=0,heading=0,extra={})=>({kind,x,z,heading,...extra});
const action=(kind,x,z,heading=0,extra={})=>p("landmarkActivity",x,z,heading,{spots:[spot(kind,0,0,0,extra)]});
const divide=(x1,z1,x2,z2,finish="teal",height=2.30)=>wall(x1,z1,x2,z2,{finish,height});
const sign=(text,x,z,y,heading,w,color="#ffe6c3",face="roundModern")=>({text,x,z,y,heading,w,h:.35,color,face});
const sconce=(x,z,heading,y,color,radius=2.55,strength=.85)=>p("wallSconce",x,z,heading,{
  y,color,light:{y:.24,radius,strength,color,forward:.10,halo:[.68,.38]},
});
const pendant=(x,z,y,color,strength=.80,radius=2.60)=>p("casinoPendant",x,z,0,{
  y,color,light:{y:.05,radius,strength,color,floorRadius:radius,floorPower:.42,halo:[.73,.39]},
});
const stageLight=(x,z,y,color,radius=3.6)=>p("nightLightRig",x,z,0,{
  y,color,light:{y:.08,radius,strength:.86,color,floorPower:.43,halo:[.85,.41]},
});
const up=(x,z,color,radius=2.15)=>p("casinoUplight",x,z,0,{
  color,light:{y:.12,radius,strength:.74,color,floorPower:.30,halo:[.52,.31]},
});
const brassTable=(x,z,heading,color="#87616b")=>p("nightLowTable",x,z,heading,{color});
const seat=(kind,x,z,heading,role)=>spot(kind,x,z,heading,{seat:.46,...role?{role}:{}});
const tableTalk=(x,z,heading,kind="chat")=>action(kind,x,z,heading);

function booth(x,z,heading,color,curved=false){
  const type=curved?"nightVelvetBanquette":"nightVIPBooth", w=curved?3.54:2.75;
  return p(type,x,z,heading,{color,spots:[
    seat("sip",-w*.29,.07,.13),seat("chat",0,.08,0),seat("chat",w*.29,.07,-.13),
  ]});
}

function pair(x,z,heading=0,kind="sip",color="#c18174"){
  const c=Math.cos(heading),s=Math.sin(heading);
  const local=(u,v)=>[x+u*c+v*s,z-u*s+v*c];
  return [p("nightCafeTable",x,z,heading,{color}),
    ...[-1,1].map(side=>{
      const [ax,az]=local(side*.73,0);
      return p("nightCafeChair",ax,az,heading-side*PI/2,{color,spots:[seat(kind,0,0,0)]});
    })];
}

// Off the main floor, each venue has genuine door gaps and the same wet-room
// plumbing meshes as existing service interiors, not just a restroom sign.
function wingRooms(w,d,{leftEdge=-8.4,rightEdge=8.2,front=-5.55,finish="service",tint="#8a8790"}={}){
  const hw=w/2,hd=d/2,leftDoor=leftEdge-1.65,rightDoor=rightEdge+1.65;
  const partitions=[
    divide(leftEdge,-hd,leftEdge,front,finish), divide(-hw,front,leftDoor-.80,front,finish),
    divide(leftDoor+.80,front,leftEdge,front,finish),
    divide(rightEdge,-hd,rightEdge,front,"bath"), divide(rightEdge,front,rightDoor-.79,front,"bath"),
    divide(rightDoor+.79,front,hw,front,"bath"),
  ];
  const bathSpan=hw-rightEdge;
  if(bathSpan>4.15){
    for(const i of [1,2]){
      const u=rightEdge+bathSpan*i/3;
      partitions.push(divide(u,-hd,u,-hd+1.93,"stall",1.83));
    }
  }
  const fixtures=[
    p("storageShelf",-hw+.37,-hd+1.1,PI/2,{color:tint}),
    p("steelShelf",-hw+1.32,-hd+.57,0,{color:tint}),
    p("nightServiceCrates",leftEdge-.83,-hd+.55,0,{color:tint}),
    p("utilitySink",-hw+.38,front-1.00,PI/2),
    p("officeDesk",leftEdge-.98,-hd+2.13,PI/2,{color:tint}),
    p("steelCabinet",-hw+.40,front-1.95,PI/2,{color:tint}),
    p("serviceStrip",-hw+1.65,-hd+2.30,0,{y:2.14,color:"#d2dedf"}),
    ...[.167,.50,.833].map(t=>p("toilet",rightEdge+bathSpan*t,-hd+.40,0)),
    p("vanity",hw-.34,front-.90,-PI/2,{color:"#b6c9c9"}),
    p("vanity",hw-.34,front-1.96,-PI/2,{color:"#b6c9c9"}),
    p("floorDrain",rightEdge+bathSpan*.57,front-2.05),
    p("serviceStrip",rightEdge+bathSpan*.5,front-1.60,0,{y:2.15,color:"#d1ddd4"}),
  ];
  const zones=[zone((-hw+leftEdge)/2,(-hd+front)/2,hw+leftEdge,hd+front,"tile","#777c80"),
    zone((rightEdge+hw)/2,(-hd+front)/2,hw-rightEdge,hd+front,"tile","#889b9b")];
  const signs=[sign("STAFF",leftDoor-1.50,front+.11,1.99,0,1.16),sign("RESTROOMS",rightDoor+1.52,front+.11,1.99,0,1.58)];
  return {partitions,fixtures,zones,signs};
}

const badWidth=27.6,badDepth=21.0;
const badWings=wingRooms(badWidth,badDepth,{leftEdge:-7.9,rightEdge:7.9,front:-5.90,tint:"#6e657f"});
const badDance=[];
for(let j=0;j<4;j++)for(let i=0;i<4;i++)
  badDance.push(action("dance",(i-1.5)*1.47,-4.12+j*1.77,(i+j)%3===0?.4:PI+.11*(i-1.5)));
const badVIP=[-3.98,-.89,2.20].flatMap((z,i)=>[
  booth(-12.00,z,PI/2,["#805073","#784b82","#733f76"][i]),
  brassTable(-10.60,z,PI/2,"#826876"),
  tableTalk(-9.58,z+.54,-PI/2,"sip"),
  sconce(-13.56,z,PI/2,1.87,"#ffb875",3.85,.88),
]);
const badBar=[
  p("nightStraightBar",10.81,-1.36,-PI/2,{w:6.00,color:"#744a77",
    spots:[spot("pour",-1.51,-.87,0,{role:"Bartender"}),spot("pour",1.51,-.87,0,{role:"Bartender"}),
      ...[-2.13,-.73,.73,2.13].map(x=>spot("sip",x,.91,PI))]}),
  p("nightBottleWall",13.45,-1.36,-PI/2,{w:5.94,color:"#ad5891"}),
  ...[-3.7,-2.13,-.57,1.02].map(z=>p("casinoStool",9.67,z,PI/2,{color:"#755987",spots:[seat("sip",0,0,0)]})),
  p("nightServiceCrates",12.78,2.27,-PI/2,{color:"#806078"}),
];
const badInfluence=serviceRoom({
  label:"Bad Influence Nightclub",width:badWidth,depth:badDepth,wallHeight:4.62,entryWidth:2.75,
  previewElevation:.86,previewAzimuth:.27,style:"landmark",exterior:{presetKey:"badInfluence"},
  palette:{wall:"#635070",trim:"#2c2b4b",accent:"#c05d98",floor:"#34314e",wood:"#49394d",textile:"#7d5977"},
  zones:[...badWings.zones,zone(0,-1.89,9.6,9.58,"tile","#3c415b"),
    zone(0,-8.13,13.8,4.56,"carpet","#493653"),
    zone(-10.4,-.79,6.7,9.4,"carpet","#523755"),zone(10.78,-.70,5.84,9.52,"tile","#57475f"),
    zone(0,7.49,7.3,5.0,"tile","#7e6e7a"),zone(-9.66,7.09,7.0,5.55,"carpet","#624456"),
    zone(9.55,7.33,6.3,5.30,"carpet","#4e435e")],
  partitions:[...badWings.partitions,
    divide(-13.8,4.68,-8.23,4.68,"poker",1.31),divide(-8.23,4.68,-8.23,6.0,"poker",1.31),
    divide(8.47,4.72,13.8,4.72,"poker",1.21),divide(8.47,4.72,8.47,5.89,"poker",1.21)],
  signs:[...badWings.signs,sign("BAD INFLUENCE",0,-10.27,3.58,0,6.75,"#f5a2ce","electricScript"),
    sign("DANCE FLOOR",-4.4,5.56,2.24,PI,2.16,"#9ce5df"),
    sign("VIP",-11.3,-5.72,2.06,0,2.14,"#ff94c8"),
    sign("BOTTLE SERVICE",13.47,.28,2.84,-PI/2,4.08,"#96efea"),
    sign("COATS",-8.76,9.97,2.10,PI,1.88,"#f0abdb")],
  regions:[{label:"Dance floor",x:0,z:-2},{label:"DJ booth",x:0,z:-7.83},
    {label:"VIP booths",x:-10.1,z:-1},{label:"Bottle service",x:10.7,z:-.8},
    {label:"Coat check",x:-5.9,z:7.19},{label:"Restrooms",x:11.0,z:-7.58}],
  props:[...badWings.fixtures,...badDance,...badVIP,...badBar,
    p("nightDanceTiles",0,-1.84,0,{w:8.94,d:8.14,variant:"neon",color:"#e283b7"}),
    p("nightDjDeck",0,-8.47,0,{w:3.88,color:"#8a4d79",
      spots:[spot("dj",0,-.83,0,{role:"DJ"})]}),
    p("nightBandStage",0,-8.47,0,{w:6.30,d:3.22,color:"#5b456b"}),
    p("nightLedWall",0,-10.19,0,{w:10.2,h:3.02,color:"#ed83c6"}),
    ...[-1,1].map(s=>p("nightSpeakerTower",s*4.69,-8.97,0,{color:"#434457"})),
    stageLight(-2.78,-6.58,3.37,"#ff65bd",4.6),stageLight(2.78,-6.58,3.37,"#68e5ff",4.1),
    stageLight(-2.21,-1.70,3.42,"#9c76ef"),stageLight(2.21,1.72,3.42,"#73d5ea"),
    p("nightReception",-5.79,8.30,PI,{color:"#7f4b77",spots:[spot("serve",0,-.71,0,{role:"Staff"}),spot("queue",0,.79,PI)]}),
    p("nightRopeRail",-3.28,7.81,PI/2,{w:2.8,color:"#c05d98"}),
    p("nightRopeRail",3.28,7.81,PI/2,{w:2.8,color:"#c05d98"}),
    ...[-1,1].flatMap(s=>[p("entryBench",s*10.2,9.15,PI,{color:"#714661"}),
      p("parlorPalm",s*6.63,9.45,0,{h:1.36}),up(s*6.63,9.03,"#9ed4e6")]),
    p("nightWallSign",0,10.31,PI,{y:2.06,color:"#f29ad0",variant:"record",w:2.66}),
    ...[-1,1].flatMap((side,i)=>[-3.74,.22,3.79,8.33].map((z,j)=>sconce(side*13.56,z,-side*PI/2,1.77,
      (i+j)%2?"#b078e5":"#f283c7",2.53,.83))),
    ...[-5.49,5.49].flatMap(x=>[-4.89,3.60,8.14].map((z,i)=>pendant(x,z,2.94,i%2?"#8ec7e3":"#d28cd0",.73,2.21))),
    ...[-6.45,6.45].flatMap(x=>[-5.26,4.16].map(z=>p("nightDecoColumn",x,z,0,{h:3.26,color:"#46516c",variant:"neon"}))),
    ...[-4.8,4.8].flatMap(x=>[action("chat",x,5.24,x<0?PI/2:-PI/2),action("walk",x,3.77,0)]),
    action("watch",-3.21,-6.56,PI),action("watch",3.21,-6.56,PI),
    action("walk",0,6.0,PI),action("queue",-5.2,6.42,0),
  ],
});

const velvetW=28.0,velvetD=23.0,velvetBack=-velvetD/2;
const velvetWing=wingRooms(velvetW,velvetD,{leftEdge:-8.15,rightEdge:8.45,front:-6.1,tint:"#968579"});
const velvetBooths=[-4.33,-.49,3.33].flatMap((z,i)=>[
  booth(-11.80,z,PI/2,["#a66b78","#a26575","#b17d75"][i],true),
  brassTable(-10.08,z,PI/2,"#a67c6f"),
  action("chat",-8.93,z+.55,-PI/2),
]);
const velvetBallroom=[];
for(let j=0;j<3;j++)for(let i=0;i<4;i++)
  velvetBallroom.push(action("dance",(i-1.5)*1.68,-3.2+j*2.08,PI*(i%2)+.32*j));
const velvetHour=serviceRoom({
  label:"The Velvet Hour",width:velvetW,depth:velvetD,wallHeight:4.73,entryWidth:2.84,
  previewElevation:.83,previewAzimuth:.23,style:"landmark",exterior:{presetKey:"velvetHour"},
  palette:{wall:"#b08c91",trim:"#705066",accent:"#a56d73",floor:"#63515b",wood:"#885c50",textile:"#a3687c"},
  partitions:[...velvetWing.partitions,
    divide(-14,5.93,-8.73,5.93,"poker",1.29),divide(-8.73,5.93,-8.73,7.37,"poker",1.29),
    divide(8.31,5.65,14,5.65,"poker",1.25),divide(8.31,5.65,8.31,6.9,"poker",1.25)],
  zones:[...velvetWing.zones,zone(0,-1.85,10.80,9.1,"wood","#b48763"),
    zone(0,-8.5,15.9,5.4,"carpet","#7e4f60"),
    zone(-10.97,-.03,6.08,11.96,"carpet","#794d60"),zone(11.04,-.44,5.74,10.94,"tile","#b29177"),
    zone(0,8.35,6.84,6,"tile","#b79a84"),zone(-9.9,8.63,7.49,5.42,"carpet","#805164"),
    zone(9.82,8.63,7.29,5.38,"carpet","#79546b")],
  signs:[...velvetWing.signs,sign("THE VELVET HOUR",0,velvetBack+.28,3.63,0,7.38,"#ffdbc4","electricScript"),
    sign("LIVE TONIGHT",-5.52,-5.95,2.1,0,2.4,"#ffd494","decoCondensed"),
    sign("COCKTAILS",13.62,1.04,2.66,-PI/2,3.43,"#ffe1ad","decoCondensed"),
    sign("SALON PRIVÉ",-11.62,6.1,2.10,0,2.81,"#f9d0bb","decoCondensed"),
    sign("BALLROOM",0,6.65,2.62,PI,2.95,"#ffd2b0","decoCondensed")],
  regions:[{label:"Jazz bandstand",x:-.2,z:-8.5},{label:"Ballroom",x:0,z:-1.92},
    {label:"Cocktail lounge",x:10.4,z:0},{label:"Velvet alcoves",x:-11,z:-.78},
    {label:"Rose salon",x:-10,z:8},{label:"Welcome desk",x:4.4,z:8.5}],
  props:[...velvetWing.fixtures,...velvetBooths,...velvetBallroom,
    p("nightBandStage",0,-8.59,0,{w:10.18,d:4.45,color:"#84606b"}),
    p("nightGrandPiano",-3.22,-8.75,.28,{color:"#523d4b",spots:[spot("playMusic",0,.99,PI,{role:"Musician",seat:.47})]}),
    p("nightCafeChair",-2.95,-7.82,PI+.28,{color:"#96717c"}),
    p("nightDrumKit",2.65,-9.38,0,{color:"#b57f74",spots:[spot("playMusic",0,-.96,0,{role:"Musician",seat:.46})]}),
    p("nightCafeChair",2.65,-10.34,0,{color:"#8a5b64"}),
    p("nightStandingBass",4.64,-8.45,0,{color:"#b18669",spots:[spot("playMusic",-.39,.22,.37,{role:"Musician"})]}),
    p("nightMicStand",.12,-7.70,0,{spots:[spot("playMusic",0,-.42,0,{role:"Musician"})]}),
    ...[-1,1].flatMap(s=>[p("nightSpeakerTower",s*5.88,-9.62,0,{h:1.76,color:"#7c5962"}),
      p("nightDecoColumn",s*6.87,-6.67,0,{h:3.61,color:"#c2a187"}),up(s*6.88,-6.05,"#efad90"),
      p("nightGlassBlocks",s*3.38,-11.27,0,{y:1.04,w:5.38,color:"#b68b97",variant:"pearl"})]),
    p("nightCurvedBar",11.10,-.68,-PI/2,{color:"#b67d83",
      spots:[spot("pour",-1.55,-1.09,0,{role:"Bartender"}),spot("pour",1.51,-1.09,0,{role:"Bartender"}),
        ...[-2.26,-.76,.76,2.26].map(x=>spot("sip",x,1.07,PI))]}),
    p("nightBottleWall",13.60,-.68,-PI/2,{w:6.05,color:"#c89983",variant:"gold"}),
    ...[-3.08,-1.54,.12,1.75].map(z=>p("casinoStool",9.87,z,PI/2,{color:"#c1968f",spots:[seat("sip",0,0,0)]})),
    ...[[7.72,3.57],[8.88,8.40],[11.45,8.40]].flatMap(([x,z],i)=>pair(x,z,PI/2,"sip",i%2?"#be876e":"#a76e7a")),
    booth(-12.36,9.09,PI/2,"#b07985",true),brassTable(-10.64,9.09,PI/2,"#bd8b82"),
    booth(-9.32,10.65,PI,"#9c708a",true),brassTable(-9.32,9.12,0,"#aa8676"),
    action("chat",-9.74,7.71,PI),
    p("nightReception",4.86,9.14,-PI/2,{color:"#a66d75",
      spots:[spot("serve",0,-.73,0,{role:"Staff"}),spot("queue",0,.77,PI)]}),
    ...[-1,1].flatMap(s=>[p("parlorPalm",s*6.76,9.91,0,{h:1.75}),up(s*6.76,9.42,"#fbdab3"),
      p("nightWallSign",s*6.25,11.23,PI,{y:1.35,color:"#debe8e",variant:"fan"})]),
    p("nightChandelier",0,-.90,0,{y:3.60,color:"#ffc58e"}),
    p("nightChandelier",0,4.12,0,{y:3.48,w:1.81,d:1.81,color:"#f8bfa4"}),
    ...[-1,1].flatMap(s=>[-5.02,-.75,3.61,8.93].map(z=>p("nightDecoFan",s*13.56,z,-s*PI/2,{
      y:1.76,color:"#ffc49b",light:{y:.37,radius:2.71,strength:.93,color:"#ffd2a5",forward:.14,halo:[.66,.37]},
    }))),
    ...[-1,1].flatMap(s=>[pendant(s*4.42,-7.00,2.90,"#ffc18c",.85,2.75),
      pendant(s*5.41,3.12,2.92,"#f9b79a",.89,2.62),
      up(s*5.84,5.83,"#d4c1d2")]),
    action("watch",-.22,-6.12,PI),action("watch",-4.05,-5.87,PI),action("watch",4.03,-5.87,PI),
    action("walk",-4.76,6.11,PI),action("walk",4.53,6.08,PI),action("chat",0,7.58,PI),
  ],
});

// A low-key neighborhood dance and domino hall, not a casino or a second
// nightclub. Tables are surrounded by actual chairs at the hand-play sites.
function domino(x,z,heading,color){
  const c=Math.cos(heading),s=Math.sin(heading);
  const local=(u,v)=>[x+u*c+v*s,z-u*s+v*c];
  return [p("nightDominoTable",x,z,heading,{color}),
    ...[[0,-.70,0],[.70,0,-PI/2],[0,.70,PI],[-.70,0,PI/2]].map(([u,v,a])=>{
      const [ax,az]=local(u,v);
      return p("nightCafeChair",ax,az,heading+a,{color,spots:[seat("domino",0,0,0)]});
    })];
}

const mareaW=25.6,mareaD=20.8;
const mareaWing=wingRooms(mareaW,mareaD,{leftEdge:-6.75,rightEdge:7.78,front:-5.47,tint:"#879895"});
const mareaDomino=[[-7.14,.35],[-7.14,3.30],[-3.95,.35],[-3.95,3.30],[-7.14,6.32],[-3.95,6.32]]
  .flatMap(([x,z],i)=>domino(x,z,i%2?PI/2:0,i%2?"#ba886b":"#ac765d"));
const cafeTable=[[-9.02,7.92],[8.30,6.16],[10.45,6.16],[8.30,8.61],[10.45,8.61]]
  .flatMap(([x,z],i)=>pair(x,z,PI/2,i%2?"sip":"chat",i%2?"#b0806a":"#6da39a"));
const mareaDance=[];
for(let j=0;j<3;j++)for(let i=0;i<3;i++)mareaDance.push(action("dance",1.40+i*1.78,-3.15+j*2.19,PI*(i%2)+.3*j));
const clubMarea=serviceRoom({
  label:"Club Marea Social",width:mareaW,depth:mareaD,wallHeight:3.75,entryWidth:2.73,
  previewElevation:.79,previewAzimuth:.30,style:"landmark",exterior:{presetKey:"clubMarea"},
  palette:{wall:"#d5a78b",trim:"#548781",accent:"#a86e5f",floor:"#b0957c",wood:"#996f54",textile:"#b17e6e"},
  zones:[...mareaWing.zones,zone(-5.55,3.62,6.3,9.30,"tile","#9daea0"),
    zone(3.38,-.90,7.44,8.01,"wood","#ad865c"),zone(0,-8.06,12.56,4.36,"tile","#b78875"),
    zone(-10.83,-.11,3.86,9.15,"tile","#bcc1af"),zone(9.53,7.30,5.78,5.65,"tile","#b9aa8a"),
    zone(0,8.46,5.56,3.6,"tile","#bdad88")],
  partitions:[...mareaWing.partitions,
    divide(-12.8,5.86,-9.86,5.86,"teal",1.19),divide(-9.86,5.86,-9.86,6.65,"teal",1.19),
    divide(8.20,3.71,12.8,3.71,"teal",1.08),divide(8.20,3.71,8.20,4.53,"teal",1.08)],
  signs:[...mareaWing.signs,sign("CLUB MAREA",0,-10.19,2.95,0,5.62,"#ffe3b8","habanaScript"),
    sign("CAFECITO",-12.45,-.61,2.65,PI/2,3.42,"#ffe1b2","habanaScript"),
    sign("DOMINÓ",-10.42,7.90,2.33,PI/2,1.60,"#fce6bc","habanaScript"),
    sign("BAILE",4.16,-5.42,2.42,0,2.31,"#ffdcb0","habanaScript"),
    sign("MERIENDA",11.64,4.17,2.17,-PI/2,2.48,"#ffe6c3","roundModern")],
  regions:[{label:"Cafecito counter",x:-10.85,z:0},{label:"Domino hall",x:-5.35,z:3.1},
    {label:"Son bandstand",x:1,z:-7.66},{label:"Social dance floor",x:3.8,z:-.5},
    {label:"Merienda tables",x:9.35,z:7.33},{label:"Kitchen",x:-9.93,z:-8.05}],
  props:[...mareaWing.fixtures.filter(o=>o.type!=="steelShelf"&&o.type!=="officeDesk"),...mareaDomino,...cafeTable,...mareaDance,
    p("nightCafecito",-10.95,-.87,PI/2,{color:"#8aa79a",w:5.74,
      spots:[spot("serve",-1.15,-.85,0,{role:"Barista"}),spot("serve",1.22,-.85,0,{role:"Barista"}),
        ...[-2.05,-.68,.68,2.05].map(x=>spot("queue",x,.92,PI))]}),
    p("nightBottleWall",-12.47,-.86,PI/2,{w:4.90,color:"#90a5a0",variant:"cafe"}),
    p("kitchenRun",-10.22,-9.86,0,{w:3.6,color:"#a5b8ac"}),
    p("fridge",-7.48,-9.91,0,{color:"#aec7c1"}),
    p("nightBandStage",1.14,-8.00,0,{w:8.71,d:3.58,color:"#a77764"}),
    p("nightGrandPiano",-1.55,-7.96,.15,{w:1.31,d:1.43,color:"#8a6751",spots:[spot("playMusic",0,.93,PI,{role:"Musician",seat:.47})]}),
    p("nightCafeChair",-1.41,-7.03,PI+.15,{color:"#ae9078"}),
    p("nightDrumKit",3.75,-8.43,0,{w:1.72,d:1.32,color:"#b97863",spots:[spot("playMusic",0,-.93,0,{role:"Musician",seat:.46})]}),
    p("nightCafeChair",3.75,-9.35,0,{color:"#a98b70"}),
    p("nightMicStand",1.27,-6.88,0,{spots:[spot("playMusic",0,-.41,0,{role:"Musician"})]}),
    action("playSax",.31,-7.48,.13,{role:"Saxophonist"}),
    stageLight(.44,-6.88,2.77,"#ffcd92",.77,2.62),
    p("nightStandingBass",5.55,-8.15,-.32,{color:"#ad7f56",spots:[spot("playMusic",-.50,.18,.38,{role:"Musician"})]}),
    p("nightSpeakerTower",-3.77,-8.80,0,{h:1.42,color:"#6a6252"}),
    p("nightSpeakerTower",6.33,-8.80,0,{h:1.42,color:"#6a6252"}),
    ...[-4.74,2.16,9.01].map(x=>p("nightCubanShutters",x,-10.20,0,{y:1.34,color:"#649c94"})),
    ...[-3.91,.27,5.22,8.87].flatMap(z=>[-1,1].map(s=>p("nightCubanShutters",s*12.56,z,-s*PI/2,{
      y:1.23,color:s<0?"#6f9d8c":"#8fa396"}))),
    ...[[0,-1.31],[-5.34,1.92],[-5.34,6.02],[3.96,5.6],[10.07,7.38]].map(([x,z])=>p("nightCeilingFan",x,z,0,{y:2.74,color:"#d8c399"})),
    ...[-1,1].flatMap(s=>[p("parlorPalm",s*6.59,9.60,0,{h:1.52}),
      p("nightDecoColumn",s*7.60,-4.76,0,{h:3.31,color:"#e0bd93",variant:"cafe"})]),
    p("nightWallSign",-8.51,10.18,PI,{y:1.40,color:"#c7876e",variant:"sun"}),
    p("nightWallSign",8.40,10.18,PI,{y:1.40,color:"#75a39a",variant:"sun"}),
    ...[-1,1].flatMap((side,i)=>[-4.81,1.72,7.28].map(z=>sconce(side*12.56,z,-side*PI/2,1.73,
      i?"#fae3ae":"#fad29f",2.70,.79))),
    ...[-7.81,-2.3,2.53,7.41].map(x=>pendant(x,-4.53,2.74,"#ffe0a4",.83,2.72)),
    ...[[-1.35,5.45],[3.22,3.35],[10.0,2.12],[-3.84,-4.95]].map(([x,z])=>pendant(x,z,2.64,"#ffce9f",.83,2.61)),
    action("chat",-.70,6.21,PI/4),action("chat",.38,6.95,-PI/2),action("walk",.31,8.24,PI),
    action("watch",-.91,-5.92,PI),action("watch",4.84,-5.76,PI),
  ],
});

export const NIGHTLIFE_ROOMS=Object.freeze({badInfluence,velvetHour,clubMarea});
