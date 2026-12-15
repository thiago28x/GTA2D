import fs from "node:fs";
import {validateIslandMap,normalizeIslandMap} from "../shared/island-map-schema.js";
import {districtAt} from "../shared/island-zones.js";
import {getHarborAsset} from "../shared/rust-harbor.js";
import {sampleFoliageBrush} from "../shared/foliage-brush.js";
import {landHeight,onCustomLand} from "../shared/island-math.js";
import {closestPointOnSegment2D} from "../shared/road-network.js";
import {sampleWalkway} from "../shared/island-walks.js";
import {formatNeighborhoodMap} from "./build-island-neighborhoods.mjs";
import {box,inside,overlaps,corners,streetGeometry} from "./fit-vice-key-streets.mjs";

const file=new URL("../data/island-maps/vice-key-1.json",import.meta.url);
const map=normalizeIslandMap(JSON.parse(fs.readFileSync(process.env.VK_BASE||file,"utf8")),"vice-key-1");
if(map.objects.some(o=>o.id.startsWith("vk-home-")))throw Error("Already dressed; use the streetscape baseline to replay.");
// Geometry audit input: for each stable building ID, browser-measured original/varied local AABBs.
if(!process.env.VK_HOME_MESH)throw Error("Set VK_HOME_MESH to the browser-measured home bounds.");
const mesh=JSON.parse(fs.readFileSync(process.env.VK_HOME_MESH,"utf8"));
const round=n=>Math.round(n*1000)/1000;
let state=6347901;
const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
const choose=xs=>xs[Math.floor(rng()*xs.length)];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const {strips,junctions,poles}=streetGeometry(map);
const buildings=map.objects.filter(o=>!o.deleted&&o.category==="building");
const homes=buildings.filter(o=>mesh[o.id]?.next);
const sidewalkHit=(b,gap=.1)=>strips.some(p=>overlaps(b,p,gap));
const firm=(b,margin=.45)=>corners(b).every(([x,z])=>onCustomLand(x,z,margin,map.terrain));
const grade=b=>{const y=corners(b).map(([x,z])=>landHeight(x,z,map));return Math.max(...y)-Math.min(...y);};
const walks=map.terrain.walkways.flatMap(w=>sampleWalkway(w.points,1.45).map(([x,z])=>({x,z,rad:w.width*.5,id:w.id})));
const walking=(b)=>walks.some(p=>inside(b,p.x,p.z,p.rad+.15));
const polesHit=b=>poles.some(p=>inside(b,p.x,p.z,.62));
const rotate=(x,z,yaw)=>[x*Math.cos(yaw)+z*Math.sin(yaw),-x*Math.sin(yaw)+z*Math.cos(yaw)];
const parking=map.objects.filter(o=>o.category==="flat" && !o.deleted && /^vk-street-(drive|guest)-/.test(o.id))
 .map(o=>{const spec=getHarborAsset(o.assetType);return box(o.pos[0],o.pos[2],spec.w*o.scale,spec.d*o.scale,o.rotY);});
const radii={palm:2.2,leafy:2.12,poinciana:2.18,bush:1.01,cluster:3.1,grass:.46,
 "rust-tuft":.55,"rust-reed":.77,"rust-scrub":.78,clothesline:1.45,fence:1.63,hedge:1.55,
 mailbox:.46,shrubPot:.63,lawnChair:.70,beach:.9,crates:.70,barrel:.48,trash:.65,picnic:1.55,dish:.78};
const radius=o=>(radii[o.assetType]??radii[o.category]??.8)*o.scale;
const props=map.objects.filter(o=>!o.deleted&&!["building","car","pier","flat"].includes(o.category))
 .map(o=>({x:o.pos[0],z:o.pos[2],rad:radius(o),o}));
function footprint(o,limits){
 const [a,b,c,d]=limits,off=rotate((a+c)*.5,(b+d)*.5,o.rotY);
 return box(o.pos[0]+off[0],o.pos[2]+off[1],c-a,d-b,o.rotY);
}
const occupied=new Map(buildings.map(o=>[o.id,footprint(o,mesh[o.id].orig)]));
const pads=[];
const detailStats={homes:homes.length,models:0,pads:0,props:0,brush:0,skippedModels:[],unfittedPads:[],skippedProps:[]};
function spawn(tag,asset,x,z,scale,yaw,category,owner){
 const id="vk-home-"+tag+"-"+(map.objects.length+1), label=tag==="pad"?"Tan house foundation":
  tag==="brush"?"Island foliage brush":asset==="shrubPot"?"Porch planter":asset;
 map.objects.push({id,source:"added",category,name:label,assetType:asset,seed:26000+map.objects.length,
   pos:[round(x),0,round(z)],scale:round(scale),rotY:round(yaw),...(owner?{parentId:owner}:{})});
 return id;
}

