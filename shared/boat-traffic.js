import { BOAT_RAMP, BOAT_RAMP_ASSET } from "./boat-ramp.js";
import { landParts } from "./island-map-schema.js";
import { distanceToPolygonEdges2D, getPierDefs, isOnLandOrBridge } from "./island-math.js";
import { NET_DEFAULTS, VEHICLE_STATE } from "./protocol.js";
import { getVehicleSpec, rollVehiclePaletteColor } from "./vehicle-catalog.js";

const coordinate = (modelId, speed) => ({ modelId, speed });
const path = (id, nodes, hulls) => ({ id, nodes, hulls: hulls.map(([model, speed]) => coordinate(model, speed)) });

// Low-density ambience normally follows a coast or working channel rather than
// homing in on the player. Corners and the join are smoothed once at room boot.
export const AMBIENT_BOAT_ROUTES = Object.freeze({
  "vice-key-1": [
    // Give both legs of the loop room to clear the Aster pier and its berths.
    path("aster-coast-run", [[-224,-88],[-185,-101],[-134,-84],[-111,-75],[-145,-72],[-182,-86]], [["speedboat",5.7],["jetSki",6.4],["speedboat",5.0]]),
    path("seagrape-coastal-pass", [[53,103],[91,106],[125,112],[156,113],[164,127],[128,134],[89,129],[54,118]], [["speedboat",5.5],["jetSki",6.5],["speedboat",5.2]]),
  ],
  "mangrove-bay-2": [
    path("mangrove-creek", [[-147,-74],[-112,-68],[-91,-65],[-80,-82],[-106,-91],[-135,-90]], [["airboat",5.1],["speedboat",4.2],["airboat",5.7]]),
    path("dock-row-backwater", [[-48,84],[-15,72],[16,65],[35,72],[13,91],[-27,99]], [["airboat",5.8],["speedboat",4.3],["airboat",5.0]]),
  ],
  "rust-harbor-3": [
    path("canal-row-shuttle", [[-10,80],[13,81],[34,106],[32,132],[14,165],[-11,157],[-32,126],[-29,102]], [["speedboat",4.2],["airboat",3.8],["speedboat",4.8]]),
    path("freight-edge-patrol", [[276,-155],[308,-147],[328,-118],[332,-75],[326,-49],[345,-43],[354,-81],[348,-127],[323,-161],[293,-171]], [["speedboat",4.5],["airboat",4.3],["speedboat",4.0]]),
  ],
  "pelican-strip-4": [
    path("marina-strip-sprint", [[-100,-38],[-87,-20],[-83,9],[-86,36],[-101,48],[-117,31],[-116,-9]], [["jetSki",8.4],["jetSki",8.9],["speedboat",7.7]]),
    path("ocean-view-loop", [[103,54],[104,92],[91,129],[88,158],[105,160],[124,130],[132,96],[124,61]], [["jetSki",8.9],["jetSki",9.4],["speedboat",7.3]]),
  ],
  "coral-heights-5": [
    path("sunset-sail", [[-176,-129],[-181,-101],[-169,-67],[-164,-41],[-178,-26],[-196,-53],[-205,-93],[-194,-128]], [["sailboat",3.6],["sailboat",4.0],["sailboat",4.3]]),
    path("heights-regatta", [[204,20],[214,52],[216,90],[205,123],[219,130],[239,104],[240,57],[224,28]], [["sailboat",4.4],["sailboat",3.8],["sailboat",4.6]]),
  ],
});

export const AMBIENT_BOAT_MODELS = Object.freeze(["speedboat", "jetSki", "airboat", "sailboat"]);
const AMBIENT_BOAT_CRUISE = Object.freeze({
  jetSki: 7.2,
  speedboat: 5.8,
  airboat: 5.2,
  sailboat: 4.1,
});
const BOATS_PER_ROUTE = 3;
const MAX_FLEET = 6;
const WAKE_CLEARANCE = 6;
const MAX_QUERY = 13;
const BOAT_REFILL_DELAY = 24;
const sq = x => x * x;
const wrap = (x, length) => ((x % length) + length) % length;

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function sampleCoordinate(a,b,c,d,t) {
  return b + .5 * ((c-a)*t + (2*a - 5*b + 4*c - d)*t*t + (3*b - a - 3*c + d)*t*t*t);
}

