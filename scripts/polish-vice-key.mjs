// Vice Key: ten map-native polish passes. Input is the hand-traced coastal review map.
import fs from "node:fs";
import path from "node:path";
import {normalizeIslandMap,validateIslandMap} from "../shared/island-map-schema.js";
import {zoneCellKey,emptyZones} from "../shared/island-zones.js";
import {context,addRoadLot,formatNeighborhoodMap} from "./build-island-neighborhoods.mjs";
import {onCustomLand,landHeight} from "../shared/island-math.js";
import {closestPointOnSegment2D} from "../shared/road-network.js";
import {sampleWalkway,MAX_WALKWAYS} from "../shared/island-walks.js";
import {getAssetApproxSize} from "../shared/island-layout.js";

const file=new URL("../data/island-maps/vice-key-1.json",import.meta.url);
const raw=JSON.parse(fs.readFileSync(process.env.VK_BASE||file,"utf8"));
if(raw.objects.some(o=>o.id.startsWith("vk-polish-")))throw Error("Already polished; use the coastal baseline to replay.");
const map=normalizeIslandMap(raw,raw.regionId);
const snapshots=process.env.VK_SHOTS;
const round=n=>+n.toFixed(3);
const roadsBefore=map.roads.paths.map(p=>JSON.stringify(p.points));
const district=(x,z)=>x<-86+z*.23?"housing-budget":x<32+z*.22?"commercial-budget":
  x<122-Math.max(0,z+14)*.64&&z<31+x*.025?"commercial-premium":"housing-rich";
const by=id=>map.objects.find(o=>o.id===id);

function finish(name,n){
 const result=validateIslandMap(map,map.regionId);
 if(!result.ok)throw Error(name+": "+result.errors.join("; "));
 const info={n,name,buildings:map.objects.filter(o=>o.category==="building"&&!o.deleted).length,
  objects:map.objects.length,walks:map.terrain.walkways.length};
 console.log(JSON.stringify(info));
 if(snapshots) fs.writeFileSync(path.join(snapshots,"pass-"+String(n).padStart(2,"0")+".json"),formatNeighborhoodMap(result.map));
}
let seed=766109;
const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const assets=["palm","leafy","poinciana","grass","bush","rust-reed","rust-tuft","rust-scrub"];
const id=(tag)=>"vk-polish-"+tag+"-"+(map.objects.length+1);
let ctx;
const mansions={mansion_mediterranean:[32,29],mansion_colonial:[34,30],mansion_spanish:[36,31]};
const mans=o=>mansions[o.assetType?.replace("house:","")];
function refresh(){
 ctx=context(map);
 for(const o of map.objects.filter(o=>mans(o)&&!o.deleted)) {
  const c=ctx.colliders.find(c=>Math.hypot(c.x-o.pos[0],c.z-o.pos[2])<.03);
  if(!c)continue;
  const [w,d]=mans(o).map(v=>v*o.scale/2);
  c.halfW=Math.abs(Math.cos(o.rotY))*w+Math.abs(Math.sin(o.rotY))*d;
  c.halfD=Math.abs(Math.sin(o.rotY))*w+Math.abs(Math.cos(o.rotY))*d;
 }
}
refresh();
const nearest=(x,z,segs=ctx.segments)=>segs.map(s=>({s,...closestPointOnSegment2D(x,z,...s.a,...s.b)}))
 .sort((a,b)=>a.dist-b.dist)[0];
const distance=(x,z,a,b)=>closestPointOnSegment2D(x,z,...a,...b).dist;
const clearRoad=(x,z,r)=>!ctx.segments.some(s=>distance(x,z,s.a,s.b)<s.half+r);
const dry=(x,z,r)=>onCustomLand(x,z,r,map.terrain);
const clearLot=(x,z,r)=>!ctx.colliders.some(b=>Math.abs(b.x-x)<b.halfW+r&&Math.abs(b.z-z)<b.halfD+r);
const walkSamples=()=>map.terrain.walkways.flatMap(w=>sampleWalkway(w.points,1.35).map(([x,z])=>[x,z,w.width/2]));
const propClear=(x,z,r)=>dry(x,z,r+.38)&&clearRoad(x,z,r+.22)&&clearLot(x,z,r+.38)&&
 !walkSamples().some(([a,b,h])=>Math.hypot(x-a,z-b)<h+r+.25);
