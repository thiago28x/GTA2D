import fs from "node:fs";
import {validateIslandMap,normalizeIslandMap} from "../shared/island-map-schema.js";
import {landHeight,onCustomLand} from "../shared/island-math.js";
import {districtAt} from "../shared/island-zones.js";
import {getRoadLayout,isNearJunction} from "../shared/road-furniture.js";
import {getSidewalkSpec} from "../shared/road-network.js";
import {sampleWalkway} from "../shared/island-walks.js";
import {formatNeighborhoodMap} from "./build-island-neighborhoods.mjs";

const file=new URL("../data/island-maps/vice-key-1.json",import.meta.url);
const r=n=>Math.round(n*1000)/1000;
const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function box(x,z,w,l,yaw=0) {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {x,z,u:[c,-s],v:[s,c],a:w/2,b:l/2,rx:(Math.abs(c)*w+Math.abs(s)*l)/2,rz:(Math.abs(s)*w+Math.abs(c)*l)/2};
}
export function inside(b,x,z,pad=0){
  return Math.abs((x-b.x)*b.u[0]+(z-b.z)*b.u[1])<b.a+pad &&
    Math.abs((x-b.x)*b.v[0]+(z-b.z)*b.v[1])<b.b+pad;
}
export function overlaps(a,b,gap=0) {
  if(Math.abs(a.x-b.x)>a.rx+b.rx+gap||Math.abs(a.z-b.z)>a.rz+b.rz+gap)return false;
  return [a.u,a.v,b.u,b.v].every(([x,z])=>{
    const rad=c=>Math.abs(c.u[0]*x+c.u[1]*z)*c.a+Math.abs(c.v[0]*x+c.v[1]*z)*c.b;
    return Math.abs((a.x-b.x)*x+(a.z-b.z)*z)<rad(a)+rad(b)+gap;
  });
}
export const corners=b=>[-1,1].flatMap(i=>[-1,1].map(j=>[b.x+b.u[0]*i*b.a+b.v[0]*j*b.b,b.z+b.u[1]*i*b.a+b.v[1]*j*b.b]));
const angleDiff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const profiles={palm:2.2,leafy:2.12,poinciana:2.18,bush:1.01,cluster:2.75,grass:.42,"rust-tuft":.59,"rust-reed":.79,"rust-scrub":.73};
const privateAsset="house:rh-porch-walk",publicAsset="house:rh-guestpair";

export function streetGeometry(map){
 const {sampledRoads,junctions,poles}=getRoadLayout(map);
 const nodes=[],strips=[];
 for(const row of sampledRoads){
  const {id,road,samples,width}=row;
  const half=width/2+getSidewalkSpec(road.sidewalk).extraWidth/2;
  let offset=0,next=2.3;
  for(let i=1;i<samples.length;i++){
   const [x,z]=samples[i-1], [a,b]=samples[i], dx=a-x,dz=b-z,len=Math.hypot(dx,dz);
   if(len<.035)continue;
   const ux=dx/len,uz=dz/len, angle=Math.atan2(ux,uz);
   strips.push({...box(x+dx/2,z+dz/2,2*half+.28,len+.42,angle),id});
   while(next<offset+len){
    const t=(next-offset)/len;
    nodes.push({x:x+dx*t,z:z+dz*t,half,id,road,ux,uz,along:next});
    next+=2.15;
   }
   offset+=len;
  }
 }
 return {sampledRoads,junctions,poles,nodes,strips};
}