// Use the exact browser mesh bounds before enabling a variation; no house is rerolled into a new floorplan.
for(const o of homes) {
 const orig=occupied.get(o.id),next=footprint(o,mesh[o.id].next);
 const clashes=[...occupied].some(([id,other])=>id!==o.id&&overlaps(next,other,.10)&&!overlaps(orig,other,.10));
 if(sidewalkHit(next,.12)||parking.some(p=>overlaps(next,p,.34))||clashes||!firm(next,.14)){
  detailStats.skippedModels.push(o.id);continue;
 }
 o.assetType=o.assetType.replace(/^house:/,"house:detailed_");occupied.set(o.id,next);detailStats.models++;
}
const houseClear=(b,owner,gap=.31)=>[...occupied].every(([id,q])=>id===owner||!overlaps(q,b,gap));
const padClean=(b,o)=>firm(b,.24)&&grade(b)<1.12&&!sidewalkHit(b,.14)&&!walking(b)&&!polesHit(b)&&houseClear(b,o.id)&&
 !parking.some(p=>overlaps(p,b,.27))&&!pads.some(p=>overlaps(p,b,.30));
for(const o of homes){
 const b=occupied.get(o.id),typ=o.assetType,home=[o.pos[0],o.pos[2]];
 const specId=/trailer_/.test(typ)?"homepadlong":/mansion/.test(typ)?"homepadestate":
    /(?:ref2|ref3|jake)/.test(typ)?"homepadsquare":"homepad";
 const key="house:rh-"+specId,spec=getHarborAsset(key);
 let fit;
 const ideal=Math.min(1.27,Math.max(.63,Math.min((b.a*2+1.15)/spec.w,(b.b*2+1.35)/spec.d)));
 for(const t of [1,.94,.88,.82,.75,.68,.61,.54]){
  const s=round(ideal*t);
  for(const [ix,iz] of [[0,0],[0,.35],[.30,0],[-.30,0],[0,-.35],[0,-.73],[.54,-.38],[-.54,-.38]]){
   const off=rotate(ix,iz,o.rotY),q=box(round(home[0]+off[0]),round(home[1]+off[1]),spec.w*s,spec.d*s,o.rotY);
   if(padClean(q,o)){fit={s,q};break;}
  }
  if(fit)break;
 }
 if(!fit){detailStats.unfittedPads.push(o.id);continue;}
 spawn("pad",key,fit.q.x,fit.q.z,fit.s,o.rotY,"flat",o.id);
 pads.push(fit.q);
 detailStats.pads++;
}

function clearProp(x,z,rad,allowPad=false){
 const q=box(x,z,rad*1.76,rad*1.76);
 return firm(q,.46)&&!sidewalkHit(q,.20)&&houseClear(q,null,.28)&&!walking(q)&&!polesHit(q)&&
  !parking.some(p=>overlaps(p,q,.56))&&(allowPad||!pads.some(p=>overlaps(p,q,.35)))&&
  !props.some(p=>dist(p,{x,z})<p.rad*.78+rad*.92);
}
const yardAsset=(o,i)=>{
 const list=o.assetType.includes("trailer")?["lawnChair","clothesline","barrel","trash","shrubPot","crates"]:
   o.assetType.includes("mansion")?["shrubPot","lawnChair","mailbox","shrubPot","picnic"]:
   /ref[23]|jake/.test(o.assetType)?["crates","clothesline","lawnChair","shrubPot","mailbox","barrel"]:
   ["mailbox","shrubPot","lawnChair","trash","shrubPot","clothesline","picnic"];
 return list[(o.seed+i*3)%list.length];
};
for(const o of homes){
 const b=occupied.get(o.id);let count=0;
 const attempts=[];
 for(const side of [-1,1])for(const off of [.75,1.45,2.1])for(const along of [.32,.83,-.40,-.90])
  attempts.push([b.x+(b.a+off)*b.u[0]*side+b.v[0]*b.b*along,b.z+(b.a+off)*b.u[1]*side+b.v[1]*b.b*along]);
 for(const off of [.85,1.3,1.85])for(const side of [-.7,.7,-.18,.3])
  attempts.push([b.x+b.a*side*b.u[0]+(b.b+off)*b.v[0],b.z+b.a*side*b.u[1]+(b.b+off)*b.v[1]]);
 for(const [x,z] of attempts){
  if(count>=(o.seed%4===0?3:2))break;
  const scale=.84+rng()*.30;
  let type=yardAsset(o,count);
  if(!clearProp(x,z,(radii[type]??.70)*scale,true))type="shrubPot";
  const rad=(radii[type]??.70)*scale;
  if(!clearProp(x,z,rad,true))continue;
  const yaw=o.rotY+(type==="clothesline"?Math.PI*.5:(rng()-.5)*.48);
  spawn("yard",type,x,z,scale,yaw,"prop",o.id);
  props.push({x,z,rad});count++;detailStats.props++;
 }
 if(!count)detailStats.skippedProps.push(o.id);
}

