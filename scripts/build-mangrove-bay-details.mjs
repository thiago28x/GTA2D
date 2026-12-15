// Explicit finishing pass for the fishing town. Existing terrain and roads
// stay intact. Only the stable mb-* ids in this file are regenerated.
import {readFileSync,writeFileSync} from "node:fs";
import {normalizeIslandMap,validateIslandMap} from "../shared/island-map-schema.js";
import {onCustomLand,getIslandBoundsZ} from "../shared/island-math.js";
import {MANGROVE_ASSETS,MANGROVE_BAY_ID} from "../shared/mangrove-assets.js";
import {sampleWalkway} from "../shared/island-walks.js";
import {closestPointOnSegment2D} from "../shared/road-network.js";
import {isVehicleFootprintClearOfRoads} from "../shared/island-layout.js";
import {getVehicleSpec} from "../shared/vehicle-catalog.js";
import {context,addRoadLot,formatNeighborhoodMap,onDry,ensureMangroveRoad} from "./build-island-neighborhoods.mjs";

const url=new URL("../data/island-maps/mangrove-bay-2.json",import.meta.url);
const raw=JSON.parse(readFileSync(url,"utf8"));
raw.objects=raw.objects.filter(o=>!o.id.startsWith("mb-"));
raw.terrain.walkways=(raw.terrain.walkways??[]).filter(w=>!w.id.startsWith("lowbank-"));
raw.terrain.marshTint=[-92,62,38,31];
ensureMangroveRoad(raw);
const map=normalizeIslandMap(raw,MANGROVE_BAY_ID), ctx=context(map);
const placed=[];
const r2=n=>Math.round(n*100)/100;
for(const [i,[id,key,x,z,s,range]] of [
  ["mudlark","bait",-92,39,1.0,17],["fishing-coop","coop",-80,38,.94,19],
  ["outboard","outboard",-98,15,.86,16],["waterside-shack-1","stilt",-67,32,.81,14],
  ["waterside-shack-2","stilt",-64,26,.89,15],["waterside-shack-3","stilt",-100,29,.84,15],
  ["waterside-shack-4","stilt",-75,46,.84,17],["shore-trailer-1","trailer_single_wide",-57,18,.87,15],
  ["shore-trailer-2","trailer_teardrop",-54,38,.79,15],
  ["last-ferry-galley","chowder",-8,35,1.05,15],["ebb-tide","storefront",-25,-32,.97,14],
  ["cove-barber","barberShop",-30,-9,.85,15],["fresh-fish","fishStand",-4,-36,.89,16],
  ["cove-hardware","hardwareStore",-44,9,.92,18],
  ["hammock-house-1","home",67,-36,.95,12],["hammock-house-2","home",72,-51,.91,14],
  ["hammock-house-3","home",58,-56,.90,13],["hammock-house-4","home",83,-39,.86,16],
  ["hammock-house-5","home",38,-35,.94,14],
  ["bayfront-cottage-1","home",37,3,.85,16],["bayfront-cottage-2","stilt",37,32,.91,13],
  ["bayfront-cottage-3","stilt",55,38,.91,15],["bayfront-cottage-4","home",68,12,.97,14],
  ["bayfront-cottage-5","stilt",76,29,.86,14],["east-landing-store","bait",100,25,.86,16],
  ["east-landing-cottage","stilt",102,36,.87,17],["cove-cottage","home",-38,-38,.90,16]
].entries()){
 const native=MANGROVE_ASSETS[key],asset=native?"mb-"+key:key;
 const opt=addRoadLot(ctx,asset,"mb-"+id,native?.name??id.replaceAll("-"," "),x,z,s,"town",2200+i,range);
 if(opt)placed.push([id,opt.b.x,opt.b.z]);
}
function add(id,key,x,z,rotY=0,scale=1,seed=1,y=0){
  const a=MANGROVE_ASSETS[key];
  map.objects.push({id:"mb-"+id,source:"added",name:a.name,category:a.flat?"flat":"building",
    assetType:"house:mb-"+key,seed,pos:[x,y,z],rotY,scale,pad:{mode:"hidden"}});
}
function walk(id,name,surface,width,points){
  raw.terrain.walkways.push({id:"lowbank-"+id,name,surface,width,points});
}
walk("west","Lowbank netwalk","boardwalk",2.25,[[-98,34],[-97,41],[-93,46],[-88,50],[-82,54],[-76,57],[-75,62],[-75,64]]);
walk("cove","Reedwater foot cut","gravel",1.83,[[-43,29],[-43,35],[-44,43],[-44,49],[-51,52],[-58,54],[-65,55],[-71,56],[-74,58]]);
walk("east","East Landing path","boardwalk",2.22,[[88,16],[92,20],[91,25],[92,32],[96,39],[96,44]]);
for(const [i,x,pier] of [[1,-75,"wide"],[2,-87,"long"],[3,96,"medium"]]){
  const shore=getIslandBoundsZ(x,map).southZ,len=pier==="wide"?14:pier==="long"?15.5:11.5;
  map.objects.push({id:"mb-public-pier-"+i,source:"added",name:i===3?"East Landing Pier":"Lowbank Fishing Dock",
    category:"pier",assetType:"pier:"+pier,seed:1,pos:[x,0,r2(shore+len*.5-1)],rotY:0,scale:1});
}
const shore=getIslandBoundsZ(-79,map).southZ;
add("boat-ramp","ramp",-79,r2(shore-3.2),0,1.04);
add("launch-placard","marker",-101,41,Math.PI,.85);
add("cove-placard","covemarker",-12,0,Math.PI,.90);
add("reedwater-placard","trailmark",-65,38,1.5,.82);
add("east-placard","marker",100,34,Math.PI,.79);
for(const [i,k,x,z,rot,s] of [
 [1,"net",-89,52,0,.97],[2,"net",-81,58,1.57,.92],[3,"net",-69,58,0,.90],[4,"net",89,37,1.57,.84],
 [5,"crate",-101,43,0,.88],[6,"crate",-86,51,0,.92],[7,"crate",-77,59,.11,.92],[8,"crate",99,37,0,.80],
 [9,"sand",-96,42,1.31,1.16],[10,"sand",-86,52,0,1.12],[11,"sand",-75,55,0,1.05],[12,"sand",93,38,0,1.1],
 [13,"sand",-68,28,0,.95],[14,"sand",-4,4,0,.95],[15,"sand",-25,-32,0,.92],
 [16,"rail",-82,57,-.58,.90],[17,"rail",-87,45,1,.82],[18,"rail",-52,56,0,.86],
 [19,"rail",98,40,1.57,.90],[20,"rail",-69,59,1.39,.80],
]) add("working-yard-"+i,k,x,z,rot,s,21+i);