export function plantAlongRoads(map,geometry,clear,add,already){
 const counts=new Map(geometry.sampledRoads.map(row=>[row.id,0]));
 for(const row of geometry.sampledRoads){
  const small=row.road.type==="lane", nodes=geometry.nodes.filter(n=>n.id===row.id);
  if(!nodes.length)continue;
  for(const side of [-1,1]){
   let last=-9;
   for(const n of nodes){
    if(n.along-last<(small?16:19))continue;
    const nx=-n.uz*side,nz=n.ux*side, zone=districtAt(map.zones,n.x,n.z);
    const tree=zone==="commercial-premium"?"poinciana":zone==="housing-budget"?"palm":"leafy";
    const first=(zone?.startsWith("commercial")&&Math.floor(n.along/14)%3!==0)?"shrubPot":tree;
    for(const asset of [first,first==="shrubPot"?tree:"shrubPot","bush"]){
     const rad=asset==="shrubPot"?.78:asset==="bush"?.92:asset==="palm"?2.05:2.28;
     const scale=asset==="shrubPot"?.94:asset==="bush"?.86:asset==="palm"?.92:1;
     const x=n.x+nx*(n.half+rad+.52),z=n.z+nz*(n.half+rad+.52);
     if(isNearJunction(n.x,n.z,geometry.junctions,2.2)||!clear(x,z,rad))continue;
     if(already.some(p=>d(p,{x,z})<(asset==="shrubPot"?4.1:5.8)))continue;
     add("road-green",asset,x,z,Math.atan2(nx,nz),scale,asset==="shrubPot"?"prop":"foliage",null,rad);
     already.push({x,z,rad});last=n.along;counts.set(row.id,counts.get(row.id)+1);break;
    }
   }
  }
  if(counts.get(row.id)===0){
   // Short pieces and channel crossings sometimes only have dry space at their approaches.
   for(const n of nodes){
    if(counts.get(row.id))break;
    for(const side of [-1,1]){
     const x=n.x-n.uz*side*(n.half+1.2),z=n.z+n.ux*side*(n.half+1.2);
     if(clear(x,z,.68)&&!already.some(p=>d(p,{x,z})<2.4)){
      add("road-green","shrubPot",x,z,0,.8,"prop",null,.68);
      already.push({x,z,rad:.68});counts.set(row.id,1);break;
     }
    }
   }
  }
 }
 return counts;
}

