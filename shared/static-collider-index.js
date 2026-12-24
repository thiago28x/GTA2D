import { spatialCellKey } from "./spatial-cell-key.js";

// Only opt in known immutable world arrays. The server's short query arrays
// and mutable editor/interior fixtures keep their existing linear semantics.
const registered = new WeakMap();
const CELL = 16;
const MAX_RADIUS = 4;
const EMPTY = [];
const MAX_BUCKETS_PER_COLLIDER = 1024;

export function hasRegisteredStaticColliders(colliders){return registered.has(colliders);}

export function registerStaticColliders(colliders) {
  registered.set(colliders, { length: -1, cells: null });
  return colliders;
}

function bounds(c) {
  const {x,z,halfW,halfD,body,platform} = c;
  if (![x,z,halfW,halfD].every(Number.isFinite) || halfW < 0 || halfD < 0) return null;
  // Player checks precise rotated bodies directly, not their published AABB.
  // Conservative radial extent includes any local offset and every rotation.
  const bodyReach = body ? Math.hypot(body.halfW, Math.abs(body.offsetZ) + body.halfD) : 0;
  const platformReach = platform ? (platform.boundRadius || 8) + .5 : 0;
  const w = Math.max(halfW, bodyReach, platformReach) + MAX_RADIUS + 1e-6;
  const d = Math.max(halfD, bodyReach, platformReach) + MAX_RADIUS + 1e-6;
  if (!Number.isFinite(w) || !Number.isFinite(d)) return null;
  return [Math.floor((x-w)/CELL),Math.floor((x+w)/CELL),Math.floor((z-d)/CELL),Math.floor((z+d)/CELL)];
}

function build(colliders) {
  const cells = new Map();
  for(let i=0;i<colliders.length;i++) {
    const c = colliders[i];
    // Invalid entries stay on the original path rather than silently
    // changing what a narrow-phase check may return.
    if (!c) return null;
    const b = bounds(c);
    if (!b || !b.every(Number.isSafeInteger)) return null;
    const [x0,x1,z0,z1] = b;
    if ((x1-x0+1)*(z1-z0+1) > MAX_BUCKETS_PER_COLLIDER) return null;
    for(let x=x0;x<=x1;x++) for(let z=z0;z<=z1;z++) {
      const key = spatialCellKey(x, z);
      let list=cells.get(key);
      if(!list) cells.set(key,list=[]);
      list.push(i);
    }
  }
  return cells;
}

function cellsFor(colliders, radius) {
  const state = registered.get(colliders);
  if (!state || colliders.length < 64 || !(radius >= 0 && radius <= MAX_RADIUS)) return null;
  // The runtime appends streetlight colliders once during boot. A change in
  // length invalidates this lazy index; same-length edit requires re-register.
  if (state.length !== colliders.length) {
    state.cells = build(colliders);
    state.length = colliders.length;
  }
  return state.cells;
}

function query(cells,x,z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return cells.get(spatialCellKey(Math.floor(x/CELL), Math.floor(z/CELL))) ?? EMPTY;
}

export function staticColliderCandidates(colliders,x,z,radius) {
  const cells = cellsFor(colliders,radius);
  return cells ? query(cells,x,z) : null;
}

// Original array indices are sorted within each bucket. During a collision
// pass the center can move due to push-out. Requery the new cell without
// ever revisiting a lower index (the original sequential traversal order).
export function staticColliderCursor(colliders,radius) {
  const cells = cellsFor(colliders,radius);
  if (!cells) return null;
  let bucket, at=0;
  return (x,z,min) => {
    const next = query(cells,x,z);
    if (!next) return min;
    if (next !== bucket) {
      bucket = next;
      let lo=0, hi=bucket.length;
      while(lo<hi) {
        const mid=(lo+hi)>>>1;
        if(bucket[mid]<min) lo=mid+1;
        else hi=mid;
      }
      at=lo;
    }
    while(at<bucket.length && bucket[at]<min) at++;
    return bucket[at] ?? colliders.length;
  };
}
