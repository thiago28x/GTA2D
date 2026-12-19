// The apron is walkable; only the orange shell and fixed service furniture are solid.
export const PEEL_STOP = Object.freeze({ width: 9.4, depth: 10, shellZ: -.65 });
const parts = [
  [0, PEEL_STOP.shellZ, 5.92, 3.72],
  [0, PEEL_STOP.shellZ, 4.45, 5.88],
  [0, 2.18, 3.12, .88],
  [-3.55, 2.1, .52, .71],
  [3.61, 1.5, .57, .57],
];
export function peelStopBodyParts(factor) {
  return parts.map(([x, z, w, d]) => ({
    x: x * factor, z: z * factor, halfW: w * factor / 2, halfD: d * factor / 2, heading: 0,
  }));
}
