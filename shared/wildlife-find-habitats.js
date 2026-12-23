import { clearanceTest, sandTest } from "./beach-routes.js";
import { onCustomLand, distanceToPolygonEdges2D } from "./island-math.js";
import { isPlayerInWater } from "./player-physics.js";
import { closestPointOnSegment2D } from "./road-network.js";

const CELL = 18;
const DIRECTIONS = Array.from({length: 8}, (_, i) => [Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4)]);
const laneOffsets = [0, .6, 1.2, 1.8];
const cellKey = (x,z) => Math.floor(x/CELL)+","+Math.floor(z/CELL);
const faunaGrid = (plants) => {
  const grid = new Map();
  for (const plant of plants) {
    const [x,,z] = plant.pos;
    const key = cellKey(x,z);
    if (!grid.has(key)) grid.set(key,[]);
    grid.get(key).push([x,z]);
  }
  return (x,z,radius) => {
    const cx = Math.floor(x/CELL), cz = Math.floor(z/CELL);
    for (let dx=-1;dx<=1;dx++) for(let dz=-1;dz<=1;dz++) {
      if (grid.get((cx+dx)+","+(cz+dz))?.some(p => (p[0]-x)**2+(p[1]-z)**2 < radius**2)) return true;
    }
    return false;
  };
};

function inTint(tint,x,z) {
  return tint && ((x-tint[0])/Math.max(1,tint[2]))**2+((z-tint[1])/Math.max(1,tint[3]))**2 <= 1;
}

// Sidewalks/roads, lots and obstacles use the existing beach clearance
// classifier. Habitats are derived once when a room is built, not per tick.
export function wildlifeFindHabitats(map, colliders = []) {
  const terrain = map?.terrain;
  if (!terrain?.polygon?.length) return { wetland: [], grove: [] };
  const ponds = [...(terrain.holes??[]), ...(terrain.islets??[]).flatMap(part => part.slice(1))];
  const rings = [terrain.polygon, ...(terrain.islets??[]).map(part=>part[0]), ...ponds];
  const plants = (map.objects??[]).filter(o=>!o.deleted && o.category==="foliage" && o.pos?.length>=3);
  const nearPlant = faunaGrid(plants);
  const clear = clearanceTest(map,colliders), paintedSand = sandTest(terrain.beachStrokes??[]);
  function sandy(x,z) {
    // Base beaches painted with coastline widths are interpolated along the
    // nearest outer segment. Explicit paint/erase is applied on top as usual.
    let closest = Infinity, width = 0;
    if (terrain.beachWidths?.some(Boolean)) {
      const ring = terrain.polygon;
      for (let i=0;i<ring.length;i++) {
        const j=(i+1)%ring.length, a=ring[i], b=ring[j];
        const hit=closestPointOnSegment2D(x,z,a[0],a[1],b[0],b[1]);
        if(hit.dist>=closest) continue;
        closest=hit.dist;
        const t=hit.t;
        width=(terrain.beachWidths[i]??0)*(1-t)+(terrain.beachWidths[j]??0)*t;
      }
    }
    return paintedSand(x,z,closest<=width);
  }
  const dryGround=(x,z)=>clear(x,z) && !isPlayerInWater(x,z,.5,map) && !sandy(x,z);
  const wet=(x,z)=> !onCustomLand(x,z,8,terrain) &&
    (nearPlant(x,z,10) || ponds.some(r=>distanceToPolygonEdges2D(x,z,r)<8) ||
      inTint(terrain.marshTint,x,z) || inTint(terrain.backwaterTint,x,z));
  const dry=(x,z)=>onCustomLand(x,z,4,terrain) &&
    !inTint(terrain.marshTint,x,z) && !inTint(terrain.backwaterTint,x,z) &&
    (nearPlant(x,z,10) || plants.length===0);
  const byHabitat={wetland:new Map(),grove:new Map()};
  function add(habitat,x,z,heading) {
    const cells=byHabitat[habitat], key=cellKey(x,z), candidates=cells.get(key)??[];
    if(candidates.length>=2) return;
    if(candidates.some(p=>Math.hypot(p[0].x-x,p[0].z-z)<2.5)) return;
    const suitable=habitat==="wetland"?wet:dry;
    if(!suitable(x,z)||!dryGround(x,z)) return;
    for(let i=0;i<DIRECTIONS.length;i++){
      const [dx,dz]=DIRECTIONS[(i+heading)%DIRECTIONS.length];
      const path=laneOffsets.map(d=>({x:x+dx*d,z:z+dz*d,d}));
      if(path.slice(1).every((p,i)=>suitable(p.x,p.z)&&dryGround(p.x,p.z)&&dryGround((p.x+path[i].x)/2,(p.z+path[i].z)/2))){
        candidates.push(path);cells.set(key,candidates);return;
      }
    }
  }
  // Freshwater holes, vegetated water margins and marshes. Sampling by
  // distance instead of vertex count makes map editor changes safe.
  for(const ring of rings){
    for(let i=0;i<ring.length;i++){
      const a=ring[i], b=ring[(i+1)%ring.length], len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      for(let j=0;j<Math.max(1,Math.ceil(len/9));j++){
        const t=j/Math.max(1,Math.ceil(len/9)), x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
        for(let k=0;k<4;k++){const [dx,dz]=DIRECTIONS[(i+k*2)%8];add("wetland",x+dx*4,z+dz*4,(i+k)%8);}
      }
    }
  }
  // Lizards prefer sunny dry ground near authored plants, not streets or
  // paving. On maps with no authored foliage, use natural grass cells.
  if(plants.length){
    for(const [i,p] of plants.entries()){
      for(let k=0;k<2;k++){const [dx,dz]=DIRECTIONS[(i+k*4)%8];add("grove",p.pos[0]+dx*3.2,p.pos[2]+dz*3.2,(i+k)%8);}
    }
  }else{
    for(const ring of rings.slice(0,1+(terrain.islets??[]).length)){
      let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
      for(const [x,z] of ring){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);}
      for(let x=minX+7;x<maxX;x+=CELL)for(let z=minZ+7;z<maxZ;z+=CELL)add("grove",x,z,(Math.floor(x+z)%8+8)%8);
    }
  }
  return Object.fromEntries(Object.entries(byHabitat).map(([key,slots])=>[key,[...slots.values()]]));
}