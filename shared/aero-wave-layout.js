// Tidal Wave shared room layout. Use the exact curves of the existing mall
// exterior, not a scaled rectangular aquarium hiding behind it.
import {waveMallPlan,WAVE_MALL} from "./wave-mall.js";
import {serviceRoom,serviceProp as p,segment as wall,zone} from "./service-room-layout.js";
import {deepEndAquariumRoom} from "./landmark-aquarium-chapel-rooms.js";
import {homePropSpec} from "./home-prop-catalog.js";
export const AERO_WAVE_LIGHT=Object.freeze({background:"#a4e3fa",sunColor:0xfaffed,sunIntensity:.82,hemiIntensity:.96,mesh:1.04,floor:.96,finish:"tile"});
const PI=Math.PI;
export const WAVE_BAYS=Object.freeze([
  {name:"TROPICAL SHOALS",kind:"tropical",color:"#62d6c3"},
  {name:"SPLASH GIFTS",kind:"gift",color:"#a6e366"},
  {name:"MOON JELLY",kind:"jelly",color:"#b5a8ee"},
  {name:"AQUA CAFE",kind:"cafe",color:"#70ddeb"},
  {name:"RAY LAGOON",kind:"rays",color:"#42aee6"},
  {name:"PEARL & SHELL",kind:"gift",color:"#eab99c"},
  {name:"CORAL REEF",kind:"reef",color:"#83d9c2"},
  {name:"SUNDAE STAND",kind:"snack",color:"#f2d681"},
].map((b,i)=>Object.freeze({...b,start:i/8,end:(i+1)/8,u:(i+.5)/8})));
export const wavePoint=(u,v)=>{const [x,z]=waveMallPlan(u,v);return{x,z};};
export function waveHeading(u,v=.55){
  const a=wavePoint(u,v),b=wavePoint(u,0);
  return Math.atan2(b.x-a.x,b.z-a.z);
}
const mark=(kind,x,z,heading=PI,extra={})=>({kind,x,z,heading,...extra});
const original=deepEndAquariumRoom;
const reuse=(type,extra={})=>({...original.props.find(p=>p.type===type),type,...extra});
const fixed=(type,x,z,heading=0,extra={})=>reuse(type,{x,z,heading,...extra});
const inBay=(bay,type,v,along=0,inward=0,extra={})=>{
  const {x,z}=wavePoint(bay.u,v),heading=waveHeading(bay.u,v),c=Math.cos(heading),s=Math.sin(heading);
  return fixed(type,x+along*c+inward*s,z-along*s+inward*c,heading+(extra.rotate??0),extra);
};
const viewSpots=(w,d)=>[-.30,0,.30].map((f,i)=>mark(i===1?"point":"viewTank",f*w,d*.5+.68,PI));
const rearWall=(a,b)=>{
  const x=(a.x+b.x)/2,z=(a.z+b.z)/2;
  const side=Math.abs(x)/25>-z/19.8?(x<0?"left":"right"):"rear";
  return wall(a.x,a.z,b.x,b.z,{side});
};
const arc=Array.from({length:WAVE_MALL.bays+1},(_,i)=>wavePoint(i/WAVE_MALL.bays,1));
// Preserve the wide south opening and curved plaza apron of the exterior.
const south=[{x:24,z:12},{x:20.1,z:16.9},{x:12.5,z:19.1},{x:6.4,z:20.0},
  {x:0,z:20.3},{x:-6.4,z:20},{x:-12.5,z:19.1},{x:-20.1,z:16.9},{x:-24,z:13.0}];
