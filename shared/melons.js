// Shared footprint for the Melons wings bar and its pedestrian-only terrace.
export const MELONS = Object.freeze({
  lotW: 19.6,
  lotD: 21.2,
  body: Object.freeze({x:0,z:-4.87,w:12.22,d:7.10}),
  porch: Object.freeze({x:0,z:.12,w:12.42,d:3.12}),
  rails: Object.freeze([
    Object.freeze({x:-3.71,z:1.62,w:4.78,d:.22}),
    Object.freeze({x:3.71,z:1.62,w:4.78,d:.22}),
    Object.freeze({x:-6.04,z:.10,w:.22,d:2.92}),
    Object.freeze({x:6.04,z:.10,w:.22,d:2.92}),
  ]),
});

export function melonsBodyParts(scale=1) {
  return [MELONS.body,...MELONS.rails].map(({x,z,w,d})=>({
    x:x*scale,z:z*scale,heading:0,halfW:w*scale/2,halfD:d*scale/2,
  }));
}
