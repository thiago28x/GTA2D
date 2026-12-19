export const HURRICANE_PREP = Object.freeze({
  lotWidth: 9.6, lotDepth: 6.9,
  facade: [-.10, -2.15, 8.55, 2.25],
  waterStack: [-2.61, .10, 2.33, 1.32],
  table: [2.48, 1.03, 1.43, .96],
  chairs: [[1.70, 2.08, .69, .71, -.23], [3.40, .33, .69, .73, 2.68]],
});

export function hurricanePrepBodyParts(factor = 1) {
  const { facade, waterStack, table, chairs } = HURRICANE_PREP;
  return [facade, waterStack, table, ...chairs].map(([x,z,w,d,heading=0]) => ({
    x:x*factor, z:z*factor, halfW:w*.5*factor, halfD:d*.5*factor, heading,
  }));
}
