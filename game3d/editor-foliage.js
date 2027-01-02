import {EditorAabbIndex} from "./editor-aabb-index.js";

// Keep the local bounds' offset: a leaning palm's crown can sit several
// metres to one side of its trunk. The editor rotates models about Y.
export function footprint(obj, { center, size }, padding = 0) {
  const c = Math.cos(obj.rotation.y), s = Math.sin(obj.rotation.y);
  const x = center.x * obj.scale.x, z = center.z * obj.scale.z;
  const halfX = size.x * Math.abs(obj.scale.x) / 2 + padding;
  const halfZ = size.z * Math.abs(obj.scale.z) / 2 + padding;
  function corner(dx, dz) {
    return [obj.position.x + (x + dx)*c + (z + dz)*s,
            obj.position.z - (x + dx)*s + (z + dz)*c];
  }
  return polygon([corner(-halfX,-halfZ), corner(halfX,-halfZ),
                  corner(halfX,halfZ), corner(-halfX,halfZ)]);
}

function polygon(points) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const [x,z] of points) {
    minX = Math.min(minX,x); maxX = Math.max(maxX,x);
    minZ = Math.min(minZ,z); maxZ = Math.max(maxZ,z);
  }
  return { points, minX, minZ, maxX, maxZ };
}

// Separating axes of both polygons catch edge crossings as well as containment.
function separated(a, b) {
  let prev = a.at(-1);
  for (const p of a) {
    const nx = p[1] - prev[1], nz = prev[0] - p[0];
    prev = p;
    let lo = Infinity, hi = -Infinity;
    for (const [x,z] of a) {
      const d = x*nx + z*nz;
      lo = Math.min(lo,d); hi = Math.max(hi,d);
    }
    if (b.every(([x,z]) => x*nx + z*nz < lo) ||
        b.every(([x,z]) => x*nx + z*nz > hi)) return true;
  }
  return false;
}

export function overlaps(a, b) {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ &&
    !separated(a.points,b.points) && !separated(b.points,a.points);
}

// Collected only by the editor, from the same stations as the rendered
// pavement. Keep each span separate so bends and median openings stay exact.
export class EditorRoadFootprints {
  pavement = [];
  trees = [];
  pavementRevision = 0;

  clear() {
    this.pavement.length = this.trees.length = 0;
    this.pavementRevision++;
  }

  addPolygon(points) {
    this.pavement.push(polygon(points));
    this.pavementRevision++;
  }

  addStrip(row, left, right) {
    this.pavementRevision++;
    const edge = ([x,z,rx,rz], offset) => [x + rx*offset, z + rz*offset];
    for (let i = 1; i < row.length; i++) {
      const a = row[i-1], b = row[i];
      const span = polygon([edge(a,left), edge(a,right), edge(b,right), edge(b,left)]);
      span.heading = Math.atan2(a[1] - b[1], b[0] - a[0]);
      this.pavement.push(span);
    }
  }
}

// Cache only the explicitly revisioned authored pavement collection. A
// road rebuild clears it and increments revision before any further query.
const pavementIndexes=new WeakMap();
function indexedPavement(roads){
  const prev=pavementIndexes.get(roads);
  if(prev?.revision===roads.pavementRevision && prev.source===roads.pavement && prev.length===roads.pavement.length)return prev.index;
  const index=new EditorAabbIndex();
  for(const p of roads.pavement)index.add(p);
  pavementIndexes.set(roads,{revision:roads.pavementRevision,source:roads.pavement,length:roads.pavement.length,index});
  return index;
}

// Erase strokes reserve a stable list of record XZ positions for their
// lifetime. The caller still runs the original capsule and deleted checks;
// release the query when the stroke ends/cancels or the map changes.
export function createFoliageEraseQuery(records,{indexed=true}={}){
  const list=Array.from(records);
  if(!indexed||list.length<512)return ()=>list;
  let index=null,calls=0;
  return bounds=>{
    // A single click/short stroke needs no index construction. Broad
    // sweeps can also use the cheap original list rather than many cells.
    if(bounds.maxX-bounds.minX>96||bounds.maxZ-bounds.minZ>96)return list;
    if(!index){
      if(++calls<12)return list;
      index=new EditorAabbIndex();
      for(const rec of list){
        const {x,z}=rec.obj.position;
        index.add(rec,{minX:x,maxX:x,minZ:z,maxZ:z});
      }
    }
    return index.candidates(bounds);
  };
}

