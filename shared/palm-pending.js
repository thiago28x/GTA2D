// Local space is street-facing +Z; through lanes stay open on either side of the booth.
export const PALM_PENDING = Object.freeze({
  lotW: 23, lotD: 16, thruX: 4.1, pylonX: 7.18, pylonZ: 3.63,
  booth: Object.freeze({ x: 0, z: .30, w: 2.82, d: 3.42 }),
  queue: Object.freeze([
    Object.freeze({ x: -9.5, z: -4.35, turn: .09, color: "mint" }),
    Object.freeze({ x: -9.64, z: -.77, turn: -.065, color: "gold" }),
    Object.freeze({ x: -9.22, z: 2.87, turn: .22, color: "palePink" }),
  ]),
});

export function palmPendingBodyParts(scale = 1) {
  const { booth, pylonX, pylonZ, queue } = PALM_PENDING;
  const part = (x, z, w, d, heading = 0) =>
    ({ x:x*scale, z:z*scale, halfW:w*scale/2, halfD:d*scale/2, heading });
  return [
    part(booth.x,booth.z,booth.w,booth.d),
    ...[-1,1].map(s => part(s*pylonX,pylonZ,.98,1.12)),
    ...[-1,1].map(s => part(s*1.20,3.13,.33,.38)),
    ...queue.map(({x,z,turn}) => part(x,z,1.57,2.52,turn)),
  ];
}
