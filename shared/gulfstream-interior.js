// Mirrors the 7.6 × 2.6 m Gulfstream's real shell: two cropped ends, side
// entry near the hitch, and a single unobstructed aisle past the galley.
import { homePropCollisionSpec } from "./home-prop-catalog.js";

export const GULFSTREAM_PRESET = "trailer_gulfstream";
export const GULFSTREAM_ENTRY = Object.freeze({x:1.90, z:.63, approachZ:1.6});
const outline = [[-3.8,-1.10],[-3.5,-1.30],[3.42,-1.30],[3.8,-1.13],
  [3.8,1.13],[3.42,1.30],[2.76,1.30],[1.84,1.30],[-3.5,1.30],[-3.8,1.10]];
const walls = outline.map(([x1,z1],i) => {
  const [x2,z2] = outline[(i+1)%outline.length];
  return {x1,z1,x2,z2,height:2.25,kind:"outer",window:[1,3,7].includes(i),entryDoor:i===6};
});
const p=(type,x,z,heading=0,overrides={})=>({type,x,z,heading,...overrides});
const q=Math.PI/2;
const props=[
  p("bed",-2.76,-.65,q,{w:1.01,d:1.72,color:"#819f86"}),
  p("nightstand",-1.60,-.96,0,{w:.32,d:.38}),
  p("tableLamp",-1.60,-.96,0,{y:.49,color:"#ffd5a3"}),
  p("artwork",-3.70,-.38,q,{w:.60,h:.34,y:1.30}),
  p("kitchenRun",.0,-.94,0,{w:1.66,d:.53}),
  p("wallSconce",.20,-1.19,0,{y:1.53,color:"#ffdcac"}),
  p("fridge",1.16,-.91,0,{w:.52,d:.57}),
  p("sofa",-.12,.97,Math.PI,{w:1.42,d:.55,color:"#77958b"}),
  p("rug",-.40,.02,0,{w:1.56,d:.50,color:"#cb9f68"}),
  p("entryBench",3.34,-.18,-q,{w:1.06,d:.47,color:"#b57d5b"}),
  p("boatingBoard",2.59,-1.18,0,{w:.67,y:1.31}),
  p("snakePlant",3.04,-.97,0,{w:.31,d:.31,color:"#b47d5f"}),
  p("wallSconce",3.65,-.16,-q,{y:1.57,color:"#ffd29e"}),
];
const rect=(x,z,halfW,halfD,rotY)=>({x,z,halfW,halfD,rotY,body:{halfW,halfD,offsetZ:0}});
const colliders=walls.map(w=>rect((w.x1+w.x2)/2,(w.z1+w.z2)/2,Math.hypot(w.x2-w.x1,w.z2-w.z1)/2,
  .065,Math.atan2(w.z1-w.z2,w.x2-w.x1)));
for(const prop of props){
  const spec=homePropCollisionSpec(prop);
  if(spec.solid)colliders.push(rect(prop.x,prop.z,spec.w/2,spec.d/2,prop.heading));
}
export const GULFSTREAM_INTERIOR = Object.freeze({
  label:"Gulfstream Travel Trailer",width:7.6,depth:2.6,centerX:0,centerZ:0,wallHeight:2.25,
  previewElevation:1.03,previewAzimuth:.20,floors:[{x:0,z:0,w:7.6,d:2.6,polygon:outline,
    finish:"wood",color:"#af8e6e",role:"living"}],walls,props,colliders,
  palette:{wall:"#decda8",accent:"#618278",wood:"#ae7c53",trim:"#f3dfb4",textile:"#73988a"},
  spawn:{x:2.30,z:.48,heading:Math.PI},exit:{x:2.30,z:1.01,radius:.82},
});