export const waveFloorOutline=Object.freeze([...arc,...south]);
const perimeter=waveFloorOutline.map((a,i)=>{
  const b=waveFloorOutline[(i+1)%waveFloorOutline.length];
  return i<arc.length-1?rearWall(a,b):wall(a.x,a.z,b.x,b.z,{side:"front",renderHeight:.52});
});
const partitions=[];
for(let i=0;i<=8;i++){
  const u=i/8,a=wavePoint(u,.48),b=wavePoint(u,1);
  partitions.push(wall(a.x,a.z,b.x,b.z,{finish:"aero",height:2.82}));
}
for(const bay of WAVE_BAYS){
  // An actual open storefront, wide enough to walk into the shop. Narrow
  // opaque return wings leave a central opening, with glass display framing.
  for(const [a,b] of [[bay.start,bay.start+.020],[bay.end-.020,bay.end]]){
    const v=wavePoint(a,.48),w=wavePoint(b,.48);
    partitions.push(wall(v.x,v.z,w.x,w.z,{finish:"aero",height:2.66}));
  }
}
const props=[];
const put=(...items)=>props.push(...items);
for(const bay of WAVE_BAYS){
  const {kind}=bay;
  if(kind==="tropical"){
    put(inBay(bay,"aqTropicalTank",.82,-1.55,0,{w:2.78,d:1.45,h:2.38,variant:"clown",spots:viewSpots(2.78,1.45)}),
        inBay(bay,"aqTropicalTank",.83,1.55,0,{w:2.78,d:1.45,h:2.38,variant:"yellow",spots:viewSpots(2.78,1.45)}));
  }else if(kind==="gift"){
    for(const a of [-2.0,0,2.0])put(inBay(bay,"aqGiftRack",.89,a,0,{w:1.73,variant:a===0?"plush":"books",spots:[mark("read",0,.83)]}));
    put(inBay(bay,"serviceCounter",.67,1.8,0,{w:1.95,d:.70,h:1.05,variant:"gift",spots:[mark("serve",0,-.86,0,{role:"Staff"}),mark("queue",0,.94)]}),
        inBay(bay,"aqExhibitPlinth",.65,-1.75,0,{variant:"shell",spots:[mark("read",0,.78)]}));
  }else if(kind==="jelly"){
    put(inBay(bay,"aqJellyTower",.83,-1.55,0,{w:2.18,d:2.18,variant:"violet",spots:[mark("viewTank",0,1.75),mark("point",-1.32,.8)]}),
        inBay(bay,"aqJellyTower",.83,1.55,0,{w:2.18,d:2.18,variant:"pink",spots:[mark("viewTank",0,1.75),mark("point",1.32,.8)]}));
  }else if(kind==="cafe"||kind==="snack"){
    put(inBay(bay,"serviceCounter",.83,0,0,{w:4.05,d:1.10,h:1.12,variant:kind,spots:[mark("serve",0,-1.0,0,{role:"Staff"}),mark("queue",-.9,1.08),mark("queue",.9,1.08)]}),
        inBay(bay,"aqOceanBench",.60,-2.05,0,{w:1.96,spots:[mark("sip",-.50,.02,0,{seat:.50,approach:{x:-.5,z:.88}}),mark("chat",.50,.02,0,{seat:.50,approach:{x:.5,z:.88}})]}),
        inBay(bay,"aqOceanBench",.60,2.05,0,{w:1.96,spots:[mark("eat",-.5,.02,0,{seat:.50,approach:{x:-.5,z:.88}}),mark("chat",.5,.02,0,{seat:.50,approach:{x:.5,z:.88}})]}));
  }else if(kind==="rays"||kind==="reef"){
    const typ=kind==="rays"?"aqDeepRayTank":"aqGreatReefTank",w=kind==="rays"?6.2:5.8,d=2.8;
    put(inBay(bay,typ,.84,0,0,{w,d,h:3.0,spots:viewSpots(w,d)}),
        inBay(bay,"aqEducationBoard",.57,-1.45,0,{variant:kind==="rays"?"currents":"reef",w:1.30,spots:[mark("read",0,.78)]}));
  }
  // Column at each shop threshold, alternating single-species planters.
  const u=bay.start+.012,a=wavePoint(u,.405),b=wavePoint(bay.end-.014,.405);
  put(fixed("aqBasaltPlanter",a.x,a.z,waveHeading(u),{w:1.35,d:.65,h:.95,variant:"jade",spots:[]}),
      fixed("aqFernGarden",b.x,b.z,waveHeading(bay.end-.014),{w:1.10,d:.65,h:.82,variant:"warm",spots:[]}));
  const top=wavePoint(bay.u,.33);
  put(fixed("aqOceanPendant",top.x,top.z,waveHeading(bay.u),{y:3.54,spots:[]}));
  if(bay.kind==="gift"||bay.kind==="jelly"||bay.kind==="reef"){
    const leaf=wavePoint(bay.u,.50);
    put(fixed("aqCanopy",leaf.x,leaf.z,waveHeading(bay.u),{w:2.35,d:.96,y:3.02,h:.76,variant:"jade",spots:[]}));
  }
}
// Central, 360-degree shark habitat. Its shape and three swimming shark
// rigs are inherited from the first Aqua Paradise, not a new flat display.
const centerZ=-.25,sharkW=24.4,sharkD=8.90;
put(fixed("aqSharkTank",0,centerZ,0,{
  w:sharkW,d:sharkD,h:4.05,aeroPanoramic:true,
  spots:[...[-9,-6,-3,0,3,6,9].flatMap((x,i)=>[
    mark(i%3?"viewTank":"point",x,sharkD/2+.92,PI,{focus:{x,z:0}}),
    mark(i%3?"point":"viewTank",x,-sharkD/2-.92,0,{focus:{x,z:0}}),
  ]),mark("point",-sharkW/2+.15,3.75,PI/2,{role:"Shark Guide",focus:{x:0,z:0}})]}));