function prop(tag,asset,x,z,scale=1,rot=0,r=.9,search=5){
 let spot;
 for(let k=0;k<=search&&!spot;k+=1.2) for(let a=0;a<(k?12:1);a++){
   const ang=a*Math.PI/6,px=x+Math.cos(ang)*k,pz=z+Math.sin(ang)*k;
   if(!propClear(px,pz,r))continue;
   if(map.objects.some(o=>o.category!=="building"&&Math.hypot(px-o.pos[0],pz-o.pos[2])<r+(o.category==="foliage"?1.3:1.15)))continue;
   spot=[px,pz];break;
 }
 if(!spot)return false;
 const category=asset.startsWith("beach:")?"beach":assets.includes(asset)?"foliage":
   ["fence","hedge"].includes(asset)?"fence":"prop";
 map.objects.push({id:id(tag),source:"added",assetType:asset,name:tag.replaceAll("-"," "),category,
   pos:[round(spot[0]),0,round(spot[1])],seed:8200+map.objects.length,rotY:round(rot),scale:round(scale)});
 return true;
}
function replace(o,key,name){
 const old=getAssetApproxSize(o.assetType,o.seed,o.scale);
 const n=getAssetApproxSize("house:"+key,o.seed,o.scale);
 const s=Math.min(1,old.w/n.w,old.d/n.d);
 if(s<.76)return false;
 o.assetType="house:"+key;o.scale=round(o.scale*s);
 if(name)o.name=name;
 return true;
}
function landmark(tag,key,label,x,z,scale,limit,zone){
 const o=addRoadLot(ctx,key,id(tag),label,x,z,scale,"landmark",8300+map.objects.length,limit,
  (px,pz)=>!zone||district(px,pz)===zone);
 if(!o)return null;
 const collision=o.b;
 map.objects=map.objects.filter(a=>a.category!=="foliage"||
     Math.abs(a.pos[0]-collision.x)>collision.halfW+1.75||Math.abs(a.pos[2]-collision.z)>collision.halfD+1.75);
 return map.objects.at(-1);
}

// 01. Four continuous land-use bands; civic footprints stay protected.
map.zones=emptyZones();
for(let i=-35;i<=35;i++)for(let j=-15;j<=15;j++){
 const x=(i+.5)*map.zones.cell,z=(j+.5)*map.zones.cell;
 if(dry(x,z,2.7))map.zones.cells[zoneCellKey(i,j)]=district(x,z);
}
for(const o of map.objects.filter(o=>o.id.startsWith("civic-"))){
 const i=Math.floor(o.pos[0]/map.zones.cell), j=Math.floor(o.pos[2]/map.zones.cell);
 for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
  const k=zoneCellKey(i+dx,j+dz);
  if(map.zones.cells[k])map.zones.protected[k]="civic";
 }
}
finish("Four land-use districts",1);

// 02. Affordable west gets stilt and trailer variety instead of repeated generic homes.
const housing=map.objects.filter(o=>o.id.startsWith("vk-lot-")&&district(o.pos[0],o.pos[2])==="housing-budget");
for(const [i,o] of housing.entries()){
 if(o.assetType==="house:trailer_single_wide")replace(o,["trailer_airstream","trailer_double_wide","trailer_gulfstream","trailer_teardrop"][i%4],"Oyster Mill Trailer");
 if(i%7===0&&/house:ref[23]/.test(o.assetType))replace(o,"jake_blue_stilt","Seagrape Stilt House");
}
refresh();finish("West-side stilt homes and trailers",2);

