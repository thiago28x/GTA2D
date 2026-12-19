// Front entry is +Z; -Z is the intended beachfront side. Only the lobby
// and the two solid service wings collide, not the open arrival court.
export const PARTIAL_OCEAN_VIEW = Object.freeze({
  lotW: 19.6, lotD: 20.6,
  lobby: Object.freeze({ x:0, z:-1.50, w:12.0, d:7.25 }),
  wings: Object.freeze([
    Object.freeze({ x:-4.18, z:-5.91, w:3.45, d:2.17, h:9.95 }),
    Object.freeze({ x: 4.11, z:-5.91, w:3.52, d:2.17, h:8.14 }),
  ]),
});

export function partialOceanViewBodyParts(factor = 1) {
  const { lobby, wings } = PARTIAL_OCEAN_VIEW;
  return [lobby, ...wings].map(({ x, z, w, d }) => ({
    x:x*factor, z:z*factor, heading:0, halfW:w*factor/2, halfD:d*factor/2,
  }));
}
