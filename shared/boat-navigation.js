import { BOAT_RAMP, BOAT_RAMP_ASSET } from "./boat-ramp.js";
import { landParts } from "./island-map-schema.js";
import { bridgeProfiles, getIslandPolygon, getPierDefs, isOnLandOrBridge } from "./island-math.js";
import { getOffshoreBounds, OFFSHORE_BUFFER } from "./offshore-limit.js";
import { pierSeawardSign } from "./pier-shore.js";
import { getVehicleSpec } from "./vehicle-catalog.js";
import { getRegion } from "./regions.js";

// One conservative turning envelope for the whole ambient fleet. At this
// clearance a stopped sailboat can yaw without swinging its bow onto the deck.
const CLEARANCE = 3.5;
const SEARCH_BORDER = 48;
const SEARCH_CELL = 7;
const SAMPLE = 2.2;
const MAX_EXPANSIONS = 9500;
const NEIGHBORS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const sq = n => n * n;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function distanceToBoatLegSq(a, b, x, z) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (sq(dx) + sq(dz) || 1), 0, 1);
  return sq(x - a.x - dx * t) + sq(z - a.z - dz * t);
}

export function isBoatTrafficObstacle(spec) {
  return spec?.category === "watercraft" || spec?.flight === "water" || spec?.flight === "amphibian";
}

// Spatial buckets make shoreline clearance and static-object checks local;
// the actual terrain/road surface remains the same one used by gameplay.
function spatialQuery(entries, cell = 24) {
  const buckets = new Map();
  for (const entry of entries) {
    for (let ix = Math.floor(entry.minX / cell); ix <= Math.floor(entry.maxX / cell); ix++) {
      for (let iz = Math.floor(entry.minZ / cell); iz <= Math.floor(entry.maxZ / cell); iz++) {
        const key = ix + "," + iz;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(entry);
      }
    }
  }
  return (x, z) => buckets.get(Math.floor(x / cell) + "," + Math.floor(z / cell));
}

function obstacleRect(x, z, width, depth, yaw = 0, clearance = CLEARANCE) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const dx = Math.abs(c) * width + Math.abs(s) * depth + clearance;
  const dz = Math.abs(s) * width + Math.abs(c) * depth + clearance;
  return { minX:x-dx, maxX:x+dx, minZ:z-dz, maxZ:z+dz, hits(px, pz) {
    const u = px - x, v = pz - z;
    return sq(Math.max(0, Math.abs(u*c - v*s) - width)) +
      sq(Math.max(0, Math.abs(u*s + v*c) - depth)) < sq(clearance);
  } };
}