// 03. Working storefronts use visibly different signs and uses, not copies of DINER.
const marketChoices=["barberShop","hardwareStore","surfShop","tacoStand","juiceStand","baitShop"];
const oldShops=map.objects.filter(o=>o.id.startsWith("vk-lot-")&&district(o.pos[0],o.pos[2])==="commercial-budget"&&
  /house:(diner|groceryStore|fishStand)/.test(o.assetType));
for(const [i,o] of oldShops.entries()){
 const order=[...marketChoices.slice(i%6),...marketChoices.slice(0,i%6)];
 for(const key of order)if(replace(o,key,({barberShop:"Citrus Clippers",hardwareStore:"Aster Tool & Supply",surfShop:"Saltline Surf",
   tacoStand:"Myrtle Tacos",juiceStand:"Garden Terrace Juices",baitShop:"Sundial Bait & Ice"})[key]))break;
}
for(const [tag,key,label,x,z,sc,range] of [
 ["citrus-tacos","tacoStand","Citrus Market Taco Counter",-29,7,.94,15],
 ["corner-hardware","hardwareStore","Aster Salvage & Supply",-62,36,.88,25],
 ["sundial-surf","surfShop","Sundial Surf Repair",-14,50,.82,29]
])landmark(tag,key,label,x,z,sc,range,"commercial-budget");
refresh();finish("Budget shopping and repair strip",3);

// 04. Compact art-deco shopping pocket; keep the eastern ridgeline residential.
const premium=[
 ["laurel-inn","colony_deco","Laurel Bay Art Deco Hotel"],
];
for(const [id,key,name] of premium){
 const o=by(id),old=getAssetApproxSize(o.assetType,o.seed,o.scale),next=getAssetApproxSize("house:"+key,o.seed,1);
 o.assetType="house:"+key;o.name=name;o.scale=Math.floor(Math.min(old.w/next.w,old.d/next.d)*1000)/1000;
}
for(const [id,key,name] of [["vk-lot-225","surfShop","Laurel Surf Club"],["vk-lot-37","barberShop","Laurel Barber"],["vk-lot-94","juiceStand","Hibiscus Juice Terrace"]])replace(by(id),key,name);
for(const [i,o] of map.objects.filter(o=>o.id.startsWith("vk-lot-")&&district(o.pos[0],o.pos[2])==="housing-rich").entries()){
 if(i%9===0&&/house:ref[23]/.test(o.assetType))replace(o,"jake_blue_stilt","Pearl Ridge Veranda");
}
refresh();finish("Art deco and Pearl Ridge",4);

// 05. Civic fronts with clear equipment/approach space rather than empty fields.
for(const [i,k] of ["hospital","police","fire"].entries()){
 const o=by("civic-vice-key-1-"+k),[x,,z]=o.pos,s=Math.sin(o.rotY),c=Math.cos(o.rotY);
 for(const side of [-1,1]){
   prop("civic-planter","shrubPot",x+side*c*8+s*5,z-side*s*8+c*5,.85,0,.85,4);
   prop("civic-litter-bin","trash",x+side*c*10+s*4,z-side*s*10+c*4,.9,0,.8,6);
 }
 if(i===0)prop("clinic-courtyard","picnic",x+c*10-s*3,z-s*10-c*3,.9,o.rotY,1.7,5);
}
finish("Civic approaches and courtyards",5);

