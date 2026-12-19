export const FLAMINGO_TURF = Object.freeze({
  lotWidth: 9.6,
  lotDepth: 5.5,
  yardDepth: 4.30,
  yardZ: -.34,
  fence: [0, -.49, .24, 3.82],
  gold: [1.15, -.37],
  // [x, z, heading, scale] — a deliberate, evenly spaced pink formation.
  flock: [
    [-1.27, -.83, -.05, 1.00], [-1.29, .47, .04, .96],
    [-2.64, -1.23, -.12, .89], [-2.61, -.15, .06, .92], [-2.64, .93, .09, .91],
    [-3.89, -.19, .05, .87],
  ],
});

export function flamingoTurfBodyParts(scale = 1) {
  const fence = [FLAMINGO_TURF.fence];
  const birds = [...FLAMINGO_TURF.flock, FLAMINGO_TURF.gold].map(([x,z,heading=0,s=1.08]) =>
    [x,z,.30*s,.24*s,heading]);
  const plaques = [[-3.72,1.20,.87,.22],[3.60,1.20,.86,.22]];
  return [...fence, ...birds, ...plaques].map(([x, z, w, d, heading=0]) => ({
    x:x*scale,z:z*scale,heading,halfW:w*scale/2,halfD:d*scale/2,
  }));
}
