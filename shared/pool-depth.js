import { spatialCellKey } from "./spatial-cell-key.js";
import { hasTerrainGrade, isPointInPolygon2D, landHeight } from "./island-math.js";
import { POOL_PROPS, POOL_COPING_Y, POOL_TREAD_WIDTH, POOL_TREAD_DEPTH, poolBasinSpec } from "./pool-props.js";

const propsByType = new Map(POOL_PROPS.map(p => [p.type,p]));
const grids = new WeakMap();
const cellSize = 16;
const cell = v => Math.floor(v/cellSize);
const empty = [];

function placement(entry) {
  if (!entry || entry.deleted) return null;
  const spec = poolBasinSpec(entry.assetType);
  if (!spec) return null;
  const {w,d} = propsByType.get(entry.assetType);
  const [x=0,y=0,z=0] = entry.pos ?? [];
  const scale = entry.scale ?? 1, yaw = entry.rotY ?? 0;
  if (scale <= 0 || ![x,y,z,scale,yaw].every(Number.isFinite)) return null;
  return {x,y,z,scale,w,d,spec,c:Math.cos(yaw),s:Math.sin(yaw)};
}

function foundation(p,map) {
  let high = 0;
  if (hasTerrainGrade(map)) {
    const {x,z,c,s,w,d,scale} = p;
    for (const a of [-.5,0,.5]) for (const b of [-.5,0,.5]) {
      high = Math.max(high,landHeight(x+(a*w*c+b*d*s)*scale,z+(-a*w*s+b*d*c)*scale,map));
    }
  }
  return p.y + high;
}

export function poolBaseHeight(entry,map) {
  const p = placement(entry);
  return p ? foundation(p,map) : null;
}

function worldLoop(p,loop) {
  const {x,z,c,s,scale} = p;
  return loop.map(([a,b]) => [x+(a*c+b*s)*scale,z+(-a*s+b*c)*scale]);
}

function groundCuts(p) {
  // Cover the liner edge under the existing coping, never past its rim.
  const ring = worldLoop(p,p.spec.opening.map(([a,b],i) => [
    a*.76+p.spec.coping[i][0]*.24, b*.76+p.spec.coping[i][1]*.24,
  ]));
  return {ring,
    minX:Math.min(...ring.map(q=>q[0])), maxX:Math.max(...ring.map(q=>q[0])),
    minZ:Math.min(...ring.map(q=>q[1])), maxZ:Math.max(...ring.map(q=>q[1])),
  };
}

export function poolGroundOpenings(map) {
  return (map?.objects ?? []).flatMap(entry => {
    const p = placement(entry);
    return p ? [groundCuts(p)] : [];
  });
}

function nearbyPools(map,x,z) {
  if (!map) return empty;
  let index = grids.get(map);
  if (!index) {
    index = new Map();
    for (const entry of map.objects ?? []) {
      const p = placement(entry);
      if (!p) continue;
      p.base = foundation(p,map);
      const r = Math.hypot(p.w,p.d)*p.scale*.5;
      for (let ix=cell(p.x-r);ix<=cell(p.x+r);ix++) for (let iz=cell(p.z-r);iz<=cell(p.z+r);iz++) {
        const k=spatialCellKey(ix,iz);
        if (!index.has(k)) index.set(k,[]);
        index.get(k).push(p);
      }
    }
    grids.set(map,index);
  }
  return index.size ? index.get(spatialCellKey(cell(x),cell(z))) ?? empty : empty;
}

function intersectsTread(t,lx,lz) {
  return Math.abs(lx-t.x)<=POOL_TREAD_WIDTH/2 && Math.abs(lz-t.z)<=POOL_TREAD_DEPTH/2;
}

// Coastal water remains separate: stepping onto the deck or the actual
// shallow entry treads leaves swim mode; the center uses the basin waterline.
export function poolWaterY(x,z,map) {
  for (const p of nearbyPools(map,x,z)) {
    const dx=(x-p.x)/p.scale, dz=(z-p.z)/p.scale;
    const lx=dx*p.c-dz*p.s, lz=dx*p.s+dz*p.c;
    if (Math.abs(lx)>p.w/2 || Math.abs(lz)>p.d/2 ||
        !isPointInPolygon2D(lx,lz,p.spec.opening) || p.spec.treads.some(t=>intersectsTread(t,lx,lz))) continue;
    return p.base+p.spec.waterY*p.scale;
  }
  return null;
}

export function poolWalkingY(x,z,map) {
  for (const p of nearbyPools(map,x,z)) {
    const dx=(x-p.x)/p.scale, dz=(z-p.z)/p.scale;
    const lx=dx*p.c-dz*p.s, lz=dx*p.s+dz*p.c;
    if (Math.abs(lx)>p.w/2 || Math.abs(lz)>p.d/2) continue;
    if (!isPointInPolygon2D(lx,lz,p.spec.opening)) return p.base+POOL_COPING_Y*p.scale;
    for (const t of p.spec.treads) if (intersectsTread(t,lx,lz)) return p.base+t.y*p.scale;
  }
  return null;
}

// Shared presentation offset: the pool animation rides its own waterline,
// not the fixed ocean world elevation.
export function poolSwimmerY(x,z,map) {
  const water = poolWaterY(x,z,map);
  return water == null ? null : water-.93;
}