// 06. Native curb-to-curb foot paths tested against road decks, buildings and trees.
const privateRetain=new Set(["drive-vk-lot-1","drive-vk-lot-72","drive-vk-lot-141","drive-vk-lot-176","drive-vk-lot-191","drive-vk-lot-233","drive-vk-lot-257"]);
map.terrain.walkways=map.terrain.walkways.filter(w=>!w.id.startsWith("drive-vk-lot-")||privateRetain.has(w.id));
let cuts=0;
const districtNames={"housing-budget":"Seagrape","commercial-budget":"Citrus","commercial-premium":"Laurel","housing-rich":"Pearl Ridge"};
const portals=[];
for(const [i,s] of ctx.segments.entries()){
 if(i%2!==0)continue;
 const px=(s.a[0]+s.b[0])/2,pz=(s.a[1]+s.b[1])/2;
 for(const side of [-1,1]){
  const nx=-s.dz/s.len*side,nz=s.dx/s.len*side;
  const x=px+nx*(s.half+.44),z=pz+nz*(s.half+.44);
  if(dry(x,z,1.1)&&clearLot(x,z,1.2)&&clearRoad(x,z,.06))portals.push({x,z,nx,nz,road:s.road.id});
 }
}
const candidates=[];
for(let i=0;i<portals.length;i++)for(let j=i+1;j<portals.length;j++){
 const a=portals[i],b=portals[j];if(a.road===b.road)continue;
 const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
 if(d<12||d>42||(a.nx*dx+a.nz*dz)/d<.55||(b.nx*-dx+b.nz*-dz)/d<.55)continue;
 candidates.push({a,b,d,score:Math.abs(d-23)+rng()*8});
}
candidates.sort((a,b)=>a.score-b.score);
const already=[];
for(const {a,b,d} of candidates){
 if(cuts>=9||map.terrain.walkways.length>=MAX_WALKWAYS)break;
 const mx=(a.x+b.x)/2,mz=(a.z+b.z)/2;
 if(already.some(([x,z])=>Math.hypot(mx-x,mz-z)<28))continue;
 for(const curve of [1.7,-1.7,0,3,-3]){
  const points=[[a.x,a.z],[mx-(b.z-a.z)/d*curve,mz+(b.x-a.x)/d*curve],[b.x,b.z]].map(p=>p.map(round));
  const samples=sampleWalkway(points);
  const hits=walkSamples();
  if(samples.some(([x,z],k)=>{
    const t=Math.min(k,samples.length-1-k);
    return !dry(x,z,.96)||!clearLot(x,z,.97)||!clearRoad(x,z,t<=2?.06:t<5?.48:.90)
     || hits.some(([u,v,w])=>Math.hypot(x-u,z-v)<w+.92) ||
       map.objects.some(o=>o.category==="foliage" && /palm|poinciana|leafy/.test(o.assetType) &&
         Math.hypot(x-o.pos[0],z-o.pos[2])<1.2);
  }))continue;
  const name=districtNames[district(mx,mz)]+" "+["Back Way","Alley","Garden Cut","Passage","Lane","Terrace Walk","Shortcut","Steps","Footway"][cuts];
  map.terrain.walkways.push({id:"vk-polish-crosscut-"+(cuts+1),name,width:1.55,surface:cuts%3===1?"brick":"gravel",points});
  already.push([mx,mz]);cuts++;break;
 }
}
for(const w of raw.terrain.walkways){
 if(map.terrain.walkways.length>=MAX_WALKWAYS)break;
 if(!map.terrain.walkways.some(v=>v.id===w.id)&&!sampleWalkway(w.points).some(([x,z])=>
   map.terrain.walkways.filter(v=>v.id.startsWith("vk-polish-")).some(v=>sampleWalkway(v.points,1.5)
    .some(([a,b])=>Math.hypot(x-a,z-b)<1.8))))map.terrain.walkways.push(w);
}

console.log("Pedestrian cuts",cuts);
finish("Pedestrian cut-throughs and escape routes",6);

// 07. Distinct beach pockets: fish landing, surf rentals and quieter picnic cove.
for(const [tag,x,z,decor] of [
 ["oyster-landing",-202,8,["beach:fishCleaningTable","beach:dockBuoyRope","crates"]],
 ["seagrape-surf",-101,71,["beach:lifeguardStand","beach:surfboardRack","beach:beachUmbrellaSet","trash"]],
 ["sundial-cove",-34,80,["beach:beachUmbrellaSet","beach:lifeguardStand","beach:tikiTorches","picnic"]],
 ["pearl-inlet",159,-65,["beach:lifeguardStand","beach:beachUmbrellaSet","beach:flamingoOrnament"]],
 ["frangipani-view",232,45,["beach:hammock","beach:beachUmbrellaSet","beach:tikiTorches"]],
]){
 for(const [i,type] of decor.entries())prop(tag,type,x+i*3.4,z+(i%2)*3,.78+rng()*.34,rng()*6.28,1.35,12);
}
finish("Fishing landings and usable beach pockets",7);

