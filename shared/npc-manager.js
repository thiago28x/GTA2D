import { BEACH_WALKERS, CLASSIC_BEACH_WALKERS } from "./beach-walkers.js";
import { roomAmbientHabitats } from "./ambient-life-habitats.js";
import { nearestAmbientBench, BENCH_SETTLE_SECONDS } from "./ambient-bench.js";
import { createAmbientLife } from "./ambient-life.js";
import { createFixedNpcTrafficCandidates } from "./npc-traffic-candidates.js";
import { staticColliderCursor } from "./static-collider-index.js";
import { normalizePopulation, planPopulation, hasHumanOverride, activePopulationSchedule, WILDLIFE, isWildlife } from "./population-authoring.js";
import { pedestrianSettings } from "./pedestrian-settings.js";
import { companionForCivilian, companionForSpot, companionVehicleApproach } from "./companions.js";
import { npcJobIdForActor } from "./npc-jobs.js";
import { civilianApproachBank } from "./companion-copy.js";
import { beachRoutes } from "./beach-routes.js";
import { sidewalkRoutes } from "./sidewalk-routes.js";
import {
  NIGHT_CROWD_RATIO,
  NIGHT_WORKER_LINES,
  NIGHT_WORKER_PRESET_IDS,
  NIGHT_WORKER_RADII,
  NIGHT_WORKER_TIMERS,
  SHADY_NIGHT_PRESET_IDS,
  collectNightWorkerSpots,
  isShadyNightPreset,
  lineBankForReaction,
  pickNightWorkerLine,
} from "./night-workers.js";
import { VEHICLE_STATE } from "./protocol.js";
import { canPlayerMoveTo } from "./player-physics.js";
import { isPoliceVehicle } from "./vehicle-catalog.js";
import { pickDriverPreset } from "./driver-profiles.js";
import { createEjection } from "./ejection.js";
import { makeBoatOverboard } from "./boat-takeover.js";
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import {
  getCrossStreetsX,
  getIslandHalfLen,
  getMainRoadZ,
  getNorthRoadZ,
  getSouthRoadZ,
  getRandomRoadsideSpawn,
  isOnLandOrBridge,
} from "./island-math.js";

/**
 * Pure-JS NPC Manager & Pluggable Routine System.
 * Zero Three.js or DOM dependencies so it can be unit-tested in Bun
 * and later migrated to server-authoritative ticks if desired.
 *
 * World axes follow shared/vehicle-physics.js:
 * - +X east, +Z south
 * - heading = atan2(dx, dz) (0 => +Z, PI/2 => +X)
 */

const DODGE_DISTANCE = 5;
const DODGE_HALF_WIDTH = 1.65;
const DODGE_CHANCE = 0.4;
const DODGE_DELAY = 0.3;

const POLICE_PRESET_IDS = ["police_officer", "police_sgt"];

const BEACH_JOGGERS = ["beach_surfer", "swimmer_max"];

const SLOW_WALKER_PRESET_IDS = new Set([
  "grandma_hat",
  "mechanic_bob",
  "beach_aunt",
]);

function isSlowWalkerPreset(presetId) {
  if (SLOW_WALKER_PRESET_IDS.has(presetId)) return true;
  return NPC_PRESETS_BY_ID[presetId]?.body === "heavy";
}

function pickNpcWalkSpeed(presetId, rng, baseSpeed = 2.2) {
  const factor = isSlowWalkerPreset(presetId)
    ? 0.52 + rng() * 0.14
    : 0.90 + rng() * 0.22;
  return baseSpeed * factor;
}

const CIVILIAN_PRESET_IDS = [
  "jason_coastal",
  "heavy_tourist",
  "lucia_casual",
  "resort_sunhat",
  "beach_surfer",
  "marina_fisher",
  "diner_waitress",
  "downtown_exec",
  "skater_kid",
  "afro_groove",
  "jogger_woman",
  "biker_heavy",
  "grandma_hat",
  "mechanic_bob",
  "lifeguard_ray",
  "artist_bob",
  "tropical_dad",
  "dock_worker",
  "barista_girl",
  "golfer_pro",
  "night_clubber",
  "postman_al",
  "chef_heavy",
  "yoga_maya",
  "retro_rocker",
  "beach_aunt",
  "trailer_jim",
  "pawn_clerk",
  "sailor_girl",
  "hiker_sam",
  "coral_breeze",
  "swimmer_max",
  // Glam collection
  "musa_dia",
  "garota_cidade",
  "diva_noite",
  "neon_club",
  "modelo_fashion",
  "shorts_casa",
  ...CLASSIC_BEACH_WALKERS,
];

const NON_DRIVING_VEHICLE_CATEGORIES = new Set(["aircraft", "watercraft"]);
const TWO_WHEEL_VEHICLE_IDS = new Set([
  "bicycle", "bmxBike", "scooter", "harleyCruiser", "dirtBike", "sportBike", "quadBike",
]);

function isNpcDriveableVehicle(vehicle) {
  const category = vehicle?.spec?.category ?? vehicle?.category;
  const id = vehicle?.carId ?? vehicle?.spec?.id ?? vehicle?.modelId ?? "";
  const isAircraft = /plane|helicopter|aircraft/i.test(id);
  return Boolean(vehicle && !isAircraft && !NON_DRIVING_VEHICLE_CATEGORIES.has(category));
}

const CIVILIAN_PASSIVE_REJECT_CHANCE = 0.3;

// Ambient civilians pause to acknowledge a nearby driver's invitation, then
// return to their ordinary routine. No on-foot rejection or ambient solicitation.
// Rejected vehicles trigger far less often passively and rely on disgusted
// emoji reactions rather than cluttering the screen with overhead text.
function stepCivilianApproach(npc, dt, ctx) {
  if (!npc.civilianCompanion || npc._dayPresetId || npc.reaction || npc.inVehicle || npc.ejection) return false;
  let trigger = null;
  for (const obs of ctx.observers) {
    if (!obs?.vehicle || obs.companionQuiet || obs.interior || obs.pendingRespawn) continue;
    const approach = companionVehicleApproach(obs, ctx.map);
    const rejected = approach.verdict === "reject";
    const radius = obs.honking
      ? NIGHT_WORKER_RADII.honk
      : (rejected ? NIGHT_WORKER_RADII.rejectPullUp : NIGHT_WORKER_RADII.pullUp);
    const speedLimit = obs.honking ? 10 : (rejected ? 2.6 : 4.5);
    const d = dist2D(obs.x, obs.z, npc.x, npc.z);
    if (d <= radius && Math.abs(obs.speed || 0) <= speedLimit &&
      (!trigger || (obs.honking && !trigger.obs.honking) ||
        (Boolean(obs.honking) === Boolean(trigger.obs.honking) && d < trigger.d))) {
      trigger = { obs, d, approach };
    }
  }
  const prev = npc.socialApproach;
  if (prev) prev.cooldown = Math.max(0, prev.cooldown - dt);
  if (!trigger) {
    if (prev) {
      const observer = ctx.observers.find((obs) => obs?.id === prev.target && obs.vehicle && !obs.interior && !obs.pendingRespawn && !obs.companionQuiet);
      if (!observer || dist2D(observer.x, observer.z, npc.x, npc.z) > NIGHT_WORKER_RADII.release) {
        prev.active = false;
        prev.ignored = false;
      } else if (!prev.ignored) {
        prev.hold = 0;
      }
    }
    return false;
  }
  const { obs, approach } = trigger;
  const { verdict, reason } = approach;
  const sameEncounter = prev?.active && prev.target === obs.id && prev.reason === reason;
  const freshHonk = Boolean(obs.honking) && !prev?.honking && prev?.ignored;
  if (sameEncounter && !freshHonk) {
    prev.honking = Boolean(obs.honking);
    if (prev.ignored || prev.hold <= 0) return false;
    prev.hold = Math.max(0, prev.hold - dt);
  }
  if (verdict === "reject" && !obs.honking) {
    const sameApproach = prev?.active && prev.target === obs.id && prev.reason === reason;
    if (sameApproach && prev.ignored) return false;
    if (!sameApproach && ctx.rng() >= CIVILIAN_PASSIVE_REJECT_CHANCE) {
      npc.socialApproach = {
        active: true,
        ignored: true,
        target: obs.id,
        reason,
        cooldown: prev?.cooldown ?? 0,
        lastLine: prev?.lastLine ?? null,
      };
      return false;
    }
  }
  const pose = verdict === "accept" ? "beckon" : "reject";
  npc.heading = lerpAngle(npc.heading, Math.atan2(obs.x - npc.x, obs.z - npc.z), Math.min(1, dt * 8));
  npc.pose = pose;
  npc.animPhase += dt * (pose === "beckon" ? 2.4 : 2.6);
  const shouldEmitLine = verdict === "accept" || Boolean(obs.honking);
  if (shouldEmitLine && (!prev || (prev.reason !== reason && prev.cooldown <= 4.5) ||
    ((!prev.active || prev.target !== obs.id || obs.honking) && prev.cooldown <= 0))) {
    const text = pickNightWorkerLine(civilianApproachBank(verdict, reason), ctx.rng, prev?.lastLine);
    const cooldown = verdict === "reject"
      ? NIGHT_WORKER_TIMERS.rejectReactionLineCooldown
      : NIGHT_WORKER_TIMERS.reactionLineCooldown;
    npc.socialApproach = { active: true, ignored: false, target: obs.id, reason, cooldown, lastLine: text, hold: verdict === "accept" ? NIGHT_WORKER_TIMERS.beckonHold : NIGHT_WORKER_TIMERS.rejectHold, honking: Boolean(obs.honking) };
    ctx.onNightWorkerLine?.({ npc, kind: pose, reason, text });
  } else if (prev) {
    prev.active = true;
    prev.ignored = false;
    prev.target = obs.id;
    prev.reason = reason;
    if (!sameEncounter || freshHonk) prev.hold = verdict === "accept" ? NIGHT_WORKER_TIMERS.beckonHold : NIGHT_WORKER_TIMERS.rejectHold;
    prev.honking = Boolean(obs.honking);
  } else {
    npc.socialApproach = { active: true, ignored: false, target: obs.id, reason, cooldown: 0, lastLine: null, hold: verdict === "accept" ? NIGHT_WORKER_TIMERS.beckonHold : NIGHT_WORKER_TIMERS.rejectHold, honking: Boolean(obs.honking) };
  }
  return true;
}

