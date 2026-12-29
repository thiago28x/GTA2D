import {serviceRoom,serviceProp as p,segment as wall,zone} from "./service-room-layout.js";
import {MATINEE_RAKE,cinemaRows} from "./interior-floor-profile.js";

const PI=Math.PI;
const spot=(kind,x=0,z=0,heading=0,extra={})=>({kind,x,z,heading,...extra});
const seated=(kind,x,z,heading,seat,approach)=>spot(kind,x,z,heading,{seat,approach,approachX:approach.x,approachZ:approach.z});
const divider=(x1,z1,x2,z2,finish="decor",height=2.28)=>wall(x1,z1,x2,z2,{finish,height});
const text=(text,x,z,y,heading,w,color="#f2dfb6",h=.32)=>({text,x,z,y,heading,w,h,color,face:"decoCondensed"});
const filmLight=(x,z,heading=0,extra={})=>p("cinemaScallopSconce",x,z,heading,{
  y:1.71,color:"#ffd38f",light:{y:.36,radius:2.95,strength:1.05,color:"#ffd38f",forward:.13,halo:[.57,.45]},...extra,
});
const aisle=(x,z)=>p("cinemaAisleLamp",x,z,0,{
  color:"#efb371",light:{y:.24,radius:1.67,strength:.68,color:"#ffb66d",halo:[.35,.22]},
});
const ceiling=(x,z,color="#f4cf98",y=2.75)=>p("bowPendant",x,z,0,{
  y,color,light:{y:.14,radius:3.55,strength:1.05,color,halo:[.60,.33]},
});
const foam=(x,z,w=1.42)=>p("entryBench",x,z,0,{
  w,color:"#b16c59",spots:[seated("chat",0,.04,0,.46,{x:0,z:.66})],
});