function buildCurve(nodes) {
  const samples = [];
  let previous = null, distance = 0;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes.at(i - 1), b = nodes[i], c = nodes[(i + 1) % nodes.length], d = nodes[(i + 2) % nodes.length];
    const steps = Math.max(14, Math.ceil(Math.hypot(b[0]-c[0],b[1]-c[1])));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const x = sampleCoordinate(a[0],b[0],c[0],d[0],t), z = sampleCoordinate(a[1],b[1],c[1],d[1],t);
      if (previous) distance += Math.hypot(x - previous.x, z - previous.z);
      previous = { x, z, distance };
      samples.push(previous);
    }
  }
  const first = samples[0];
  const length = distance + Math.hypot(previous.x - first.x, previous.z - first.z);
  samples.push({ ...first, distance: length });
  return { length, samples };
}

function nearRect(x, z, cx, cz, yaw, halfW, halfD, margin) {
  const s = Math.sin(yaw), c = Math.cos(yaw), dx = x - cx, dz = z - cz;
  const a = Math.max(0, Math.abs(dx*c - dz*s) - halfW);
  const b = Math.max(0, Math.abs(dx*s + dz*c) - halfD);
  return sq(a) + sq(b) <= sq(margin);
}

function waterRouteQuery(map, parkedVehicles, colliders) {
  const rings = landParts(map.terrain).flat();
  const piers = getPierDefs(map, true);
  const ramps = (map.objects || []).filter(o => !o.deleted &&
    (o.assetType === BOAT_RAMP_ASSET || o.assetType === "house:mb-ramp"));
  const anchored = parkedVehicles.filter(v => getVehicleSpec(v.modelId)?.category === "watercraft" ||
    /seaplane|amphib/i.test(v.modelId));
  return (x,z) => {
    if (isOnLandOrBridge(x,z,0,map)) return false;
    if (rings.some(ring => distanceToPolygonEdges2D(x,z,ring) < WAKE_CLEARANCE)) return false;
    if (piers.some(p => nearRect(x,z,p.x,p.zCenter,p.rotY,p.width/2,p.length/2,WAKE_CLEARANCE))) return false;
    if (ramps.some(r => {
      const [cx,,cz] = r.pos, yaw = r.rotY || 0, scale = r.scale || 1;
      const offset = (BOAT_RAMP.start + BOAT_RAMP.end) * scale * .5;
      return nearRect(x,z,cx+Math.sin(yaw)*offset,cz+Math.cos(yaw)*offset,yaw,
        Math.max(4,BOAT_RAMP.halfWidth*scale),(BOAT_RAMP.end-BOAT_RAMP.start)*.5*scale,WAKE_CLEARANCE);
    })) return false;
    if (anchored.some(v => sq(v.x-x) + sq(v.z-z) < 64)) return false;
    if (map.regionId === "mangrove-bay-2" && nearRect(x,z,69,134,0,91,12,WAKE_CLEARANCE)) return false;
    return !colliders.some(c =>
      sq(Math.max(0, Math.abs(x-c.x)-(c.halfW || 0))) +
      sq(Math.max(0, Math.abs(z-c.z)-(c.halfD || 0))) < sq(WAKE_CLEARANCE));
  };
}

export function buildAmbientBoatRoutes(map, parkedVehicles = [], colliders = []) {
  const defs = AMBIENT_BOAT_ROUTES[map?.regionId];
  if (!defs || !map.terrain?.polygon?.length) return [];
  const clear = waterRouteQuery(map, parkedVehicles, colliders);
  const routes = [];
  for (const def of defs) {
    const curve = buildCurve(def.nodes);
    if (curve.samples.every(({x,z}) => clear(x,z))) routes.push({ ...def, ...curve });
  }
  return routes;
}

function pointAlong(route, meters) {
  const length = route.length, dist = wrap(meters, length), points = route.samples;
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (hi + lo) >> 1;
    if (points[mid].distance > dist) hi = mid;
    else lo = mid;
  }
  const a = points[lo], b = points[hi];
  const t = (dist - a.distance) / (b.distance - a.distance || 1);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

export function ambientBoatPose(route, meters, direction = 1) {
  const point = pointAlong(route, meters);
  const forward = pointAlong(route, meters + direction * 1.25);
  const behind = pointAlong(route, meters - direction * 1.25);
  return { ...point, heading: Math.atan2(forward.x - behind.x, forward.z - behind.z) };
}

function hasGap(registry, v, target, to, observers) {
  const radius = v.spec.radius || 1.45;
  const dx = to.x - target.x, dz = to.z - target.z;
  const lengthSq = sq(dx) + sq(dz);
  const gap = (x, z, margin) => {
    const t = lengthSq > 0 ? Math.max(0,Math.min(1,((x-target.x)*dx+(z-target.z)*dz)/lengthSq)) : 0;
    return sq(x-target.x-dx*t)+sq(z-target.z-dz*t) >= sq(margin);
  };
  for (const id of registry.grid.queryRadius(target.x,target.z,MAX_QUERY)) {
    if (id === v.netId) continue;
    const other = registry.vehicles.get(id);
    if (!other || (other.altitude || 0) > 2.5 ||
        !(other.spec?.category === "watercraft" || /seaplane|amphib/i.test(other.modelId))) continue;
    if (!gap(other.x,other.z,radius+(other.spec.radius || 1.45)+1.05)) return false;
  }
  return observers.every(o => o.passive || gap(o.x,o.z,radius+1.2));
}