function makeRng(seed = 2027) {
  let s = (Number(seed) || 1) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shortestAngle(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function lerpAngle(from, to, alpha) {
  return from + shortestAngle(from, to) * Math.min(1, Math.max(0, alpha));
}

function dist2D(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

function pickRandom(list, rng) {
  if (!list || list.length === 0) return null;
  return list[Math.floor(rng() * list.length)];
}

/**
 * Resolves simple circle-vs-AABB push-out against large static colliders (buildings)
 * while ignoring small props/posts/poles so walking NPCs never get stuck on streetlamps.
 */
const MIN_NPC_COLLIDER_HALF_EXTENT = 1.0;

export function resolveNpcCollisions(x, z, colliders, radius = 0.42) {
  let rx = x;
  let rz = z;
  if (!colliders || colliders.length === 0) return { x: rx, z: rz };

  // The cursor re-queries after each push while preserving original array
  // order. Unregistered/mutable arrays retain the linear path.
  const cursor = staticColliderCursor(colliders, radius);
  for (let i = cursor ? cursor(rx, rz, 0) : 0; i < colliders.length;
    i = cursor ? cursor(rx, rz, i + 1) : i + 1) {
    const c = colliders[i];
    const baseHW = c.halfW ?? 0.5;
    const baseHD = c.halfD ?? 0.5;
    if (baseHW < MIN_NPC_COLLIDER_HALF_EXTENT && baseHD < MIN_NPC_COLLIDER_HALF_EXTENT) {
      continue;
    }
    const hw = baseHW + radius;
    const hd = baseHD + radius;
    const dx = rx - c.x;
    const dz = rz - c.z;
    if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
      const ox = hw - Math.abs(dx);
      const oz = hd - Math.abs(dz);
      if (ox < oz) {
        rx += dx >= 0 ? ox : -ox;
      } else {
        rz += dz >= 0 ? oz : -oz;
      }
    }
  }
  return { x: rx, z: rz };
}

/**
 * Moves an on-foot NPC toward (tx, tz) at `speed` m/s.
 * Returns true when within `arriveDist` of the target.
 */
function moveNpcToward(npc, tx, tz, speed, dt, colliders, arriveDist = 0.6, map = null) {
  const dx = tx - npc.x;
  const dz = tz - npc.z;
  const d = Math.hypot(dx, dz);
  if (d <= arriveDist) return true;

  const targetHeading = Math.atan2(dx, dz);
  npc.heading = lerpAngle(npc.heading, targetHeading, Math.min(1, dt * 10));
  const step = Math.min(d, speed * dt);
  const nx = npc.x + (dx / d) * step;
  const nz = npc.z + (dz / d) * step;

  const resolved = resolveNpcCollisions(nx, nz, colliders, 0.4);
  if (isOnLandOrBridge(resolved.x, resolved.z, 1.2, map)) {
    npc.x = resolved.x;
    npc.z = resolved.z;
  }
  return Math.hypot(tx - npc.x, tz - npc.z) <= arriveDist;
}

/**
 * Follow authored sidewalks when available. Older islands use the original grid.
 */
export function createPedestrianNetwork(map = null, colliders = []) {
  const nodes = [];
  const nodeByKey = new Map();
  const adjacency = new Map();
  function addNode(key, x, z, kind = "sidewalk", road = "main") {
    if (nodeByKey.has(key)) return nodeByKey.get(key);
    const node = { id: nodes.length, key, x, z, kind, road };
    nodes.push(node);
    nodeByKey.set(key, node);
    adjacency.set(node.id, []);
    return node;
  }

  function connect(a, b, edgeKind = "sidewalk") {
    if (!a || !b || a.id === b.id) return;
    const listA = adjacency.get(a.id);
    if (!listA.some((e) => e.to === b.id)) {
      listA.push({ to: b.id, kind: edgeKind });
    }
    const listB = adjacency.get(b.id);
    if (!listB.some((e) => e.to === a.id)) {
      listB.push({ to: a.id, kind: edgeKind });
    }
  }

  const settings = pedestrianSettings(map?.pedestrians, map?.roads?.paths);
  let sidewalkLength = 0;
  let weightedLength = 0;
  const spawnNodes = [];
  const authored = Array.isArray(map?.roads?.paths);
  if (authored) {
    const routes = sidewalkRoutes(map, colliders);
    const widest = Math.max(...routes.map(r => r.width));
    for (const route of routes) {
      const weight = Object.hasOwn(settings.roads, route.road) ? settings.roads[route.road] : 1;
      let prev = null;
      for (const point of route.points) {
        const node = addNode(nodes.length, point.x, point.z, "sidewalk",
          route.width === widest ? "main" : route.road);
        node.roadId = route.road;
        if (weight > 0) {
          node.spawnDistance = weightedLength + point.distance * weight;
          spawnNodes.push(node);
        }
        if (prev) connect(prev, node);
        prev = node;
      }
      const length = route.points.at(-1).distance;
      sidewalkLength += length;
      weightedLength += length * weight;
    }
  } else {
    buildLegacySidewalks(map, nodeByKey, addNode, connect);
  }

  return {
    nodes,
    authored,
    sidewalkLength,
    spawnNodes,
    weightedLength,
    population: authored ? Math.min(settings.limit, Math.ceil(weightedLength / settings.spacing)) : 18,
    adjacency,
    getNeighbors(nodeId) {
      return adjacency.get(nodeId) || [];
    },
    findNearestNode(x, z, filterFn = null) {
      let best = null;
      let bestDist = Infinity;
      for (const n of nodes) {
        if (filterFn && !filterFn(n)) continue;
        const d = dist2D(x, z, n.x, n.z);
        // Authored walkers usually spawn on the exact sampled point.
        // Zero cannot be improved; retain the first node on a tie.
        if (d === 0 && !filterFn) return n;
        if (d < bestDist) {
          bestDist = d;
          best = n;
        }
      }
      return best;
    },
  };
}

function buildLegacySidewalks(map, nodeByKey, addNode, connect) {
  const crossXs = getCrossStreetsX(map);
  const southRoadZ = getSouthRoadZ(map);
  const halfLen = getIslandHalfLen(map);

  const roadDefs = [
    { name: "north", zFn: (x) => getNorthRoadZ(x, map), offset: 4.7 },
    { name: "main", zFn: (x) => getMainRoadZ(x, map), offset: 5.3 },
    { name: "south", zFn: () => southRoadZ, offset: 4.7 },
  ];

  // Sample X points along the E-W corridors (cross streets + midpoints for smooth S-curves)
  const xs = [-(halfLen - 28)];
  for (let i = 0; i < crossXs.length; i++) {
    const cx = crossXs[i];
    if (i > 0) xs.push((crossXs[i - 1] + cx) * 0.5);
    xs.push(cx);
  }
  xs.push(halfLen - 26);

  const crossSet = new Set(crossXs);

  for (const road of roadDefs) {
    for (const side of [-1, 1]) {
      let prev = null;
      for (const x of xs) {
        const z = road.zFn(x) + side * road.offset;
        if (!isOnLandOrBridge(x, z, 2.0, map)) continue;
        const key = `${road.name}_${side > 0 ? "S" : "N"}_${x}`;
        const n = addNode(key, x, z, crossSet.has(x) ? "corner" : "sidewalk", road.name);
        if (prev) connect(prev, n, "sidewalk");
        prev = n;
      }
    }

    // Crosswalks across each E-W road at cross streets
    for (const cx of crossXs) {
      const northSide = nodeByKey.get(`${road.name}_N_${cx}`);
      const southSide = nodeByKey.get(`${road.name}_S_${cx}`);
      if (northSide && southSide) {
        connect(northSide, southSide, "crosswalk");
      }
    }
  }

  // North-South cross-street sidewalks connecting North <-> Main <-> South roads
  for (const cx of crossXs) {
    const northS = nodeByKey.get(`north_S_${cx}`);
    const mainN = nodeByKey.get(`main_N_${cx}`);
    const mainS = nodeByKey.get(`main_S_${cx}`);
    const southN = nodeByKey.get(`south_N_${cx}`);

    if (northS && mainN) {
      const midZ = (northS.z + mainN.z) * 0.5;
      const mid = addNode(`cross_nm_${cx}`, cx + 3.4, midZ, "sidewalk", "cross");
      connect(northS, mid, "sidewalk");
      connect(mid, mainN, "sidewalk");
    }
    if (mainS && southN) {
      const midZ = (mainS.z + southN.z) * 0.5;
      const mid = addNode(`cross_ms_${cx}`, cx - 3.4, midZ, "sidewalk", "cross");
      connect(mainS, mid, "sidewalk");
      connect(mid, southN, "sidewalk");
    }
  }
}

/**
 * Builds a smooth road-following waypoint list from (sx, sz) to (tx, tz)
 * using the island's E-W corridors and cross streets so NPC cars stay on roads.
 */
function buildRoadRoute(sx, sz, tx, tz, map = null) {
  const waypoints = [];
  const crossXs = getCrossStreetsX(map);
  const southRoadZ = getSouthRoadZ(map);

  function nearestCorridor(x, z) {
    const candidates = [
      { name: "north", zFn: (px) => getNorthRoadZ(px, map), z: getNorthRoadZ(x, map), laneOffset: 1.6 },
      { name: "main", zFn: (px) => getMainRoadZ(px, map), z: getMainRoadZ(x, map), laneOffset: 2.1 },
      { name: "south", zFn: () => southRoadZ, z: southRoadZ, laneOffset: 1.6 },
    ];
    candidates.sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z));
    return candidates[0];
  }

  function nearestCrossX(x) {
    let best = crossXs[0];
    let bestD = Infinity;
    for (const cx of crossXs) {
      const d = Math.abs(cx - x);
      if (d < bestD) {
        bestD = d;
        best = cx;
      }
    }
    return best;
  }

  function pushCorridorSpan(corridor, x0, x1) {
    const dir = x1 >= x0 ? 1 : -1;
    // Right-hand driving: Eastbound (+X) uses +Z lane, Westbound (-X) uses -Z lane
    const laneSign = dir > 0 ? 1 : -1;
    const dist = Math.abs(x1 - x0);
    const steps = Math.max(1, Math.ceil(dist / 12));
    for (let i = 0; i <= steps; i++) {
      const px = x0 + ((x1 - x0) * i) / steps;
      const pz = corridor.zFn(px) + laneSign * corridor.laneOffset;
      waypoints.push({ x: px, z: pz, speedLimit: corridor.name === "main" ? 9.5 : 7.8 });
    }
  }

  const startCorr = nearestCorridor(sx, sz);
  const endCorr = nearestCorridor(tx, tz);

  if (startCorr.name === endCorr.name) {
    pushCorridorSpan(startCorr, sx, tx);
  } else {
    const midX = nearestCrossX((sx + tx) * 0.5);
    pushCorridorSpan(startCorr, sx, midX);

    // Cross street connector
    const z0 = startCorr.zFn(midX);
    const z1 = endCorr.zFn(midX);
    const crossSign = z1 >= z0 ? -1 : 1; // Southbound uses -X lane, Northbound uses +X lane
    const crossX = midX + crossSign * 1.45;
    const zSteps = Math.max(2, Math.ceil(Math.abs(z1 - z0) / 10));
    for (let i = 1; i <= zSteps; i++) {
      const pz = z0 + ((z1 - z0) * i) / zSteps;
      waypoints.push({ x: crossX, z: pz, speedLimit: 6.8 });
    }

    pushCorridorSpan(endCorr, midX, tx);
  }

  // Final pull-in spot at destination
  waypoints.push({ x: tx, z: tz, speedLimit: 4.5 });
  return waypoints;
}

/**
 * Pluggable Routine Registry.
 * Other models / external agents can call `registerRoutine(definition)` to add
 * new routines without modifying the core NpcManager loop.
 */
export const ROUTINE_REGISTRY = new Map();

export function registerRoutine(definition) {
  if (!definition || !definition.id) {
    throw new Error("Routine definition must have an id");
  }
  ROUTINE_REGISTRY.set(definition.id, definition);
  return definition;
}

function computeNightWorkerPaceBounds(x, z, heading, colliders, map, reach = 3.4) {
  const tx = Math.cos(heading);
  const tz = -Math.sin(heading);
  function probe(sign) {
    let bx = x;
    let bz = z;
    for (let dist = 0.7; dist <= reach; dist += 0.7) {
      const px = x + tx * sign * dist;
      const pz = z + tz * sign * dist;
      if (!isOnLandOrBridge(px, pz, 0.8, map)) break;
      const pushed = resolveNpcCollisions(px, pz, colliders, 0.45);
      if (Math.hypot(pushed.x - px, pushed.z - pz) > 0.25) break;
      bx = px;
      bz = pz;
    }
    return { x: bx, z: bz };
  }
  const min = probe(-1);
  const max = probe(1);
  return { minX: min.x, minZ: min.z, maxX: max.x, maxZ: max.z };
}

function pickDawnWalkOffTarget(npc, observers, map) {
  // Walk away from the closest observing player (or along heading if none close).
  let dx = Math.sin(npc.heading || 0);
  let dz = Math.cos(npc.heading || 0);
  if (observers.length > 0) {
    let nearest = observers[0];
    let bestD = Infinity;
    for (const obs of observers) {
      const d = Math.hypot(obs.x - npc.x, obs.z - npc.z);
      if (d < bestD) {
        bestD = d;
        nearest = obs;
      }
    }
    const ax = npc.x - nearest.x;
    const az = npc.z - nearest.z;
    const len = Math.hypot(ax, az);
    if (len > 0.2) {
      dx = ax / len;
      dz = az / len;
    }
  }
  const baseAngle = Math.atan2(dx, dz);
  const offsets = [0, 0.55, -0.55, 1.1, -1.1, 1.7, -1.7];
  for (const offset of offsets) {
    const a = baseAngle + offset;
    const tx = npc.x + Math.sin(a) * 55;
    const tz = npc.z + Math.cos(a) * 55;
    const checkX = npc.x + Math.sin(a) * 8;
    const checkZ = npc.z + Math.cos(a) * 8;
    if (isOnLandOrBridge(checkX, checkZ, 0.6, map)) {
      return { x: tx, z: tz };
    }
  }
  return { x: npc.x + Math.sin(baseAngle) * 55, z: npc.z + Math.cos(baseAngle) * 55 };
}

