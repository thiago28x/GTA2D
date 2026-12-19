export const FUTURE_LUXURY_CONDOS = Object.freeze({
  lotW: 13.6,
  lotD: 9.8,
  fenceZ: 2.35,
  fenceMinX: -6.45,
  fenceMaxX: 3.55,
  accessX: 5.15,
  toiletX: -3.25,
  toiletZ: -1.95,
  goatX: .92,
  goatZ: -.94,
});

// Solid temporary fence, portable toilet and small decorative animal.
export function futureLuxuryCondosBodyParts(factor) {
  const c = FUTURE_LUXURY_CONDOS;
  const fenceW = c.fenceMaxX - c.fenceMinX;
  return [
    [(c.fenceMinX + c.fenceMaxX) / 2, c.fenceZ, fenceW, .28],
    [c.toiletX, c.toiletZ, 1.23, 1.28],
    [c.goatX, c.goatZ, 1.52, .65],
  ].map(([x,z,w,d]) => ({x:x*factor,z:z*factor,heading:0,halfW:w*factor/2,halfD:d*factor/2}));
}
