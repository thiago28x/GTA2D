// Plan coordinates are shared by the model, terrain footprint and collision.
export const KNOT_YOUR_YACHT = Object.freeze({
  lotW: 21.0,
  lotD: 13.6,
  office: Object.freeze({ x: -6.4, z: -2.45, w: 6.35, d: 4.75 }),
  yacht: Object.freeze({ x: 3.74, z: -2.45, l: 11.6, b: 3.84 }),
});

export function knotYourYachtBodyParts(factor = 1) {
  const { office: o, yacht: v } = KNOT_YOUR_YACHT;
  // The second yacht box follows its tapered bow rather than closing off the apron.
  return [
    [o.x, o.z, o.w, o.d],
    [v.x - 6.17, v.z, .84, 2.55],
    [v.x - 1.96, v.z, 7.72, v.b],
    [v.x + 2.0, v.z, 1.7, 3.15],
    [v.x + 3.56, v.z, 1.44, 2.3],
    [v.x + 5.04, v.z, 1.52, 1.05],
  ].map(([x,z,w,d]) => ({ x:x*factor, z:z*factor, heading:0, halfW:w*factor/2, halfD:d*factor/2 }));
}
