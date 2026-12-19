// The shark jaw is a walk-through portico, not a lot-sized collider.
export const SUNBURN_DEPOT = Object.freeze({
  lotW: 17.6, lotD: 15.8,
  building: Object.freeze({ x:0, z:-2.05, w:12, d:7.35 }),
  cheekX: 2.67, cheekZ: 2.8,
});

export function sunburnDepotBodyParts(factor = 1) {
  const { building, cheekX, cheekZ } = SUNBURN_DEPOT;
  return [
    building,
    ...[-1, 1].map(side => ({ x:side * cheekX, z:cheekZ, w:1.35, d:2.25 })),
  ].map(({ x, z, w, d }) => ({
    x:x*factor, z:z*factor, heading:0, halfW:w*factor/2, halfD:d*factor/2,
  }));
}