// Small groves back the shore shacks and leave the actual trail clear.
const trails=raw.terrain.walkways.flatMap(w=>sampleWalkway(w.points,1.5).map(([x,z])=>[x,z,w.width/2+.4]));
const scatter=[];
const patches=[
 ["mangrove-tree",-105,45,17,8,13],["mangrove-tree",-73,57,20,22,8],["mangrove-tree",-40,55,22,25,11],
 ["mangrove-tree",-4,54,18,21,10],["mangrove-tree",-75,-42,20,31,10],["mangrove-tree",37,-59,18,31,8],
 ["mangrove-tree",101,39,18,10,7],["mangrove-tree",131,30,9,9,6],["mangrove-tree",-142,-43,12,12,8],
 ["mangrove-tree",-121,71,8,6,3],["rust-poplar",66,-41,16,26,14],["rust-oak",52,8,13,28,22],
 ["rust-scrub",-52,45,32,33,16],["rust-scrub",57,39,28,34,11],
 ["rust-tuft",-86,56,34,21,6],["rust-tuft",-32,55,33,41,11],["rust-scrub",-101,21,16,13,22],
 ["rust-scrub",4,20,20,22,20],["rust-tuft",31,42,30,37,16],["rust-scrub",23,-37,18,26,18],
];
function nearRoad(x,z,gap){
 return ctx.segments.some(s=>closestPointOnSegment2D(x,z,...s.a,...s.b).dist<s.half+gap);
}
for(const [j,[type,cx,cz,n,rx,rz]] of patches.entries()){
 let count=0;
 for(let i=0;i<n*4&&count<n;i++){
  const a=i*2.399963+j*.4,d=Math.sqrt((i+.5)/(n*4)),x=cx+Math.cos(a)*d*rx,z=cz+Math.sin(a)*d*rz;
  const tree=type.endsWith("tree")||type==="rust-oak"||type==="rust-poplar";
  const scale=.65+(i*13%17)*.054, r=scale*(tree?1.17:.43);
  if(!onDry(map,x,z,.44)||nearRoad(x,z,r+.45)||trails.some(([a,b,w])=>Math.hypot(a-x,b-z)<w+r)||
    ctx.colliders.some(c=>Math.abs(c.x-x)<c.halfW+r+.56&&Math.abs(c.z-z)<c.halfD+r+.56)||
    scatter.some(([a,b,s])=>Math.hypot(x-a,z-b)<r+s))continue;
  scatter.push([x,z,r]);
  map.objects.push({id:"mb-plant-"+j+"-"+i,source:"added",name:tree?"Mangrove canopy":"Salt meadow scrub",category:"foliage",
    assetType:type,seed:6200+j*151+i,pos:[r2(x),0,r2(z)],rotY:r2((i*1.17+j*.38)%6.28),scale:r2(scale)});
  count++;
 }
}
for(const [id,model,x,z,a] of [
  ["dock-pickup","pickupTruck",-90,32,1.57],["co-op-van","cargoVan",-84,29,1.57],
  ["cove-hatch","redHatchback",-22,-35,1.57],["bayfront-wagon","elCamino",59,32,1.57],
]){
  const sp=getVehicleSpec(model);
  if(!onDry(map,x,z,2.15)||!isVehicleFootprintClearOfRoads(x,z,a,sp.radius*1.5,sp.radius*.7,ctx.roads,.26)||
    ctx.colliders.some(c=>Math.abs(c.x-x)<c.halfW+1.8&&Math.abs(c.z-z)<c.halfD+1.8)||
    ctx.cars.some(c=>Math.abs(c.x-x)<c.halfW+1.05&&Math.abs(c.z-z)<c.halfD+1.05))continue;
  map.objects.push({id:"mb-"+id,source:"added",name:sp.name,category:"car",assetType:"car:"+model,seed:1,pos:[x,.06,z],rotY:a,scale:1});
}
raw.objects.push(...map.objects.filter(o=>o.id.startsWith("mb-")));
const result=validateIslandMap(raw,MANGROVE_BAY_ID);if(!result.ok)throw Error(result.errors.join("; "));
writeFileSync(url,formatNeighborhoodMap(raw));
console.log("Mangrove storefronts & houses",JSON.stringify(placed),"new details",raw.objects.filter(o=>o.id.startsWith("mb-")).length);