registerRoutine({
  id: "night_worker",
  label: "Night Worker",
  weight: 0,
  allowedPresets: NIGHT_WORKER_PRESET_IDS,
  create(npc) {
    npc.pose = "idle";
    npc.routineState = {
      homeX: npc.x,
      homeZ: npc.z,
      homeHeading: npc.heading,
      phase: "idle",
      phaseTimer: 2.0,
      paceMinX: npc.x,
      paceMinZ: npc.z,
      paceMaxX: npc.x,
      paceMaxZ: npc.z,
      paceDir: 1,
      paceSpeed: 1.0,
      paceStuckTimer: 0,
      reactionTargetId: null,
      reactionVerdict: null,
      reactionReason: null,
      reactionCooldown: 0,
      ambientCooldown: 1.5,
      lastLine: null,
      dawnTargetX: null,
      dawnTargetZ: null,
      dawnLineSent: false,
      shouldDespawn: false,
      ...npc.routineState,
    };
  },
  step(npc, dt, ctx) {
    const st = npc.routineState;
    const observers = ctx.observers || [];
    if (st.reactionCooldown > 0) st.reactionCooldown = Math.max(0, st.reactionCooldown - dt);
    if (st.ambientCooldown > 0) st.ambientCooldown = Math.max(0, st.ambientCooldown - dt);

    // 1) Dawn walk-off: walk away until out of sight of all players (or timeout).
    if (st.phase === "dawn_walk_off" || npc.leavingForDawn) {
      npc.leaveTimer = (npc.leaveTimer || 0) + dt;
      const farFromAll =
        observers.length === 0 ||
        observers.every((obs) => dist2D(obs.x, obs.z, npc.x, npc.z) > NIGHT_WORKER_RADII.dawnDespawn);
      if (farFromAll || npc.leaveTimer >= NIGHT_WORKER_TIMERS.dawnMaxSeconds) {
        st.shouldDespawn = true;
        return;
      }
      if (!st.dawnLineSent) {
        const closeObs = observers.some((obs) => dist2D(obs.x, obs.z, npc.x, npc.z) <= NIGHT_WORKER_RADII.dawnLine);
        if (closeObs) {
          const text = pickNightWorkerLine(NIGHT_WORKER_LINES.dawn, ctx.rng, st.lastLine);
          st.lastLine = text;
          st.dawnLineSent = true;
          ctx.onNightWorkerLine?.({ npc, kind: "dawn", text });
        }
      }
      if (!Number.isFinite(st.dawnTargetX) || !Number.isFinite(st.dawnTargetZ)) {
        const tgt = pickDawnWalkOffTarget(npc, observers, ctx.map);
        st.dawnTargetX = tgt.x;
        st.dawnTargetZ = tgt.z;
      }
      const arrived = moveNpcToward(npc, st.dawnTargetX, st.dawnTargetZ, 1.35, dt, ctx.colliders, 1.0, ctx.map);
      if (arrived) {
        const tgt = pickDawnWalkOffTarget(npc, observers, ctx.map);
        st.dawnTargetX = tgt.x;
        st.dawnTargetZ = tgt.z;
      }
      npc.pose = "walk";
      npc.animPhase += dt * 4.2;
      return;
    }

    // 2) Scan nearby observers for honk, pull-up, close on-foot, or ambient pass-by.
    let honkMatch = null;
    let pullUpMatch = null;
    let onFootMatch = null;
    let ambientMatch = null;
    let trackedObs = null;

    for (const obs of observers) {
      if (!obs || obs.interior || obs.pendingRespawn || obs.companionQuiet) continue;
      const d = dist2D(obs.x, obs.z, npc.x, npc.z);
      const speed = Math.abs(obs.speed || 0);
      if (st.reactionTargetId && obs.id === st.reactionTargetId) trackedObs = { obs, d };
      if (obs.honking && d <= NIGHT_WORKER_RADII.honk && speed <= 10) {
        if (!honkMatch || d < honkMatch.d) honkMatch = { obs, d, isHonk: true };
      } else if (obs.vehicle && d <= NIGHT_WORKER_RADII.pullUp && speed <= 4.5) {
        const approach = companionVehicleApproach(obs, ctx.map);
        const allowPullUp = approach.verdict === "accept" ||
          (d <= NIGHT_WORKER_RADII.rejectPullUp && speed <= 2.6);
        if (allowPullUp && (!pullUpMatch || d < pullUpMatch.d)) {
          pullUpMatch = { obs, d, isHonk: false, approach };
        }
      } else if (!obs.vehicle && d <= NIGHT_WORKER_RADII.onFootReject) {
        if (!onFootMatch || d < onFootMatch.d) onFootMatch = { obs, d, isHonk: false };
      }
      if (d <= NIGHT_WORKER_RADII.ambient) {
        if (!ambientMatch || d < ambientMatch.d) ambientMatch = { obs, d };
      }
    }

    let trigger = honkMatch ?? pullUpMatch ?? onFootMatch;
    if (st.completedApproach) {
      const observer = observers.find((obs) => obs?.id === st.completedApproach.id && !obs.interior && !obs.pendingRespawn && !obs.companionQuiet);
      if (!observer || dist2D(observer.x, observer.z, npc.x, npc.z) > NIGHT_WORKER_RADII.release) st.completedApproach = null;
    }
    if (trigger && st.completedApproach) {
      const approach = trigger.approach ?? companionVehicleApproach(trigger.obs, ctx.map);
      if (st.completedApproach.id === trigger.obs.id && st.completedApproach.reason === approach.reason) trigger = null;
      else st.completedApproach = null;
      if (st.completedApproach) st.completedApproach.honking = Boolean(honkMatch);
    }
    if (trigger) {
      const { obs, isHonk } = trigger;
      const { verdict, reason } = trigger.approach ?? companionVehicleApproach(obs, ctx.map);
      const desiredPhase = verdict === "accept" ? "beckon" : "reject";
      const prevPhase = st.phase;
      const targetChanged = st.reactionTargetId !== obs.id;
      const reasonChanged = st.reactionReason !== reason;
      const enteringReaction = prevPhase !== "beckon" && prevPhase !== "reject";

      st.phase = desiredPhase;
      if (enteringReaction || targetChanged || reasonChanged) st.phaseTimer = verdict === "accept" ? NIGHT_WORKER_TIMERS.beckonHold : NIGHT_WORKER_TIMERS.rejectHold;
      st.phaseTimer -= dt;
      st.reactionTargetId = obs.id;
      st.reactionVerdict = verdict;
      st.reactionReason = reason;

      if (st.phaseTimer <= 0) {
        st.completedApproach = { id: obs.id, reason, honking: Boolean(isHonk) };
        st.phase = "idle";
        st.phaseTimer = 0;
      } else {

      const faceAngle = Math.atan2(obs.x - npc.x, obs.z - npc.z);
      npc.heading = lerpAngle(npc.heading, faceAngle, Math.min(1, dt * 8));
      npc.pose = desiredPhase;
      npc.animPhase += dt * (desiredPhase === "beckon" ? 2.4 : 2.6);

      const canEmit =
        reasonChanged ||
        (isHonk && st.reactionCooldown <= 4.5) ||
        ((enteringReaction || targetChanged) && st.reactionCooldown <= 0);
      if (canEmit) {
        const text = pickNightWorkerLine(lineBankForReaction(verdict, reason), ctx.rng, st.lastLine);
        st.lastLine = text;
        st.reactionCooldown = verdict === "reject"
          ? NIGHT_WORKER_TIMERS.rejectReactionLineCooldown
          : NIGHT_WORKER_TIMERS.reactionLineCooldown;
        st.ambientCooldown = NIGHT_WORKER_TIMERS.ambientLineCooldown;
        ctx.onNightWorkerLine?.({ npc, kind: desiredPhase, reason, text });
      }
      return;
      }
    }

    // 3) Hold current beckon / reject pose briefly after trigger ends, until player leaves.
    if (st.phase === "beckon" || st.phase === "reject") {
      st.phaseTimer -= dt;
      if (trackedObs && trackedObs.d <= NIGHT_WORKER_RADII.release && st.phaseTimer > 0) {
        const faceAngle = Math.atan2(trackedObs.obs.x - npc.x, trackedObs.obs.z - npc.z);
        npc.heading = lerpAngle(npc.heading, faceAngle, Math.min(1, dt * 6));
        npc.pose = st.phase;
        npc.animPhase += dt * (st.phase === "beckon" ? 2.2 : 2.4);
        return;
      }
      if (trackedObs && trackedObs.d <= NIGHT_WORKER_RADII.release) {
        st.completedApproach = { id: st.reactionTargetId, reason: st.reactionReason, honking: false };
      }
      st.phase = "idle";
      st.phaseTimer = 1.4 + ctx.rng() * 1.4;
      st.reactionTargetId = null;
      st.reactionVerdict = null;
      st.reactionReason = null;
    }

    // 4) Ambient street line when someone walks or drives past.
    if (ambientMatch && st.ambientCooldown <= 0) {
      const bank = NIGHT_WORKER_LINES.ambient[st.kind] ?? NIGHT_WORKER_LINES.ambient.club;
      const text = pickNightWorkerLine(bank, ctx.rng, st.lastLine);
      st.lastLine = text;
      st.ambientCooldown = NIGHT_WORKER_TIMERS.ambientLineCooldown + ctx.rng() * 6;
      ctx.onNightWorkerLine?.({ npc, kind: "ambient", text });
    }

    // 5) Short idle patrol / pace along the curb.
    if (st.phase === "pace") {
      const tx = st.paceDir >= 0 ? st.paceMaxX : st.paceMinX;
      const tz = st.paceDir >= 0 ? st.paceMaxZ : st.paceMinZ;
      if (dist2D(npc.x, npc.z, tx, tz) <= 0.3) {
        st.phase = "idle";
        st.phaseTimer = NIGHT_WORKER_TIMERS.idleMin + ctx.rng() * (NIGHT_WORKER_TIMERS.idleMax - NIGHT_WORKER_TIMERS.idleMin);
        npc.pose = "idle";
        return;
      }
      const prevX = npc.x;
      const prevZ = npc.z;
      const arrived = moveNpcToward(npc, tx, tz, st.paceSpeed, dt, ctx.colliders, 0.25, ctx.map);
      const moved = dist2D(prevX, prevZ, npc.x, npc.z);
      st.paceStuckTimer = moved < 0.01 * dt * 60 ? st.paceStuckTimer + dt : 0;
      npc.pose = "walk";
      npc.animPhase += dt * (st.paceSpeed * 3.1);
      if (arrived || st.paceStuckTimer > 4.0) {
        st.paceDir *= -1;
        st.paceStuckTimer = 0;
        st.phase = "idle";
        st.phaseTimer = NIGHT_WORKER_TIMERS.idleMin + ctx.rng() * (NIGHT_WORKER_TIMERS.idleMax - NIGHT_WORKER_TIMERS.idleMin);
      }
      return;
    }

    st.phaseTimer -= dt;
    npc.pose = "idle";
    npc.animPhase += dt * 1.4;
    if (Number.isFinite(st.homeHeading)) {
      npc.heading = lerpAngle(npc.heading, st.homeHeading, Math.min(1, dt * 2.5));
    }
    const paceSpan = dist2D(st.paceMinX, st.paceMinZ, st.paceMaxX, st.paceMaxZ);
    if (st.phaseTimer <= 0 && paceSpan > 0.8) {
      st.paceDir *= -1;
      st.paceStuckTimer = 0;
      st.phase = "pace";
    } else if (st.phaseTimer <= 0) {
      st.phaseTimer = NIGHT_WORKER_TIMERS.idleMin + ctx.rng() * (NIGHT_WORKER_TIMERS.idleMax - NIGHT_WORKER_TIMERS.idleMin);
    }
  },
  onInterrupt() {},
});

registerRoutine({
  id: "beach",
  label: "Beach walk",
  allowedPresets: [...BEACH_WALKERS, ...BEACH_JOGGERS],
  step(npc, dt, ctx) {
    const st = npc.routineState;
    if (npc.reaction) {
      // Turn away along the route instead of fleeing into water or yards.
      st.talkTimer = 0;
      st.talkTarget = null;
      const ahead = st.points[st.next];
      const { dirX, dirZ } = npc.reaction;
      if ((ahead.x - npc.x) * dirX + (ahead.z - npc.z) * dirZ < 0) {
        st.direction *= -1;
        st.next += st.direction;
      }
      st.running = st.jogger;
      npc.reaction = null;
    }
    if (st.talkTimer > 0) {
      st.talkTimer -= dt;
      if (st.talkTarget) {
        const tx = st.talkTarget.x - npc.x;
        const tz = st.talkTarget.z - npc.z;
        if (Math.hypot(tx, tz) > 0.05) {
          npc.heading = lerpAngle(npc.heading, Math.atan2(tx, tz), Math.min(1, dt * 8));
        }
      }
      npc.pose = "idle";
      npc.animPhase += dt * 1.4;
      if (st.talkTimer <= 0) {
        st.talkTimer = 0;
        st.talkTarget = null;
      }
      return;
    }
    const target = st.points[st.next];
    const dx = target.x - npc.x, dz = target.z - npc.z;
    const distance = Math.hypot(dx, dz);
    const speed = st.running ? 2.65 : st.walkSpeed;
    const step = Math.min(distance, dt * speed);
    if (distance > 0) {
      npc.x += dx * step / distance;
      npc.z += dz * step / distance;
      npc.heading = lerpAngle(npc.heading, Math.atan2(dx, dz), dt * 12);
    }
    npc.pose = st.running ? "run" : "walk";
    npc.animPhase += step * (st.running ? 5.9 : 5.3);
    if (distance <= step) {
      if (st.next === 0 || st.next === st.points.length - 1) {
        st.direction *= -1;
        if (st.jogger) st.running = ctx.rng() < .7;
      }
      st.next += st.direction;
    }
  },
});

// ---------------------------------------------------------------------------
// ROUTINE 1: Sidewalk Stroll & Crosswalk Wander (with opportunistic Street Chat)
// ---------------------------------------------------------------------------
registerRoutine({
  id: "stroll",
  label: "Sidewalk Stroll",
  weight: 10,
  allowedPresets: CIVILIAN_PRESET_IDS,
  create(npc, ctx) {
    const startNode = ctx.network.findNearestNode(npc.x, npc.z);
    npc.routineState = {
      phase: "walk",
      currentNodeId: startNode ? startNode.id : 0,
      prevNodeId: -1,
      targetNodeId: startNode ? startNode.id : 0,
      pauseTimer: 0,
      chatPartnerId: null,
      chatCooldown: 4 + ctx.rng() * 8,
      lateralOffset: ctx.network.authored ? 0 : (ctx.rng() - 0.5) * 0.9,
      walkSpeed: pickNpcWalkSpeed(npc.presetId, ctx.rng, 2.2),
    };
    pickNextStrollNode(npc, ctx);
  },
  step(npc, dt, ctx) {
    const st = npc.routineState;
    if (st.chatCooldown > 0) st.chatCooldown -= dt;

    if (st.phase === "chat") {
      const partner = ctx.getNpcById(st.chatPartnerId);
      st.pauseTimer -= dt;
      if (partner && !partner.inVehicle && dist2D(npc.x, npc.z, partner.x, partner.z) < 3.5) {
        const faceAngle = Math.atan2(partner.x - npc.x, partner.z - npc.z);
        npc.heading = lerpAngle(npc.heading, faceAngle, dt * 8);
      }
      npc.pose = "idle";
      npc.animPhase += dt * 1.6;
      if (st.pauseTimer <= 0 || !partner || partner.routineId !== "stroll") {
        st.chatPartnerId = null;
        st.chatCooldown = 14 + ctx.rng() * 14;
        st.phase = "walk";
      }
      return;
    }

    if (st.phase === "pause") {
      st.pauseTimer -= dt;
      npc.pose = "idle";
      npc.animPhase += dt * 1.4;
      if (st.pauseTimer <= 0) {
        st.phase = "walk";
        pickNextStrollNode(npc, ctx);
      }
      return;
    }

    const targetNode = ctx.network.nodes[st.targetNodeId];
    if (!targetNode) {
      pickNextStrollNode(npc, ctx);
      return;
    }

    const tx = targetNode.x + st.lateralOffset;
    const tz = targetNode.z + st.lateralOffset * 0.5;
    const arrived = moveNpcToward(npc, tx, tz, st.walkSpeed, dt, ctx.colliders, ctx.network.authored ? 0.12 : 0.75, ctx.map);
    npc.pose = "walk";
    npc.animPhase += dt * (st.walkSpeed * 3.1);

    // Opportunistic Street Chat with a nearby strolling pedestrian
    if (!ctx.network.authored && st.chatCooldown <= 0 && !arrived) {
      const partner = ctx.findChatPartner(npc, 2.3);
      if (partner) {
        const chatDur = 6 + ctx.rng() * 6;
        st.phase = "chat";
        st.pauseTimer = chatDur;
        st.chatPartnerId = partner.id;

        partner.routineState.phase = "chat";
        partner.routineState.pauseTimer = chatDur;
        partner.routineState.chatPartnerId = npc.id;
        return;
      }
    }

    if (arrived) {
      st.prevNodeId = st.currentNodeId;
      st.currentNodeId = st.targetNodeId;
      if (targetNode.kind === "corner" && ctx.rng() < 0.28) {
        st.phase = "pause";
        st.pauseTimer = 1.8 + ctx.rng() * 3.2;
      } else {
        pickNextStrollNode(npc, ctx);
      }
    }
  },
  onInterrupt(npc, event, ctx) {
    if (npc.routineState?.chatPartnerId) {
      const partner = ctx.getNpcById(npc.routineState.chatPartnerId);
      if (partner && partner.routineState?.phase === "chat") {
        partner.routineState.phase = "walk";
        partner.routineState.chatPartnerId = null;
      }
      npc.routineState.chatPartnerId = null;
    }
  },
});

