import { clearanceTest } from "./beach-routes.js";
import { onCustomLand, isPointInPolygon2D } from "./island-math.js";

const directions=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)]);
const staticPath=(x,z)=>[{x,z,d:0}];
const garageTag=/auto.?sales|auto.?dealership|auto.?reclamation|almost.?new.?auto|enclosed.?garage|public.?garage|afterhours.?custom|pay.?n.?spray|repair|mechanic|body.?shop|outboard|salvage|workshop|net.?loft|rigging|rh.?chop|rh.?surplus/;

export function groundFindHabitats(map,colliders=[],anchors=[]) {
  const terrain=map?.terrain;
  if(!terrain?.polygon?.length)return {garage:[],treasure:[]};
  const clear=clearanceTest(map,colliders,{allowPavement:true});
  const objects=(map.objects??[]).filter(o=>!o.deleted&&o.pos?.length>=3);
  const objectById=new Map(objects.map(o=>[o.id,o]));
  const props=objects.filter(o=>o.category==="prop"||o.category==="car"||o.category==="fence");
  // Include the little noncolliding authored decorations and parked vehicles.
  const empty=(x,z)=>clear(x,z)&&!props.some(o=>{
    const r=(o.category==="car"?2.6:.8)*(o.scale??1);
    return (o.pos[0]-x)**2+(o.pos[2]-z)**2<r*r;
  });
  const slots={garage:[],treasure:[]};
  const tag=(o,a={})=>[o?.name,o?.assetType,a.assetType,a.signText,a.presetKey].filter(Boolean).join(" ").toLowerCase();
  function addAround(habitat,x,z,r,angle=0) {
    const paths=[];
    for(const radius of [r,r+2.5]){
      for(const [dx,dz] of directions){
        const px=x+radius*(dx*Math.cos(angle)-dz*Math.sin(angle)),pz=z+radius*(dx*Math.sin(angle)+dz*Math.cos(angle));
        if(empty(px,pz))paths.push(staticPath(px,pz));
        if(paths.length>=4)break;
      }
      if(paths.length>=4)break;
    }
    if(paths.length>=3&&habitat==="garage"){
      // Two different clusters per large workshop retain physical clearance
      // and keep neighbourhood salvage from becoming one lonely bolt.
      const split=Math.ceil(paths.length/2);
      slots[habitat].push(paths.slice(0,split),paths.slice(split));
    }else if(paths.length)slots[habitat].push(paths);
  }
  for(const a of anchors){
    const o=objectById.get(a.id), name=tag(o,a);
    const radius=Math.max(a.radiusX??3,a.radiusZ??3)+2;
    if(a.category==="commercial"||a.category==="marina"||a.category==="industrial"||garageTag.test(name)){
      if(garageTag.test(name)&&!/garage.?house|palm.?bend/.test(name))addAround("garage",a.x,a.z,radius,a.rotY);
    }
  }
  for(const o of objects){
    const name=tag(o);
    if(o.category==="flat"&&/salvage|scrap|junkyard/.test(name))addAround("garage",o.pos[0],o.pos[2],2.5);
  }
  // A washed-up historic treasure can be found on existing small
  // islets. Sample naturally clear ground on their own polygon, never water.
  for(const [ring] of terrain.islets??[]){
    if(!ring?.length)continue;
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(const [x,z] of ring){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);}
    const paths=[];
    for(let x=minX+2;x<maxX-1;x+=5)for(let z=minZ+2;z<maxZ-1;z+=5){
      if(isPointInPolygon2D(x,z,ring)&&onCustomLand(x,z,1.25,terrain)&&empty(x,z)&&paths.length<12)paths.push(staticPath(x,z));
    }
    if(paths.length)slots.treasure.unshift(paths);
  }
  return slots;
}