for(const side of [-1,1]){
  put(fixed("aqOceanBench",side*6.7,7.28,PI,{w:2.75,spots:[mark("watch",-.65,.02,0,{seat:.50,approach:{x:-.65,z:.84}}),mark("chat",.65,.02,0,{seat:.50,approach:{x:.65,z:.84}})]}),
      fixed("aqOceanBench",side*6.25,-7.3,0,{w:2.75,spots:[mark("viewTank",-.65,.02,0,{seat:.50,approach:{x:-.65,z:.84}}),mark("read",.65,.02,0,{seat:.50,approach:{x:.65,z:.84}})]}),
      fixed("aqMangrove",side*11.7,16.0,side*.28,{w:3.25,d:2.15,h:3.85,variant:"jade",spots:[]}),
      fixed("aqFernGarden",side*15.25,11.70,side*.28,{w:1.85,d:1.2,spots:[]}),
      fixed("aqBasaltPlanter",side*13.8,7.7,PI/2,{w:2.10,d:.80,spots:[]}),
      fixed("aqBasaltSpire",side*10.7,10.4,0,{w:1.55,d:1.55,h:3.60,spots:[]}),
      fixed("aqTrailLantern",side*5.7,11.3,0,{spots:[]}),
      fixed("aqBasaltSpire",side*15.1,-5.25,0,{w:1.35,d:1.35,h:3.45,spots:[]}),
      fixed("aqEducationBoard",side*12.0,6.0,side*PI/5,{variant:"shark",spots:[mark("read",0,.84)]}),
      fixed("aqBasaltPlanter",side*17.25,1.8,PI/2,{w:2.42,d:1.05,spots:[]}),
      fixed("aqFernGarden",side*17.1,4.0,PI/2,{w:1.68,d:.86,spots:[]}),
      fixed("aqBasaltPlanter",side*12.5,18.0,side*.26,{w:2.46,d:1.03,spots:[]}),
      fixed("aqOceanBench",side*13.2,13.9,side*PI/2,{w:2.36,spots:[mark("watch",-.65,.02,0,{seat:.50,approach:{x:-.65,z:.84}}),mark("chat",.65,.02,0,{seat:.50,approach:{x:.65,z:.84}})]}),
      fixed("aqWoodCrossing",side*16.35,8.6,side*.48,{w:1.72,d:1.54,spots:[]}),
      fixed("aqJungleArch",side*16.2,8.3,side*.48,{w:3.4,d:.73,h:3.54,spots:[]}));
}
// Two freestanding kiosk islands on the sunny arrival plaza. No back-wall
// copies or artificial maze: the central path stays open to the habitat.
put(fixed("aqTicketDesk",-6.6,14.7,0,{w:2.9,d:1.02,spots:[mark("serve",0,-1.05,0,{role:"Staff"}),mark("queue",0,1.16)]}),
    fixed("serviceCounter",6.6,14.7,0,{w:3.0,d:1.05,h:1.10,variant:"snack",spots:[mark("serve",0,-1,0,{role:"Staff"}),mark("queue",0,1.05)]}),
    fixed("aqExhibitPlinth",-2.72,12.05,0,{variant:"shell",spots:[mark("read",0,.92)]}),
    fixed("aqExhibitPlinth",2.72,12.05,0,{variant:"coral",spots:[mark("point",0,.92,PI,{role:"Guide"})]}),
    fixed("aqTouchPool",0,-10.03,0,{w:4.5,d:2.6,spots:[mark("point",-1.45,1.98,PI,{role:"Aquarist"}),mark("viewTank",0,1.98),mark("point",1.45,1.98)]}));
