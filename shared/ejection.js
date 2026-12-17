const EJECT_VARIANTS = {
  speed: { dur: 0.62, fallSplit: 0.56, arc: 0.22, sideKick: 0.55, backCarry: 0.06, tilt: 1.2, spins: 0, lockInput: 0.5 },
  explosion: { dur: 0.85, fallSplit: 0.58, arc: 0.65, sideKick: 1.1, backCarry: 0.1, tilt: 1.25, spins: 1.5, lockInput: 0.72 },
  water: { dur: 0.68, fallSplit: 0.58, arc: 0.32, sideKick: 0.65, backCarry: 0.07, tilt: 1.2, spins: 0, lockInput: 0.55 },
  bike_crash: { dur: 1.45, fallSplit: 0.72, arc: 2.6, sideKick: 2.8, backCarry: 0.25, tilt: 1.35, spins: 2.2, lockInput: 1.0 },
};

export function createEjection(prevVehicle, spot, speedSigned, variant = "speed", facing = null) {
  const cfg = EJECT_VARIANTS[variant];
  const dir = Math.sign(speedSigned) || 1;
  const h = prevVehicle.heading || 0;
  const startDx = prevVehicle.x - spot.x;
  const startDz = prevVehicle.z - spot.z;
  const outLen = Math.hypot(startDx, startDz) || 1;
  const angle = (facing ?? h) - spot.heading;
  let turnDelta = Math.atan2(Math.sin(angle), Math.cos(angle));
  if (facing === null && (Math.abs(turnDelta) <= 0.25 || Math.abs(turnDelta) >= 2.6)) {
    turnDelta = Math.PI * 0.45;
  }
  return {
    variant,
    cfg,
    t: 0,
    startDx,
    startDz,
    sx: -startDx / outLen,
    sz: -startDz / outLen,
    fx: Math.sin(h) * dir,
    fz: Math.cos(h) * dir,
    backCarry: Math.min(2.2, Math.abs(speedSigned) * cfg.backCarry),
    startHeading: spot.heading,
    turnDelta,
    endHeading: spot.heading + turnDelta,
    rollSide: Math.sign(turnDelta) || 1,
  };
}
