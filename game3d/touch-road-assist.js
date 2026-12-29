// Lane following requests steering only. Pedals control speed and shared
// vehicle physics integrates the actual movement and collisions.
import { buildRoadLaneGraph, samplePathAt } from "../shared/traffic-ai.js";
import { canMoveTo, DEFAULT_VEHICLE_SPEC } from "../shared/vehicle-physics.js";
import { assistedTurnRate, MOBILE_DRIVE_TUNING } from "../shared/mobile-drive-tuning.js";

const KEY = "turboViceRoadAssistV1";
const CELL = 12;
const RELEASE_HOLD = 0.55;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const delta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const key = (x, z) => Math.floor(x / CELL) + ":" + Math.floor(z / CELL);

export function readRoadAssist(storage) {
  try { return storage.getItem(KEY) !== "off"; } catch { return true; }
}

export function createTouchRoadState() {
  return { car: null, path: null, s: 0, choice: null, hold: 0, holdDir: 0,
    offset: 0, settle: 0, weaving: false, reservedGesture: false, free: false, capture: null, captureTime: 0, blend: 0 };
}

export function buildTouchRoadAssist(map, colliders = []) {
  const graph = buildRoadLaneGraph(map, colliders);
  const cells = new Map();
  for (const lane of graph.lanes) {
    const points = lane.samples;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      for (let x = Math.floor((Math.min(a.x, b.x) - 2) / CELL); x <= Math.floor((Math.max(a.x, b.x) + 2) / CELL); x++) {
        for (let z = Math.floor((Math.min(a.z, b.z) - 2) / CELL); z <= Math.floor((Math.max(a.z, b.z) + 2) / CELL); z++) {
          const k = x + ":" + z;
          if (!cells.has(k)) cells.set(k, new Set());
          cells.get(k).add(lane);
        }
      }
    }
  }
  const turns = new Map();
  for (const [id, choices] of graph.turnsByFromLane) {
    // Routes that NPCs can connect topologically are not always clear for
    // a car (e.g. a building corner or an unsupported shoreline).
    const open = choices.filter(t => t.samples.every((p, i, points) => {
      const q = points[i - 1];
      // NPC cars can traverse near-cusps kinematically. A player's car
      // cannot make an almost right-angle pivot over a few centimeters.
      if (q && p.s - q.s < 0.65 && Math.abs(delta(p.heading, q.heading)) > 0.84) return false;
      return canMoveTo(p.x, p.z, colliders, 0.78, 0, map);
    }));
    // Some short connectors fold back on themselves where two lanes
    // overlap. Aim through the exit instead of steering into the tiny loop.
    turns.set(id, open.map(t => {
      const a = t.samples[0], b = t.samples.at(-1);
      return t.length < 4 && Math.hypot(a.x - b.x, a.z - b.z) < t.length * 0.4
        ? { ...t, directExit: true, length: 0 } : t;
    }));
  }
  return { graph, cells, turns, map, colliders };
}

function project(path, car, around) {
  let best;
  for (let i = 1; i < path.samples.length; i++) {
    const a = path.samples[i - 1], b = path.samples[i], len = b.s - a.s;
    if (len < 1e-7 || (around != null && (b.s < around - 4 || a.s > around + 12))) continue;
    const dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
    const raw = (car.x - a.x) * dx + (car.z - a.z) * dz;
    const t = clamp(raw, 0, len), x = a.x + dx * t, z = a.z + dz * t;
    const d = Math.hypot(car.x - x, car.z - z);
    if (!best || d < best.d) {
      const s = a.s + t;
      best = { s, d, lateral: (car.x - x) * -dz + (car.z - z) * dx,
        heading: samplePathAt(path, s).heading,
        excess: i === 1 && raw < 0 ? raw : (i === path.samples.length - 1 && raw > len ? raw - len : 0) };
    }
  }
  return best;
}