function isVisible(p, observers) {
  return observers.some(q => sq(q.x-p.x) + sq(q.z-p.z) <= sq(NET_DEFAULTS.INTEREST_RADIUS));
}

export class AmbientBoatTraffic {
  constructor(registry, { map, parkedVehicles, colliders, seed, enabled }) {
    this.slots = [];
    if (!enabled) return;
    const rng = seeded((seed || 2027) ^ 0x8d1367ab);
    this.rng = rng;
    const routes = buildAmbientBoatRoutes(map,parkedVehicles,colliders);
    for (const route of routes) {
      if (this.slots.length >= MAX_FLEET) break;
      const direction = rng() < .5 ? -1 : 1;
      const baseOffset = rng() * route.length;
      for (let k = 0; k < BOATS_PER_ROUTE && this.slots.length < MAX_FLEET; k++) {
        const modelId = AMBIENT_BOAT_MODELS[Math.floor(rng() * AMBIENT_BOAT_MODELS.length)];
        const speed = AMBIENT_BOAT_CRUISE[modelId];
        const hull = { modelId, speed };
        const offset = wrap(baseOffset + (route.length * k) / BOATS_PER_ROUTE, route.length);
        const slot = { route, hull, direction, offset, id: null, refill: BOAT_REFILL_DELAY,
          cruise: speed * (.90 + rng() * .19), blocked: 0 };
        this.slots.push(slot);
        this.refill(registry,slot,0,[]);
      }
    }
  }

  refill(registry, slot, tick, observers, previous = null) {
    const spec = getVehicleSpec(slot.hull.modelId);
    for (let i = 0; i < 10; i++) {
      const offset = wrap(slot.offset + slot.route.length * i / 10,slot.route.length);
      const pos = ambientBoatPose(slot.route,offset,slot.direction);
      if (isVisible(pos,observers) || !hasGap(registry,{spec,netId:previous?.netId},pos,pos,observers)) continue;
      if (previous) registry.removeVehicle(previous.netId);
      const boat = registry.spawnVehicle({ ...pos, ...slot.hull,
        colorHex: rollVehiclePaletteColor(spec, this.rng),
        speed: slot.cruise, tick, state:VEHICLE_STATE.TRAFFIC });
      slot.id = boat.netId;
      slot.offset = offset;
      slot.refill = BOAT_REFILL_DELAY;
      slot.blocked = 0;
      return;
    }
    slot.refill = 2;
  }

  step(registry, dt, tick, observers) {
    for (const slot of this.slots) {
      const boat = registry.vehicles.get(slot.id);
      if (boat?.storyScripted || boat?.ownedVehicleId || boat?.driverId) continue;
      if (!boat || boat.state !== VEHICLE_STATE.TRAFFIC || boat.riderDead) {
        if (boat?.riderDead && boat.state === VEHICLE_STATE.TRAFFIC) {
          boat.state = VEHICLE_STATE.COASTING;
          boat.dirtyTick = tick;
        }
        if (boat && (boat.state !== VEHICLE_STATE.PARKED || isVisible(boat,observers))) continue;
        if ((slot.refill -= dt) <= 0) this.refill(registry,slot,tick,observers,boat);
        continue;
      }
      const dtClamped = Math.min(.1,Math.max(0,dt));
      const target = ambientBoatPose(slot.route,slot.offset,slot.direction);
      const lookout = ambientBoatPose(slot.route,slot.offset + slot.direction*Math.max(4,boat.speed * .9),slot.direction);
      const clear = hasGap(registry,boat,target,lookout,observers);
      const nextSpeed = clear ? Math.min(slot.cruise,boat.speed + 2.5*dtClamped) : Math.max(0,boat.speed - 8*dtClamped);
      slot.blocked = clear ? 0 : slot.blocked + dtClamped;
      if (slot.blocked > 10 && !isVisible(boat,observers)) {
        this.refill(registry,slot,tick,observers,boat);
        slot.blocked = 8;
        continue;
      }
      slot.offset = wrap(slot.offset + slot.direction*nextSpeed*dtClamped,slot.route.length);
      Object.assign(boat,ambientBoatPose(slot.route,slot.offset,slot.direction),{speed:nextSpeed,dirtyTick:tick});
      registry.grid.upsert(boat.netId,boat.x,boat.z);
    }
  }
}