function pickNextStrollNode(npc, ctx) {
  const st = npc.routineState;
  const neighbors = ctx.network.getNeighbors(st.currentNodeId);
  if (!neighbors || neighbors.length === 0) return;

  // Prefer continuing forward rather than immediate U-turn
  const forward = neighbors.filter((e) => e.to !== st.prevNodeId);
  const pool = forward.length > 0 ? forward : neighbors;
  const chosen = pickRandom(pool, ctx.rng);
  st.targetNodeId = chosen.to;
}

// ---------------------------------------------------------------------------
// ROUTINE 2: Local Police Patrol (Main Commercial Strip Foot Patrol)
// ---------------------------------------------------------------------------
registerRoutine({
  id: "police_patrol",
  label: "Police Patrol",
  weight: 3,
  allowedPresets: POLICE_PRESET_IDS,
  create(npc, ctx) {
    const mainNodes = ctx.network.nodes.filter((n) => n.road === "main");
    const nearest = ctx.network.findNearestNode(npc.x, npc.z, (n) => n.road === "main") || mainNodes[0];
    npc.routineState = {
      phase: "walk",
      currentNodeId: nearest ? nearest.id : 0,
      prevNodeId: -1,
      targetNodeId: nearest ? nearest.id : 0,
      pauseTimer: 0,
      walkSpeed: pickNpcWalkSpeed(npc.presetId, ctx.rng, 2.15),
    };
    pickNextPatrolNode(npc, ctx);
  },
  step(npc, dt, ctx) {
    const st = npc.routineState;
    if (st.phase === "survey") {
      st.pauseTimer -= dt;
      npc.pose = "idle";
      npc.animPhase += dt * 1.5;
      // Gently scan left & right while surveying the block
      npc.heading += Math.sin(npc.animPhase * 0.7) * dt * 0.45;
      if (st.pauseTimer <= 0) {
        st.phase = "walk";
        pickNextPatrolNode(npc, ctx);
      }
      return;
    }

    const targetNode = ctx.network.nodes[st.targetNodeId];
    if (!targetNode) {
      pickNextPatrolNode(npc, ctx);
      return;
    }

    const arrived = moveNpcToward(npc, targetNode.x, targetNode.z, st.walkSpeed, dt, ctx.colliders, ctx.network.authored ? 0.12 : 0.75, ctx.map);
    npc.pose = "walk";
    npc.animPhase += dt * (st.walkSpeed * 3.0);

    if (arrived) {
      st.prevNodeId = st.currentNodeId;
      st.currentNodeId = st.targetNodeId;
      if (targetNode.kind === "corner" && ctx.rng() < 0.55) {
        st.phase = "survey";
        st.pauseTimer = 2.8 + ctx.rng() * 3.5;
      } else {
        pickNextPatrolNode(npc, ctx);
      }
    }
  },
  onInterrupt() {},
});

function pickNextPatrolNode(npc, ctx) {
  const st = npc.routineState;
  const neighbors = ctx.network.getNeighbors(st.currentNodeId);
  const mainNeighbors = neighbors.filter((e) => {
    const node = ctx.network.nodes[e.to];
    return node && node.road === "main";
  });
  const pool = mainNeighbors.length > 0 ? mainNeighbors : neighbors;
  const forward = pool.filter((e) => e.to !== st.prevNodeId);
  const chosen = pickRandom(forward.length > 0 ? forward : pool, ctx.rng);
  if (chosen) st.targetNodeId = chosen.to;
}

// ---------------------------------------------------------------------------
// ROUTINE 3: Drive to Store & Buy Something (Car Claim -> Drive -> Shop -> Return)
// ---------------------------------------------------------------------------
registerRoutine({
  id: "drive_to_store",
  label: "Drive to Store",
  weight: 5,
  allowedPresets: CIVILIAN_PRESET_IDS,
  create(npc, ctx) {
    const store = ctx.pickDestinationPoi("store", npc.x, npc.z, 24);
    const vehicle = store ? ctx.claimAvailableVehicle(npc) : null;
    if (!vehicle || !store) {
      // Fallback gracefully to strolling if no car or store is available
      ctx.assignRoutine(npc, "stroll");
      return;
    }

    npc.vehicleId = vehicle.id;
    const homePause = npc.homePause === true;
    delete npc.homePause;
    npc.routineState = {
      phase: homePause ? "at_home" : "walk_to_car",
      targetPoi: store,
      homePos: { x: vehicle.x, z: vehicle.z, heading: vehicle.heading },
      route: [],
      routeIndex: 0,
      waitTimer: homePause ? 8 + ctx.rng() * 24 : 0,
      returningHome: false,
      stuckTimer: 0,
      walkSpeed: pickNpcWalkSpeed(npc.presetId, ctx.rng, 2.25),
    };
  },
  step(npc, dt, ctx) {
    const st = npc.routineState;
    const vehicle = ctx.getVehicleById(npc.vehicleId);

    // If vehicle disappeared, caught fire/exploded, or player took it, bail out & fall back safely
    if (
      !vehicle ||
      ctx.isVehicleDrivenByPlayer(vehicle.id) ||
      vehicle.damage?.exploded ||
      vehicle.damage?.stage === "burning"
    ) {
      if (npc.inVehicle && vehicle) {
        npc.x = vehicle.x - Math.cos(vehicle.heading) * 1.9;
        npc.z = vehicle.z + Math.sin(vehicle.heading) * 1.9;
        npc.reaction = {
          type: "panic",
          timer: 3.4,
          dirX: -Math.cos(vehicle.heading),
          dirZ: Math.sin(vehicle.heading),
        };
      }
      npc.inVehicle = false;
      ctx.releaseVehicle(npc);
      npc.vehicleId = null;
      ctx.assignRoutine(npc, "stroll");
      return;
    }

    // 1. Walk to claimed car's driver side
    if (st.phase === "walk_to_car") {
      const doorX = vehicle.x - Math.cos(vehicle.heading) * 1.35;
      const doorZ = vehicle.z + Math.sin(vehicle.heading) * 1.35;
      const arrived = moveNpcToward(npc, doorX, doorZ, st.walkSpeed, dt, ctx.colliders, 1.05, ctx.map);
      npc.pose = "walk";
      npc.animPhase += dt * (st.walkSpeed * 3.1);

      if (arrived) {
        npc.inVehicle = true;
        npc.x = vehicle.x;
        npc.z = vehicle.z;
        npc.heading = vehicle.heading;
        const destX = st.returningHome ? st.homePos.x : st.targetPoi.parkX;
        const destZ = st.returningHome ? st.homePos.z : st.targetPoi.parkZ;
        st.route = buildRoadRoute(vehicle.x, vehicle.z, destX, destZ, ctx.map);
        st.routeIndex = 0;
        st.stuckTimer = 0;
        st.phase = "drive";
      }
      return;
    }

    // 2. Drive vehicle along road waypoints toward destination
    if (st.phase === "drive") {
      npc.inVehicle = true;
      const wp = st.route[st.routeIndex];
      if (!wp) {
        vehicle.speed = 0;
        if (typeof vehicle.syncTransform === "function") vehicle.syncTransform();
        exitVehicleForDestination(npc, vehicle, st, ctx);
        return;
      }

      const dx = wp.x - vehicle.x;
      const dz = wp.z - vehicle.z;
      const d = Math.hypot(dx, dz);

      if (d < 2.2) {
        st.routeIndex++;
        if (st.routeIndex >= st.route.length) {
          vehicle.speed = 0;
          if (typeof vehicle.syncTransform === "function") vehicle.syncTransform();
          exitVehicleForDestination(npc, vehicle, st, ctx);
          return;
        }
      }

      const targetHeading = Math.atan2(dx, dz);
      const headingDiff = Math.abs(shortestAngle(vehicle.heading, targetHeading));
      const blocked = ctx.isRoadBlockedAhead(vehicle, npc.id);

      const massScale = (vehicle.spec?.mass ?? 1.2) >= 2.0 ? 0.78 : 0.92;
      const dmgMult = Number.isFinite(vehicle.speedMultiplier) ? Math.max(0.35, vehicle.speedMultiplier) : 1;
      let desiredSpeed = (wp.speedLimit || 7.6) * massScale * dmgMult;
      if (headingDiff > 0.65) desiredSpeed *= 0.55;
      if (st.routeIndex >= st.route.length - 1 && d < 7) desiredSpeed = Math.min(desiredSpeed, 4.0);
      if (blocked) desiredSpeed = 0;

      const accel = desiredSpeed > vehicle.speed ? 4.8 : 13.0;
      const maxDelta = accel * dt;
      if (vehicle.speed < desiredSpeed) {
        vehicle.speed = Math.min(desiredSpeed, vehicle.speed + maxDelta);
      } else {
        vehicle.speed = Math.max(desiredSpeed, vehicle.speed - maxDelta);
      }

      const prevX = vehicle.x;
      const prevZ = vehicle.z;
      if (vehicle.speed > 0.18) {
        const turnAlpha = Math.min(1, dt * (3.8 + Math.min(2.6, vehicle.speed * 0.26)));
        vehicle.heading = lerpAngle(vehicle.heading, targetHeading, turnAlpha);
        const step = vehicle.speed * dt;
        const nx = vehicle.x + Math.sin(vehicle.heading) * step;
        const nz = vehicle.z + Math.cos(vehicle.heading) * step;
        const resolved = resolveNpcCollisions(nx, nz, ctx.colliders, Math.min(1.5, vehicle.spec?.radius ?? 1.35));
        if (isOnLandOrBridge(resolved.x, resolved.z, 1.5, ctx.map)) {
          vehicle.x = resolved.x;
          vehicle.z = resolved.z;
        }
      }

      const moved = Math.hypot(vehicle.x - prevX, vehicle.z - prevZ);
      if (moved < 0.04 * dt * 60 && (blocked || desiredSpeed > 0.5)) {
        st.stuckTimer += dt;
        // Gently nudge laterally & skip stuck waypoint so NPC cars never stay wedged
        if (st.stuckTimer > 2.4) {
          st.stuckTimer = 0;
          const sideX = Math.cos(vehicle.heading) * 1.1;
          const sideZ = -Math.sin(vehicle.heading) * 1.1;
          if (isOnLandOrBridge(vehicle.x + sideX, vehicle.z + sideZ, 1.5, ctx.map)) {
            vehicle.x += sideX;
            vehicle.z += sideZ;
          }
          st.routeIndex = Math.min(st.route.length, st.routeIndex + 1);
        }
      } else {
        st.stuckTimer = Math.max(0, st.stuckTimer - dt);
      }

      if (typeof vehicle.syncTransform === "function") vehicle.syncTransform();
      npc.x = vehicle.x;
      npc.z = vehicle.z;
      npc.heading = vehicle.heading;
      return;
    }

    // 3. Walk from parked car to store entrance
    if (st.phase === "walk_to_store") {
      const arrived = moveNpcToward(
        npc,
        st.targetPoi.doorX,
        st.targetPoi.doorZ,
        st.walkSpeed,
        dt,
        ctx.colliders,
        0.95
      );
      npc.pose = "walk";
      npc.animPhase += dt * (st.walkSpeed * 3.1);

      if (arrived) {
        st.phase = "buying";
        st.waitTimer = 5.0 + ctx.rng() * 4.5;
        // Face the store building
        npc.heading = Math.atan2(st.targetPoi.x - npc.x, st.targetPoi.z - npc.z);
      }
      return;
    }

    // 4. Pause at store entrance ("buying something")
    if (st.phase === "buying") {
      st.waitTimer -= dt;
      npc.pose = "idle";
      npc.animPhase += dt * 1.8;

      if (st.waitTimer <= 0) {
        // After buying, head back to the car and either return home or pick another store
        st.returningHome = !st.returningHome;
        if (!st.returningHome) {
          const nextStore = ctx.pickDestinationPoi("store", npc.x, npc.z, 26, st.targetPoi.id);
          if (nextStore) st.targetPoi = nextStore;
        }
        st.phase = "walk_to_car";
      }
      return;
    }

    // 5. Brief rest at home before heading out on another errand
    if (st.phase === "at_home") {
      st.waitTimer -= dt;
      npc.pose = "idle";
      npc.animPhase += dt * 1.4;
      if (st.waitTimer <= 0) {
        const nextStore = ctx.pickDestinationPoi("store", npc.x, npc.z, 26, st.targetPoi?.id);
        if (nextStore) {
          st.targetPoi = nextStore;
          st.returningHome = false;
          st.phase = "walk_to_car";
        } else {
          ctx.releaseVehicle(npc);
          ctx.assignRoutine(npc, "stroll");
        }
      }
    }
  },
  onInterrupt(npc, event, ctx) {
    if (event?.type === "car_stolen") {
      const vehicle = ctx.getVehicleById(npc.vehicleId);
      if (npc.inVehicle && vehicle) {
        // Eject NPC safely next to driver door
        npc.x = vehicle.x - Math.cos(vehicle.heading) * 1.85;
        npc.z = vehicle.z + Math.sin(vehicle.heading) * 1.85;
      }
      npc.inVehicle = false;
      ctx.releaseVehicle(npc);
    }
  },
});

