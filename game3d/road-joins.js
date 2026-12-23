import { roadSections } from "./road-strips.js";
import { getSidewalkSpec, exposedRoadEnd, joinDistance, closestPointOnSegment2D } from "../shared/road-network.js";

const SEGMENT_CELL=16;
const END_MATCH=.08;
const MAX_COORD=1e6;
const PAD=1e-6;
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=MAX_COORD);
const cellKey=(x,z)=>x+","+z;
function push(map,key,value){
  let bucket=map.get(key);if(!bucket)map.set(key,bucket=[]);
  bucket.push(value);
}

// Per-build only. Road/editor changes always construct a fresh index.
// Expand each sampled segment by the largest possible join distance; then
// use precisely the old point-to-segment predicate for each candidate.
function buildExposureLookup(entries) {
  const linear=(entry,start)=>exposedRoadEnd(entry,start,entries);
  let maxWidth=0;
  for(const entry of entries){
    if(!Number.isFinite(entry.width)||entry.width<0||entry.width>MAX_COORD||
       !entry.samples?.length||!entry.samples.every(validPoint))return linear;
    maxWidth=Math.max(maxWidth,entry.width);
  }
  const cells=new Map();
  let assignments=0;
  for(const entry of entries){
    const pad=joinDistance(maxWidth,entry.width)+PAD;
    for(let i=1;i<entry.samples.length;i++){
      const a=entry.samples[i-1],b=entry.samples[i];
      const x0=Math.floor((Math.min(a[0],b[0])-pad)/SEGMENT_CELL),x1=Math.floor((Math.max(a[0],b[0])+pad)/SEGMENT_CELL);
      const z0=Math.floor((Math.min(a[1],b[1])-pad)/SEGMENT_CELL),z1=Math.floor((Math.max(a[1],b[1])+pad)/SEGMENT_CELL);
      const count=(x1-x0+1)*(z1-z0+1);
      if(count>4096||(assignments+=count)>1e6)return linear;
      const segment={entry,a,b};
      // Preserve original road and segment insertion order in each cell.
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)push(cells,cellKey(x,z),segment);
    }
  }
  return (entry,start)=>{
    const [x,z]=start?entry.samples[0]:entry.samples.at(-1);
    const opposite=start?entry.samples.at(-1):entry.samples[0];
    if(Math.hypot(x-opposite[0],z-opposite[1])<END_MATCH)return false;
    for(const segment of cells.get(cellKey(Math.floor(x/SEGMENT_CELL),Math.floor(z/SEGMENT_CELL)))??[]){
      const other=segment.entry;
      if(other.road===entry.road)continue;
      if(closestPointOnSegment2D(x,z,...segment.a,...segment.b).dist<=joinDistance(entry.width,other.width))return false;
    }
    return true;
  };
}
function linearMatches(ends,a){
  return ends.filter(b=>Math.hypot(a.point[0]-b.point[0],a.point[1]-b.point[1])<=END_MATCH);
}
function buildEndpointLookup(ends){
  if(!ends.every(a=>validPoint(a.point)))return a=>linearMatches(ends,a);
  const cells=new Map();
  for(let i=0;i<ends.length;i++){
    const [x,z]=ends[i].point;
    push(cells,cellKey(Math.floor(x/END_MATCH),Math.floor(z/END_MATCH)),i);
  }
  return a=>{
    const [x,z]=a.point,range=END_MATCH+PAD;
    const x0=Math.floor((x-range)/END_MATCH),x1=Math.floor((x+range)/END_MATCH);
    const z0=Math.floor((z-range)/END_MATCH),z1=Math.floor((z+range)/END_MATCH);
    const indices=[];
    for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){
      for(const i of cells.get(cellKey(ix,iz))??[]){
        const b=ends[i];
        if(Math.hypot(x-b.point[0],z-b.point[1])<=END_MATCH)indices.push(i);
      }
    }
    // A tie is resolved by the old ends.filter insertion order, including
    // self, exact coincident endpoints and three-way junctions.
    indices.sort((x,y)=>x-y);
    return indices.map(i=>ends[i]);
  };
}

// Build a snapped bend once in travel order, then give each editable path
// its own half. Reversing a path also reverses its lateral axis.
export function joinedRoadSections(entries, bridges, { indexed = true } = {}) {
  const isExposed = indexed ? buildExposureLookup(entries) : (entry,start)=>exposedRoadEnd(entry,start,entries);
  const ends = [];
  const layouts = new Map();
  for (const entry of entries) {
    const {road, samples, width} = entry;
    const profile = bridges?.profiles.get(road);
    const half = (width + getSidewalkSpec(road.sidewalk).extraWidth)/2;
    const rows = roadSections(samples, profile, road.smooth !== false, half);
    const layout = {rows, neighbors: new Map(), freeEnds: [true, false].filter(start => isExposed(entry, start))};
    layouts.set(road, layout);
    for (const start of [true,false]) {
      const point = samples[start ? 0 : samples.length-1];
      ends.push({road, samples, profile, half, layout, start, point});
    }
  }
  const findMatches = indexed ? buildEndpointLookup(ends) : a=>linearMatches(ends,a);
  const reverse = row => row.slice().reverse().map(([x,z,u,v,h]) => [x,z,-u,-v,h]);
  for (const a of ends) {
    const matches = findMatches(a);
    if (matches.length !== 2 || matches[0] !== a) continue;
    const b = matches[1];
    if (a.road.type !== b.road.type) continue;
    // Use up to two dry spans per side. Keep the remote faces fixed so
    // neighboring curves and bridge ramps still meet their original edges.
    const approach = end => {
      const {samples, start, profile, layout} = end;
      const pts = [end.point], indices = [];
      for (let k = 0; k < Math.min(2,layout.rows.length); k++) {
        const i = start ? k : layout.rows.length-1-k;
        if (profile?.heights[i] || profile?.heights[i+1]) break;
        indices.push(i);
        pts.push(samples[start ? i+1 : i]);
      }
      return {pts, indices};
    };
    const left = approach(a), right = approach(b);
    if (!left.indices.length || !right.indices.length) continue;
    const points = left.pts.reverse().concat(right.pts.slice(1));
    const curve = roadSections(points, null, true, Math.max(a.half,b.half));
    const split = left.indices.length;
    for (const [end, part, other] of [[a,left,b],[b,right,a]]) {
      const {rows, neighbors} = end.layout;
      part.indices.forEach((i,k) => {
        let row = end === a ? curve[split-1-k] : curve[split+k];
        if (end.start === (end === a)) row = reverse(row);
        const far = end.start ? row.length-1 : 0;
        if (k === part.indices.length-1) row[far] = end.start ? rows[i].at(-1) : rows[i][0];
        rows[i] = row;
        neighbors.set(i,other.road);
      });
    }
  }
  return layouts;
}

