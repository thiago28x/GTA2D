// Lane-following produces ordinary steer/throttle inputs. It never changes
// vehicle position, heading, collisions or multiplayer authority directly.
import { buildRoadLaneGraph, samplePathAt } from "../shared/traffic-ai.js";
import { canMoveTo, DEFAULT_VEHICLE_SPEC } from "../shared/vehicle-physics.js";
import { MOBILE_DRIVE_TUNING } from "../shared/mobile-drive-tuning.js";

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
    reservedGesture: false, free: false, capture: null, captureTime: 0, blend: 0 };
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
    turns.set(id, open);
  }
  return { graph, cells, turns };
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

function closestAlignedLane(index, car) {
  let best, score = Infinity;
  for (const lane of index.cells.get(key(car.x, car.z)) ?? []) {
    const p = project(lane, car);
    // Positive cross-track is toward the curb of this directed lane.
    // Require the car's center to be on this lane, not a sidewalk,
    // median, wrong-way lane, or continuation beyond the paved edge.
    const width = lane.halfWidth ?? 2.2;
    const curb = lane.divided ? Math.min(0.85, width * 0.25) : Math.max(0.22, width - (lane.laneOffset ?? 1.4) - 0.15);
    const inside = lane.divided ? 0.85 : (lane.laneOffset ?? 1.4) - 0.18;
    if (!p || p.excess < -0.3 || p.excess > 0.3 || p.lateral > curb || p.lateral < -inside ||
        Math.abs(delta(p.heading, car.heading)) > 0.55) continue;
    const metric = p.d + 2 * Math.abs(delta(p.heading, car.heading));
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

function guidance(index, path, turn, p, car, strength) {
  const speed = Math.max(0.25, car.speed);
  const look = clamp((1.4 + speed * 0.17) / (1 + 0.18 * Math.max(0, strength - 1)), 1.35, 4.2);
  const point = lookAhead(index, path, turn, p.s + look);
  const x = point.x - car.x, z = point.z - car.z;
  const angle = delta(Math.hypot(x, z) < 0.65 ? p.heading : Math.atan2(x, z), car.heading);
  const rate = car.spec?.turnRate ?? DEFAULT_VEHICLE_SPEC.turnRate;
  const yaw = 2 * Math.sin(angle) * speed / Math.max(0.7, Math.hypot(x, z));
  const fast = clamp((speed - 7) / 18, 0, 1);
  const factor = Math.min(1, speed / 5.2);
  const normalized = Math.abs(yaw) / Math.max(0.01, rate * factor);
  const base = 1 - fast * 0.50;
  // Invert the analog steering curve used by stepVehicle so the same input
  // tracks lane geometry at a crawl or at street speed.
  const steer = Math.sign(yaw) * clamp(2 * normalized /
    (base + Math.sqrt(base * base + 1.2 * fast * normalized)), 0, 1);

  let speedLimit = Infinity;
  const probe = clamp(speed * 0.75 + 8, 12, 29);
  for (let d = 0; d <= probe; d += 1.7) {
    const a = lookAhead(index, path, turn, p.s + d);
    const b = lookAhead(index, path, turn, p.s + d + 1.7);
    const k = Math.abs(delta(b.heading, a.heading)) / 1.7;
    if (k < 0.025) continue;
    const curveSpeed = clamp(Math.min(Math.sqrt(8 / k), rate * 0.66 / k), 1.5, 24);
    // Existing coasting/drag slows the car before the corner. Leave a
    // small margin for correction and avoid a jarring brake application.
    const drag = car.spec?.drag ?? DEFAULT_VEHICLE_SPEC.drag;
    speedLimit = Math.min(speedLimit, Math.sqrt(curveSpeed ** 2 + 2 * (drag * 0.65) * Math.max(0, d - 1.3)));
  }
  const vmax = (car.spec?.maxSpeed ?? DEFAULT_VEHICLE_SPEC.maxSpeed) * (car.speedMultiplier ?? 1);
  return { steer, throttleLimit: clamp(speedLimit / Math.max(1, vmax), 0, 1) };
}

export function touchRoadControl(index, state, car, { axis = 0, dt = 0, strength = 1, braking = false } = {}) {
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
    const found = closestAlignedLane(index, car);
    const returning = state.free;
    if (!found || (returning && (Math.abs(axis) > 0.18 || car.speed < 0.35))) {
      state.capture = null;
      state.captureTime = 0;
      return null;
    }
    state.captureTime = state.capture === found.lane ? state.captureTime + dt : 0;
    state.capture = found.lane;
    if (returning && state.captureTime < 0.34) return null;
    state.path = found.lane;
    state.s = found.p.s;
    state.free = false;
    state.blend = 0;
  }

  let path = state.path;
  let p = project(path, car, state.s);
  if (!p || p.d > (path.kind === "turn" ? 2.1 : 1.6) ||
      Math.abs(delta(p.heading, car.heading)) > 1.15 || p.excess < -1.3) {
    Object.assign(state, createTouchRoadState(), { car, free: true });
    return null;
  }
  state.s = p.s;

  const choices = path.kind === "lane" ? index.turns.get(path.id) ?? [] : [];
  const remaining = path.length - p.s;
  const junction = choices.some(t => t.type !== "uturn" && index.graph.nodesById.get(t.nodeId)?.kind === "intersection");
  const approach = junction && remaining <= clamp(5 + car.speed * 0.8, 7, 20);
  if (approach || path.kind === "turn") {
    // Joystick direction chooses a branch; continued pressure on that
    // same gesture must not drop assist halfway around the corner.
    if (dir) {
      state.reservedGesture = true;
      if (approach) {
        const selected = choices.find(t => t.type === (dir > 0 ? "left" : "right"));
        if (selected) state.choice = selected;
      }
    }
    state.hold = 0;
    state.holdDir = 0;
  } else if (Math.abs(axis) >= 0.9 && !state.reservedGesture) {
    const side = Math.sign(axis);
    state.hold = (state.holdDir === side ? state.hold : 0) + dt;
    state.holdDir = side;
    if (state.hold >= RELEASE_HOLD) {
      Object.assign(state, createTouchRoadState(), { car, free: true });
      return null;
    }
  } else {
    state.hold = 0;
    state.holdDir = 0;
  }

  let turn = path.kind === "lane" ? state.choice ?? defaultTurn(choices) : null;
  if (remaining < 0.22 && p.excess > -0.3) {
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
  const command = guidance(index, path, continuation, p, car, strength);
  state.blend = Math.min(1, state.blend + dt * (3.3 + 1.2 * Math.max(0, strength - 1)));
  const blend = Math.min(1, strength) * state.blend;
  const throttleLimit = 1 - blend * (1 - command.throttleLimit);
  const maxSpeed = (car.spec?.maxSpeed ?? DEFAULT_VEHICLE_SPEC.maxSpeed) * (car.speedMultiplier ?? 1);
  return { steer: command.steer, blend, throttleLimit,
    // If a turn is picked late at road speed, coasting alone may not
    // slow down in time. Brake only on the assisted line above its limit.
    slowDown: blend >= 0.96 && throttleLimit < 0.98 && car.speed > maxSpeed * throttleLimit + 1.5 };
}