// A full-size pocket theatre: actual front lobby, eighty-four seats divided
// by a center and two side aisles, screen, service/projection and bathrooms.
const cinemaSeats=cinemaRows.map((z,row)=>{
  return [-1,1].flatMap(side=>Array.from({length:6},(_,i)=>{
    const x=side*(2.23+i*1.06);
    return p("cinemaSeat",x,z,PI,{color:row===6?"#557f75":"#834956",
      row:row+1,variant:row===6?"companion":"velvet",
      spots:[seated("watch",0,.02,0,.43,{x:0,z:.73})]});
  }));
}).flat();
const houseFace=5.65,theatreHeight=5.58;
const houseDoors=[[-10.25,-8.60],[-1.56,1.56],[8.60,10.25]];
const cinemaPartitions=[
  ...[[-13,-10.25],[-8.60,-1.56],[1.56,8.60],[10.25,13]]
    .map(([a,b])=>divider(a,houseFace,b,houseFace,"cinemaLobby",theatreHeight)),
  // Offset sound-lock baffles keep a walkable dogleg at all three doors.
  // The central aisles, side aisles and the projectionist’s station stay put.
  divider(-10.78,3.72,-8.50,3.72,"cinemaAcoustic",theatreHeight),
  divider(-2.08,4.06,2.08,4.06,"cinemaAcoustic",theatreHeight),
  divider(8.00,3.70,10.78,3.70,"cinemaAcoustic",theatreHeight),
  // Backstage wall with a corridor on either side of the big screen.
  ...[[-13,-10.87],[-9.23,9.23],[10.87,13]].map(([a,b])=>divider(a,-13.72,b,-13.72,"service")),
  divider(-6.55,-16,-6.55,-13.72,"service"),divider(6.56,-16,6.56,-13.72,"service"),
  // West tiled washrooms. Right-facing door opens into the lobby.
  divider(-13,6.03,-9.26,6.03,"bath"),divider(-13,11.45,-9.26,11.45,"bath"),
  divider(-9.26,6.03,-9.26,7.64,"bath"),divider(-9.26,9.12,-9.26,11.45,"bath"),
  divider(-11.24,6.12,-11.24,8.13,"stall",1.74),divider(-12.92,8.13,-12.38,8.13,"stall",1.74),
  divider(-11.20,8.13,-10.63,8.13,"stall",1.74),
  // Concession kitchen and supply shelves.
  divider(10.38,6.03,13,6.03,"service"),divider(10.38,10.15,13,10.15,"service"),
  divider(10.38,6.03,10.38,7.27,"service"),divider(10.38,8.77,10.38,10.15,"service"),
];
const cinemaProps=[
  p("cinemaScreen",0,-12.95,0,{color:"#984354",light:{y:2.66,radius:6.35,strength:.75,color:"#94bbc5",forward:.24,halo:[.28,.18]}}),
  ...cinemaSeats,
  ...[-10.70,0,10.70].flatMap(x=>[-9.18,-5.58,-1.99,1.59,4.07].map((z,i)=>aisle(x||1.34*(i%2?1:-1),z))),
  ...[-9.41,0,9.41].map(x=>p("cinemaPortal",x,5.65,PI,{w:x===0?3.02:1.92,color:"#c49b68",variant:"redCarpet"})),
  ...[-10.35,10.35].map(x=>p("cinemaPortal",x,-13.72,0,{w:1.45,color:"#866f53"})),
  ...[-11.0,-7.2,-3.4,.4,4.2].flatMap(z=>[filmLight(-12.81,z,PI/2),filmLight(12.81,z,-PI/2)]),
  ...[-6.5,-3.5,3.5,6.5].map(x=>filmLight(x,5.46,PI,{y:1.75})),
  p("cinemaTicketDesk",-6.45,10.42,0,{spots:[
    spot("serve",-.77,-1.02,0,{role:"Staff"}),spot("queue",-1.0,1.13,PI),spot("queue",.54,1.12,PI),
  ]}),
  p("cinemaConcession",6.67,10.44,0,{spots:[
    spot("serve",-1.57,-1.06,0,{role:"Staff"}),spot("serve",.90,-1.06,0,{role:"Staff"}),
    ...[-1.74,-.14,1.56].map(x=>spot("queue",x,1.10,PI)),
  ]}),
  p("packingTable",5.69,8.31,0,{w:4.10}),
  p("cinemaPopcorn",4.56,8.31,0,{y:.82,spots:[spot("serve",0,.83,PI,{role:"Staff"})]}),
  p("cinemaSodaStation",6.6,8.31,0,{y:.82}),
  p("coldCabinet",9.43,8.36,0,{color:"#789c98"}),
  p("entryBench",-5.26,14.26,PI,{w:2.50,color:"#b87f68",spots:[seated("chat",-.64,.02,0,.46,{x:-.64,z:.72}),seated("eat",.64,.02,0,.46,{x:.64,z:.72})]}),
  p("entryBench",5.24,14.25,PI,{w:2.50,color:"#ba8e6b",spots:[seated("chat",-.64,.02,0,.46,{x:-.64,z:.72}),seated("eat",.64,.02,0,.46,{x:.64,z:.72})]}),
  p("parlorPalm",-8.02,14.9,0),p("parlorPalm",8.07,14.9,0),
  ...[-7.15,-3.82,3.82,7.15].map((x,i)=>p("cinemaPosterCase",x,5.87,0,{y:.64,variant:["pursuit","ocean","gator","noir"][i],
    spots:[spot("watch",0,1.15,PI)]})),
  ...[[-12.81,12.89,PI/2],[-12.81,14.76,PI/2],[12.81,12.98,-PI/2],[12.81,14.71,-PI/2]].map(([x,z,heading],i)=>
    p("cinemaPosterCase",x,z,heading,{y:.63,variant:["gator","ocean","noir","pursuit"][i]})),
  ...[-7.02,-2.78,2.78,7.02].map(x=>filmLight(x,6.03,0,{y:2.14})),
  ...[-7.25,0,7.25].map(x=>ceiling(x,12.2,"#f8c690",2.83)),
  p("cinemaProjector",8.60,4.18,PI,{spots:[spot("serve",0,.95,PI,{role:"Projectionist"})]}),
  p("officeDesk",-4.34,-15.05,0),p("officeChair",-4.34,-14.18,PI),
  p("steelShelf",-10.64,-15.62,0),p("steelShelf",9.42,-15.57,0),
  p("fileCabinet",2.61,-15.53,0),p("storageShelf",-1.83,-15.62,0),
  p("noticeBoard",3.78,-15.81,0,{y:1.47}),
  p("serviceStrip",0,-15.46,0,{y:2.42,color:"#cee7da"}),
  p("steelShelf",12.61,6.75,-PI/2),p("steelCabinet",12.61,8.04,-PI/2),
  p("utilitySink",12.49,9.58,-PI/2),p("floorDrain",11.53,8.75),
  p("plasticTotes",10.94,6.47,0),p("serviceStrip",11.67,8.0,0,{y:2.39}),
  p("toilet",-12.19,6.68,0),p("toilet",-10.35,6.68,0),
  p("vanity",-12.59,9.28,PI/2),p("vanity",-12.59,10.45,PI/2),
  p("floorDrain",-11.48,9.22),p("entryBench",-10.54,10.98,PI),
  p("serviceStrip",-11.24,9.36,0,{y:2.34,color:"#c8e1db"}),
  p("landmarkActivity",0,8.17,0,{spots:[spot("walk",0,0,PI,{role:"Usher"}),spot("chat",1.23,.33,-PI/2)]}),
  p("landmarkActivity",-8.9,4.15,0,{spots:[spot("serve",0,0,0,{role:"Usher"})]}),
  p("landmarkActivity",8.85,4.18,0,{spots:[spot("walk",0,0,PI,{role:"Usher"})]}),
];
const cinemaSigns=[
  text("MATINEE VICE",0,5.96,2.81,0,5.12,"#f3cd9c",.43),
  text("AUDITORIUM",-9.41,5.96,2.93,0,1.60),text("AUDITORIUM",9.41,5.96,2.93,0,1.60),
  text("BOX OFFICE",-6.45,10.32,2.45,0,2.91),text("POPCORN & SODA",6.67,10.32,2.68,0,4.61),
  text("RESTROOMS",-9.11,8.38,2.48,PI/2,1.67),
  text("STOCKROOM",10.25,8.04,2.45,-PI/2,1.72),
  text("PALM HEIST",-7.15,5.99,2.17,0,1.1,"#f5ae89",.18),
  text("THE LAST WAVE",-3.82,5.99,2.17,0,1.10,"#a5d9db",.18),
  text("GATOR AT DAWN",3.82,5.99,2.17,0,1.10,"#efc985",.18),
  text("MIDNIGHT ON BAY",7.15,5.99,2.17,0,1.10,"#d1abc1",.18),
  text("PROJECTION",8.60,4.66,2.57,0,2.07),
  text("STAFF",-10.35,-13.60,2.97,0,1.07),text("STAFF",10.35,-13.60,2.97,0,1.07),
];
export const matineeViceRoom=serviceRoom({
  label:"Matinee Vice Cinema",width:26,depth:32,wallHeight:theatreHeight,entryX:0,entryWidth:2.76,
  cinemaPrivacy:{divider:houseFace,revealAt:5.43,returnAt:5.93,doors:houseDoors},
  floorProfile:MATINEE_RAKE,
  style:"landmark",previewElevation:.75,previewAzimuth:.27,
  palette:{wall:"#7f4256",trim:"#d19a67",accent:"#594d66",floor:"#5e4452",textile:"#a45b67",wood:"#ad7853"},
  exterior:{presetKey:"matineeVice"},partitions:cinemaPartitions,props:cinemaProps,signs:cinemaSigns,
  zones:[
    zone(0,-4.1,26,19.4,"carpet","#47364c"),zone(0,-4.1,3.05,19.4,"carpet","#a45154"),
    zone(-10.65,-4.0,2.24,19.3,"carpet","#92535c"),zone(10.65,-4.0,2.24,19.3,"carpet","#92535c"),
    ...[-9.41,0,9.41].map(x=>zone(x,4.88,x===0?3.25:1.72,1.83,"carpet","#754154")),
    zone(0,10.82,26,10.36,"tile","#c5aa8d"),zone(0,11.25,3.45,9.14,"carpet","#9b4b52"),
    zone(-11.1,8.74,3.65,5.43,"tile","#91aca5"),zone(11.7,8.1,2.5,4.1,"tile","#a0aca1"),
    zone(0,-14.84,26,2.3,"concrete","#776d67"),
  ],
});

