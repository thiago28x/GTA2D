export const REFUND_PELICAN = Object.freeze({
  lotW: 16, lotD: 13, bodyW: 12.4, bodyD: 6.4, bodyZ: -1.55,
});

export function refundPelicanBodyParts(scale = 1) {
  const {bodyW,bodyD,bodyZ}=REFUND_PELICAN;
  return [{halfW: bodyW*.5*scale, halfD: bodyD*.5*scale, x:0, z:bodyZ*scale, heading:0}];
}
