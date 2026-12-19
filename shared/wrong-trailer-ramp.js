export const WRONG_TRAILER_RAMP = Object.freeze({
  lotW: 14.8, lotD: 18.8,
  laneX: -4.25,
  convoyX: 1.65,
  carZ: 6.45,
  attendant: Object.freeze({ x: 4.04, z: 2.3 }),
  sign: Object.freeze({ x: 4.63, z: 6.0 }),
  bollards: Object.freeze([[-7.05,-8.8],[-1.86,-8.8],[.2,-7.8],[4.46,-7.8]]),
});

// Only the parked vignette objects are solid. The public ramp-side lane is open.
export function wrongTrailerRampBodyParts(factor) {
  const c = WRONG_TRAILER_RAMP;
  return [
    [c.convoyX,c.carZ,1.49,3.42],
    [c.convoyX,-1.57,3.32,9.10],
    [c.convoyX,3.67,1.24,2.00],
    [c.attendant.x,c.attendant.z,.75,.68],
    [c.sign.x,c.sign.z,2.05,.51],
    [-.79,-8.82,.12,.13],
    ...c.bollards.map(([x,z]) => [x,z,.24,.24]),
  ].map(([x,z,w,d]) => ({x:x*factor,z:z*factor,heading:0,halfW:w*factor/2,halfD:d*factor/2}));
}
