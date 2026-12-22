import { BOAT_OVERBOARD_DURATION, BOAT_OVERBOARD_FLIGHT, BOAT_OVERBOARD_SINK } from "../shared/boat-takeover.js";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";
import { vehicleWaterY } from "./vehicle-waterline.js";

const IMPACT_GRACE = 1.08;
const clamp01 = n => Math.max(0, Math.min(1, n));
const smooth = n => n * n * (3 - 2 * n);

// NPC snapshots arrive at 10 Hz. Run the pose locally between snapshots, but
// reconcile to the server's elapsed time if packet delays or a tab stall drift.
export function renderNpcOverboard(entry, npc, now, onWaterImpact) {
  const e = npc.ejection;
  const built = entry.built;
  const group = built.group;
  const state = entry.overboard ??= {
    start: now - e.t,
    time: e.t,
    splashed: e.t > BOAT_OVERBOARD_FLIGHT + IMPACT_GRACE,
  };
  if (Math.abs(now - state.start - e.t) > .26) state.start = now - e.t;
  const t = state.time = Math.min(BOAT_OVERBOARD_DURATION, Math.max(state.time, now - state.start));
  const land = clamp01(t / BOAT_OVERBOARD_FLIGHT);
  const restY = OCEAN_SURFACE_Y - 1.02;
  if (land < 1) {
    const travel = smooth(land);
    const height = vehicleWaterY(e.modelId) + e.seatY;
    const y = height + (restY - height) * land ** 1.7 + .64 * Math.sin(land * Math.PI);
    group.position.set(npc.x + e.startDx * (1 - travel), y, npc.z + e.startDz * (1 - travel));
    group.rotation.set(.58 * travel, e.startHeading, -e.rollSide * .86 * Math.sin(land * Math.PI), "YXZ");
    built.setPose("eject", t * 13, { flail: .98 });
    return;
  }

  if (!state.splashed) {
    state.splashed = true;
    if (t <= BOAT_OVERBOARD_FLIGHT + IMPACT_GRACE) onWaterImpact?.(npc);
  }
  const struggle = t - BOAT_OVERBOARD_FLIGHT;
  const sink = smooth(clamp01((t - BOAT_OVERBOARD_SINK) / (BOAT_OVERBOARD_DURATION - BOAT_OVERBOARD_SINK)));
  const dip = .34 * Math.exp(-struggle * 8);
  const scale = 1 - sink;
  group.position.set(npc.x, restY - dip + .095 * Math.sin(struggle * 8.3) * scale - 1.03 * sink, npc.z);
  group.rotation.set(.09 * Math.sin(struggle * 7) * scale, npc.heading, .12 * Math.cos(struggle * 6.7) * scale, "YXZ");
  built.setPose("water_panic", struggle * 6.3, { strength: scale });
  group.visible = t < BOAT_OVERBOARD_DURATION;
}
