export const DEFINITELY_YOURS = Object.freeze({
  lotW: 13.2, lotD: 10.3, bodyW: 10.65, bodyD: 5.24, bodyZ: -1.51,
});

// The recessed window and the awning are on the building, not a curb
// across the apron. Leave the entire walk-up outside the body collider.
export function definitelyYoursBodyParts(scale) {
  const d = DEFINITELY_YOURS;
  return [{ x: 0, z: d.bodyZ * scale, heading: 0,
    halfW: d.bodyW * scale / 2, halfD: d.bodyD * scale / 2 }];
}
