const MAX_PREVIEW = 170;
const TURN_COS = Math.cos(35 * Math.PI / 180);
const APPROACH_COS = Math.cos(20 * Math.PI / 180);

// A T junction can have a sub-meter connector at a different angle from
// the street itself. Aim along the first few meters of the exit instead.
function exitDirection(route, i) {
  const [x, z] = route[i];
  let dx = 0, dz = 0;
  for (let j = i + 1; j < route.length; j++) {
    dx = route[j][0] - x;
    dz = route[j][1] - z;
    if (dx * dx + dz * dz >= 25) break;
  }
  const length = Math.hypot(dx, dz);
  // A pin can finish on a very short lateral connector. The player will
  // already be inside the arrival radius before reaching that "turn".
  if (length < 3) return null;
  return { outX: dx / length, outZ: dz / length };
}

// MissionNav rebuilds the polyline within 2.5 units of travel. Sample its
// near end once per rebuild, never search the whole island route per frame.
function readRoad(route, start, onFoot) {
  const origin = route[start];
  const aim = onFoot ? 8 : 12;
  let target = route.at(-1), distance = 0, turn = null;
  let straightApproach = true;
  let inX, inZ, firstX = 0, firstZ = 0;
  for (let i = start; i + 1 < route.length && distance <= MAX_PREVIEW + 3; i++) {
    const [x, z] = route[i];
    const dx = route[i + 1][0] - x, dz = route[i + 1][1] - z;
    const length = Math.hypot(dx, dz);
    if (!length) continue;
    const outX = dx / length, outZ = dz / length;
    if (!distance) {
      firstX = outX;
      firstZ = outZ;
    } else if (inX * outX + inZ * outZ < TURN_COS) {
      const exit = exitDirection(route, i);
      if (exit && inX * exit.outX + inZ * exit.outZ < TURN_COS) {
        turn = { x, z, inX, inZ, ...exit };
        if (distance < aim) target = route[i];
        break;
      }
    }
    // Compare every approach segment with the initial heading. Checking
    // only the junction's bearing misses S-bends that straighten out again.
    if (firstX * outX + firstZ * outZ < APPROACH_COS) straightApproach = false;
    if (distance < aim && distance + length >= aim) {
      target = [x + outX * (aim - distance), z + outZ * (aim - distance)];
    }
    distance += length;
    inX = outX;
    inZ = outZ;
  }
  return { origin, firstX, firstZ, target, distance, turn, straightApproach };
}

export class TurnGuidance {
  reset() {
    this.route = this.lock = null;
  }

  update(route, roadStart, x, z, speed, onFoot, azimuth) {
    if (!route || route.length < 2) {
      this.reset();
      return null;
    }
    if (this.route !== route || this.onFoot !== onFoot) {
      const end = route.at(-1), old = this.route?.at(-1);
      if (!old || this.onFoot !== onFoot || Math.hypot(old[0] - end[0], old[1] - end[1]) > 1) this.lock = null;
      this.route = route;
      this.onFoot = onFoot;
      this.road = readRoad(route, roadStart, onFoot);
    }
    const { origin, firstX, firstZ, target, distance, turn, straightApproach } = this.road;
    const dx = x - origin[0], dz = z - origin[1];
    const along = dx * firstX + dz * firstZ;
    const lateral = Math.abs(dx * firstZ - dz * firstX);
    const ahead = distance - along;
    if (!turn && ahead < 6 && Math.hypot(route.at(-1)[0] - x, route.at(-1)[1] - z) < 6) {
      this.reset();
      return null;
    }

    const preview = onFoot ? 15 : Math.min(MAX_PREVIEW, Math.max(12, speed * 4));
    const nowAt = onFoot ? 2 : Math.max(5, Math.min(10, speed * 0.35));
    const facing = -Math.sin(azimuth) * firstX - Math.cos(azimuth) * firstZ;
    let active = null, now = false;
    // Snapping onto the exit road can remove the vertex before the car
    // finishes turning. Keep pointing down the exit only inside the junction.
    if (this.lock && this.now) {
      const t = this.lock;
      const rx = x - t.x, rz = z - t.z;
      const exit = rx * t.outX + rz * t.outZ;
      const past = rx * t.inX + rz * t.inZ;
      if (exit < 5 && past < 4 && Math.hypot(rx, rz) < (onFoot ? 3 : 9)) {
        active = t;
        now = true;
      }
    }
    if (!active && turn && straightApproach && lateral < 7 && facing > 0.5) {
      const same = !!this.lock && Math.hypot(turn.x - this.lock.x, turn.z - this.lock.z) < 0.5 &&
        turn.outX * this.lock.outX + turn.outZ * this.lock.outZ > 0.95;
      // A small margin prevents flicker under light braking. A driver who
      // slows or stops well before the junction needs steering guidance again.
      if (ahead <= preview + (same ? 4 : 0)) {
        active = same ? this.lock : turn;
        now = ahead <= nowAt || (same && this.now && ahead <= nowAt + 2);
      }
    }
    this.lock = active;
    this.now = now;
    const aimX = now ? active.outX : target[0] - x;
    const aimZ = now ? active.outZ : target[1] - z;
    return {
      angle: Math.atan2(aimX, -aimZ) + azimuth,
      turn: active,
      distance: now ? 0 : ahead,
      now,
    };
  }
}