const signs=WAVE_BAYS.map(b=>{
  const a=wavePoint(b.u,.475);
  const heading=waveHeading(b.u);
  // Mount lettering on the *front* face of the colored projecting awning.
  // service-interior adds its usual .096m panel offset afterwards.
  return{text:b.name,x:a.x+Math.sin(heading)*.655,z:a.z+Math.cos(heading)*.655,
    heading,y:2.94,w:4.1,h:.34,color:"#f6ffff",bgColor:"#137db0",face:"roundModern"};
});
signs.push(
  {text:"TIDAL WAVE",x:0,z:-19.4,y:3.8,w:5.2,h:.50,heading:0,color:"#f6ffff",bgColor:"#168dbb",face:"roundModern"},
  {text:"BLUE PLANET",x:0,z:4.31,y:.27,w:3.5,h:.23,heading:0,color:"#f6ffff",bgColor:"#168dbb",face:"roundModern"},
  {text:"BLUE PLANET",x:0,z:-4.86,y:.27,w:3.5,h:.23,heading:PI,color:"#f6ffff",bgColor:"#168dbb",face:"roundModern"},
  {text:"TICKETS",x:-6.6,z:14.88,y:1.68,w:1.60,h:.32,heading:0,color:"#f6ffff",bgColor:"#168dbb",face:"roundModern"},
  {text:"ICE & SODA",x:6.6,z:14.9,y:1.70,w:2.2,h:.32,heading:0,color:"#f6ffff",bgColor:"#168dbb",face:"roundModern"},
);
const regions=[...WAVE_BAYS.flatMap(b=>[wavePoint(b.u,.11),wavePoint(b.u,.34)]),
  {x:-8,z:10},{x:8,z:10},{x:0,z:15.5},{x:-14,z:1.2},{x:14,z:1.2}];
const plan=serviceRoom({label:"Tidal Wave · Aqua Paradise",width:56,depth:45,
  wallHeight:3.98,entryWidth:3.3,previewElevation:.78,previewAzimuth:.24,style:"landmark",
  exterior:{presetKey:"tidal_wave_mall"},palette:{wall:"#e0f7ff",trim:"#267eae",accent:"#6ed7dc",floor:"#e2f7f2",wood:"#e2f6f1",textile:"#b7e35e"},
  perimeter,partitions,props,signs,regions,zones:[
    zone(0,11.7,43,15.9,"tile","#eaf9f4"),zone(0,-13.6,38,10.7,"tile","#d4eff5"),
    zone(0,0,34,13.2,"tile","#dfefed")
  ]});
const mapped=plan.props.map(p=>{
  const spec=homePropSpec(p),lit=spec.light;
  return {...p,...(lit?{light:{...lit,strength:lit.strength*.70,
    color:p.type==="aqJellyTower"?(p.variant==="pink"?"#bc81ff":"#64b5ff"):p.type.includes("Pendant")?"#effffa":"#69dfff"}}:{})};
});
export const tidalWaveAeroPlan=Object.freeze({...plan,
  props:mapped,floorOutline:waveFloorOutline,aeroWave:true,aeroTheme:AERO_WAVE_LIGHT,
  spawn:{x:0,z:18.3,heading:PI},exit:{x:0,z:19.35,radius:1.30},
  viewBounds:{width:54.9,depth:41.4,centerX:0,centerZ:0},
});

