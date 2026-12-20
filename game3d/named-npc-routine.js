import { getStiltHouseMetrics } from "../shared/stilt-house-layout.js";

const WALK_SPEED = 1.25; // m/s relaxed stroll
const PAUSE_MIN = 2.0;
const PAUSE_MAX = 5.0;

/**
 * Compute world-space waypoints and deck floorY on the "Jake Blue Stilt"
 * building's top wood terrace, or null if the building isn't on the map.
 */
function buildJakeTerracePatrol(regionMap) {
  const buildings = regionMap?.buildings || [];
  const home = buildings.find(
    (b) => b.id === "vice-key-1-lot-2" || b.recipe?.stilt?.variant === "jakeBlue",
  );
  if (!home?.recipe?.stilt) return null;

  const metrics = getStiltHouseMetrics(home.recipe.stilt);
  const w = home.recipe.stilt.width;
  const d = home.recipe.stilt.depth;
  const rotY = home.rotY ?? 0;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const baseX = home.pos[0];
  const baseY = home.pos[1] ?? 0;
  const baseZ = home.pos[2];

  const toWorld = (lx, lz) => ({
    x: baseX + lx * cos + lz * sin,
    z: baseZ - lx * sin + lz * cos,
  });

  // Walk along the front and side wrap-around wood terrace, staying clear of
  // the cabin walls and railings.
  const frontZ = Math.min(metrics.zMax - 0.65, d * 0.5 + 1.15);
  const sideX = Math.max(metrics.xMin + 0.65, -w * 0.5 - 1.05);
  const rightX = Math.min(metrics.xMax - 0.65, w * 0.5 + 0.85);
  const midZ = 0;

  const waypoints = [
    toWorld(rightX, frontZ),
    toWorld(0, frontZ),
    toWorld(sideX, frontZ),
    toWorld(sideX, midZ),
    toWorld(sideX, frontZ),
    toWorld(0, frontZ),
  ];

  return {
    floorY: baseY + metrics.floorY,
    waypoints,
  };
}

function initRoutineState(body, regionMap) {
  if (body.npcId === "jake-duval") {
    const patrol = buildJakeTerracePatrol(regionMap);
    if (patrol) {
      const start = patrol.waypoints[0];
      body.x = start.x;
      body.z = start.z;
      body.floorY = patrol.floorY;
      return {
        mode: "pause",
        timer: 1.5,
        waypointIndex: 0,
        waypoints: patrol.waypoints,
        floorY: patrol.floorY,
      };
    }
  }

  // Luana and Travis: gentle stroll around their spawn position.
  const homeX = body.x;
  const homeZ = body.z;
  const r = 2.4;
  const waypoints = [
    { x: homeX, z: homeZ },
    { x: homeX + r, z: homeZ + r * 0.4 },
    { x: homeX - r * 0.5, z: homeZ + r * 0.8 },
    { x: homeX - r * 0.8, z: homeZ - r * 0.5 },
  ];
  return {
    mode: "pause",
    timer: 2.0 + Math.random() * 2.5,
    waypointIndex: 0,
    waypoints,
    floorY: null,
  };
}

const ROUTINE_NPCS = new Set(["jake-duval", "luana-caminos", "travis-philips"]);

/**
 * Updates the simple walk / pause / stop routine for Jake, Luana, and Travis.
 */
export function updateNamedNpcRoutines(bodies, dt, { regionMap, pauseAll = false } = {}) {
  if (!dt || dt <= 0) return;

  for (const body of bodies) {
    if (!ROUTINE_NPCS.has(body.npcId)) continue;

    if (!body._routine) {
      body._routine = initRoutineState(body, regionMap);
    }
    const state = body._routine;

    if (state.floorY != null) {
      body.floorY = state.floorY;
    }

    if (pauseAll) {
      body.pose = "idle";
      continue;
    }

    if (state.mode === "pause") {
      body.pose = "idle";
      state.timer -= dt;
      if (state.timer <= 0) {
        state.waypointIndex = (state.waypointIndex + 1) % state.waypoints.length;
        state.mode = "walk";
      }
      continue;
    }

    // Walking toward current waypoint
    const target = state.waypoints[state.waypointIndex];
    const dx = target.x - body.x;
    const dz = target.z - body.z;
    const dist = Math.hypot(dx, dz);

    if (dist <= 0.12) {
      body.x = target.x;
      body.z = target.z;
      body.pose = "idle";
      state.mode = "pause";
      state.timer = PAUSE_MIN + Math.random() * (PAUSE_MAX - PAUSE_MIN);
      continue;
    }

    const step = Math.min(dist, WALK_SPEED * dt);
    body.x += (dx / dist) * step;
    body.z += (dz / dist) * step;
    body.heading = Math.atan2(dx, dz);
    body.pose = "walk";
  }
}
