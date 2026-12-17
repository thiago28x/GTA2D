// Prepare the first editable zoning layer and missing civic anchors.
// Run explicitly; the game never populates or rewrites a player's map.
import {readFileSync,writeFileSync} from "node:fs";
import {REGIONS} from "../shared/regions.js";
import {normalizeIslandMap,validateIslandMap} from "../shared/island-map-schema.js";
import {emptyZones,normalizeZones,zoneCellKey} from "../shared/island-zones.js";
import {buildIslandStaticLayout,getAssetApproxSize,isVehicleFootprintClearOfRoads} from "../shared/island-layout.js";
import {getVehicleSpec} from "../shared/vehicle-catalog.js";
import {getRoadLayout} from "../shared/road-furniture.js";
import {getIslandBoundsZ,isOnLandOrBridge,landHeight,onCustomLand} from "../shared/island-math.js";
import {getSidewalkSpec,closestPointOnSegment2D} from "../shared/road-network.js";
import {sampleWalkway} from "../shared/island-walks.js";
import {PRESETS} from "../buildings3d/recipes.js";
import {getMangroveAsset} from "../shared/mangrove-assets.js";
import {CIVIC_TARGETS,DISTRICTS,INFILL} from "./island-district-plan.mjs";

const civic=[
  ["hospital","Hospital",9002,"ambulance",1.39],
  ["policeStation","Police Station",9001,"policeCruiser",1.37],
  ["fireStation","Fire Station",9003,"fireTruck",1.38],
];
const r2=x=>Math.round(x*100)/100;
const files=new URL("../data/island-maps/",import.meta.url);
export function onDry(map,x,z,margin=.55) {
  if(map.terrain.polygon)return onCustomLand(x,z,margin,map.terrain);
  const b=getIslandBoundsZ(x,map);
  return !!b&&z>=b.northZ+margin&&z<=b.southZ-margin&&Math.abs(x)<=map.terrain.halfLen-margin;
}
function footprint(x,z,w,d,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {x,z,yaw,w,d,halfW:Math.abs(c)*w+Math.abs(s)*d,halfD:Math.abs(s)*w+Math.abs(c)*d};
}
function hull(b){
  const c=Math.cos(b.yaw),s=Math.sin(b.yaw);
  return [-1,1].flatMap(a=>[-1,1].map(d=>[b.x+a*b.w*c+d*b.d*s,b.z-a*b.w*s+d*b.d*c]));
}
function overlaps(a,b,pad=0){
  return Math.abs(a.x-b.x)<a.halfW+b.halfW+pad&&Math.abs(a.z-b.z)<a.halfD+b.halfD+pad;
}
export function context(map) {
  const l=buildIslandStaticLayout({map});
  const roads=getRoadLayout(map).sampledRoads;
  const segments=roads.flatMap(({road,samples,width})=>samples.slice(1).map((b,i)=>{
    const a=samples[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    return {a,b,dx,dz,len,road,width,half:width/2+getSidewalkSpec(road.sidewalk).extraWidth*.5};
  }).filter(s=>s.len>.01));
  return {map,roads,segments,
    colliders:l.colliders.slice(),
    cars:l.initialParkedVehicles.map(v=>({x:v.x,z:v.z,halfW:2.35,halfD:2.35})),
    walks:(map.terrain.walkways??[]).flatMap(w=>sampleWalkway(w.points,2).map(([x,z])=>({x,z,halfW:w.width*.5+.5,halfD:w.width*.5+.5}))),
  };
}
function clearSite(ctx,b,tag){
  if(ctx.colliders.some(c=>overlaps(b,c,.78))||ctx.cars.some(c=>overlaps(b,c,.43))||
     ctx.walks.some(c=>overlaps(b,c,.32)))return false;
  const cs=hull(b);
  if(cs.some(([x,z])=>!onDry(ctx.map,x,z,tag==="civic"?.89:.65)))return false;
  const minY=Math.min(...cs.map(([x,z])=>landHeight(x,z,ctx.map))),maxY=Math.max(...cs.map(([x,z])=>landHeight(x,z,ctx.map)));
  if(maxY-minY>1.55)return false;
  for(const s of ctx.segments){
    if(Math.abs(s.a[0]-b.x)>s.len+b.halfW+s.half+3||Math.abs(s.a[1]-b.z)>s.len+b.halfD+s.half+3)continue;
    const q=closestPointOnSegment2D(b.x,b.z,...s.a,...s.b);
    const reach=(Math.abs(Math.sin(b.yaw)*s.dx+Math.cos(b.yaw)*s.dz)*b.w+
                Math.abs(Math.cos(b.yaw)*s.dx-Math.sin(b.yaw)*s.dz)*b.d)/s.len;
    // For an endpoint, also reject corners near a turn or exposed road end.
    if(q.dist<s.half+.43+reach && (q.t>.01&&q.t<.99 ||
      cs.some(([x,z])=>closestPointOnSegment2D(x,z,...s.a,...s.b).dist<s.half+.64)))return false;
  }
  return true;
}
export function placeAlongRoad(ctx,key,x,z,scale,tag,seed,distanceLimit=48,accept=null) {
  const size=ctx.placementSize?.(key,seed,scale) ?? getAssetApproxSize("house:"+key,seed,scale);
  const opts=[];
  for(const s of ctx.segments){
    if(s.road.type==="dirt" || (tag==="civic"&&s.road.type==="alley"))continue;
    if(closestPointOnSegment2D(x,z,...s.a,...s.b).dist>distanceLimit+24)continue;
    const steps=Math.max(1,Math.ceil(s.len/2.9));
    for(let j=0;j<steps;j++){
      const t=(j+.5)/steps,px=s.a[0]+t*s.dx,pz=s.a[1]+t*s.dz;
      if(!onDry(ctx.map,px,pz,1.6))continue;
      for(const side of [-1,1]){
        const nx=-s.dz/s.len*side,nz=s.dx/s.len*side,yaw=r2(Math.atan2(-nx,-nz));
        for(const setback of tag==="civic"?[4.1,6.8,9.5,12]:[3.1,5.0,7.2,9.7,13.0]){
          const offset=s.half+size.d/2+setback;
          const cx=r2(px+nx*offset),cz=r2(pz+nz*offset),dist=Math.hypot(cx-x,cz-z);
          if(dist>distanceLimit)continue;
          const b=footprint(cx,cz,size.w/2,size.d/2,yaw);
          if((accept&&!accept(cx,cz,b))||!clearSite(ctx,b,tag))continue;
          opts.push({b,road:s.road.id,px,pz,nx,nz,half:s.half,score:dist+setback*.22});
        }
      }
    }
  }
  return opts.sort((a,b)=>a.score-b.score)[0]??null;
}
export function addRoadLot(ctx,key,id,name,x,z,scale,tag,seed,range,accept=null) {
  if(!PRESETS[key]&&!getMangroveAsset("house:"+key))throw Error("Unknown editor preset "+key);
  const opt=placeAlongRoad(ctx,key,x,z,scale,tag,seed,range,accept);
  if(!opt)return null;
  const m=ctx.map,b=opt.b;
  m.objects.push({id,source:"added",name,category:"building",assetType:"house:"+key,
    seed,pos:[b.x,0,b.z],rotY:b.yaw,scale,pad:{mode:"hidden"}});
  ctx.colliders.push(b);
  return opt;
}
function addCivicVehicle(ctx,lot,id,model){
  const spec=getVehicleSpec(model),b=lot.b;
  const fx=Math.sin(b.yaw),fz=Math.cos(b.yaw),rx=fz,rz=-fx;
  for(const k of [-1,1])for(const [side,front] of [[1,2],[.95,5],[1.20,0],[1.24,-1],[.65,6],[-.05,7],[1.47,2],[1.51,-3],[1.89,-2],[1.15,-6],[0,-7],[2.07,3],[1.45,9]] ){
    const x=r2(b.x+rx*k*(b.w*side+1.9)+fx*front),z=r2(b.z+rz*k*(b.w*side+1.9)+fz*front);
    const yaw=r2(b.yaw+Math.PI/2);
    if(!onDry(ctx.map,x,z,2.1)||ctx.colliders.some(c=>overlaps(c,{x,z,halfW:1.75,halfD:1.75},.2))||
       ctx.cars.some(c=>overlaps(c,{x,z,halfW:1.3,halfD:1.3},.20))||
       !isVehicleFootprintClearOfRoads(x,z,yaw,spec.radius*1.5,spec.radius*.7,ctx.roads,.25))continue;
    ctx.map.objects.push({id:id+"-vehicle",source:"added",name:spec.name,category:"car",assetType:"car:"+model,seed:1,pos:[x,.06,z],rotY:yaw,scale:1});
    ctx.cars.push({x,z,halfW:2.1,halfD:2.1});
    return true;
  }
  return false;
}
function districts(map){
  const plan=DISTRICTS[map.regionId];
  const zones=normalizeZones(map.zones)??emptyZones(),cell=zones.cell;
  const existing=normalizeZones(map.zones)?.cells??{};
  for (const [,zone,x,z,rx,rz] of plan) {
    for(let a=Math.floor((x-rx)/cell);a<=Math.floor((x+rx)/cell);a++)
      for(let b=Math.floor((z-rz)/cell);b<=Math.floor((z+rz)/cell);b++){
        const k=zoneCellKey(a,b),u=(a+.5)*cell,v=(b+.5)*cell;
        if(!zones.cells[k]&&((u-x)/rx)**2+((v-z)/rz)**2<=1&&onDry(map,u,v,1.5))zones.cells[k]=zone;
      }
  }
  for(const o of map.objects){
    if(o.deleted||o.source!=="added"||!civic.some(([k])=>o.assetType==="house:"+k))continue;
    const [x,,z]=o.pos,fp=getAssetApproxSize(o.assetType,o.seed,o.scale);
    const [rx,rz]=[fp.w/2+2.6,fp.d/2+2.3],s=Math.sin(o.rotY),c=Math.cos(o.rotY);
    const reach=Math.max(rx,rz)+2;
    for(let a=Math.floor((x-reach)/cell);a<=Math.floor((x+reach)/cell);a++)
      for(let b=Math.floor((z-reach)/cell);b<=Math.floor((z+reach)/cell);b++){
        const k=zoneCellKey(a,b),u=(a+.5)*cell,v=(b+.5)*cell,dx=u-x,dz=v-z;
        if(!existing[k]&&Math.abs(dx*c-dz*s)<rx&&Math.abs(dx*s+dz*c)<rz&&onDry(map,u,v,1.2))zones.cells[k]="civic";
      }
  }
  map.zones=zones;
  return zones;
}
export function formatNeighborhoodMap(raw){
  const rows=raw.objects.map(o=>"    "+JSON.stringify(o)).join(",\n");
  return JSON.stringify({...raw,objects:[]},null,2).replace('"objects": []','"objects": [\n'+rows+'\n  ]')+"\n";
}
export function ensureMangroveRoad(raw) {
  // Ease the original Cove Loop's sharp merge into the parkway. Only touch
  // the known unedited waypoint; leave later hand edits to the user.
  const oldCove=raw.roads.paths.find(r=>r.id==="road-cove-loop");
  if(oldCove?.points?.[3]?.[0]===-2.51 && oldCove.points[3][1]===-23.87)oldCove.points[3]=[-14,-25];
  if(raw.roads.paths.some(r=>r.id==="mb-lowbank-road"))return;
  raw.roads.paths.push({
    id:"mb-lowbank-road",name:"Lowbank Road",type:"suburb",smooth:false,
    points:[[-82.7,16.74],[-68,25.5],[-48,28],[-25,28],[-6,25],[14,20],[33.5,12.57]],
    sidewalk:"boardwalk",poles:false,lampSpacing:28,treeSpacing:54,crosswalks:true,
  });
}
function run(){
  for(const region of REGIONS){
    const url=new URL(region.id+".json",files);
    const raw=JSON.parse(readFileSync(url,"utf8")),old=raw.objects.filter(o=>!o.id.startsWith("zn-"));
    if(region.id==="mangrove-bay-2")ensureMangroveRoad(raw);
    const mangrove=region.id==="mangrove-bay-2";
    const baseline=mangrove?old.filter(o=>!o.id.startsWith("mb-")):old;
    const terrain=mangrove?{...raw.terrain,walkways:(raw.terrain.walkways??[]).filter(w=>!w.id.startsWith("lowbank-"))}:raw.terrain;
    const map=normalizeIslandMap({...raw,terrain,objects:baseline},region.id);
    const ctx=context(map);
    const have=new Set(old.filter(o=>!o.deleted&&o.source==="added").map(o=>o.assetType));
    const created=[],fill=[];
    for(const [i,[key,label,seed,model,scale]] of civic.entries()){
      if(have.has("house:"+key))continue;
      const target=CIVIC_TARGETS[region.id]?.[i];
      if(!target)throw Error(region.id+" missing "+key+" with no civic search anchor");
      let opt=null;
      const id="zn-"+key;
      for(const [s,range] of [[scale,40],[1.18,72],[1,110]]){
        opt=addRoadLot(ctx,key,id,region.name+" "+label,...target,s,"civic",seed,range);
        if(opt)break;
      }
      if(!opt)throw Error("No service lot for "+region.id+" "+key);
      const vehicle=addCivicVehicle(ctx,opt,id,model);
      created.push([key,opt.b.x,opt.b.z,vehicle]);
    }
    for(const [i,[id,x,z,key,scale]] of (INFILL[region.id]??[]).entries()){
      const p=addRoadLot(ctx,key,"zn-"+id,PRESETS[key]?.label||id,x,z,scale,"town",50000+region.index*100+i,23);
      if(p)fill.push([id,p.b.x,p.b.z]);
    }
    const generated=map.objects.filter(o=>o.id.startsWith("zn-"));
    // Keep byte-for-byte object properties on all previously authored lots.
    raw.objects=[...old,...generated];
    raw.zones=districts(map);
    const checked=validateIslandMap(raw,region.id);
    if(!checked.ok)throw Error(region.id+" "+checked.errors.join("; "));
    writeFileSync(url,formatNeighborhoodMap(raw));
    console.log(region.id,"civic",JSON.stringify(created),"infill",JSON.stringify(fill),"zones",Object.keys(raw.zones.cells).length);
  }
}
if(import.meta.url===new URL(process.argv[1], "file:").href)run();