const laneCenterX=[-4.15,-2.49,-.83,.83,2.49,4.15], laneZ=-6.95;
const laneProps=laneCenterX.map((x,i)=>p("bowLane",x,laneZ,0,{
  number:i+1,color:i%2?"#bd8d5b":"#d0a36e",spots:[spot("bowl",0,9.44,PI)],
}));
const alleyShelves=[-4.55,-2.74,-.93,.88,2.69,4.50].map((z,i)=>
  p("bowArcade",12.91,z,-PI/2,{variant:["space","racer","fruit"][i%3],spots:[spot("arcade",0,.91,PI)]}));
const booth=(x,z,heading)=>p("bowDinerBooth",x,z,heading,{
  spots:[
    seated("eat",0,-.68,0,.47,{x:1.02,z:-.68}),
    seated("chat",0,.68,PI,.47,{x:1.02,z:.68}),
  ],
});
const alleyWalls=[
  divider(-13.5,-8.35,-6.93,-8.35,"bath"),divider(-6.93,-17,-6.93,-11.25,"bath"),
  divider(-6.93,-9.80,-6.93,-8.35,"bath"),divider(-13.5,-12.98,-6.93,-12.98,"service"),
  // Partitioned rear bathroom with three stalls and staff/service behind.
  divider(-11.39,-12.95,-11.39,-10.89,"stall",1.74),
  divider(-9.26,-12.95,-9.26,-10.89,"stall",1.74),
  ...[-12.56,-10.43,-8.30].map(x=>divider(x-.83,-10.89,x-.43,-10.89,"stall",1.74)),
  divider(7.06,-17,7.06,-10.45,"service"),divider(7.06,-9.01,7.06,-7.06,"service"),
  divider(7.06,-7.06,13.5,-7.06,"service"),
  divider(7.06,-12.49,13.5,-12.49,"service"),
  divider(10.57,-12.49,10.57,-10.79,"service"),
  divider(-13.5,8.30,-9.34,8.30,"decor",1.14),
  divider(10.12,8.23,13.5,8.23,"decor",1.14),
];
const alleyProps=[
  ...laneProps,
  ...[-3.32,0,3.32].map((x,i)=>p("bowReturn",x,2.61,0,{variant:i%2?"amber":"teal"})),
  ...[-3.32,0,3.32].map(x=>p("bowConsole",x,4.13,PI,{
    spots:[spot("serve",0,.69,PI,{role:"Attendant"})],
  })),
  ...[-3.32,0,3.32].map((x,i)=>p("bowScoreboard",x,-1.36,0,{y:2.76,number:1+2*i})),
  ...[-3.8,0,3.8].flatMap(x=>[-11.80,-7.4,-3.0,2.25].map(z=>ceiling(x,z,"#c0e8db",3.50))),
  p("bowBallRack",-6.2,2.76,PI/2,{spots:[spot("queue",0,.72,PI)]}),
  p("bowBallRack",6.20,2.76,-PI/2,{spots:[spot("queue",0,.72,PI)]}),
  ...[-5.42,-2.6,2.60,5.42].map((x,i)=>p("entryBench",x,6.72,PI,{
    w:1.81,color:i%2?"#b67d70":"#709e9a",spots:[seated("watch",-.47,.04,0,.47,{x:-.47,z:.68}),seated("chat",.48,.04,0,.47,{x:.48,z:.68})],
  })),
  p("bowShoeDesk",-6.60,12.24,0,{spots:[
    spot("serve",-1.02,-1.03,0,{role:"Attendant"}),spot("serve",1.02,-1.03,0,{role:"Attendant"}),
    spot("queue",-.93,1.01,PI),spot("queue",1.0,1.01,PI),
  ]}),
  p("bowShoeWall",-10.33,12.26,PI/2),
  p("entryBench",-6.18,15.49,PI,{w:2.59,color:"#688e93",spots:[seated("chat",-.57,.04,0,.47,{x:-.57,z:.69}),seated("queue",.57,.04,0,.47,{x:.57,z:.69})]}),
  p("bowDinerCounter",8.15,11.63,0,{spots:[
    spot("serve",-1.1,-1.01,0,{role:"Staff"}),spot("serve",1.1,-1.01,0,{role:"Staff"}),
    spot("queue",-1.16,1.05,PI),spot("queue",1.05,1.05,PI),
  ]}),
  p("packingTable",8.08,9.62,0,{w:3.28}),
  p("cinemaSodaStation",8.76,9.62,0,{y:.82}),p("cinemaPopcorn",7.02,9.62,0,{y:.82}),
  p("coldCabinet",12.47,10.16,-PI/2,{color:"#ce9677"}),
  ...[-6.18,-2.88,.42,3.72,6.51].map(z=>booth(-10.97,z,PI/2)),
  ...[-4.6,-.95,2.70,6.08].map(z=>ceiling(-10.15,z,"#ffd398",2.92)),
  ...[-6.55,-3.10,.20,3.50,6.61].map(z=>p("bowWallStar",-13.31,z,PI/2,{y:1.66,color:"#ffd289"})),
  ...alleyShelves,
  p("bowTrophyCase",10.81,14.94,PI,{spots:[spot("watch",0,.96,PI)]}),
  p("bowTrophyCase",12.17,14.94,PI,{spots:[spot("watch",0,.96,PI)]}),
  p("entryBench",8.02,15.48,PI,{w:2.02,color:"#c9816e",spots:[seated("chat",-.43,.04,0,.47,{x:-.43,z:.66}),seated("eat",.43,.04,0,.47,{x:.43,z:.66})]}),
  p("loungeChair",9.82,5.89,PI,{color:"#de9474",spots:[seated("watch",0,.05,0,.45,{x:0,z:.83})]}),
  p("coffeeTable",10.52,7.16,0,{w:1.13,color:"#b1906f"}),
  ...[[-8.15,13.92,"#f6c78d"],[0,12.69,"#f6d5a3"],[8.15,13.93,"#f8c28f"],
    [10.70,-.47,"#afdddc"],[10.68,3.49,"#b5c4ec"],[10.70,6.85,"#f4b8b3"]]
    .map(([x,z,color])=>ceiling(x,z,color,2.94)),
  ...[-12.44,-10.35,-8.19].map(x=>p("toilet",x,-12.19,0)),
  ...[-11.55,-10.45,-9.35].map(z=>p("vanity",-13.04,z,PI/2)),
  p("entryBench",-8.0,-8.84,PI),p("floorDrain",-10.67,-10.01),
  p("serviceStrip",-10.41,-10.21,0,{y:2.35}),
  p("steelShelf",-13.08,-15.88,PI/2),p("storageShelf",-11.59,-16.52,0),
  p("utilitySink",-9.13,-16.53,0),p("steelCabinet",-7.37,-15.99,PI/2),
  p("bowBallRack",8.62,-16.51,0),p("bowBallRack",10.55,-16.51,0),
  p("storageShelf",12.92,-16.13,-PI/2),p("workbench",12.90,-14.91,-PI/2),
  p("toolChest",12.87,-13.77,-PI/2),p("serviceStrip",10.05,-15.07,0,{y:2.42}),
  p("officeDesk",11.59,-10.83,0),p("officeChair",11.59,-9.91,PI),
  p("fileCabinet",12.71,-11.54,-PI/2),p("steelCabinet",8.08,-11.91,0),
  p("noticeBoard",8.52,-12.24,0,{y:1.31}),
  p("serviceCart",7.73,-8.19,0,{spots:[spot("clean",0,.72,PI,{role:"Staff"})]}),
  p("floorDrain",9.51,-8.51),p("serviceStrip",10.30,-9.35,0,{y:2.44}),
  p("landmarkActivity",-3.92,10.25,0,{spots:[spot("chat",0,0,.5),spot("walk",-1.21,-1.35,-PI/2)]}),
  p("landmarkActivity",4.0,9.02,0,{spots:[spot("watch",0,0,PI),spot("chat",1.03,0,-PI/2)]}),
];
const alleySigns=[
  {...text("SPLIT DECISION",0,15.65,2.99,PI,6.6,"#ffcb8b",.43),face:"streamlineItalic"},
  text("SHOE RENTAL",-6.60,12.16,2.57,0,3.14),text("DINER",8.15,11.53,2.63,0,3.3),
  text("THE LANES",0,5.31,2.88,0,5.51,"#a8e8d5",.39),
  text("PINBALL ALLEY",12.63,4.39,2.58,-PI/2,3.58,"#edbdc2"),
  text("DINER",-13.21,3.15,2.68,PI/2,2.91,"#edb989",.35),
  text("RESTROOMS",-6.76,-10.49,2.72,PI/2,1.84),
  text("MAINTENANCE",6.88,-9.78,2.66,-PI/2,2.44),
  text("HALL OF FAME",10.82,14.67,2.28,PI,2.83,"#e7bd91"),
];
export const splitDecisionRoom=serviceRoom({
  label:"Split Decision Lanes",width:27,depth:34,wallHeight:4.29,entryX:0,entryWidth:2.80,
  style:"landmark",previewElevation:.71,previewAzimuth:.28,
  palette:{wall:"#577e81",trim:"#d5a56c",accent:"#cb8069",floor:"#806a66",textile:"#b27a6d",wood:"#bb8652"},
  exterior:{presetKey:"splitDecisionLanes"},props:alleyProps,partitions:alleyWalls,signs:alleySigns,
  zones:[
    zone(0,-6.93,10.14,17.22,"wood","#d6ac78"),
    zone(0,3.51,11.14,3.66,"wood","#d7ad7a"),
    zone(0,7.31,12.22,3.89,"carpet","#835267"),
    zone(0,13.00,27,8.0,"tile","#bcac94"),
    zone(-10.15,0.0,6.70,15.96,"tile","#c3bd98"),
    zone(10.10,.30,6.64,14.92,"carpet","#4c5d72"),
    zone(-10.15,-10.62,6.64,4.52,"tile","#a0bbb0"),
    zone(-10.15,-15.0,6.64,4.00,"concrete","#8c9692"),zone(10.28,-12.03,6.44,9.82,"concrete","#8b9993"),
  ],
});

export const ENTERTAINMENT_ROOMS=Object.freeze({
  matineeVice:matineeViceRoom,
  splitDecisionLanes:splitDecisionRoom,
});
