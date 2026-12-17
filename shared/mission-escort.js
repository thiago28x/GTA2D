const SAMPLE_STEP = .7;
const MAX_TRAIL_POINTS = 64;
const MAX_FOLLOW_SPEED = 8.5;
const FOLLOW_GAP = 4;
const LOST_DISTANCE = 35;
const MAX_SAMPLE_JUMP = 6;
const BLOCK_TIMEOUT = 5;
const LOST_TIMEOUT = 3;
const POSITION_EPSILON = .015;

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const onMap = (point) => Number.isFinite(point?.x) && Number.isFinite(point?.z);
const pose = ({ x, z }) => ({ x, z });

/** Serializable state for a local, server-driven mission follower. */
export function createMissionEscort(start) {
  if (!onMap(start)) throw new TypeError("Mission escort needs a valid start position.");
  return {
    ...pose(start), heading: Number.isFinite(start.heading) ? start.heading : 0, speed: 0,
    trail: [], sampledLeader: null, traveled: 0, blockedSeconds: 0, lostSeconds: 0, failure: null,
  };
}

function appendLeaderSample(state, leader) {
  const last = state.sampledLeader;
  if (last && distance(last, leader) < SAMPLE_STEP) return true;
  // Do not let a respawn or a discontinuous pose lay a shortcut across the map.
  // The player can still return to the sampled trail before the lost timeout.
  if ((last && distance(last, leader) > MAX_SAMPLE_JUMP) ||
      (!last && distance(state, leader) > 12) || state.trail.length >= MAX_TRAIL_POINTS) return false;
  state.sampledLeader = pose(leader);
  state.trail.push(state.sampledLeader);
  return true;
}

function trailLength(state) {
  let total = 0, previous = state;
  for (const current of state.trail) {
    total += distance(previous, current);
    previous = current;
  }
  return total;
}

/**
 * Follow accepted leader positions, in order, at low speed. The room supplies
 * collision/ground checks for this follower; a missing check allows no motion.
 * This mutates only the follower state, not the player or registry vehicle.
 */
export function stepMissionEscort(state, leader, dt, { canMoveTo } = {}) {
  state.speed = 0;
  if (state.failure || !onMap(leader) || !(dt > 0) || !Number.isFinite(dt) ||
      typeof canMoveTo !== "function") return state;
  dt = Math.min(dt, .1);

  if (distance(state, leader) > LOST_DISTANCE || !appendLeaderSample(state, leader)) {
    state.lostSeconds += dt;
    if (state.lostSeconds >= LOST_TIMEOUT) state.failure = "lost";
    return state;
  }
  state.lostSeconds = 0;

  // Leave a gap along the trail rather than cutting straight to the player.
  let advance = Math.min(MAX_FOLLOW_SPEED * dt, trailLength(state) - FOLLOW_GAP);
  let moved = 0, blocked = false;
  while (advance > POSITION_EPSILON && state.trail.length) {
    const next = state.trail[0];
    const length = distance(state, next);
    if (length <= POSITION_EPSILON) {
      state.trail.shift();
      continue;
    }
    const step = Math.min(advance, length, .45);
    const dx = (next.x - state.x) / length, dz = (next.z - state.z) / length;
    const x = state.x + dx * step, z = state.z + dz * step;
    const heading = Math.atan2(dx, dz);
    if (Math.hypot(x - leader.x, z - leader.z) < 2.9) break;
    if (!canMoveTo(x, z, heading)) {
      blocked = true;
      break;
    }
    state.x = x;
    state.z = z;
    state.heading = heading;
    moved += step;
    advance -= step;
    if (step >= length - POSITION_EPSILON) state.trail.shift();
  }
  state.traveled += moved;
  state.speed = moved / dt;
  state.blockedSeconds = blocked ? state.blockedSeconds + dt : 0;
  if (state.blockedSeconds >= BLOCK_TIMEOUT) state.failure = "blocked";
  return state;
}

/** The follower must actually be inside the target; leader position is irrelevant. */
export function missionEscortArrived(state, target) {
  return !!state && !state.failure && state.traveled > 2 && onMap(target) &&
    Number.isFinite(target.radius) && target.radius > 0 && distance(state, target) <= target.radius;
}
