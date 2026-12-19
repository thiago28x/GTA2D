export const ALMOST_NEW_AUTO = Object.freeze({
  lotW: 24, lotD: 19, bodyW: 17.4, bodyD: 6.4, bodyZ: -4.95,
  displayW: 2.74, displayD: 4.5, displayZ: 2.65,
  displayX: Object.freeze([-6.25, 0, 6.25]),
});

export function almostNewAutoBodyParts(scale = 1) {
  const {lotW,bodyW,bodyD,bodyZ,displayW,displayD,displayZ,displayX}=ALMOST_NEW_AUTO;
  const part=(x,z,w,d)=>({x:x*scale,z:z*scale,halfW:w*scale/2,halfD:d*scale/2,heading:0});
  return [
    part(0,bodyZ,bodyW,bodyD),
    ...displayX.map(x=>part(x,displayZ,displayW,displayD)),
    part(-lotW/2+.68,5.4,.42,.47),
  ];
}