function createWaterQuery(map, piers, parkedVehicles, colliders) {
  const rings = map.terrain?.polygon ? landParts(map.terrain).flat() : [getIslandPolygon(map)];
  const edges = rings.flatMap(ring => ring.map(([x,z], i) => {
    const [bx,bz] = ring[(i+1)%ring.length];
    const a = {x,z}, b = {x:bx,z:bz};
    return { minX:Math.min(x,bx)-CLEARANCE, maxX:Math.max(x,bx)+CLEARANCE,
      minZ:Math.min(z,bz)-CLEARANCE, maxZ:Math.max(z,bz)+CLEARANCE,
      hits:(px,pz) => distanceToBoatLegSq(a,b,px,pz) < sq(CLEARANCE) };
  }));
  const obstacles = piers.map(p => obstacleRect(p.x,p.zCenter,p.width/2,p.length/2,p.rotY));
  // A path can otherwise thread across the corner of a deck between two
  // samples even if both samples are wet. Inflate the real bridge profiles
  // (including miter ends) by the hull's turning clearance.
  const bridges = bridgeProfiles(map);
  for (const { x,z,ux,uz,len,half,heights,i,start,end } of bridges?.spans ?? []) {
    if (!heights[i] && !heights[i+1]) continue;
    const near = -Math.abs(start)*half, far = len+Math.abs(end)*half;
    const center = (near+far)/2;
    obstacles.push(obstacleRect(x+ux*center,z+uz*center,half,(far-near)/2,Math.atan2(ux,uz)));
  }
  for (const { deck } of bridges?.joints ?? []) {
    const xs = deck.map(p=>p[0]), zs = deck.map(p=>p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    obstacles.push(obstacleRect((x0+x1)/2,(z0+z1)/2,(x1-x0)/2,(z1-z0)/2));
  }
  for (const v of parkedVehicles) {
    const spec = getVehicleSpec(v.modelId);
    if (!isBoatTrafficObstacle(spec)) continue;
    const radius = spec.category === "aircraft" ? 4.25 : Math.max(1.25,spec.radius * 1.35);
    obstacles.push(obstacleRect(v.x,v.z,radius,radius));
  }
  for (const c of colliders) {
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.z)) continue;
    obstacles.push(obstacleRect(c.x,c.z,c.halfW || 0,c.halfD || 0,c.heading || 0));
  }
  for (const o of map.objects || []) {
    if (o.deleted || !o.pos || ![BOAT_RAMP_ASSET,"house:mb-ramp"].includes(o.assetType)) continue;
    const [x,,z] = o.pos, yaw = o.rotY || 0, scale = o.scale || 1;
    const center = (BOAT_RAMP.start + BOAT_RAMP.end) * scale * .5;
    obstacles.push(obstacleRect(x+Math.sin(yaw)*center,z+Math.cos(yaw)*center,
      Math.max(4,BOAT_RAMP.halfWidth*scale),(BOAT_RAMP.end-BOAT_RAMP.start)*.5*scale,yaw));
  }
  // The existing Sawgrass Cut water runway is aircraft-only, not a boat lane.
  if (map.regionId === "mangrove-bay-2") obstacles.push(obstacleRect(69,134,91,12));
  const nearby = spatialQuery([...edges, ...obstacles]);
  return (x,z) => {
    if (nearby(x,z)?.some(o => o.hits(x,z)) || isOnLandOrBridge(x,z,0,map)) return false;
    return true;
  };
}

class MinFrontier {
  items = [];
  push(entry) {
    const a = this.items;
    let i = a.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].cost <= entry.cost) break;
      a[i] = a[p]; i = p;
    }
    a[i] = entry;
  }
  pop() {
    const a = this.items, first = a[0], last = a.pop();
    if (a.length) {
      let i = 0;
      while (i * 2 + 1 < a.length) {
        let c = i * 2 + 1;
        if (c + 1 < a.length && a[c+1].cost < a[c].cost) c++;
        if (last.cost <= a[c].cost) break;
        a[i] = a[c]; i = c;
      }
      a[i] = last;
    }
    return first;
  }
}

function makeGrid(bounds, spacing, clear, clearLeg) {
  const x0 = Math.floor(bounds.minX / spacing) * spacing, z0 = Math.floor(bounds.minZ / spacing) * spacing;
  const width = Math.ceil((bounds.maxX-x0)/spacing)+1, height = Math.ceil((bounds.maxZ-z0)/spacing)+1;
  const size = width * height;
  // Avoid unbounded work on an extreme/nonsensical edited map.
  if (!Number.isSafeInteger(size) || size < 1 || size > 200000) return function* () { return null; };
  const passable = new Uint8Array(size), links = new Int8Array(size * 8);
  const point = id => ({ x:x0+(id%width)*spacing, z:z0+Math.floor(id/width)*spacing });
  const index = (ix,iz) => ix >= 0 && iz >= 0 && ix < width && iz < height ? iz * width + ix : -1;
  const open = id => {
    if (!passable[id]) {
      const p = point(id);
      passable[id] = clear(p.x,p.z) ? 1 : 2;
    }
    return passable[id] === 1;
  };
  // Connect an exact pier/vehicle position to several nearby water cells,
  // including docks that sit between cell centers.
  const attach = function* (p, avoid) {
    const ix = Math.round((p.x-x0)/spacing), iz = Math.round((p.z-z0)/spacing);
    const pairs = [];
    let checked = 0;
    for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) {
      if (++checked % 5 === 0) yield;
      const id = index(ix+x,iz+z);
      if (id < 0 || !open(id)) continue;
      const q = point(id);
      if (clearLeg(p,q,avoid)) pairs.push([id,distance(p,q)]);
    }
    return pairs;
  };
  return function* (from, to, avoid) {
    const starts = yield* attach(from,avoid);
    if (!starts.length) return null;
    const ends = new Map(yield* attach(to,avoid));
    if (!ends.size) return null;
    const seen = new Map(), frontier = new MinFrontier();
    for (const [id,g] of starts) {
      seen.set(id,{ g, prev:-1 });
      frontier.push({ id, g, cost:g+1.15*distance(point(id),to) });
    }
    for (let visited = 0; frontier.items.length && visited < MAX_EXPANSIONS;) {
      const { id,g } = frontier.pop();
      if (g !== seen.get(id)?.g) continue;
      if (++visited % 12 === 0) yield;
      if (ends.has(id)) {
        const route = [to];
        for (let p = id; p !== -1; p = seen.get(p).prev) route.push(point(p));
        return [from,...route.reverse()];
      }
      const p = point(id), ix = id % width, iz = Math.floor(id/width);
      for (let i = 0; i < NEIGHBORS.length; i++) {
        const [dx,dz] = NEIGHBORS[i];
        const next = index(ix+dx,iz+dz);
        if (next < 0 || !open(next)) continue;
        const nextG = g + spacing * (dx && dz ? Math.SQRT2 : 1);
        if (nextG >= (seen.get(next)?.g ?? Infinity)) continue;
        const edge = id*8+i, q = point(next);
        if (!links[edge]) links[edge] = clearLeg(p,q) ? 1 : -1;
        if (links[edge] < 0 || (avoid && !avoid(p,q))) continue;
        seen.set(next,{ g:nextG, prev:id });
        frontier.push({ id:next, g:nextG, cost:nextG+1.15*distance(q,to) });
      }
    }
    return null;
  };
}