// 08. Fence fragments with openings, rough service areas, and staffed-looking frontages.
for(const [i,o] of map.objects.filter(o=>!o.deleted&&o.category==="building").entries()){
 if(i%3!==0)continue;
 const [, ,z]=o.pos,x=o.pos[0],s=Math.sin(o.rotY),c=Math.cos(o.rotY);
 const size=getAssetApproxSize(o.assetType,o.seed,o.scale);
 const ox=x+c*(size.w*.5+2)+s*.9,oz=z-s*(size.w*.5+2)+c*.9;
 const d=district(x,z);
 if(d==="housing-budget")prop("west-lot-edge",i%2?"fence":"mailbox",ox,oz,.78,o.rotY,1.63,3);
 if(d==="housing-rich")prop("ridge-lot-edge","hedge",ox,oz,.84,o.rotY,1.65,4);
 if(d.startsWith("commercial"))prop("shop-service-corner",d==="commercial-premium"?"shrubPot":i%2?"crates":"barrel",
   ox,oz,.84,o.rotY,1,3);
}
finish("Lot edges and storefront details",8);

// 09. Planting with strong district identities, oriented toward walking and street scenes.
for(const [i,[x,z,kind]] of [[-201,-43,"coast"],[-166,21,"coast"],[-121,52,"coast"],[-64,57,"town"],[-22,-20,"town"],
 [22,35,"town"],[78,-21,"deco"],[110,33,"deco"],[160,50,"ridge"],[199,-37,"ridge"],[224,11,"ridge"]].entries()){
 for(let n=0;n<10;n++){
  const a=n*2.39996,R=3+2.5*Math.sqrt(n),big=n%4===0;
  const item=kind==="coast"?(big?"palm":n%2?"rust-reed":"grass"):kind==="deco"?(big?"poinciana":"bush"):
    kind==="ridge"?(big?"leafy":"bush"):(big?"poinciana":"rust-tuft");
  prop("district-greens",item,x+Math.cos(a)*R,z+Math.sin(a)*R,.72+rng()*.54,a,big?2.2:1.05,4);
 }
}
for(const p of map.roads.paths){
 if(["blue-market-arc","blue-north-neck","blue-market-to-east","blue-east-long","blue-south-neck","blue-spine"].includes(p.id)){
  p.poles=true;p.lampSpacing=p.id==="blue-spine"?25:28;
 }
}
finish("District planting and road-generated lighting",9);

// 10. Recheck all route data and work on focal points without moving approved roads.
for(const [i,[x,z]] of [[-177,9],[-104,70],[-19,-9],[54,-16],[85,-20],[145,55],[225,19]].entries()){
 prop(i%2?"courtyard-bench-zone":"coastal-gathering-spot",i%2?"picnic":"beach:flamingoOrnament",x,z,.9,0,1.6,6);
}
if(roadsBefore.some((p,i)=>p!==JSON.stringify(map.roads.paths[i].points)))throw Error("Blueprint alignment moved.");
if(map.objects.some(o=>o.category==="car"&&!o.deleted))throw Error("A placed car entered the map.");
if(map.roads.paths.some(p=>p.sidewalk==="boardwalk"))throw Error("Boardwalk sidewalk restored.");
if(cuts<3)throw Error("The north/south foot network needs additional tested cuts.");
if(new Set(map.objects.map(o=>o.id)).size!==map.objects.length)throw Error("Duplicate stable object IDs.");
finish("Sightline and regression sweep",10);
fs.writeFileSync(file,formatNeighborhoodMap(validateIslandMap(map,map.regionId).map));
