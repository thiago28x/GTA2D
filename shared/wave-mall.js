// Exterior is a compact landmark; the full-size unscaled plan is reused
// inside the separate playable courtyard. Keep lot, mesh and collisions
// on the same horizontal transform without shrinking the interior.
const exteriorScale=.42,exteriorHeightScale=.92;
export const WAVE_MALL = Object.freeze({ width:56*exteriorScale, depth:45*exteriorScale,
  exteriorScale,exteriorHeightScale,bays:24,entranceZ:12.85 });

// v=0 faces the court; v=1 faces the street. The longer west wing curls
// farther around the plaza, and both footprints are deliberately elliptical.
export function waveMallPlan(u, v) {
  const a = -2.24 + 4.28 * u;
  return [
    Math.sin(a) * (15.8 + 10.1 * v) + 1.4 * Math.sin(a * 2),
    -Math.cos(a) * (11 + 8.4 * v) - 1.4,
  ];
}

// A few overlapping rotated boxes approximate the individual wall bays.
// Only the building shell is solid: the plaza and overhangs stay open.
export function waveMallBodyParts(factor) {
  factor*=WAVE_MALL.exteriorScale;
  const parts = [];
  for (let i = 0; i < WAVE_MALL.bays; i++) {
    const a = i / WAVE_MALL.bays, b = (i + 1) / WAVE_MALL.bays;
    const [ax, az] = waveMallPlan(a, .5), [bx, bz] = waveMallPlan(b, .5);
    const heading = Math.atan2(az - bz, bx - ax);
    const s = Math.sin(heading), c = Math.cos(heading);
    const x = (ax + bx) / 2, z = (az + bz) / 2;
    let halfW = 0, halfD = 0;
    for (const [u, v] of [[a, 0], [a, 1], [b, 0], [b, 1]]) {
      const [px, pz] = waveMallPlan(u, v);
      halfW = Math.max(halfW, Math.abs((px - x) * c - (pz - z) * s));
      halfD = Math.max(halfD, Math.abs((px - x) * s + (pz - z) * c));
    }
    parts.push({
      x: x * factor, z: z * factor, heading,
      halfW: (halfW + .035) * factor, halfD: (halfD + .035) * factor,
    });
  }
  return parts;
}
