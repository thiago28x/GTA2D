import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
const [root,input,output]=process.argv.slice(2);
if(!root||!input||!output||path.resolve(input)===path.resolve(output))throw new Error("Usage: node vice-key-zoning-pass.mjs REPO INPUT_MAP OUTPUT_MAP (different paths)");
const load=p=>import(pathToFileURL(path.resolve(root,p)).href);
const [
  {PRESETS},{getAssetApproxSize,isVehicleFootprintClearOfRoads,buildIslandStaticLayout},
  {getRoadLayout},{onCustomLand},{zoneAt},{validateIslandMap},{STORY_POINTS},
]=await Promise.all([
  load("buildings3d/recipes.js"),load("shared/island-layout.js"),load("shared/road-furniture.js"),
  load("shared/island-math.js"),load("shared/island-zones.js"),load("shared/island-map-schema.js"),load("shared/story-anchors.js"),
]);
const original=JSON.parse(fs.readFileSync(input,"utf8")), map=structuredClone(original);
assert.equal(map.regionId,"vice-key-1");
const budget="commercial-budget",premium="commercial-premium",affordable="housing-budget",rich="housing-rich";
const recipes=["viceNetLoft","viceFishPacking","viceIceHouse","viceNetMarket","vicePearlBakery","viceLaurelBoutique"];
for(const k of recipes)assert(PRESETS[k],`Missing waterfront preset ${k}`);
const active=o=>!o.deleted&&o.category==="building";
const byId=new Map(map.objects.map(o=>[o.id,o]));
const buildingUsedByStory=new Set(Object.values(STORY_POINTS).map(p=>p.buildingId).filter(Boolean));
for(const id of ["added-1-house-redban","shoreline-diner","west-supplies","seagrape-fish","citrus-grocery","laurel-inn","vk-lot-87","vk-lot-77","salt-coffee","civic-vice-key-1-fire","civic-vice-key-1-hospital","civic-vice-key-1-police"])buildingUsedByStory.add(id);
const recipeOf=o=>PRESETS[o.assetType?.replace(/^house:(detailed_)?/,"")];
const use=o=>{
  const c=recipeOf(o)?.category,r=recipeOf(o)?.archetype;
  if(c==="civic")return "civic";
  if(c==="hotels"||r==="miamiHotel")return "hotel";
  if(c==="marina"||recipes.slice(0,4).some(k=>o.assetType==="house:"+k)||/^house:(fishStand|fishBar|baitShop)$/.test(o.assetType??""))return "working";
  if(c==="commercial"||c==="shops")return "shop";
  if(["parkingLot","parking","landmark"].includes(r))return "amenity";
  return "home";
};
const fit=(z,u)=>z===budget?["working","shop"].includes(u):z===premium?["hotel","shop"].includes(u):z===affordable||z===rich?u==="home":z==="civic"?u==="civic":false;
const district=(m,o)=>zoneAt(m.zones,o.pos[0],o.pos[2])??"unpainted";
function summarize(m){
  const counts={};
  for(const o of m.objects.filter(active)) {
    const z=district(m,o), u=use(o);
    const b=counts[z]??={total:0,matched:0,uses:{}};
    b.total++; if(fit(z,u))b.matched++; b.uses[u]=(b.uses[u]??0)+1;
  }
  return counts;
}
const baseline=summarize(original);
const cell=map.zones.cell;
const key=(x,z)=>[Math.floor(x/cell),Math.floor(z/cell)].join(",");
const round=x=>Number(x.toFixed(3));
function setZone(x,z,value){ const k=key(x,z); if(!map.zones.protected[k])map.zones.cells[k]=value;}
function setLotZone(o,value){
  setZone(o.pos[0],o.pos[2],value);
}
const roads=getRoadLayout(map).sampledRoads;
const paddings={standard:1.15,none:.3};
const roadClearance=roads.map(r=>({...r,width:r.width+2*(paddings[r.road.sidewalk]??1.15)}));
const walkSegments=(map.terrain.walkways??[]).map(p=>({width:p.width??1.5,samples:p.points??[]}));
const poly=map.terrain;
const geometry=(o)=>{
  const scale=o.scale??1;
  const p=recipeOf(o),sz=getAssetApproxSize(o.assetType,o.seed,scale);
  const [x,,z]=o.pos;
  const yaw=o.rotY??0, c=Math.cos(yaw),s=Math.sin(yaw);
  let hw=sz.radiusX+.17,hd=sz.radiusZ+.17,localX=0,localZ=0;
  if(p?.commercial?.variant==="boatShed"){
    hw=(p.commercial.width/2+2.05)*scale;hd=(p.commercial.depth/2+.55)*scale;
    localX=.5*scale;
  }
  if(o.id==="added-1-house-redban"){hw=5*scale;hd=7*scale;localX=-.1*scale;localZ=-.9*scale;}
  return {x:x+c*localX+s*localZ,z:z-s*localX+c*localZ,hw,hd,yaw,c,s};
};
function overlap(a,b,gap=.25){
  const dx=b.x-a.x,dz=b.z-a.z;
  const ax=[a.c,-a.s],az=[a.s,a.c],bx=[b.c,-b.s],bz=[b.s,b.c];
  const dot=(u,v)=>u[0]*v[0]+u[1]*v[1];
  return [ax,az,bx,bz].every(v=>Math.abs(dot(v,[dx,dz]))<
    a.hw*Math.abs(dot(v,ax))+a.hd*Math.abs(dot(v,az))+b.hw*Math.abs(dot(v,bx))+b.hd*Math.abs(dot(v,bz))+gap);
}
const entries=new Map(map.objects.filter(active).map(o=>[o.id,geometry(o)]));
const localObstacles=map.objects.filter(o=>!o.deleted&&!o.parentId&&
  (o.category==="fence"||String(o.assetType).match(/^(fence:|lamp:|prop:commercialSign)/i)))
  .map(o=>[o.id,geometry(o)]);
