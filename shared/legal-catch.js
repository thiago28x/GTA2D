// The parking apron remains open; only the core restaurant footprint is solid.
export const LEGAL_CATCH = Object.freeze({
  lotW: 20.5, lotD: 17.4,
  building: Object.freeze({ x:0, z:-2.05, w:13.6, d:7.85 }),
});

export function legalCatchBodyParts(factor = 1) {
  const { x, z, w, d } = LEGAL_CATCH.building;
  return [{ x:x*factor, z:z*factor, heading:0, halfW:w*factor/2, halfD:d*factor/2 }];
}