function exitVehicleForDestination(npc, vehicle, st, ctx) {
  npc.inVehicle = false;
  const exitX = vehicle.x - Math.cos(vehicle.heading) * 1.65;
  const exitZ = vehicle.z + Math.sin(vehicle.heading) * 1.65;
  const resolved = resolveNpcCollisions(exitX, exitZ, ctx.colliders, 0.45);
  npc.x = resolved.x;
  npc.z = resolved.z;

  if (st.returningHome) {
    st.phase = "at_home";
    st.waitTimer = 6.0 + ctx.rng() * 5.0;
  } else {
    st.phase = "walk_to_store";
  }
}

// ---------------------------------------------------------------------------
// NPC MANAGER
// ---------------------------------------------------------------------------
registerRoutine({id:"authored_population",label:"Authored population",weight:0,create(npc){npc.pose="idle";}});

export class NpcManager {
  constructor({
    pois = [],
    colliders = [],
    drivableVehicles = [],
    onRiderLaunch = null,
    authoredPopulationEnabled = true,
    seed = 2027,
    map = null,
  } = {}) {
    this.rng = makeRng(seed);
    this.map = map;
    this.onRiderLaunch = onRiderLaunch;
    this.network = createPedestrianNetwork(map, colliders);
    this.pois = pois;
    this.colliders = colliders;
    this.drivableVehicles = drivableVehicles;

    this.npcs = [];
    this.npcById = new Map();
    this.vehicleClaims = new Map(); // vehicleId -> npcId
    this.trafficDrivers = new Map();
    this.residentsSpawned = 0;
    this.nightWorkersSpawned = false;
    this._shelvedDaytimeNpcs = [];
    this.beachVacancies = [];
    this._seq = 0;
    this.authoredPopulation = authoredPopulationEnabled ? normalizePopulation(map?.population) : null;
    this.authoredPlan = planPopulation(this.authoredPopulation,(x,z,preset)=>this.populationSite(x,z,preset));
    // Resolve a seated anchor once against its actual model seat. Anchors
    // are placed on the clear approach, never inside the furniture collider.
    for(const spec of this.authoredPlan.people)if(spec.behavior==="sit"){
      const station=nearestAmbientBench(this.map,spec);
      if(station&&Math.hypot(spec.x-station.front.x,spec.z-station.front.z)<=.65)spec.seat=station;
    }
    this.authoredActors = new Map();
    this.wildlife = [];
    this.authoredNight = null;
    this.authoredRetry = 0;
  }

  /**
   * Spawns a balanced coastal island population covering all Phase 1 routines.
   */
  spawnDefaultPopulation({
    strollers = this.network.population,
    police = 3,
    drivers = 5,
  } = {}) {
    if (this.network.authored && !this.network.nodes.length) police = strollers = 0;
    // 1) Police officers patrolling the main commercial strip
    const mainNodes = this.network.nodes.filter((n) => n.road === "main");
    for (let i = 0; i < police; i++) {
      const node = mainNodes[Math.floor(((i + 0.5) / Math.max(1, police)) * mainNodes.length)]
        || this.network.nodes[0];
      const presetId = POLICE_PRESET_IDS[i % POLICE_PRESET_IDS.length];
      this.spawnNpc({
        presetId,
        routineId: "police_patrol",
        x: node ? node.x : 0,
        z: node ? node.z : getMainRoadZ(0, this.map) + 5.3,
      });
    }

    // 2) Motorists who claim parked cars and drive to stores to buy things
    for (let i = 0; i < drivers; i++) {
      const veh = this._findNearestUnclaimedVehicle(0, 0, i);
      const presetId = pickDriverPreset(veh, this.rng, CIVILIAN_PRESET_IDS);
      const spawnX = veh ? veh.x - Math.cos(veh.heading) * 2.2 : -6 + i * 6;
      const spawnZ = veh ? veh.z + Math.sin(veh.heading) * 2.2 : getMainRoadZ(0, this.map) + 5.3;
      this.spawnNpc({
        presetId,
        routineId: "drive_to_store",
        x: spawnX,
        z: spawnZ,
      });
    }

    // Authored people take priority within the existing civilian cap. A user
    // may explicitly place people even with the automatic road limit at zero.
    if(this.authoredPopulation){
      // The venue crowd comes out after dark, when the existing streets
      // already shelve 70% of civilian walkers. Do not drain daytime streets.
      const reserve=this.authoredPlan.people.filter(p=>!(p.id.startsWith("anchor:nightlife-")&&p.schedule==="night")).length;
      strollers=Math.min(strollers,Math.max(0,pedestrianSettings(this.map?.pedestrians,this.map?.roads?.paths).limit-reserve));
    }
    // Space walkers by sidewalk length, independent of how densely curves are sampled.
    const { nodes, authored, spawnNodes, weightedLength } = this.network;
    if (authored && !spawnNodes.length) return this.npcs;
    const nearSpawnNodes = nodes.filter(n => Math.abs(n.x + 6) < 42);
    let cursor = 0;
    for (let i = 0; i < strollers; i++) {
      let node;
      if (authored) {
        const distance = (i + 0.5) * weightedLength / strollers;
        while (cursor + 1 < spawnNodes.length && spawnNodes[cursor].spawnDistance < distance) cursor++;
        node = spawnNodes[cursor];
        if (this.npcs.some(n => dist2D(n.x, n.z, node.x, node.z) < 2)) continue;
      } else {
        node = pickRandom(i < 6 && nearSpawnNodes.length ? nearSpawnNodes : nodes, this.rng);
      }
      if(node&&this.authoredPopulation&&(hasHumanOverride(this.authoredPopulation,node.x,node.z)||
        this.authoredPlan.people.some(p=>Math.hypot(p.x-node.x,p.z-node.z)<2)))continue;
      const presetId = CIVILIAN_PRESET_IDS[(i + drivers) % CIVILIAN_PRESET_IDS.length];
      this.spawnNpc({
        presetId,
        routineId: "stroll",
        companionSlot: "town:" + i,
        x: authored ? node.x : node ? node.x + (this.rng() - 0.5) * 1.2 : 0,
        z: authored ? node.z : node ? node.z + (this.rng() - 0.5) * 1.2 : getMainRoadZ(0, this.map) + 5.3,
      });
    }

    return this.npcs;
  }

  // Separate from the street budget: beaches can exist on roadless islands.
  spawnBeachPopulation() {
    // Keep shorter unobstructed sandy stretches available for collectible placement.
    this.beachFindRoutes = beachRoutes(this.map, this.colliders, { minFrontage: 3 });
    let routes = this.beachFindRoutes.filter(route => route.at(-1).distance >= 10);
    // A painted human zone replaces automatic beach visitors as well as
    // sidewalk spawns. Keep continuous unpainted stretches, never bridge a gap.
    if(this.authoredPopulation&&Object.keys(this.authoredPopulation.humans).length){
      const outside=[];
      for(const route of routes){
        let stretch=[];
        const flush=()=>{if(stretch.length>=3&&stretch.at(-1).distance>=3)outside.push(stretch);stretch=[];};
        for(const p of route){
          if(hasHumanOverride(this.authoredPopulation,p.x,p.z)){flush();continue;}
          const prev=stretch.at(-1);
          stretch.push({...p,distance:prev?prev.distance+Math.hypot(p.x-prev.x,p.z-prev.z):0});
        }
        flush();
      }
      routes=outside;
    }
    let walkers = 0, joggers = 0;
    for (const route of routes) {
      const length = route.at(-1).distance;
      const count = Math.max(2, Math.ceil(length / 9));
      // Give each visitor a stretch of their own so passing traffic never
      // stacks up at the ends. A pocket beach always gets walkers first.
      let start = 0;
      for (let i = 0; i < count; i++) {
        let end = start;
        while (end < route.length - 1 && route[end].distance < length * (i + 1) / count) end++;
        const points = route.slice(start, end + 1);
        start = end + 1;
        const jogger = i % 4 === 2;
        // Keep the saved relationship key independent of the expanded wardrobe.
        const identity = jogger ? null : CLASSIC_BEACH_WALKERS[walkers % CLASSIC_BEACH_WALKERS.length];
        const presetId = jogger ? BEACH_JOGGERS[joggers++ % BEACH_JOGGERS.length]
          : BEACH_WALKERS[walkers++ % BEACH_WALKERS.length];
        this._spawnBeachVisitor(points, presetId, identity);
      }
    }
    return routes;
  }

  // Opt in after the room has seeded its normal street/beach population.
  // Client-only drivers and the map editor keep their original behavior.
  configureAmbientLife(beaches, buildingAnchors, doors,reuseCanonicalGeometry=false) {
    if (this.ambientLife) return this.ambientLife;
    const habitats = roomAmbientHabitats({
      map:this.map, colliders:this.colliders, buildingAnchors, doors, beaches,
      population:this.authoredPopulation, authoredPeople:this.authoredPlan.people,
    },reuseCanonicalGeometry);
    this.ambientLife = createAmbientLife(habitats,this.npcs,{regionId:this.map?.regionId});
    return this.ambientLife;
  }

  _spawnBeachVisitor(points, presetId, identity) {
    if(points.length<3)return;
    const index = 1 + Math.floor(this.rng() * (points.length - 2));
    const direction = this.rng() < .5 ? -1 : 1;
    const { x, z } = points[index];
    const anchor = points[0];
    const companionSlot = "shore:" + anchor.x.toFixed(2) + "," + anchor.z.toFixed(2);
    if(this.authoredPlan.people.some(p=>Math.hypot(p.x-x,p.z-z)<2))return;
    const npc = this.spawnNpc({ presetId, routineId: "beach", x, z, companionSlot, companionPresetId: identity });
    const next = index + direction;
    const jogger = BEACH_JOGGERS.includes(presetId);
    npc.routineState = { points, identity, next, direction, jogger, running: jogger, walkSpeed: pickNpcWalkSpeed(presetId, this.rng, 1.25) };
    npc.heading = Math.atan2(points[next].x - x, points[next].z - z);
    npc.pose = jogger ? "run" : "walk";
  }

  spawnNpc({ presetId, routineId = "stroll", x = 0, z = 0, homePause = false, vehicleId = null, allowWater = false, companionSlot = null, companionPresetId = null } = {}) {
    // Never load an NPC into water (map edits can strand authored or
    // vehicle-relative spawn points): relocate to a random street.
    // allowWater is only for a shot-down boat rider's body.
    if (!allowWater && !isOnLandOrBridge(x, z, 0.4, this.map)) {
      const street = getRandomRoadsideSpawn(this.rng, this.map);
      x = street.x;
      z = street.z;
    }
    const id = `npc_${++this._seq}`;
    const npc = {
      id,
      presetId: presetId || pickRandom(CIVILIAN_PRESET_IDS, this.rng),
      routineId,
      routineState: {},
      x,
      z,
      heading: this.rng() * Math.PI * 2,
      pose: "idle",
      animPhase: this.rng() * 10,
      inVehicle: false,
      vehicleId,
      reaction: null, // { type: "dodge" | "panic", timer, dirX, dirZ }
      homePause,
    };
    const companion = companionForCivilian(this.map,companionSlot,companionPresetId ?? npc.presetId);
    if (companion) {
      npc.companionId = companion.id;
      npc.civilianCompanion = true;
      npc.displayName = companion.name;
      npc.companionHome = {x,z,heading:npc.heading};
      npc.jobId = companion.jobId;
    } else {
      npc.jobId = npcJobIdForActor(npc);
    }
    this.npcs.push(npc);
    this.npcById.set(id, npc);
    this._assignRoutine(npc, routineId);
    return npc;
  }

  populationSite(x,z,preset) {
    if(!(preset==="wildlife_alligator"||isOnLandOrBridge(x,z,.4,this.map)))return false;
    // Human placements use the real oriented building body, rather than
    // the generic pedestrian's conservative whole-lot AABB. This is what
    // lets an authored actor use a real porch or clear venue apron.
    if(!isWildlife(preset))return canPlayerMoveTo(x,z,this.colliders,[],.45,.35,{map:this.map});
    const p=resolveNpcCollisions(x,z,this.colliders,.75);
    return Math.hypot(p.x-x,p.z-z)<.08;
  }