function approachPoints(pier, map, clear) {
  const out = pierSeawardSign(pier,map), s = Math.sin(pier.rotY), c = Math.cos(pier.rotY);
  const halfL = pier.length/2, halfW = pier.width/2;
  const local = (u,v) => ({ x:pier.x+c*u+s*v, z:pier.zCenter-s*u+c*v });
  const points = [];
  // Prefer the wet tip, then either side or end. A rotated/freestanding pier
  // or a blocked tip can still receive boats without using a live berth.
  for (const gap of [5,8,12,17]) {
    for (const sign of [out,-out]) {
      for (const [u,v] of [
        [0,sign*(halfL+gap)],[halfW+gap,sign*halfL*.75],[-halfW-gap,sign*halfL*.75],
        [halfW+gap,sign*halfL*.25],[-halfW-gap,sign*halfL*.25],
      ]) {
        const p = local(u,v);
        if (clear(p.x,p.z)) points.push({ ...p, id:pier.id, name:pier.name ?? pier.id });
      }
    }
  }
  return points;
}

// Older coast circuits mark the operating areas on the two pierless
// published coasts. They are not used as unchecked paths.
const COASTAL_MARKS = Object.freeze({
  "rust-harbor-3": [[-11,157],[14,165],[-32,126],[308,-147],[332,-75],[348,-127]],
  "coral-heights-5": [[-196,-53],[-194,-128],[-178,-26],[214,52],[205,123],[239,104]],
});
function coastalDestinations(map,clear) {
  const polygon=getIslandPolygon(map), destinations=[];
  const use=(x,z)=>{
    if(!clear(x,z)||destinations.some(d=>distance(d.points[0],{x,z})<27))return;
    const id="coastal-mark-"+destinations.length;
    destinations.push({id,name:"Offshore approach",points:[{x,z,id}]});
  };
  for(const [x,z] of COASTAL_MARKS[map.regionId]??[])use(x,z);
  if(polygon.length<3||destinations.length>=6)return destinations;
  // Even perimeter stations, not vertex indices: tightly edited corners
  // must not take all the fallback spots. Verify wet space on either side.
  const legs=polygon.map(([x,z],i)=>{
    const [u,v]=polygon[(i+1)%polygon.length],lx=u-x,lz=v-z;
    return {x,z,lx,lz,len:Math.hypot(lx,lz)};
  }).filter(l=>l.len>.01);
  const perimeter=legs.reduce((sum,l)=>sum+l.len,0);
  if(!perimeter)return destinations;
  let i=0,base=0;
  for(let n=0;n<12&&destinations.length<8;n++){
    const d=perimeter*(n+.5)/12;
    while(i+1<legs.length&&base+legs[i].len<d)base+=legs[i++].len;
    const {x,z,lx,lz,len}=legs[i],u=(d-base)/len;
    seek:for(const inset of [16,26,38,54])for(const side of [1,-1]){
      const px=x+lx*u-lz/len*inset*side,pz=z+lz*u+lx/len*inset*side;
      const count=destinations.length;
      use(px,pz);
      if(destinations.length>count)break seek;
    }
  }
  return destinations;
}

