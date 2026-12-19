// Local +Z is street-facing. Keep the circulation lane separate from solid objects.
export const NO_QUESTIONS_STORAGE = Object.freeze({
  lotW: 25.4, lotD: 21, bodyW: 23.6, bodyD: 8.1, bodyZ: -5.0,
  doorXs: [-5.1, -1.8, 1.5, 4.8, 8.1],
  cones: [[3.38,-.53],[6.16,-.53],[3.29,1.10],[6.26,1.10],[3.51,2.43],[4.8,2.76],[6.03,2.43]],
  pylon: [-10.6, 6.45],
});

export function noQuestionsStorageBodyParts(factor = 1) {
  const {bodyW,bodyD,bodyZ,cones,pylon}=NO_QUESTIONS_STORAGE;
  const rect=(x,z,w,d)=>({x:x*factor,z:z*factor,heading:0,halfW:w*factor/2,halfD:d*factor/2});
  return [rect(0,bodyZ,bodyW,bodyD),rect(...pylon, .55,.47),
    ...cones.map(([x,z])=>rect(x,z,.42,.42))];
}
