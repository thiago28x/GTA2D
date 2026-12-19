export const BEIGE_COMPLIANCE = Object.freeze({
  lotW: 14.6, lotD: 13.2,
  bodyW: 11.7, bodyD: 5.6, bodyZ: -3.1,
  hedgeX: 3.45, hedgeZ: Object.freeze([2.25, 3.72, 5.19]),
  rackX: 4.1, rackZ: .86,
});

// Keep the forecourt traversable; only walls and discrete obstacles are solid.
export function beigeComplianceBodyParts(scale = 1) {
  const c = BEIGE_COMPLIANCE;
  const part = (x, z, w, d) => ({ x:x*scale, z:z*scale, halfW:w*scale/2, halfD:d*scale/2, heading:0 });
  return [
    part(0, c.bodyZ, c.bodyW, c.bodyD),
    part(c.rackX, c.rackZ, 2.65, .45),
    ...[-1, 1].flatMap(side => c.hedgeZ.map(z => part(side*c.hedgeX,z,1.32,1.02))),
  ];
}