function run(){
 if(!process.env.VK_MESH)throw Error("Set VK_MESH to the rendered non-pad mesh bounds for this review build.");
 const bounds=JSON.parse(fs.readFileSync(process.env.VK_MESH,"utf8"));
 const input=JSON.parse(fs.readFileSync(process.env.VK_BASE||file,"utf8"));
 const map=normalizeIslandMap(input,input.regionId);
 if(map.objects.some(o=>o.id.startsWith("vk-street-")))throw Error("Already fitted; start from the pre-streetscape review commit.");
 for(const p of map.roads.paths)p.sidewalk="standard";
 const hotel=map.objects.find(o=>o.id==="laurel-inn");if(hotel)hotel.assetType="house:colony_deco_street";
 const geometry=streetGeometry(map),{strips,nodes,junctions,poles}=geometry;
 const hitRoad=(q,gap=.10)=>strips.some(s=>overlaps(q,s,gap));
 const dry=(q,m=.45)=>corners(q).every(([x,z])=>onCustomLand(x,z,m,map.terrain));
 let walks=map.terrain.walkways.flatMap(w=>sampleWalkway(w.points,1.2).map(([x,z])=>({x,z,rad:w.width/2,id:w.id})));
 const hitWalk=(b,except)=>walks.some(p=>p.id!==except&&inside(b,p.x,p.z,p.rad+.16));
 const hitPole=(b)=>poles.some(p=>inside(b,p.x,p.z,.70));
 const structures=map.objects.filter(o=>!o.deleted&&o.category==="building");
 function footprint(o,x=o.pos[0],z=o.pos[2],yaw=o.rotY,f=1){
  if(!bounds[o.id])throw Error("Missing measured geometry for "+o.id);
  const [a,b,c,e]=bounds[o.id].map(v=>v*f);
  const cx=(a+c)/2,cz=(b+e)/2,cos=Math.cos(yaw),sin=Math.sin(yaw);
  return box(x+cx*cos+cz*sin,z-cx*sin+cz*cos,c-a,e-b,yaw);
 }
 const fixed=new Map(),queue=[];
 for(const o of structures){
  const b=footprint(o);
  if(hitRoad(b,.20))queue.push(o);
  else fixed.set(o.id,b);
 }
 const moved=[];console.log("Road conflicts:",queue.map(o=>o.id).join(", "));
 queue.sort((a,b)=>Number(!a.id.startsWith("civic"))-Number(!b.id.startsWith("civic"))||footprint(b).a*footprint(b).b-footprint(a).a*footprint(a).b);
 for(const o of queue){
  const [x,,z]=o.pos,zone=districtAt(map.zones,x,z),wall=bounds[o.id],prev=o.rotY, own="drive-"+o.id;
  const nearby=nodes.filter(n=>Math.hypot(n.x-x,n.z-z)<(/mansion/.test(o.assetType)?83:o.id==="laurel-inn"?57:40));
  let best;
  for(const factor of [1,.94,.88,.81,.73,.66,.58,.50,.44]){
   for(const n of nearby)for(const side of [-1,1]) {
    const nx=-n.uz*side,nz=n.ux*side, yaw=r(Math.atan2(-nx,-nz));
    for(const verge of [.68,1.6,2.9,4.2,6.3,8.25,10.4,13,16.5]){
      const gap=n.half+wall[3]*factor+verge;
      const X=r(n.x+nx*gap), Z=r(n.z+nz*gap),dist=Math.hypot(X-x,Z-z), targetZone=districtAt(map.zones,X,Z);
      const cost=dist+(1-factor)*(o.id==="laurel-inn"?136:33)+.8*angleDiff(prev,yaw)+verge*.23 + (zone&&targetZone&&zone!==targetZone?12:0);
      if((best&&best.cost<=cost)||dist>(/mansion/.test(o.assetType)?83:53))continue;
      const b=footprint(o,X,Z,yaw,factor);
      if(!dry(b)||hitRoad(b,.25)||hitPole(b)||hitWalk(b,own)||[...fixed.values()].some(p=>overlaps(b,p,.35)))continue;
      const heights=corners(b).map(([a,c])=>landHeight(a,c,map));
      if(Math.max(...heights)-Math.min(...heights)>1.3)continue;
      best={X,Z,yaw,factor,cost,b};
    }
   }
   if(best?.cost<12)break;
  }
  if(!best)throw Error("No safe frontage for "+o.id);
  o.pos=[best.X,0,best.Z];o.rotY=best.yaw;o.scale=r(o.scale*best.factor);
  fixed.set(o.id,best.b);
  moved.push({id:o.id,from:[x,z],to:[best.X,best.Z],yaw:best.yaw,factor:best.factor});
  const w=map.terrain.walkways.find(w=>w.id===own);
  if(w){
   // Move the private approach to the new front door if it fits, otherwise clear the detached stub.
   const nx=Math.sin(best.yaw),nz=Math.cos(best.yaw),lead=wall[3]*best.factor+.18;
   const start=[best.X+nx*lead,best.Z+nz*lead];
   const n=nodes.slice().sort((a,b)=>Math.hypot(a.x-start[0],a.z-start[1])-Math.hypot(b.x-start[0],b.z-start[1]))[0];
   const t=(start[0]-n.x)*(-n.uz)+(start[1]-n.z)*n.ux,side=t>0?1:-1;
   const end=[n.x-n.uz*side*(n.half+.2),n.z+n.ux*side*(n.half+.2)];
   const length=Math.hypot(end[0]-start[0],end[1]-start[1]);
   if(length>1.3&&length<12&&sampleWalkway([start,end]).every(([a,b])=>onCustomLand(a,b,.7,map.terrain)&&
       ![...fixed].some(([id,p])=>id!==o.id&&inside(p,a,b,1))))w.points=[start.map(r),end.map(r)];
   else map.terrain.walkways=map.terrain.walkways.filter(w=>w.id!==own);
   walks=map.terrain.walkways.flatMap(w=>sampleWalkway(w.points,1.2).map(([x,z])=>({x,z,rad:w.width/2,id:w.id})));
  }
 }
 if([...fixed.values()].some(p=>hitRoad(p,.19)))throw Error("A building still intersects the paved street envelope.");
 const lots=[],plantings=[];
 const add=(tag,asset,x,z,yaw,scale,category,parentId,rad)=>{
  const label=tag==="drive"?"Empty private parking pad":tag==="guest"?"Marked neighborhood parking":
    asset==="shrubPot"?"Roadside planter":asset==="bush"?"Roadside shrub":"Street tree";
  const id="vk-street-"+tag+"-"+(map.objects.length+1);
  map.objects.push({id,source:"added",name:label,assetType:asset,category,pos:[r(x),0,r(z)],rotY:r(yaw),scale:r(scale),seed:11000+map.objects.length,
   ...(parentId?{parentId}:{} )});
  return id;
 };
 const fixedBoxes=[...fixed.values()];
 const isPlant=o=>Object.hasOwn(profiles,o.assetType);
 const staticProps=map.objects.filter(o=>!o.deleted&&o.category!=="building"&&o.category!=="pier"&&!isPlant(o))
  .map(o=>({x:o.pos[0],z:o.pos[2],rad:o.category==="fence"?1.52*o.scale:.96*o.scale}));
 const lotClean=(q)=>dry(q,.65)&&!hitRoad(q,-.08)&&!hitWalk(q)&&!hitPole(q)&&
   !fixedBoxes.some(b=>overlaps(b,q,.50))&&!lots.some(p=>overlaps(p.q,q,.65))&&
   !staticProps.some(p=>inside(q,p.x,p.z,p.rad+.18));
 const home=(o)=>/house:(?:ref\d|trailer_|jake|mansion|mobileHome)/.test(o.assetType);
 const parkable=structures.filter(home);
 const frontage=nodes.filter(n=>!isNearJunction(n.x,n.z,junctions,2.25));
 function fit(o,guest=false){
  const [x,,z]=o.pos,sc=guest?1:.65;
  const w=(guest?6.8:5)*sc,depth=(guest?6.4:11)*sc;let best;
  for(const n of frontage){
   const dx=x-n.x,dz=z-n.z,dist=Math.hypot(dx,dz);
   if(dist>(guest?27:18)||dist<1)continue;
   const nx=-n.uz,nz=n.ux,dot=dx*nx+dz*nz,side=dot<0?-1:1;
   if(Math.abs(dot)<n.half+.6)continue;
   const normal=[nx*side,nz*side],heightBias=guest?.27:.18;
   const a=n.x+normal[0]*(n.half+depth/2+heightBias),b=n.z+normal[1]*(n.half+depth/2+heightBias);
   const roadYaw=Math.atan2(-normal[0],-normal[1]),q=box(a,b,w,depth,roadYaw);
   const homeDistance=Math.hypot(a-x,b-z);
   const cost=homeDistance+dist*.16+.4*angleDiff(o.rotY,roadYaw);
   if(homeDistance>(guest?23:13.0)||best&&cost>=best.cost||!lotClean(q))continue;
   const heights=corners(q).map(([x,z])=>landHeight(x,z,map));
   if(Math.max(...heights)-Math.min(...heights)>.65)continue;
   best={q,w,depth,roadYaw,sc,cost,road:n.id,parent:o.id};
  }
  if(!best)return false;
  best.id=add(guest?"guest":"drive",guest?publicAsset:privateAsset,best.q.x,best.q.z,
    best.roadYaw+(guest?0:Math.PI/2),best.sc,"flat",o.id);
  lots.push(best);return true;
 }
 // Shared visitor pockets at businesses and near groups of houses that cannot fit private aprons.
 const destinations=structures.filter(o=>!parkable.includes(o))
   .sort((a,b)=>Number(!a.id.startsWith("civic"))-Number(!b.id.startsWith("civic")));
 for(const o of destinations){
   if(lots.filter(p=>p.w>6).length>=8)break;
   if(lots.some(p=>p.w>6&&Math.hypot(p.q.x-o.pos[0],p.q.z-o.pos[2])<22))continue;
   fit(o,true);
 }
 for(const o of parkable)fit(o);
 // Make sure the residential clusters without individual aprons have nearby shared capacity.
 for(const o of parkable){
   if(lots.filter(p=>p.w>6).length>=11)break;
   if(lots.some(p=>p.parent===o.id||Math.hypot(p.q.x-o.pos[0],p.q.z-o.pos[2])<21))continue;
   fit(o,true);
 }
 const clear=(x,z,rad)=>{
  const tree=box(x,z,rad*1.66,rad*1.66);
  return dry(tree,.40)&&!hitRoad(tree,.08)&&!hitWalk(tree)&&!hitPole(tree)&&
    !fixedBoxes.some(b=>overlaps(b,tree,.40))&&!lots.some(p=>overlaps(p.q,tree,.66))&&
    !staticProps.some(p=>Math.hypot(x-p.x,z-p.z)<rad*.7+p.rad);
 };
 for(const o of map.objects.slice()){
   if(!isPlant(o)||o.deleted)continue;
   const x=o.pos[0],z=o.pos[2],rad=profiles[o.assetType]*o.scale;
   let at=clear(x,z,rad)?[x,z]:null;
   if(!at){
    for(let span=1.4;span<=9&&!at;span+=1.3)for(let s=0;s<12;s++){
      const a=x+span*Math.cos(s*Math.PI/6),b=z+span*Math.sin(s*Math.PI/6);
      if(clear(a,b,rad)&&!plantings.some(p=>Math.hypot(p.x-a,p.z-b)<rad*.71+p.rad*.7)){at=[a,b];break;}
    }
   }
   if(at){
     o.pos=[r(at[0]),o.pos[1],r(at[1])];
     plantings.push({x:at[0],z:at[1],rad});
   }else if(o.id.startsWith("vk-"))o.deleted=true;
 }
 const beforePlant=map.objects.length;
 const foliage=plantAlongRoads(map,geometry,clear,add,plantings);
 const snap=validateIslandMap(map,map.regionId);
 const ungreen=[...foliage].filter(([,n])=>!n).map(([s])=>s);
 if(!snap.ok)throw Error(snap.errors.join("; "));
 if(lots.filter(l=>l.w<6).length<22)throw Error("Too few usable private pads.");
 if(lots.filter(l=>l.w>6).length<2)throw Error("Too few usable visitor pockets.");
 if(ungreen.length)throw Error("No roadside planting on "+ungreen.join(", "));
 if(map.terrain.noParkedVehicles!==true||map.objects.some(o=>o.category==="car"&&!o.deleted))throw Error("Static cars reintroduced.");
 const output={structures:structures.length,moved,driveways:lots.filter(l=>l.w<6).length,
  visitorLots:lots.filter(l=>l.w>6).length,plants:map.objects.length-beforePlant,foliage:Object.fromEntries(foliage),
  pads:lots.map(({id,parent,road,w,depth})=>({id,parent,road,w,depth}))};
 console.log(JSON.stringify(output));
 if(process.env.VK_STREET_REPORT)fs.writeFileSync(process.env.VK_STREET_REPORT,JSON.stringify(output,null,2));
 if(process.argv.includes("--write"))fs.writeFileSync(file,formatNeighborhoodMap(snap.map));
}
if(process.argv[1]&&process.argv[1].endsWith("fit-vice-key-streets.mjs"))run();