export function createBoatClearance(map, parkedVehicles = [], colliders = [], piers = getPierDefs(map,true)) {
  if (!map) return null;
  const offshore = getOffshoreBounds(map);
  const inset = OFFSHORE_BUFFER-SEARCH_BORDER;
  const bounds = { minX:offshore.minX+inset, maxX:offshore.maxX-inset,
    minZ:offshore.minZ+inset, maxZ:offshore.maxZ-inset };
  const rawClear = createWaterQuery(map,piers,parkedVehicles,colliders);
  const clear = (x,z) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ && rawClear(x,z);
  const clearLeg = (a,b,avoid) => {
    if (avoid && !avoid(a,b)) return false;
    const steps = Math.max(1,Math.ceil(distance(a,b)/SAMPLE));
    for (let i = 0; i <= steps; i++) {
      const t = i/steps;
      if (!clear(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t)) return false;
    }
    return true;
  };
  return {bounds,clear,clearLeg};
}

export function createBoatNavigator(map, parkedVehicles = [], colliders = []) {
  if (!map) return null;
  const piers=getPierDefs(map,true);
  const official=Boolean(getRegion(map.regionId));
  if(piers.length<2&&!official)return null;
  const {bounds,clear,clearLeg}=createBoatClearance(map,parkedVehicles,colliders,piers);
  let grid, fineGrid;
  const destinations = piers.map(p => ({ id:p.id, name:p.name ?? p.id, points:approachPoints(p,map,clear) }))
    .filter(p => p.points.length);
  if(destinations.length<2&&official)destinations.push(...coastalDestinations(map,clear));
  const staticTrips = new Map();
  function* longLeg(a,b,avoid) {
    if (avoid && !avoid(a,b)) return false;
    const steps = Math.max(1,Math.ceil(distance(a,b)/SAMPLE));
    for (let i = 0; i <= steps; i++) {
      if (i > 0 && i % 24 === 0) yield;
      const t = i/steps;
      if (!clear(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t)) return false;
    }
    return true;
  }
  function* find(from, to, avoid) {
    if (distance(from,to) < 1.5) return null;
    if (yield* longLeg(from,to,avoid)) return [from,to];
    grid ??= makeGrid(bounds,SEARCH_CELL,clear,clearLeg);
    let raw = yield* grid(from,to,avoid);
    if (!raw && !avoid) {
      fineGrid ??= makeGrid(bounds,3.5,clear,clearLeg);
      raw = yield* fineGrid(from,to,avoid);
    }
    if (!raw) return null;
    // Pull only across verified water. Limit the candidate window after the
    // destination itself, so a winding channel doesn't provoke O(n²) rays.
    const smooth = [from];
    for (let i = 0; i < raw.length-1;) {
      let j = raw.length-1;
      if (j > i+16 && !(yield* longLeg(raw[i],raw[j],avoid))) j = i+16;
      while (j > i+1 && !(yield* longLeg(raw[i],raw[j],avoid))) { j--; yield; }
      smooth.push(raw[j]); i = j;
    }
    return smooth;
  }
  function* planTrip(from, to, avoid = null) {
    const cacheable = !avoid && from.id !== undefined;
    const key = cacheable ? `${from.id}:${from.x},${from.z}>${to.id}` : null;
    if (key && staticTrips.has(key)) return staticTrips.get(key);
    let path = null;
    for (const target of to.points) {
      if (avoid && !avoid(target,target)) continue;
      yield;
      path = yield* find(from,target,avoid);
      if (path) break;
      if (avoid) break; // Dynamic obstacles get one attempt, then a new destination.
    }
    if (key) {
      if (staticTrips.size >= 160) staticTrips.delete(staticTrips.keys().next().value);
      staticTrips.set(key,path);
    }
    return path;
  }
  function trip(from,to,avoid) {
    const work = planTrip(from,to,avoid);
    let result;
    do { result = work.next(); } while (!result.done);
    return result.value;
  }
  return { destinations, clear, clearLeg, planTrip, trip };
}