  syncAuthoredPopulation(night, observers = [], force = false) {
    if(!this.authoredPopulation)return;
    const changed=this.authoredNight!==night;
    if(!changed&&!force)return;
    this.authoredNight=night;
    for(const spec of [...this.authoredPlan.people,...this.authoredPlan.wildlife]){
      const old=this.authoredActors.get(spec.id);
      const animal=isWildlife(spec.preset);
      const exists=old&&(animal?this.wildlife.includes(old):this.npcById.has(old.id));
      if(!activePopulationSchedule(spec.schedule,night)){
        if(exists){
          if(animal)this.wildlife.splice(this.wildlife.indexOf(old),1);
          else{this.npcById.delete(old.id);const i=this.npcs.indexOf(old);if(i>=0)this.npcs.splice(i,1);}
        }
        this.authoredActors.delete(spec.id);continue;
      }
      if(exists)continue;
      // A casualty does not pop back into sight; initial/scheduled spawns
      // are allowed, replacement waits until observers leave.
      if(old&&observers.some(o=>Math.hypot(o.x-spec.x,o.z-spec.z)<52))continue;
      const npc=animal?{id:"wildlife:"+spec.id,presetId:spec.preset,x:spec.x,z:spec.z,heading:spec.heading,pose:"idle",animPhase:0}
        :this.spawnNpc({presetId:spec.preset,routineId:"authored_population",x:spec.x,z:spec.z});
      npc.heading=spec.heading;
      npc.authoredPopulation=spec;
      npc.routineState={wait:1.5};
      if(!animal && spec.seat){
        npc.x=spec.seat.seat.x;npc.z=spec.seat.seat.z;npc.heading=spec.seat.heading;
        npc.pose="life:breaktime.seated";npc.animPhase=BENCH_SETTLE_SECONDS+this.rng()*7;
        npc.routineState.seated=true;
      }else if(!animal&&spec.behavior==="chat")npc.pose="life:gossip";
      else if(!animal&&spec.behavior==="smoke")npc.pose="life:smoke";
      if(animal)this.wildlife.push(npc);
      this.authoredActors.set(spec.id,npc);
    }
  }

  moveAuthoredToward(npc,x,z,dt){
    const dx=x-npc.x,dz=z-npc.z,d=Math.hypot(dx,dz);
    if(d<.03)return;
    const step=Math.min(d,dt*1.05),px=npc.x+dx/d*step,pz=npc.z+dz/d*step;
    if(!this.populationSite(px,pz,npc.presetId))return;
    npc.x=px;npc.z=pz;npc.heading=lerpAngle(npc.heading,Math.atan2(dx,dz),Math.min(1,dt*8));
  }

  stepAuthored(npc,dt,animal=false){
    const spec=npc.authoredPopulation;
    if(!spec)return;
    const st=npc.routineState, b=spec.bounds;
    if(!animal&&spec.behavior==="sit"&&spec.seat){
      const station=spec.seat, seat=station.seat;
      if(st.seated&&Math.hypot(npc.x-seat.x,npc.z-seat.z)>.22){st.seated=false;st.settle=0;}
      if(st.seated){npc.heading=station.heading;npc.pose="life:breaktime.seated";npc.animPhase+=dt;return;}
      if(!st.settle&&Math.hypot(npc.x-spec.x,npc.z-spec.z)>.18){
        this.moveAuthoredToward(npc,spec.x,spec.z,dt);npc.pose="walk";npc.animPhase+=dt*3;return;
      }
      st.settle=Math.min(BENCH_SETTLE_SECONDS,(st.settle??0)+dt);
      const t=st.settle/BENCH_SETTLE_SECONDS, blend=t*t*(3-2*t);
      npc.x=station.front.x+(seat.x-station.front.x)*blend;
      npc.z=station.front.z+(seat.z-station.front.z)*blend;
      npc.heading=station.heading;npc.pose="life:breaktime.seated";npc.animPhase=st.settle;
      st.seated=t>=1;return;
    }
    const stand=spec.behavior!=="wander";
    // Return toward the anchor after a normal human dodge/panic reaction.
    if(stand){
      if(!animal&&Math.hypot(npc.x-spec.x,npc.z-spec.z)>.18){
        this.moveAuthoredToward(npc,spec.x,spec.z,dt);npc.pose="walk";
      }else{
        npc.heading=spec.heading;
        if(!animal&&spec.behavior==="chat"){
          npc.pose=Math.floor((npc.animPhase+spec.heading*2)/5)%2?"life:gossip.listen":"life:gossip";
        }else if(!animal&&spec.behavior==="smoke")npc.pose="life:smoke";
        else npc.pose="idle";
      }
      npc.animPhase+=dt*(npc.pose.startsWith("life:")?1:3);return;
    }
    st.wait=Math.max(0,(st.wait??0)-dt);
    if(st.wait>0){npc.pose="idle";npc.animPhase+=dt;return;}
    if(!Number.isFinite(st.tx)||Math.hypot(npc.x-st.tx,npc.z-st.tz)<.45){
      delete st.tx;delete st.tz;
      for(let i=0;i<8;i++){
        const x=b.x+(this.rng()-.5)*b.half*1.7,z=b.z+(this.rng()-.5)*b.half*1.7;
        if(this.populationSite(x,z,spec.preset)){st.tx=x;st.tz=z;break;}
      }
      st.wait=1+this.rng()*3;
      npc.pose="idle";return;
    }
    const speed=animal?WILDLIFE[spec.preset].speed:1.35;
    const dx=st.tx-npc.x,dz=st.tz-npc.z,d=Math.hypot(dx,dz),step=Math.min(d,speed*dt);
    const x=npc.x+dx/d*step,z=npc.z+dz/d*step;
    // Avoid dry-land actors entering water, large obstacles or leaving their cell.
    if(!this.populationSite(x,z,spec.preset)){delete st.tx;delete st.tz;st.wait=.8;npc.pose="idle";return;}
    npc.heading=lerpAngle(npc.heading,Math.atan2(dx,dz),Math.min(1,dt*8));
    npc.x=x;npc.z=z;npc.pose="walk";npc.animPhase+=dt*3;
  }

  syncDrivers(playerVehicleId, entering = false) {
    const traffic = new Set();
    for (const vehicle of this.drivableVehicles) {
      if (vehicle.netState !== "traffic") {
        vehicle.ownerEjected = false;
        vehicle.ownerEjectedAt = 0;
      } else if (vehicle.ownerEjected && vehicle.id !== playerVehicleId &&
                 vehicle.ownerEjectedAt && Date.now() - vehicle.ownerEjectedAt > 1500) {
        // Clear stale hijack ejection if the server kept the vehicle in traffic (e.g. failed enter).
        vehicle.ownerEjected = false;
        vehicle.ownerEjectedAt = 0;
      }
      const isFallen = Math.abs(vehicle.fallAngle || 0) > 0.15 || Math.abs(vehicle.fallTarget || 0) > 0.15;
      const waterPilot = (vehicle.spec?.category ?? vehicle.category) === "watercraft" &&
        vehicle.netState === "traffic";
      if (vehicle.id === playerVehicleId || vehicle.driverNetId || vehicle.damage?.exploded ||
          vehicle.damage?.stage === "burning" || vehicle.netState === "wrecked" ||
          (waterPilot && vehicle.riderDead) || isFallen || (!waterPilot && !isNpcDriveableVehicle(vehicle))) continue;

      // Traffic already moves on the server. Its occupant only follows the seat.
      if (vehicle.netState === "traffic" && !vehicle.ownerEjected) {
        traffic.add(vehicle.id);
        let npc = this.trafficDrivers.get(vehicle.id);
        if (!npc) {
          const police = isPoliceVehicle(vehicle.carId ?? vehicle.spec?.id ?? vehicle.modelId);
          npc = this.spawnNpc({
            presetId: police
              ? pickRandom(POLICE_PRESET_IDS, this.rng)
              : pickDriverPreset(vehicle, waterPilot && Number.isInteger(vehicle.netId)
                ? () => (Math.imul(vehicle.netId, 2654435761) >>> 0) / 4294967296
                : this.rng, CIVILIAN_PRESET_IDS),
            routineId: "traffic_driver", x: vehicle.x, z: vehicle.z, allowWater: waterPilot,
          });
          this.trafficDrivers.set(vehicle.id, npc);
          this.vehicleClaims.set(vehicle.id, npc.id);
        }
        npc.inVehicle = true;
        npc.vehicleId = vehicle.id;
        npc.x = vehicle.x;
        npc.z = vehicle.z;
        npc.heading = vehicle.heading;
        continue;
      }

      // A resident who loses a car stays in the population as a pedestrian.
      if (this.residentsSpawned >= 4 || vehicle.netState !== "parked" ||
          this.vehicleClaims.has(vehicle.id) || !this.pois.some(p => p.kind === "store")) continue;
      this.residentsSpawned++;
      this.spawnNpc({
        presetId: pickDriverPreset(vehicle, this.rng, CIVILIAN_PRESET_IDS),
        routineId: "drive_to_store",
        vehicleId: vehicle.id,
        x: vehicle.x - Math.cos(vehicle.heading) * 2.2,
        z: vehicle.z + Math.sin(vehicle.heading) * 2.2,
        homePause: true,
      });
    }
    for (const [id, npc] of this.trafficDrivers) {
      // The server can transfer control before the local boarding animation ends.
      if (entering && id === playerVehicleId) continue;
      if (traffic.has(id)) continue;
      const veh = this.drivableVehicles.find((v) => v.id === id);
      if (veh?.riderDead || veh?.damage?.exploded || veh?.netState === "wrecked") {
        // A wreck's launch is not a rider ejection. Remove the seat occupant.
      } else if (veh && (Math.abs(veh.fallAngle || 0) > 0.15 || (veh.bounceY || 0) > 0.05)) {
        const vx = veh.bumpVx || Math.sin(veh.heading || 0);
        const vz = veh.bumpVz || Math.cos(veh.heading || 0);
        const spd = Math.max(8, Math.hypot(veh.bumpVx || 0, veh.bumpVz || 0));
        this.ejectRiderFromCrash(id, vx, vz, spd);
        continue;
      }
      this.trafficDrivers.delete(id);
      this.vehicleClaims.delete(id);
      this.npcById.delete(npc.id);
      const idx = this.npcs.indexOf(npc);
      if (idx !== -1) this.npcs.splice(idx, 1);
    }
  }

  /**
   * Returns true if this vehicle is currently being actively driven by an NPC.
   */
  isVehicleControlledByNpc(vehicleId) {
    const ownerId = this.vehicleClaims.get(vehicleId);
    if (!ownerId) return false;
    const npc = this.npcById.get(ownerId);
    return Boolean(npc && npc.inVehicle && npc.vehicleId === vehicleId);
  }

  /**
   * Call this when the player enters/hijacks any vehicle.
   * If an NPC owns or is driving that vehicle, they react in panic!
   */
  notifyVehicleStolen(vehicleId, thiefPos = null, mountSide = null) {
    const ownerId = this.vehicleClaims.get(vehicleId);
    if (!ownerId) return null;
    const npc = this.npcById.get(ownerId);
    if (!npc) {
      this.vehicleClaims.delete(vehicleId);
      return null;
    }

    const wasInVehicle = npc.inVehicle;
    const vehicle = this.drivableVehicles.find((v) => v.id === vehicleId);
    if ((vehicle?.spec?.category ?? vehicle?.category) === "watercraft" &&
        this.trafficDrivers.get(vehicleId) === npc) {
      // The room can show the same pilot going overboard, but they must not
      // enter the active pedestrian AI/combat population in open water.
      this.trafficDrivers.delete(vehicleId);
      this.vehicleClaims.delete(vehicleId);
      this.npcById.delete(npc.id);
      const index = this.npcs.indexOf(npc);
      if (index !== -1) this.npcs.splice(index, 1);
      const overboard = wasInVehicle && makeBoatOverboard(vehicle, thiefPos, this.map, this.colliders);
      return overboard ? { ...npc, ...overboard, inVehicle: false, vehicleId: null, pose: "swim_idle" } : null;
    }
    const routine = ROUTINE_REGISTRY.get(npc.routineId);
    const ctx = this._makeContext(null, []);
    if (this.trafficDrivers.delete(vehicleId)) {
      if (vehicle) {
        vehicle.ownerEjected = true;
        vehicle.ownerEjectedAt = Date.now();
      }
      npc.inVehicle = false;
      ctx.releaseVehicle(npc);
    }
    if (routine && typeof routine.onInterrupt === "function") {
      routine.onInterrupt(npc, { type: "car_stolen", vehicleId, thiefPos }, ctx);
    }

    if (wasInVehicle && vehicle) {
      const h = vehicle.heading || 0;
      const id = vehicle.carId ?? vehicle.spec?.id ?? vehicle.modelId;
      let side = -1; // Cars: owner falls through the passenger side.
      if (TWO_WHEEL_VEHICLE_IDS.has(id) && thiefPos) {
        const dx = thiefPos.x - vehicle.x;
        const dz = thiefPos.z - vehicle.z;
        const localX = dx * Math.cos(h) - dz * Math.sin(h);
        side = -(mountSide ?? (localX >= 0 ? 1 : -1));
      }
      const dirX = Math.cos(h) * side;
      const dirZ = -Math.sin(h) * side;
      const distance = (vehicle.halfW ?? 0.85) + 1.25;
      const landing = resolveNpcCollisions(
        vehicle.x + dirX * distance, vehicle.z + dirZ * distance, this.colliders
      );
      npc.x = landing.x;
      npc.z = landing.z;
      npc.heading = h;
      npc.ejection = createEjection(vehicle, npc, vehicle.speed || 0, "speed", Math.atan2(dirX, dirZ));
      npc.pose = "eject";
      if (isPoliceVehicle(id)) {
        npc.reaction = null;
        this._assignRoutine(npc, "police_patrol");
        return npc;
      }
      // Start in the running phase as soon as the owner gets back up.
      npc.reaction = { type: "panic", timer: 1.8, dirX, dirZ, resumeStroll: true };
      this._assignRoutine(npc, "stroll");
      return npc;
    }

    const dx = thiefPos ? npc.x - thiefPos.x : Math.cos(npc.heading);
    const dz = thiefPos ? npc.z - thiefPos.z : Math.sin(npc.heading);
    const len = Math.hypot(dx, dz) || 1;

    npc.reaction = {
      type: "panic",
      timer: 3.6,
      dirX: dx / len,
      dirZ: dz / len,
    };

    // After panicking, fall back to walking on foot
    this._assignRoutine(npc, "stroll");
    return npc;
  }