function closestAlignedLane(index, car, returning) {
  let best, score = Infinity;
  for (const lane of index.cells.get(key(car.x, car.z)) ?? []) {
    const p = project(lane, car);
    // Positive cross-track is toward the curb of this directed lane.
    // Only widen capture after intentional departure and thumb release.
    const width = lane.halfWidth ?? 2.2;
    const curb = lane.divided ? Math.min(0.85, width * 0.25) : Math.max(0.22, width - (lane.laneOffset ?? 1.4) - 0.15);
    const inside = lane.divided ? 0.85 : (lane.laneOffset ?? 1.4) - 0.18;
    const margin = returning && !lane.divided ? 1.6 : 0;
    if (!p || p.excess < -0.3 || p.excess > 0.3 || p.lateral > curb + margin ||
        p.lateral < -inside - margin ||
        Math.abs(delta(p.heading, travelHeading(car))) > 0.55) continue;
    const metric = p.d + 2 * Math.abs(delta(p.heading, travelHeading(car)));
    if (metric < score) { best = { lane, p }; score = metric; }
  }
  return best;
}

function defaultTurn(choices) {
  return choices.find(t => t.type === "straight") ??
    choices.reduce((best, t) => !best || Math.abs(delta(t.endHeading, t.startHeading)) <
      Math.abs(delta(best.endHeading, best.startHeading)) ? t : best, null);
}

function lookAhead(index, path, turn, s) {
  if (s <= path.length) return samplePathAt(path, s);
  if (!turn) return samplePathAt(path, path.length);
  if (s - path.length < turn.length) return samplePathAt(turn, s - path.length);
  const next = index.graph.pathsById[turn.toLane];
  return next ? samplePathAt(next, s - path.length - turn.length) : samplePathAt(turn, turn.length);
}

// Follow the velocity vector. The nose points inside the curve during a
// slide, so steering against body heading would fight the drift.
function travelHeading(car) {
  return car.driftFactor ? car.velHeading : car.heading;
}

function guidance(index, path, turn, p, car, strength, state, mobile) {
  const offset = state.offset;
  const speed = Math.max(0.25, car.speed);
  const look = turn?.directExit ? 5.5 : clamp((1.4 + speed * 0.17) / (1 + 0.18 * strength), 1.35, 4.2);
  const point = lookAhead(index, path, turn, p.s + look);
  let x = point.x - car.x, z = point.z - car.z;
  if (offset) {
    const acrossX = -Math.cos(point.heading), acrossZ = Math.sin(point.heading);
    // Only probe when deviating from the route. Check the near shoulder
    // and the proposed target before steering into a wall or off a bridge.
    const radius = (car.spec?.radius ?? 1.4) + (mobile ? 0.24 : 0.08);
    const dx = x + acrossX * offset, dz = z + acrossZ * offset;
    const clear = t => canMoveTo(car.x + dx * t, car.z + dz * t, index.colliders, radius, 0, index.map);
    if (clear(1) && clear(0.5)) {
      x = dx;
      z = dz;
    } else {
      // Discard the blocked request so it cannot fire after the wall ends.
      state.offset = 0;
    }
  }
  const angle = delta(Math.hypot(x, z) < 0.65 ? p.heading : Math.atan2(x, z), travelHeading(car));
  const baseRate = car.spec?.turnRate ?? DEFAULT_VEHICLE_SPEC.turnRate;
  const rate = assistedTurnRate(speed, baseRate);
  const yaw = 2 * Math.sin(angle) * speed / Math.max(0.7, Math.hypot(x, z));
  const fast = clamp((speed - 7) / 18, 0, 1);
  const factor = Math.min(1, speed / 5.2);
  const normalized = Math.abs(yaw) / Math.max(0.01, rate * factor);
  const base = 1 - fast * 0.50;
  // Invert the analog steering curve used by stepVehicle so the same input
  // tracks lane geometry at a crawl or at street speed.
  const steer = Math.sign(yaw) * clamp(2 * normalized /
    (base + Math.sqrt(base * base + 1.2 * fast * normalized)), 0, 1);

  return { steer, thumbScale: baseRate / rate };
}