export function createFoliageClearance(roads, records, bounds, isFoliage, {indexed=true, groundCover=false}={}) {
  const obstacles = [], trunks = [];
  let obstacleIndex=null,attempts=0;
  const reserve=polygon=>{obstacles.push(polygon);obstacleIndex?.add(polygon);};
  const roadCandidates=bounds=>{
    if(!indexed||!(roads instanceof EditorRoadFootprints))return roads.pavement;
    const existing=pavementIndexes.get(roads);
    const warm=existing?.revision===roads.pavementRevision&&existing.source===roads.pavement&&existing.length===roads.pavement.length;
    return (warm||attempts>=8)&&roads.pavement.length>=1024?
      indexedPavement(roads).candidates(bounds):roads.pavement;
  };
  function include(obj, building = false) {
    const box = bounds(obj);
    if (box.empty) return;
    if (building) reserve(footprint(obj, box));
    else if (!groundCover && box.size.y * obj.scale.y >= 2) trunks.push(obj.position);
  }
  for (const rec of records) {
    if (rec.deleted) continue;
    if (rec.category === "building") include(rec.obj, true);
    else if (!groundCover && isFoliage(rec)) include(rec.obj);
  }
  if (!groundCover) for (const tree of roads.trees) include(tree);

  return function tryPlace(obj) {
    // Two palms leaning away from each other can clear each other's
    // crowns with their bases almost touching. Keep trunks 2 m apart.
    const { x, z } = obj.position;
    if (trunks.some(p => (p.x-x)**2 + (p.z-z)**2 < 4)) return false;
    const box = bounds(obj);
    if (box.empty) return false;
    let heading;
    for (let attempt = 0; attempt <= 4; attempt++) {
      if (attempt) obj.rotation.y = heading + (attempt - 1) * Math.PI / 2;
      const candidate = footprint(obj, box, 0.1);
      attempts++;
      if(indexed&&!obstacleIndex&&attempts>=8&&obstacles.length>=512){
        obstacleIndex=new EditorAabbIndex();
        for(const p of obstacles)obstacleIndex.add(p);
      }
      const road = roadCandidates(candidate).find(p => overlaps(candidate, p));
      const neighbors=obstacleIndex?.candidates(candidate)??obstacles;
      if (!road && !neighbors.some(p => overlaps(candidate, p))) {
        // Reserve the trunk immediately, including earlier dabs of this stroke.
        if (!groundCover) trunks.push(obj.position);
        return true;
      }
      if (!attempt) {
        // Try aligning the crown along the curb or leaning away from it
        // without moving the snapped trunk or shrinking the tree.
        if (road?.heading == null) return false;
        heading = road.heading;
      }
    }
    return false;
  };
}

export function findOverlappingFoliageRecords(
  records,
  bounds,
  {
    buildingRecs = records,
    isBuilding = rec => rec.category === "building",
    isFoliage = rec => rec.category === "foliage",
  } = {},
) {
  const buildingPrints = [];
  for (const rec of buildingRecs) {
    if (rec.deleted || !isBuilding(rec)) continue;
    const box = bounds(rec.obj);
    if (!box.empty) buildingPrints.push(footprint(rec.obj, box));
  }
  if (!buildingPrints.length) return [];

  let buildingIndex = null;
  if (buildingPrints.length >= 32) {
    buildingIndex = new EditorAabbIndex();
    for (const p of buildingPrints) buildingIndex.add(p);
  }

  const hits = [];
  for (const rec of records) {
    if (rec.deleted || !isFoliage(rec)) continue;
    const box = bounds(rec.obj);
    if (box.empty) continue;
    const foliagePrint = footprint(rec.obj, box);
    const candidates = buildingIndex ? buildingIndex.candidates(foliagePrint) : buildingPrints;
    if (candidates.some(b => overlaps(foliagePrint, b))) hits.push(rec);
  }
  return hits;
}