  /**
   * Detaches an NPC rider from a crashed bike and sends them flying through the air
   * with their hands up in despair before they scramble away in panic.
   */
  ejectRiderFromCrash(vehicleId, impactDirX = 1, impactDirZ = 0, impactSpeed = 12) {
    const ownerId = this.vehicleClaims.get(vehicleId);
    const npc = ownerId ? this.npcById.get(ownerId) : this.trafficDrivers.get(vehicleId);
    if (!npc || !npc.inVehicle) return null;

    const vehicle = this.drivableVehicles.find((v) => v.id === vehicleId);
    const ctx = this._makeContext(null, []);
    this.trafficDrivers.delete(vehicleId);
    if (vehicle) {
      vehicle.ownerEjected = true;
      vehicle.ownerEjectedAt = Date.now();
    }
    npc.inVehicle = false;
    ctx.releaseVehicle(npc);
    npc.vehicleId = null;

    const len = Math.hypot(impactDirX, impactDirZ) || 1;
    const dirX = impactDirX / len;
    const dirZ = impactDirZ / len;
    const flyDist = Math.max(4.5, Math.min(11.5, 3.5 + impactSpeed * 0.45));
    const originX = vehicle ? vehicle.x : npc.x;
    const originZ = vehicle ? vehicle.z : npc.z;
    const landing = resolveNpcCollisions(
      originX + dirX * flyDist,
      originZ + dirZ * flyDist,
      this.colliders
    );

    npc.x = landing.x;
    npc.z = landing.z;
    npc.heading = Math.atan2(dirX, dirZ);
    npc.ejection = createEjection(
      vehicle || { x: originX, z: originZ, heading: npc.heading },
      npc,
      impactSpeed,
      "bike_crash",
      npc.heading
    );
    npc.pose = "panic";
    npc.reaction = { type: "panic", timer: 4.5, dirX, dirZ, resumeStroll: true };
    this._assignRoutine(npc, "stroll");
    this.onRiderLaunch?.(npc, vehicle, originX, originZ);
    return npc;
  }

  /**
   * Main simulation tick.
   */
  update(dt, { player = null, players = null, trafficVehicles = [], activePlayerVehicleId = null, onNpcHit = null, onNpcDodge = null, onNightWorkerLine = null, fixedTrafficPositions = false, worldTime, onAmbientLifeLine } = {}) {
    if (!dt || dt <= 0) return;
    const observers = Array.isArray(players) ? players : player ? [player] : [];

    if(this.authoredPopulation){
      this.authoredRetry+=dt;
      if(this.authoredRetry>=1){this.authoredRetry=0;this.syncAuthoredPopulation(this.authoredNight??false,observers,true);}
      for(const animal of this.wildlife)this.stepAuthored(animal,dt,true);
    }

    // Repopulate a vacated stretch once it is out of view for everyone (daytime only).
    if (!this.nightWorkersSpawned) {
      for (let i = this.beachVacancies.length - 1; i >= 0; i--) {
        const { points, presetId, identity } = this.beachVacancies[i];
        if (observers.some(p => points.some(q => dist2D(p.x, p.z, q.x, q.z) < 68))) continue;
        this._spawnBeachVisitor(points, presetId, identity);
        this.beachVacancies.splice(i, 1);
      }
    }

    const movingVehicles = [];
    for (const v of this.drivableVehicles) {
      if (Math.abs(v.speed || 0) > 2.2) {
        movingVehicles.push(v);
      }
    }
    for (const tv of trafficVehicles) {
      if (Math.abs(tv.speed || 0) > 2.2) {
        movingVehicles.push(tv);
      }
    }

    const candidates = fixedTrafficPositions && !this.drivableVehicles.length && this.npcs.length >= 64
      ? createFixedNpcTrafficCandidates(movingVehicles, DODGE_DISTANCE) : null;
    const ctx = this._makeContext(activePlayerVehicleId, trafficVehicles, player, observers, onNightWorkerLine);
    const ambientLife = this.ambientLife;
    ambientLife?.tick(dt, { npcs:this.npcs, observers, traffic:trafficVehicles, worldTime,
      lookup:ctx.getNpcById });

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];

      if (npc.dispatched || npc.companionClaim) continue;
      if (npc.routineId === "traffic_driver" ||
          (npc.inVehicle && player?.isEnteringVehicle && npc.vehicleId === player.vehicle?.id)) {
        npc.animPhase += dt * 4;
        continue;
      }

      if (npc.ejection) {
        const e = npc.ejection;
        e.t += dt;
        if (e.t < e.cfg.dur) continue;
        npc.heading = e.endHeading;
        npc.ejection = null;
      }

      if (npc.dead) {
        npc.deadTimer = (npc.deadTimer || 0) + dt;
        const farFromAll =
          observers.length === 0 ||
          observers.every((obs) => Math.hypot(obs.x - npc.x, obs.z - npc.z) > 48);
        if ((npc.deadTimer >= 10 && farFromAll) || npc.deadTimer >= 28) {
          if (npc.routineId === "beach") {
            this.beachVacancies.push({
              points: npc.routineState.points,
              identity: npc.routineState.identity,
              presetId: npc._dayPresetId || npc.presetId,
            });
          }
          this.npcById.delete(npc.id);
          if (npc.vehicleId && this.vehicleClaims.get(npc.vehicleId) === npc.id) {
            this.vehicleClaims.delete(npc.vehicleId);
          }
          if (npc.vehicleId && this.trafficDrivers.get(npc.vehicleId) === npc) {
            this.trafficDrivers.delete(npc.vehicleId);
          }
          this.npcs.splice(i, 1);
          i--;
        }
        continue;
      }

      if (npc.hitCooldown > 0) {
        npc.hitCooldown = Math.max(0, npc.hitCooldown - dt);
      }

      const nearbyMoving = candidates && !npc.inVehicle ? candidates(npc.x, npc.z) : movingVehicles;

      // 1) Check vehicle-to-NPC impact (running over NPCs)
      if (!npc.inVehicle && (!npc.hitCooldown || npc.hitCooldown <= 0)) {
        if (this._checkVehicleImpact(npc, nearbyMoving, onNpcHit)) {
          ambientLife?.interrupt(npc,npc.dead);
          ambientLife?.markDisplaced(npc);
          continue;
        }
      }

      // 2) Check reactive near-miss dodge for on-foot NPCs
      if (!npc.inVehicle && !npc.reaction) {
        this._checkVehicleDodge(npc, nearbyMoving, dt, ctx, onNpcDodge);
      } else if (npc.inVehicle || npc.reaction.type !== "dodge") {
        npc.dodgeAttempt = null;
      }

      // Beach visitors handle threats along the shore in their routine.
      if (npc.reaction) {
        ambientLife?.interrupt(npc);
        ambientLife?.markDisplaced(npc);
      }
      if (npc.reaction && npc.routineId !== "beach") {
        this._stepReaction(npc, dt);
        continue;
      }

      if (stepCivilianApproach(npc,dt,ctx)) {
        ambientLife?.interrupt(npc);
        continue;
      }
      if (!npc.reaction && !npc.routineState?.talkTimer &&
          ambientLife?.step(npc,dt,observers,onAmbientLifeLine)) continue;

      // 3) Step assigned routine
      if(npc.authoredPopulation){this.stepAuthored(npc,dt);continue;}
      const routine = ROUTINE_REGISTRY.get(npc.routineId);
      if (routine && typeof routine.step === "function") {
        routine.step(npc, dt, ctx);
      }

      if (npc.routineState?.shouldDespawn) {
        this.npcById.delete(npc.id);
        this.npcs.splice(i, 1);
        i--;
        continue;
      }

