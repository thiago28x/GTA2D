export const WHISPER_QUIET_AIRBOATS = Object.freeze({
  lotW: 13.8, lotD: 11.6,
  cabin: Object.freeze({ x: 0, z: -2.25, w: 9.6, d: 5.0 }),
  barrel: Object.freeze({ x: 2.72, z: 1.42, d: .88 }),
  board: Object.freeze({ x: -4.38, z: 2.05, w: .83, d: .40 }),
});

export function whisperQuietAirboatsBodyParts(scale = 1) {
  const { cabin: c, barrel: b, board: s } = WHISPER_QUIET_AIRBOATS;
  return [
    [c.x, c.z, c.w, c.d], [b.x, b.z, b.d, b.d], [s.x, s.z, s.w, s.d],
  ].map(([x,z,w,d]) => ({ x:x*scale, z:z*scale, heading:0, halfW:w*scale/2, halfD:d*scale/2 }));
}
