export const WALK_IT_OFF = Object.freeze({
  lotW: 13.2, lotD: 9.2, bodyW: 10.4, bodyD: 4.15, bodyZ: -1.13,
});

export function walkItOffBodyParts(scale) {
  const d = WALK_IT_OFF;
  return [
    [0, d.bodyZ, d.bodyW, d.bodyD],
    [5.58, .87, .52, 1.66], // skate rack beside the window, outside the entry route
  ].map(([x, z, w, depth]) => ({
    x: x * scale, z: z * scale, heading: 0, halfW: w * scale / 2, halfD: depth * scale / 2,
  }));
}
