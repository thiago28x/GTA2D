export const GATOR_CROSSING = Object.freeze({
  width: 10.5,
  depth: 8,
  shopW: 5.8,
  shopD: 2.55,
  shopX: .64,
  shopZ: -2.42,
  signX: -3.70,
  signZ: 2.02,
});

// The sign pole and storefront are solid, not the paved path or flat prints.
export function gatorCrossingBodyParts(factor = 1) {
  const { shopW, shopD, shopX, shopZ, signX, signZ } = GATOR_CROSSING;
  return [
    [shopX, shopZ, shopW / 2, shopD / 2],
    [signX, signZ, .18, .18],
  ].map(([x, z, halfW, halfD]) => ({
    x: x * factor, z: z * factor, heading: 0, halfW: halfW * factor, halfD: halfD * factor,
  }));
}
