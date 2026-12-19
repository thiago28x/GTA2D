// Local +Z faces the street. The sponge portal is open from front to rear.
export const SUDDEN_FOAM = Object.freeze({
  lotW: 19.6, lotD: 22.8, shellW: 12.8, shellD: 11.6, shellH: 6.18,
  portalW: 6.48, portalH: 4.12,
  bubbleMachine: Object.freeze({ x: 7.05, z: 7.75, w: 1.55, d: 1.15 }),
  exitPost: Object.freeze({ x: -7.35, z: -7.65, w: .48, d: .48 }),
});

export function suddenFoamBodyParts(factor) {
  const { shellW, shellD, portalW, bubbleMachine, exitPost } = SUDDEN_FOAM;
  const sideWidth = (shellW - portalW) / 2;
  const parts = [-1,1].map(side => ({
    x: side * (portalW + sideWidth) / 2, z: 0, w: sideWidth, d: shellD,
  }));
  return [...parts, bubbleMachine, exitPost].map(({ x,z,w,d }) => ({
    x: x*factor, z: z*factor, heading: 0, halfW: w*factor/2, halfD: d*factor/2,
  }));
}
