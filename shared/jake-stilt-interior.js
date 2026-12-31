import { homePropCollisionSpec } from "./home-prop-catalog.js";
import { JAKE_BLUE_STILT_SHELL, jakeUpperSlider } from "./stilt-house-layout.js";

export const JAKE_STILT_PRESET = "jake_blue_stilt";
const shell=JAKE_BLUE_STILT_SHELL;
const halfW=shell.width/2, halfD=shell.depth/2, roomSplit=-1.10;
const entry=jakeUpperSlider(shell);
const q=Math.PI/2, pi=Math.PI;
const walls=[];
const wall=(x1,z1,x2,z2,options={})=>walls.push({x1,z1,x2,z2,height:shell.wallHeight,kind:"outer",...options});
wall(-halfW,-halfD,roomSplit,-halfD);
wall(roomSplit,-halfD,halfW,-halfD,{lining:"galley"});
wall(halfW,-halfD,halfW,halfD,{window:true});
wall(halfW,halfD,entry.x+.575,halfD,{window:true});
wall(entry.x+.575,halfD,entry.x-.575,halfD,{entryDoor:true,slider:true});
wall(entry.x-.575,halfD,roomSplit,halfD,{window:true});
wall(roomSplit,halfD,-halfW,halfD,{window:true});
wall(-halfW,halfD,-halfW,-halfD,{window:true});
wall(roomSplit,-halfD,roomSplit,-.73,{kind:"partition",height:1.96});
wall(roomSplit,.73,roomSplit,halfD,{kind:"partition",height:1.96});
const floors = [
  {x:(-halfW+roomSplit)/2,z:0,w:halfW+roomSplit,d:shell.depth,finish:"saltwood",color:"#a1805d",role:"bedroom",
    polygon:[[-halfW,-halfD],[roomSplit,-halfD],[roomSplit,halfD],[-halfW,halfD]]},
  {x:(roomSplit+halfW)/2,z:0,w:halfW-roomSplit,d:shell.depth,finish:"saltwood",color:"#ad895e",role:"living",
    polygon:[[roomSplit,-halfD],[halfW,-halfD],[halfW,halfD],[roomSplit,halfD]]},
];
const p=(type,x,z,heading=0,overrides={})=>({type,x,z,heading,...overrides});
const props = [
  p("bed",-2.50,-.98,0,{w:1.03,d:1.63,color:"#529195"}),
  p("nightstand",-1.587,-1.62,0,{w:.38,d:.37}),
  p("tableLamp",-1.587,-1.62,0,{y:.49,color:"#ffd4a1"}),
  p("rug",-2.17,.95,q,{w:1.23,d:.75,color:"#6c9b8e"}),
  p("dresser",-2.62,1.71,pi,{w:.82,d:.30}),
  p("boxFan",-2.61,1.70,pi,{y:.86,solid:false}),
  p("snakePlant",-2.78,.48,0,{w:.34,d:.34,color:"#8e9a83"}),
  p("kitchenRun",1.41,-1.64,0,{w:1.64,d:.58}),
  p("fridge",2.69,-1.56,0,{w:.57,d:.61}),
  p("wallSconce",1.50,-1.89,0,{y:1.63,color:"#f7e1bc"}),
  p("sofa",.07,1.58,pi,{w:1.53,d:.66,color:"#5e8795"}),
  p("coffeeTable",.18,.54,pi,{w:.68,d:.38}),
  p("rug",.19,.70,0,{w:1.54,d:1.74,color:"#a3a390"}),
  p("mediaConsole",-.34,-1.72,0,{w:.88,d:.33}),
  p("floorLamp",.88,1.69,0,{color:"#ffe0a1"}),
  p("tackleRack",2.89,.48,-q),
  p("artwork",-2.51,-1.84,0,{w:.67,h:.39,y:1.38}),
  p("boatingBoard",-.29,-1.85,0,{y:1.34}),
  p("dockCrate",2.66,1.67,pi),
];
const rect=(x,z,halfW,halfD,rotY)=>({x,z,halfW,halfD,rotY,body:{halfW,halfD,offsetZ:0}});
const colliders=walls.map(w=>rect((w.x1+w.x2)/2,(w.z1+w.z2)/2,Math.hypot(w.x2-w.x1,w.z2-w.z1)/2,
  .065,Math.atan2(w.z1-w.z2,w.x2-w.x1)));
for(const prop of props){
  const spec=homePropCollisionSpec(prop);
  if(spec.solid)colliders.push(rect(prop.x,prop.z,spec.w/2,spec.d/2,prop.heading));
}

export const JAKE_STILT_INTERIOR = Object.freeze({
  label:"Jake Blue Stilt · Upstairs", width:shell.width, depth:shell.depth,
  centerX:0, centerZ:0, wallHeight:shell.wallHeight,
  previewElevation:.90,previewAzimuth:.28,style:"jakeStilt",localCutaway:true, floors,walls,props,colliders,
  palette:{wall:"#537980",accent:"#64736a",wood:"#806449",trim:"#9a8b6f",textile:"#5f9697"},
  spawn:{x:entry.x,z:halfD-.77,heading:pi},exit:{x:entry.x,z:halfD-.24,radius:.84},
});