      // 4) Gentle personal-space separation from on-foot player
      if (!npc.inVehicle && player && !player.isInVehicle) {
        const dx = npc.x - player.x;
        const dz = npc.z - player.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.85) {
          const push = (0.85 - d) * 0.5;
          npc.x += (dx / d) * push;
          npc.z += (dz / d) * push;
        }
      }
    }
  }

  _checkVehicleImpact(npc, movingVehicles, onNpcHit) {
    for (let i = 0; i < movingVehicles.length; i++) {
      const v = movingVehicles[i];
      // Ambient and coasting vehicles can prompt a dodge but cannot inflict damage.
      const state = v.netState ?? v.state;
      if (state != null && state !== VEHICLE_STATE.DRIVEN) continue;
      const spd = Math.abs(v.speed || 0);
      if (spd <= 2.2) continue;

      const dx = npc.x - v.x;
      const dz = npc.z - v.z;
      const maxRange = (v.spec?.radius ?? 2.2) + 1.5;
      if (dx * dx + dz * dz > maxRange * maxRange) continue;

      const fwdX = Math.sin(v.heading);
      const fwdZ = Math.cos(v.heading);
      const rightX = Math.cos(v.heading);
      const rightZ = -Math.sin(v.heading);

      const forwardDist = dx * fwdX + dz * fwdZ;
      const lateralDist = dx * rightX + dz * rightZ;

      const halfW = (v.spec?.width ? v.spec.width * 0.5 : (v.spec?.radius ? v.spec.radius * 0.7 : 0.95)) + 0.25;
      const halfL = (v.spec?.length ? v.spec.length * 0.5 : (v.spec?.radius ? v.spec.radius * 1.35 : 1.95)) + 0.25;

      if (Math.abs(forwardDist) <= halfL && Math.abs(lateralDist) <= halfW) {
        const damage = spd >= 6.5 ? 100 : Math.max(15, Math.round((spd - 1.5) * 18));
        npc.hp = (npc.hp ?? 100) - damage;
        const killed = npc.hp <= 0;

        const travelSign = (v.speed || 0) >= 0 ? 1 : -1;
        const sideSign = lateralDist >= 0 ? 1 : -1;
        const rawPushX = fwdX * travelSign * 0.6 + rightX * sideSign * 0.8;
        const rawPushZ = fwdZ * travelSign * 0.6 + rightZ * sideSign * 0.8;
        const pushLen = Math.hypot(rawPushX, rawPushZ) || 1;
        const pushDirX = rawPushX / pushLen;
        const pushDirZ = rawPushZ / pushLen;

        const kb = Math.min(2.2, 0.7 + spd * 0.12);
        const nx = npc.x + pushDirX * kb;
        const nz = npc.z + pushDirZ * kb;
        const resolved = resolveNpcCollisions(nx, nz, this.colliders, 0.42);
        if (isOnLandOrBridge(resolved.x, resolved.z, 1.2, this.map)) {
          npc.x = resolved.x;
          npc.z = resolved.z;
        }

        if (killed) {
          npc.hp = 0;
          npc.dead = true;
          npc.reaction = null;
          npc.respawnTimer = 15;
        } else {
          npc.hitCooldown = 0.45;
          npc.reaction = {
            type: "panic",
            timer: 3.5,
            dirX: pushDirX,
            dirZ: pushDirZ,
          };
        }

        if (typeof onNpcHit === "function") {
          onNpcHit({ npc, vehicle: v, killed, damage, speed: spd });
        }
        return true;
      }
    }
    return false;
  }

  _checkVehicleDodge(npc, movingVehicles, dt, ctx, onNpcDodge) {
    for (const v of movingVehicles) {
      const dx = npc.x - v.x;
      const dz = npc.z - v.z;
      if (dx * dx + dz * dz > DODGE_DISTANCE ** 2) continue;

      const fwdX = Math.sin(v.heading);
      const fwdZ = Math.cos(v.heading);
      const forwardDist = dx * fwdX + dz * fwdZ;
      if (forwardDist * v.speed <= 0) continue;
      const lateralDist = dx * fwdZ - dz * fwdX;
      if (Math.abs(lateralDist) > DODGE_HALF_WIDTH) continue;

      // Roll once per approach. Keep failed and completed attempts until the car passes.
      const vehicleId = v.netId ?? v.id ?? v;
      if (npc.dodgeAttempt?.vehicleId !== vehicleId) {
        npc.dodgeAttempt = {
          vehicleId,
          delay: this.rng() < DODGE_CHANCE ? DODGE_DELAY : null,
        };
        return;
      }
      const attempt = npc.dodgeAttempt;
      if (attempt.delay == null) return;
      attempt.delay -= dt;
      if (attempt.delay > Number.EPSILON) return;
      attempt.delay = null;

      const side = lateralDist >= 0 ? 1 : -1;
      const routine = ROUTINE_REGISTRY.get(npc.routineId);
      routine?.onInterrupt?.(npc, { type: "dodge", vehicleId }, ctx);
      npc.reaction = {
        type: "dodge",
        timer: 1.05,
        dirX: fwdZ * side,
        dirZ: -fwdX * side,
      };
      onNpcDodge?.(npc, v);
      return;
    }
    npc.dodgeAttempt = null;
  }

  _stepReaction(npc, dt) {
    const r = npc.reaction;
    r.timer -= dt;

    if (r.type === "dodge") {
      const speed = 4.6;
      const nx = npc.x + r.dirX * speed * dt;
      const nz = npc.z + r.dirZ * speed * dt;
      const resolved = resolveNpcCollisions(nx, nz, this.colliders, 0.42);
      if (isOnLandOrBridge(resolved.x, resolved.z, 1.2, this.map)) {
        npc.x = resolved.x;
        npc.z = resolved.z;
      }
      npc.heading = lerpAngle(npc.heading, Math.atan2(r.dirX, r.dirZ), dt * 14);
      npc.pose = "dodge";
      npc.animPhase += dt * 11.5;
    } else if (r.type === "panic") {
      // First half: wave arms in panic; second half: jog away
      npc.pose = r.timer > 1.8 ? "panic" : "run";
      npc.animPhase += dt * (r.timer > 1.8 ? 5.5 : 10.5);
      if (r.timer <= 1.8) {
        const speed = 3.8;
        const nx = npc.x + r.dirX * speed * dt;
        const nz = npc.z + r.dirZ * speed * dt;
        const resolved = resolveNpcCollisions(nx, nz, this.colliders, 0.42);
        if (isOnLandOrBridge(resolved.x, resolved.z, 1.2, this.map)) {
          npc.x = resolved.x;
          npc.z = resolved.z;
        }
        npc.heading = lerpAngle(npc.heading, Math.atan2(r.dirX, r.dirZ), dt * 10);
      }
    }

    if (r.timer <= 0) {
      npc.reaction = null;
      if (r.resumeStroll) this._assignRoutine(npc, "stroll");
      if (this.network.authored && (npc.routineId === "stroll" || npc.routineId === "police_patrol")) {
        // Rejoin the nearest curb after a dodge instead of cutting back across a block.
        const node = this.network.findNearestNode(npc.x, npc.z);
        if (node) {
          const st = npc.routineState;
          st.targetNodeId = node.id;
        }
      }
    }
  }

  _assignRoutine(npc, routineId) {
    npc.routineId = routineId;
    npc.routineState = {};
    const routine = ROUTINE_REGISTRY.get(routineId);
    if (routine && typeof routine.create === "function") {
      routine.create(npc, this._makeContext(null, []));
    }
  }

  syncNightWorkers(isNight, observers = []) {
    const activeObservers = Array.isArray(observers) ? observers.filter(Boolean) : [];
    this.syncAuthoredPopulation(isNight,activeObservers);
    if (isNight) {
      if (this.nightWorkersSpawned) return 0;

      // Drop any lingering dawn walk-off workers before spawning fresh night shifts.
      for (let i = this.npcs.length - 1; i >= 0; i--) {
        if (this.npcs[i].nightWorker && !this.npcs[i].companionClaim) {
          this.npcById.delete(this.npcs[i].id);
          this.npcs.splice(i, 1);
        }
      }

      // 1) Reduce the regular civilian population to 30% (excluding night
      // workers, police patrols, and seated traffic drivers). Prioritize
      // shady-looking NPCs and temporarily swap any remaining normal/daytime
      // presets (e.g. beach_aunt) to shady presets.
      const civilians = [];
      for (const npc of this.npcs) {
        if (npc.authoredPopulation || npc.nightWorker || npc.dead || npc.routineId === "police_patrol" || npc.routineId === "traffic_driver") {
          continue;
        }
        civilians.push(npc);
      }
      if (civilians.length > 0) {
        const keepCount = Math.max(1, Math.round(civilians.length * NIGHT_CROWD_RATIO));
        // Party members are already here; never shelve them at sunset.
        // Otherwise retain the existing night crowd ordering and budget.
        const claimed = civilians.filter(n=>n.companionClaim);
        const lateResidents = new Set(this.ambientLife?.nightResidents());
        const prioritized = [...new Set([...claimed, ...civilians.filter(n=>lateResidents.has(n.id)),
          ...civilians.filter((n) => isShadyNightPreset(n.presetId)), ...civilians])];
        const keepSet = new Set(prioritized.slice(0, Math.max(keepCount,claimed.length)));
        let shadyIdx = 0;
        for (let i = this.npcs.length - 1; i >= 0; i--) {
          const npc = this.npcs[i];
          if (npc.authoredPopulation || npc.nightWorker || npc.dead || npc.routineId === "police_patrol" || npc.routineId === "traffic_driver") {
            continue;
          }
          if (keepSet.has(npc)) {
            if (!npc.companionClaim && !lateResidents.has(npc.id) && !isShadyNightPreset(npc.presetId)) {
              npc._dayPresetId = npc.presetId;
              npc._dayJobId = npc.jobId;
              npc.presetId = SHADY_NIGHT_PRESET_IDS[shadyIdx++ % SHADY_NIGHT_PRESET_IDS.length];
              delete npc.jobId;
              npc.jobId = npcJobIdForActor(npc);
            }
          } else {
            this._shelvedDaytimeNpcs.push(npc);
            this.npcById.delete(npc.id);
            this.npcs.splice(i, 1);
          }
        }
      }

      // 2) Spawn night workers on top (not counted toward the 30% cap).
      const spots = collectNightWorkerSpots({
        map: this.map,
        colliders: this.colliders,
        sidewalkNodes: this.network.nodes,
      });
      const claimed = new Set(this.npcs.filter(n=>n.companionClaim).map(n=>n.companionId));
      for (const spot of spots) {
        const companion = companionForSpot(this.map,spot.sourceId);
        if (!companion || claimed.has(companion.id)) continue;
        // Also protects against duplicate source IDs in authored map data.
        claimed.add(companion.id);
        const presetId = companion.presetId;
        const bounds = computeNightWorkerPaceBounds(spot.x, spot.z, spot.heading, this.colliders, this.map);
        const npc = this.spawnNpc({
          presetId,
          routineId: "night_worker",
          x: spot.x,
          z: spot.z,
        });
        npc.heading = spot.heading;
        npc.nightWorker = true;
        npc.displayName = companion.name;
        npc.companionId = companion.id;
        npc.jobId = companion.jobId;
        npc.routineState = {
          homeX: spot.x,
          homeZ: spot.z,
          homeHeading: spot.heading,
          kind: spot.kind,
          sourceId: spot.sourceId,
          phase: "idle",
          phaseTimer: 1.5 + this.rng() * 3.0,
          paceMinX: bounds.minX,
          paceMinZ: bounds.minZ,
          paceMaxX: bounds.maxX,
          paceMaxZ: bounds.maxZ,
          paceDir: this.rng() < 0.5 ? 1 : -1,
          paceSpeed: 0.92 + this.rng() * 0.24,
          paceStuckTimer: 0,
          reactionTargetId: null,
          reactionVerdict: null,
          reactionReason: null,
          reactionCooldown: 0,
          ambientCooldown: 1 + this.rng() * 3,
          lastLine: null,
          dawnTargetX: null,
          dawnTargetZ: null,
          dawnLineSent: false,
          shouldDespawn: false,
        };
      }
      this.nightWorkersSpawned = true;
      return spots.length;
    }

    if (!this.nightWorkersSpawned) return 0;
    let removed = 0;
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const npc = this.npcs[i];
      if (npc.nightWorker) {
        if (npc.companionClaim) continue;
        const farFromAll =
          activeObservers.length === 0 ||
          activeObservers.every((obs) => dist2D(obs.x, obs.z, npc.x, npc.z) > NIGHT_WORKER_RADII.dawnDespawn);
        if (npc.dead || farFromAll) {
          this.npcById.delete(npc.id);
          this.npcs.splice(i, 1);
          removed++;
        } else {
          // Walk off smoothly while players are still nearby.
          npc.leavingForDawn = true;
          npc.leaveTimer = 0;
          const tgt = pickDawnWalkOffTarget(npc, activeObservers, this.map);
          npc.routineState.phase = "dawn_walk_off";
          npc.routineState.reactionTargetId = null;
          npc.routineState.reactionVerdict = null;
          npc.routineState.reactionReason = null;
          npc.routineState.dawnTargetX = tgt.x;
          npc.routineState.dawnTargetZ = tgt.z;
          npc.routineState.dawnLineSent = false;
        }
      } else if (npc._dayPresetId) {
        npc.presetId = npc._dayPresetId;
        delete npc._dayPresetId;
        if (npc._dayJobId) {
          npc.jobId = npc._dayJobId;
          delete npc._dayJobId;
        } else {
          delete npc.jobId;
          npc.jobId = npcJobIdForActor(npc);
        }
      }
    }
    if (this._shelvedDaytimeNpcs.length > 0) {
      for (const npc of this._shelvedDaytimeNpcs) {
        this.npcs.push(npc);
        this.npcById.set(npc.id, npc);
      }
      this._shelvedDaytimeNpcs = [];
    }
    this.nightWorkersSpawned = false;
    return removed;
  }

  _findNearestUnclaimedVehicle(x, z, skipIndex = 0) {
    const available = this.drivableVehicles.filter(
      (v) =>
        v.id !== "player_coupe" &&
        isNpcDriveableVehicle(v) &&
        !this.vehicleClaims.has(v.id) &&
        !v.damage?.exploded &&
        v.damage?.stage !== "burning"
    );
    if (available.length === 0) return null;
    available.sort((a, b) => dist2D(x, z, a.x, a.z) - dist2D(x, z, b.x, b.z));
    return available[skipIndex % available.length];
  }

  _makeContext(activePlayerVehicleId, trafficVehicles, player = null, observers = [], onNightWorkerLine = null) {
    return {
      rng: this.rng,
      map: this.map,
      network: this.network,
      colliders: this.colliders,
      pois: this.pois,
      observers,
      onNightWorkerLine,
      getNpcById: (id) => this.npcById.get(id) || null,
      getVehicleById: (id) => this.drivableVehicles.find((v) => v.id === id) || null,
      isVehicleDrivenByPlayer: (id) => Boolean(activePlayerVehicleId && activePlayerVehicleId === id),
      assignRoutine: (npc, routineId) => this._assignRoutine(npc, routineId),
      claimAvailableVehicle: (npc) => {
        const available = this.drivableVehicles.filter(
          (v) => (!npc.vehicleId || v.id === npc.vehicleId) &&
            v.id !== "player_coupe" && isNpcDriveableVehicle(v) && !this.vehicleClaims.has(v.id) &&
            !v.driverNetId && (!v.netState || v.netState === "parked") && v.id !== activePlayerVehicleId &&
            !v.damage?.exploded && v.damage?.stage !== "burning"
        );
        if (available.length === 0) return null;
        available.sort((a, b) => dist2D(npc.x, npc.z, a.x, a.z) - dist2D(npc.x, npc.z, b.x, b.z));
        const chosen = available[0];
        this.vehicleClaims.set(chosen.id, npc.id);
        return chosen;
      },
      releaseVehicle: (npc) => {
        if (npc.vehicleId && this.vehicleClaims.get(npc.vehicleId) === npc.id) {
          this.vehicleClaims.delete(npc.vehicleId);
        }
        npc.vehicleId = null;
      },
      pickDestinationPoi: (kind, fromX, fromZ, minDist = 20, excludeId = null) => {
        const matching = this.pois.filter(
          (p) => p.kind === kind && p.id !== excludeId && dist2D(fromX, fromZ, p.x, p.z) >= minDist
        );
        if (matching.length > 0) return pickRandom(matching, this.rng);
        const fallback = this.pois.filter((p) => p.kind === kind && p.id !== excludeId);
        return pickRandom(fallback, this.rng);
      },
      findChatPartner: (npc, maxDist = 2.3) => {
        for (const other of this.npcs) {
          if (other.id === npc.id || other.inVehicle || other.reaction) continue;
          if (other.routineId !== "stroll"||this.ambientLife?.isBusy(other)) continue;
          if (other.routineState?.phase !== "walk") continue;
          if ((other.routineState?.chatCooldown ?? 0) > 0) continue;
          if (dist2D(npc.x, npc.z, other.x, other.z) <= maxDist) {
            return other;
          }
        }
        return null;
      },
      isRoadBlockedAhead: (vehicle, driverNpcId) => {
        const fwdX = Math.sin(vehicle.heading);
        const fwdZ = Math.cos(vehicle.heading);
        const rightX = Math.cos(vehicle.heading);
        const rightZ = -Math.sin(vehicle.heading);

        const checkObstacle = (ox, oz, stopDist, latMargin) => {
          const dx = ox - vehicle.x;
          const dz = oz - vehicle.z;
          const fwd = dx * fwdX + dz * fwdZ;
          if (fwd <= 0.5 || fwd > stopDist) return false;
          const lat = Math.abs(dx * rightX + dz * rightZ);
          return lat < latMargin;
        };

        for (const other of this.drivableVehicles) {
          if (other.id === vehicle.id) continue;
          if (checkObstacle(other.x, other.z, 6.2, 2.2)) return true;
        }
        for (const tv of trafficVehicles) {
          if (checkObstacle(tv.x, tv.z, 6.2, 2.2)) return true;
        }
        if (player && !player.isInVehicle) {
          if (checkObstacle(player.x, player.z, 5.5, 1.8)) return true;
        }
        for (const otherNpc of this.npcs) {
          if (otherNpc.id === driverNpcId || otherNpc.inVehicle) continue;
          if (checkObstacle(otherNpc.x, otherNpc.z, 4.8, 1.6)) return true;
        }
        return false;
      },
    };
  }
}
