import { getRandomRoadsideSpawn } from "./island-math.js";
import { canPlayerMoveTo, DEFAULT_PLAYER_SPEC, getCameraRelativeMoveDir, isPlayerInWater } from "./player-physics.js";
import { sidewalkRoutes } from "./sidewalk-routes.js";

const { radius, boundsMargin } = DEFAULT_PLAYER_SPEC;
const STEP = 0.3;
const REACH = 6;
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// A clear center can still be boxed in. Look for a short walk out, including
// paths around corners. The search stays inside a 13 x 13 grid.
function hasExit(x, z, clear) {
  const pending = [[0, 0]];
  const seen = new Set([0]);
  while (pending.length) {
    const [i, j] = pending.pop();
    for (const [di, dj] of DIRECTIONS) {
      const a = i + di, b = j + dj;
      const key = a * (2 * REACH + 1) + b;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!clear(x + a * STEP, z + b * STEP)) continue;
      if (Math.abs(a) === REACH || Math.abs(b) === REACH) return true;
      pending.push([a, b]);
    }
  }
  return false;
}

function surroundings(room, x, z, range = 0) {
  const colliders = room.colliderGrid.query(x, z, range + 8);
  const cars = room.vehicles.getNearbyObstacles(x, z, range + 12);
  const opts = { map: room.map };
  const clear = (px, pz, r = radius) => canPlayerMoveTo(px, pz, colliders, cars, r, boundsMargin, opts);
  // Leave a little space for snapshot rounding and client reconciliation.
  const landing = (px, pz) => clear(px, pz, radius + 0.1) && hasExit(px, pz, clear);
  return { colliders, cars, clear, landing };
}

function nearbyLanding(room, player, input, startsClear, range) {
  const { x, z, heading } = player;
  const { colliders, clear, landing } = surroundings(room, x, z, range);
  const dir = getCameraRelativeMoveDir(input, input?.azimuth ?? 0);
  const facing = dir.moving ? Math.atan2(dir.x, dir.z) : heading;
  const opts = { map: room.map };
  // A jump may escape the wall already containing the player, but must
  // never cross a different wall, even when cars block every exit.
  const walls = input && colliders.filter(c => canPlayerMoveTo(x, z, [c], [], radius, boundsMargin, opts));
  const rays = [];
  for (let i = 0; i < 24; i++) {
    const angle = facing + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 12;
    rays.push({ dx: Math.sin(angle), dz: Math.cos(angle), inPocket: startsClear });
  }
  for (let step = 1; step * STEP <= range; step++) {
    for (const ray of rays) {
      if (ray.blocked) continue;
      const px = x + ray.dx * step * STEP, pz = z + ray.dz * step * STEP;
      // Don't just move to the opposite end of the same narrow gap.
      if (ray.inPocket) {
        ray.inPocket = clear(px, pz);
        continue;
      }
      if (!landing(px, pz)) continue;
      // Only trace the path once we have a viable landing.
      for (let i = 1; walls && i < step; i++) {
        if (!canPlayerMoveTo(x + ray.dx * i * STEP, z + ray.dz * i * STEP, walls, [], radius, boundsMargin, opts)) {
          ray.blocked = true;
          break;
        }
      }
      if (!ray.blocked) return { x: px, z: pz };
    }
  }
  return null;
}

function streetLanding(room, x, z) {
  const safe = p => surroundings(room, p.x, p.z).landing(p.x, p.z);
  if (room.map?.roads?.paths?.length) {
    const points = sidewalkRoutes(room.map, room.colliders).flatMap(route => route.points);
    const distance = p => (p.x - x) ** 2 + (p.z - z) ** 2;
    const spot = points.sort((a, b) => distance(a) - distance(b)).find(safe);
    if (spot) return spot;
  }
  for (let i = 0; i < 12; i++) {
    const spot = getRandomRoadsideSpawn(Math.random, room.map);
    if (safe(spot)) return spot;
  }
  return null;
}

// Called at join and on the rising edge of a jump, never as passive movement.
export function recoverPlayer(room, player, input = null) {
  const { x, z } = player;
  if (player.interior || player.storyFreeze || player.elevY > 0 || player.vehicleId != null) return false;
  if (input && isPlayerInWater(x, z, boundsMargin, room.map)) return false;
  const { colliders, cars, clear } = surroundings(room, x, z);
  const groundClear = (px, pz) => canPlayerMoveTo(px, pz, colliders, [], radius, boundsMargin, { map: room.map });
  const startsClear = clear(x, z);
  if (startsClear) {
    if (input && !cars.length) return false;
    if (hasExit(x, z, clear)) return false;
    // A legal position surrounded entirely by solid walls isn't a car trap.
    if (input && !hasExit(x, z, groundClear)) return false;
  }
  const carJump = input && (startsClear || groundClear(x, z));
  let spot = nearbyLanding(room, player, input, startsClear, carJump ? 6 : 15);
  if (!spot && !input) spot = streetLanding(room, x, z);
  if (!spot) return false;
  Object.assign(player, { x: spot.x, z: spot.z, vx: 0, vz: 0, speed: 0, dirtyCheckpoint: true });
  return true;
}