// Broad, overlapping brush dabs with seed-stable clustering, not uniform carpet.
// Keep the beach mostly open and keep the playable entrances/line of sight clear.
const strokes=map.terrain.beachStrokes??[];
const cap=468;
function beach(x,z){
 let painted=false;
 for(const s of strokes){
  const pts=Array.isArray(s.points[0])?s.points:Array.from({length:s.points.length/2},(_,i)=>s.points.slice(2*i,2*i+2));
  if(pts.some((a,i)=>closestPointOnSegment2D(x,z,...a,...(pts[i+1]??a)).dist<s.radius))painted=!s.erase;
 }
 return painted;
}
let clusters=0;
const dabs=[];
for(let z=-88;z<=94;z+=7.5)for(let x=-242;x<=267;x+=7.5)
 if(onCustomLand(x,z,0,map.terrain))dabs.push({x,z,order:rng()});
dabs.sort((a,b)=>a.order-b.order);
for(const {x,z} of dabs){
 if(detailStats.brush>=cap)break;
 const gather=Math.max(0,Math.sin(x*.053+z*.092)+Math.cos(z*.14-x*.056));
 if(rng()<.30-.10*gather)continue;
 for(let i=0;i<(gather>1?5:3)&&detailStats.brush<cap;i++){
  const sample=sampleFoliageBrush(x+(rng()-.5)*3,z+(rng()-.5)*3,5.3,{random:rng});
  const {x:a,z:b}=sample,shore=beach(a,b),zone=districtAt(map.zones,a,b);
  let type=sample.type;
  if(shore){
   if(rng()<.71)continue;type=choose(["palm","grass","grass","rust-reed"]);
  }else if(zone==="commercial-premium"){
   type=rng()<.23?"poinciana":choose(["grass","grass","bush","rust-tuft"]);
  }else if(type==="cluster"&&(clusters>=15||gather<1||rng()<.57))type="bush";
  if(type==="leafy"&&zone==="housing-budget"&&rng()<.45)type="palm";
  const sc=.72+rng()*.43,rad=(radii[type]??1)*sc;
  if(!clearProp(a,b,rad)||junctions.some(j=>Math.hypot(a-j.x,b-j.z)<j.radius+rad+2.6))continue;
  spawn("brush",type,a,b,sc,sample.rotY,"foliage");
  if(type==="cluster")clusters++;
  props.push({x:a,z:b,rad});detailStats.brush++;
 }
}
const result=validateIslandMap(map,map.regionId);
if(!result.ok)throw Error(result.errors.join("; "));
if(detailStats.models<70||detailStats.pads<90||detailStats.props<175||detailStats.brush<235)throw Error(JSON.stringify(detailStats));
if(map.objects.some(o=>o.category==="car"&&!o.deleted))throw Error("Parked vehicles reintroduced");
console.log(JSON.stringify(detailStats));
if(process.env.VK_HOME_REPORT)fs.writeFileSync(process.env.VK_HOME_REPORT,JSON.stringify(detailStats,null,2));
if(process.argv.includes("--write"))fs.writeFileSync(file,formatNeighborhoodMap(result.map));
