// The actor's ground position is the landing point throughout the animation.
export function renderEjection(group, npc, e, x, y, z) {
  const u = Math.min(1, e.t / e.cfg.dur);
  const split = e.cfg.fallSplit;
  if (u <= split) {
    // Phase 1: Ejected sideways out of the car and hitting the ground.
    const p = u / split;
    const back = (1 - p) * (1 - p);
    const arcSin = Math.sin(p * Math.PI);
    const ox = e.startDx * back + e.sx * arcSin * e.cfg.sideKick - e.fx * arcSin * e.backCarry;
    const oz = e.startDz * back + e.sz * arcSin * e.cfg.sideKick - e.fz * arcSin * e.backCarry;
    const arcY = arcSin * e.cfg.arc;

    const lean = Math.sin(p * Math.PI * 0.5) * e.cfg.tilt;
    const spin = e.cfg.spins ? p * Math.PI * 2 * e.cfg.spins : 0;
    const pitch = lean + spin;

    group.position.set(x + ox, y + arcY + Math.abs(Math.sin(lean)) * 0.1, z + oz);
    group.rotation.order = "YXZ";
    group.rotation.set(pitch, e.startHeading, 0);
    if (e.variant === "bike_crash") {
      npc.setPose("panic", e.t * 22);
    } else {
      npc.setPose("eject", e.t * 14, { flail: 1 - p * 0.5 });
    }
    return e.startHeading;
  }

  // Phase 2: Roll/push up off the ground while turning to face forward.
  const g = (u - split) / (1 - split);
  const gs = g * g * (3 - 2 * g);
  const pitch = e.cfg.tilt * Math.pow(1 - g, 1.8);
  const roll = Math.sin(g * Math.PI) * 0.45 * e.rollSide;
  const yaw = e.startHeading + e.turnDelta * gs;

  group.position.set(x, y + Math.abs(Math.sin(pitch)) * 0.08, z);
  group.rotation.order = "YXZ";
  group.rotation.set(pitch, yaw, roll);
  if (e.variant === "water") {
    npc.setPose("swim_idle", e.t * 4);
  } else {
    npc.setPose("eject_getup", g, { side: e.rollSide });
  }
  return yaw;
}
