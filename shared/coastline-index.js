// Runtime gameplay coastline rings are immutable after loading. Never cache
// editor rings implicitly: sculpting/shoreline drags can mutate in place.
const rings = new WeakMap();
const staticTerrains = new WeakMap();
const RAY_CELL = 8;
const NEAR_CELL = 16;
const MAX_MARGIN = 4;
const EMPTY = [];
const MIN_EDGES = 32;
const MAX_EDGE_CELLS = 1024;

export function registerStaticCoastline(terrain, { preserveExisting = false, sparseZeroFastPath = true, cacheGradePresence = true, sculptDistanceIndex = false } = {}) {
  if (!terrain) return;
  if (Array.isArray(terrain.polygon) && (!preserveExisting || !staticTerrains.has(terrain))) {
    staticTerrains.set(terrain, {sparseZeroFastPath,cacheGradePresence,edits:null,hasEdits:undefined});
  }
  for(const ring of [terrain.polygon,...(terrain.holes??[]),...(terrain.islets??[]).flat()]) {
    if(Array.isArray(ring) && (!preserveExisting || !rings.has(ring))) rings.set(ring,{length:-1,index:null,sculptDistanceIndex,sculptCells:sculptDistanceIndex?new Map():null});
  }
}

// Explicit immutable runtime opt-in; false also allows isolated measurements
// against the same registered coastline indices.
export function maySkipZeroSparseTerrain(terrain) {
  return staticTerrains.get(terrain)?.sparseZeroFastPath === true;
}

// Avoid repeated key enumeration for a static, authored height edit object.
// Re-registration resets this cache and replacement references are observed.
export function staticTerrainHasEdits(terrain) {
  const state=staticTerrains.get(terrain);
  if(!state?.cacheGradePresence) return undefined;
  const edits=terrain.heightEdits;
  if(state.hasEdits!==undefined && state.edits===edits) return state.hasEdits;
  let hasEdits=false;
  if(edits) for(const _ in edits){hasEdits=true;break;}
  state.edits=edits;
  state.hasEdits=hasEdits;
  return hasEdits;
}

function push(map,key,i) {
  let bucket=map.get(key);
  if(!bucket) map.set(key,bucket=[]);
  bucket.push(i);
}

function build(poly) {
  const rays=new Map(), nearby=new Map();
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    if (!Array.isArray(poly[i]) || !Array.isArray(poly[j])) return null;
    const [xi,zi]=poly[i], [xj,zj]=poly[j];
    if(![xi,zi,xj,zj].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6)) return null;
    const minZ=Math.min(zi,zj), maxZ=Math.max(zi,zj);
    const rz0=Math.floor(minZ/RAY_CELL),rz1=Math.floor(maxZ/RAY_CELL);
    const pad=MAX_MARGIN+1e-6;
    const cx0=Math.floor((Math.min(xi,xj)-pad)/NEAR_CELL),cx1=Math.floor((Math.max(xi,xj)+pad)/NEAR_CELL);
    const cz0=Math.floor((minZ-pad)/NEAR_CELL),cz1=Math.floor((maxZ+pad)/NEAR_CELL);
    if(![rz0,rz1,cx0,cx1,cz0,cz1].every(Number.isSafeInteger) ||
      rz1-rz0>MAX_EDGE_CELLS || (cx1-cx0+1)*(cz1-cz0+1)>MAX_EDGE_CELLS) return null;
    // Any edge crossing the original horizontal ray has z in this closed
    // interval. Keep boundary and horizontal edges for exact narrow phase.
    for(let rz=rz0;rz<=rz1;rz++)push(rays,rz,i);
    for(let cx=cx0;cx<=cx1;cx++)for(let cz=cz0;cz<=cz1;cz++)push(nearby,cx+","+cz,i);
  }
  return {rays,nearby};
}

function indexFor(poly) {
  if(poly.length<MIN_EDGES) return null;
  const state=rings.get(poly);
  if(!state) return null;
  if(state.length!==poly.length) {
    state.index=build(poly);
    state.length=poly.length;
    state.sculptCells?.clear();
  }
  return state.index;
}

export function coastRayCandidates(poly,z) {
  if(!Number.isFinite(z)) return null;
  const index=indexFor(poly);
  return index ? index.rays.get(Math.floor(z/RAY_CELL))??EMPTY : null;
}

export function coastMarginCandidates(poly,x,z,margin) {
  if(!Number.isFinite(x)||!Number.isFinite(z)||!(margin>0&&margin<=MAX_MARGIN))return null;
  const index=indexFor(poly);
  return index ? index.nearby.get(Math.floor(x/NEAR_CELL)+","+Math.floor(z/NEAR_CELL))??EMPTY : null;
}

// Sculpt height caps only need the exact shore distance up to 16m. A
// segment closer than that must intersect the query cell or its neighbors;
// the existing 4m expanded buckets are conservative. Only explicitly opted
// in copied editor rings use this; mutable rings and gameplay stay original.
export function coastSculptDistanceCandidates(poly,x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>1e6||Math.abs(z)>1e6||!rings.get(poly)?.sculptDistanceIndex)return null;
  const index=indexFor(poly);
  if(!index)return null;
  const state=rings.get(poly),cx=Math.floor(x/NEAR_CELL),cz=Math.floor(z/NEAR_CELL),key=cx+","+cz;
  if(state.sculptCells.has(key))return state.sculptCells.get(key);
  let one=null,merged=null;
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
    const bucket=index.nearby.get((cx+dx)+","+(cz+dz));
    if(!bucket?.length)continue;
    if(!one)one=bucket;
    else{
      merged??=new Set(one);
      for(const i of bucket)merged.add(i);
    }
  }
  const result=merged?[...merged].sort((a,b)=>a-b):one??EMPTY;
  // Bound retained visited cells, especially on large sparse maps.
  if(state.sculptCells.size<4096)state.sculptCells.set(key,result);
  return result;
}
