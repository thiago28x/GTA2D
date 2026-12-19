export const HUMAN_TOAST = Object.freeze({
  lotW: 14.8, lotD: 14.0, bodyW: 11.4, bodyD: 6.75, bodyZ: -3.15,
  planters: [[-5.15,1.76],[5.15,1.76]],
});

export function humanToastBodyParts(factor = 1) {
  const {bodyW,bodyD,bodyZ,planters}=HUMAN_TOAST;
  const rect=(x,z,w,d)=>({x:x*factor,z:z*factor,heading:0,halfW:w*factor/2,halfD:d*factor/2});
  return [rect(0,bodyZ,bodyW,bodyD), ...planters.map(([x,z])=>rect(x,z,1.13,.69))];
}