const changed=[], failures=[], smallFallbacks=[];
function safe(o) {
  const g=geometry(o);
  for(const u of [-1,1])for(const v of [-1,1]){
    const x=g.x+u*g.hw*g.c+v*g.hd*g.s;
    const z=g.z-u*g.hw*g.s+v*g.hd*g.c;
    if(!onCustomLand(x,z,.36,poly))return false;
  }
  if(!isVehicleFootprintClearOfRoads(g.x,g.z,g.yaw,g.hd,g.hw,roadClearance,.2))return false;
  if(!isVehicleFootprintClearOfRoads(g.x,g.z,g.yaw,g.hd,g.hw,walkSegments,.06))return false;
  for(const [id,box] of [...entries,...localObstacles])if(id!==o.id&&overlap(g,box))return false;
  return true;
}
const moveOffsets=[[0,0]];
for(let r=1;r<=11;r+=1.5)for(let i=0;i<16;i++)moveOffsets.push([r*Math.cos(i*Math.PI/8),r*Math.sin(i*Math.PI/8)]);
function facingNearest(x,z,current) {
  let best=Infinity, angle=current;
  for(const {samples} of roads)for(let i=1;i<samples.length;i++){
    const [ax,az]=samples[i-1],[bx,bz]=samples[i], dx=bx-ax,dz=bz-az;
    const t=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
    const qx=ax+dx*t,qz=az+dz*t,d=Math.hypot(qx-x,qz-z);
    if(d<best){best=d;angle=Math.atan2(qx-x,qz-z);}
  }
  return [angle,best];
}
function replace(src,options,z) {
  for(const [asset,name,maxScale,minScale=.72] of options)for(let q=maxScale;q>=minScale-.001;q-=.08){
    for(const [dx,dz] of moveOffsets){
      const x=round(src.pos[0]+dx),zz=round(src.pos[2]+dz);
      const k=key(x,zz); if(map.zones.protected[k]||map.zones.cells[k]!==z)continue;
      const [front,distance]=facingNearest(x,zz,src.rotY??0);
      if(distance>20)continue;
      for(const yaw of [front,src.rotY,front-.24,front+.24]){
        const o={...src,pos:[x,src.pos[1],zz],rotY:round(yaw),scale:round(q),assetType:"house:"+asset,name};
        delete o.pad;
        if(!safe(o))continue;
        Object.assign(src,o);delete src.pad;
        entries.set(o.id,geometry(o));changed.push(o);
        return true;
      }
    }
  }
  failures.push(src.id);
  return false;
}
function plan(o) {
  const [x,,z]=o.pos;
  if(z < -12) {
    if(x < -28) return [
      ["viceNetLoft","Redban Net Loft & Rigging",.93],
      ["viceNetMarket","Redban Chandlery",.95],
      ["baitShop","Redban Bait Counter",.88],
    ];
    if(x<=2) return [
      ["viceFishPacking","Citrus Fish Packing Warehouse",.97],
      ["viceIceHouse","Redban Cold Store",.94],
      ["fishStand","Redban Catch Counter",.9],
    ];
    return [
      ["viceIceHouse","East Slip Ice & Cold Storage",.96],
      ["viceNetLoft","East Slip Marine Repair",.92],
      ["baitShop","East Slip Tackle",.88],
    ];
  }
  if(z>46) {
    if(x<=-31)return [
      ["viceIceHouse","Seagrape Ice & Cold Storage",.97],
      ["viceNetMarket","Seagrape Dayboat Market",.96],
      ["fishStand","Seagrape Fish Counter Annex",.87],
    ];
    if(x<=8)return [
      ["viceFishPacking","Seagrape Fish Packing Shed",.95],
      ["viceNetMarket","Seagrape Dayboat Market",.92],
      ["fishStand","Sundial Fish Counter",.86],
    ];
    return [
      ["viceNetLoft","Sundial Net and Gear Shed",.92],
      ["viceNetMarket","Sundial Fish Market",.94],
      ["baitShop","Sundial Bait Stand",.88],
    ];
  }
  return [
    ["viceNetMarket",x<0?"Citrus Dayboat Fish Market":"Aster Daily Catch",.94],
    ["fishStand",x<0?"Citrus Fresh Catch":"Aster Fresh Catch",.87],
    ["baitShop",x<0?"Citrus Dock Supplies":"Aster Bait & Tackle",.87],
  ];
}
function budgetRepaint(o){if(o)setLotZone(o,budget);}
// Keep named mission sites and amenities at their authored coordinates. Reconcile
// a few perimeter/service cells with the uses already on the ground.
for(const id of ["shoreline-diner","west-supplies","seagrape-fish","vk-lot-20","vk-lot-80","vk-lot-82"])budgetRepaint(byId.get(id));
for(const id of ["vk-lot-77","vk-lot-83","vk-lot-119","vk-lot-87"])setLotZone(byId.get(id),affordable);
for(const id of ["vk-lot-240","vk-lot-280"])setLotZone(byId.get(id),premium);
const inn=byId.get("laurel-inn");
setLotZone(inn,premium);
for(const dx of [-8,0,8])for(const dz of [-8,0,8]){
  const x=inn.pos[0]+dx,z=inn.pos[2]+dz;
  if(onCustomLand(x,z,.1,poly)&&!map.objects.some(o=>active(o)&&o.id!==inn.id&&key(o.pos[0],o.pos[2])===key(x,z)))setZone(x,z,premium);
}
// Extend the two existing working-waterfront pockets to the public pier landings,
// without painting the piers, sea, protected civic cells, or unrelated houses.
for(const [minX,maxX,minZ,maxZ] of [[-105,-72,64,87],[10,38,-55,-35]])for(let x=minX;x<=maxX;x+=8)for(let z=minZ;z<=maxZ;z+=8){
  if(!onCustomLand(x,z,.2,poly))continue;
  const blocker=map.objects.find(o=>active(o)&&use(o)==="home"&&key(o.pos[0],o.pos[2])===key(x,z)&&buildingUsedByStory.has(o.id));
  if(!blocker)setZone(x,z,budget);
}
const premiumPlans=[
  ["viceLaurelBoutique","Laurel Bay Outfitters",.89],
  ["vicePearlBakery","Pearl Bakery & Coffee",.91],
];
for(const o of map.objects.filter(active)){
  if(buildingUsedByStory.has(o.id))continue;
  const z=district(map,o),u=use(o),oldName=o.name;
  if(z===budget&&u==="home"){
    if(!replace(o,plan(o),z)){setLotZone(o,affordable);smallFallbacks.push([o.id,oldName,"affordable edge kept"]);}
  } else if(z===premium&&(u==="home"||u==="working")){
    if(!replace(o,premiumPlans.slice(o.pos[0]>65?1:0).concat(premiumPlans),z)){
      setLotZone(o,u==="working"?budget:rich);smallFallbacks.push([o.id,oldName,"existing use kept"]);
    }
  }
}
// Re-purpose two repeated food/shopping models at the actual Redban approaches,
// retaining parcel IDs and leaving the nearby mission bait shop intact.
for(const id of ["vk-lot-88","vk-lot-86","vk-lot-27","vk-lot-30","vk-lot-156"]) {
 const o=byId.get(id);
 if(active(o)&&district(map,o)===budget&&!buildingUsedByStory.has(id))replace(o,plan(o),budget);
}
// The old cell layout included two private lots on the medical reserve. Keep the
// civic mask intact. They are mixed-use exceptions, not templates for new lots.
const changeIds=new Set(changed.map(o=>o.id));
const removed=map.objects.filter(o=>changeIds.has(o.parentId)&&/^vk-(home|street)-/.test(o.id)).map(o=>o.id);
map.objects=map.objects.filter(o=>!removed.includes(o.id));
assert.deepEqual(map.roads,original.roads);
assert.deepEqual(map.terrain,original.terrain);
assert.deepEqual(map.storyAnchors,original.storyAnchors);
assert.deepEqual(map.zones.protected,original.zones.protected);
assert.equal(map.objects.filter(o=>!o.deleted&&o.category==="vehicle").length,
  original.objects.filter(o=>!o.deleted&&o.category==="vehicle").length);
for(const id of buildingUsedByStory){
 const old=original.objects.find(o=>o.id===id);if(old)assert.deepEqual(byId.get(id),old,`Changed story object ${id}`);
}
const validation=validateIslandMap(map,"vice-key-1");
assert(validation.ok,JSON.stringify(validation.errors));
assert.equal(buildIslandStaticLayout({map}).initialParkedVehicles.length,0);
const report={before:baseline,after:summarize(map),changed:changed.map(o=>[o.id,o.name,o.assetType,o.pos,o.scale]),failures,smallFallbacks,removedResidentialAttachments:removed.length};
fs.writeFileSync(output,JSON.stringify(map,null,2)+"\n");
process.stdout.write(JSON.stringify(report,null,2)+"\n");