// Keep a passing line until the rear bumper clears. Only scan nearby
// traffic while choosing a line or holding one away from lane center.
function passingTraffic(car, vehicles) {
  const heading = travelHeading(car), fx = Math.sin(heading), fz = Math.cos(heading);
  for (const v of vehicles) {
    if (v === car || (v.netState ?? v.state) !== "traffic") continue;
    const x = v.x - car.x, z = v.z - car.z;
    if (Math.abs(x) > 22 || Math.abs(z) > 22) continue;
    const along = x * fx + z * fz;
    if (along > -4 && along < clamp(5 + (car.speed - v.speed) * 0.8, 6, 20) &&
        Math.abs(x * fz - z * fx) < 4 && Math.cos(v.heading - heading) > 0.7) return true;
  }
  return false;
}

export function touchRoadControl(index, state, car, {
  axis = 0, dt = 0, strength = 1, braking = false, mobile = false, vehicles = [],
} = {}) {
  if (state.car !== car) Object.assign(state, createTouchRoadState(), { car });
  if (!index || !(strength > 0) || braking || car.speed < -0.12 ||
      car.engineLocked || car.sinking || car.damage?.exploded) {
    Object.assign(state, createTouchRoadState(), { car });
    return null;
  }
  strength = clamp(strength, 0, MOBILE_DRIVE_TUNING.roadAssist.max / 100);
  dt = clamp(dt, 0, 0.1);
  const dir = Math.abs(axis) >= 0.42 ? Math.sign(axis) : 0;
  if (!dir) state.reservedGesture = false;

  if (!state.path) {
    const found = closestAlignedLane(index, car, state.free);
    const returning = state.free;
    if (!found || (returning && (Math.abs(axis) > 0.18 || car.speed < 0.35))) {
      state.capture = null;
      state.captureTime = 0;
      return null;
    }
    state.captureTime = state.capture === found.lane ? state.captureTime + dt : 0;
    state.capture = found.lane;
    if (returning && state.captureTime < (mobile ? 0.2 : 0.34)) return null;
    state.path = found.lane;
    state.s = found.p.s;
    state.offset = returning ? found.p.lateral : 0;
    state.free = false;
    state.blend = 0;
  }

  let path = state.path;
  let p = project(path, car, state.s);
  // At speed a frame can carry the car past the connector seam. Forward
  // overshoot is progress into the next path, not a departure from the lane.
  const distance = p?.excess > 0 && p.excess <= 3 ? Math.abs(p.lateral) : p?.d;
  // Give a slide room to finish across the first two car lengths of the exit lane.
  const turning = path.kind === "turn" || p?.s < 8 || (state.choice?.directExit && path.length - p?.s < 4);
  const tolerance = Math.max(turning ? 2.8 : 1.6, Math.abs(state.offset) + 1.35);
  if (!p || distance > tolerance ||
      Math.abs(delta(p.heading, travelHeading(car))) > (turning ? 1.65 : 1.15) || p.excess < -1.3) {
    Object.assign(state, createTouchRoadState(), { car, free: true });
    return null;
  }
  state.s = p.s;

  const choices = path.kind === "lane" ? index.turns.get(path.id) ?? [] : [];
  const remaining = path.length - p.s;
  const junction = choices.some(t => t.type !== "uturn" && index.graph.nodesById.get(t.nodeId)?.kind === "intersection");
  const approach = junction && remaining <= clamp(5 + car.speed * 0.8, 7, 20);
  // A fresh flick selects a branch. Continuing a pass into a junction
  // must not unexpectedly take the next side street.
  const pressure = clamp((Math.abs(axis) - 0.18) / 0.82, 0, 1);
  const passing = (pressure || state.offset) && passingTraffic(car, vehicles);
  if (!pressure) state.weaving = false;
  const selected = approach && dir && !state.weaving &&
    choices.find(t => t.type === (dir > 0 ? "left" : "right"));
  if (selected && (!passing || remaining < 7)) {
    state.choice = selected;
    state.reservedGesture = true;
  }
  let turn = path.kind === "lane" ? state.choice ?? defaultTurn(choices) : null;
  const corner = path.kind === "turn" ? path.type !== "straight" :
    turn && turn.type !== "straight" && remaining < Math.max(6, car.speed * 0.5);
  const side = Math.sign(axis);
  const movingAcross = pressure && !state.reservedGesture && !corner;
  if (movingAcross && (!approach || passing)) state.weaving = true;
  if (movingAcross && Math.abs(axis) >= 0.9) {
    state.hold = (state.holdDir === side ? state.hold : 0) + dt;
    state.holdDir = side;
    if (state.hold >= RELEASE_HOLD + (mobile ? 0.12 : 0)) {
      Object.assign(state, createTouchRoadState(), { car, free: true });
      return null;
    }
  } else {
    state.hold = 0;
    state.holdDir = 0;
  }

  // Integrate lateral intent in road coordinates. Keep steering along
  // the bend while the player chooses where on the asphalt to drive.
  const lane = path.kind === "lane" ? path : index.graph.pathsById[path.toLane];
  const width = lane.halfWidth ?? 2.2, center = lane.divided ? 0 : lane.laneOffset ?? 1.4;
  const edge = Math.abs(p.lateral + center) - width;
  const shoulder = mobile ? 0.70 : 0.55, dirt = mobile ? 0.25 : 0.15;
  const grip = 1 - (1 - shoulder) * clamp(edge, 0, 1) -
    (shoulder - dirt) * clamp((edge - 1) / 1.5, 0, 1);
  if (movingAcross) {
    const rate = Math.min(7.8, Math.max(1, car.speed * 0.46)) * (passing ? 1.22 : 1);
    const limit = lane.divided ? 1.1 : width + (mobile ? 1.35 : 1.7);
    state.offset = clamp(state.offset - side * pressure * rate * dt, -limit - center, limit - center);
    state.settle = mobile ? 0.32 : 0.45;
  } else {
    state.settle = Math.max(0, state.settle - dt);
    if (corner || state.choice || (!passing && !state.settle) || edge > 0) {
      const rate = corner || state.choice ? 10 : (mobile ? 2.4 : 1.7) * grip;
      state.offset *= Math.exp(-rate * dt);
      if (Math.abs(state.offset) < 0.035) state.offset = 0;
    }
  }
  if (remaining < 4 && corner) state.offset = 0;
  if (remaining < (turn?.directExit ? 1.4 : 0.22) && p.excess > -0.3) {
    const next = path.kind === "turn" ? index.graph.pathsById[path.toLane] :
      turn?.length > 0.03 ? turn : index.graph.pathsById[turn?.toLane];
    if (next) {
      const q = project(next, car, 0);
      if (q && q.excess >= -0.32) {
        path = state.path = next;
        p = q;
        state.s = p.s;
        state.choice = null;
        turn = path.kind === "lane" ? defaultTurn(index.turns.get(path.id) ?? []) : null;
      }
    } else if (p.excess > 0.25 || remaining < 0.06) {
      Object.assign(state, createTouchRoadState(), { car, free: true });
      return null;
    }
  }

  // An active turn previews the exit lane, not a point frozen at its end.
  const continuation = path.kind === "turn" ? { length: 0, toLane: path.toLane } : turn;
  const command = guidance(index, path, continuation, p, car, strength, state, mobile);
  state.blend = Math.min(1, state.blend + dt * (3.3 + 1.2 * strength));
  return { ...command, blend: strength * state.blend * (state.offset ? grip : 1) };
}
