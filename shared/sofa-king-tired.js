export const SOFA_KING_TIRED = Object.freeze({
  lotW: 22, lotD: 18, bodyW: 18, bodyD: 8.4, bodyZ: -3.6,
});

export function sofaKingTiredBodyParts(scale = 1) {
  const { bodyW, bodyD, bodyZ } = SOFA_KING_TIRED;
  return [{x:0, z:bodyZ*scale, halfW:bodyW*scale/2, halfD:bodyD*scale/2, heading:0}];
}
