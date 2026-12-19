// Local +Z is the public approach. The concrete deck/forecourt are walkable.
export const GATOR_ENCOUNTER = Object.freeze({width:26,depth:21.6});
const obstacles = [
  [0,-3.67,16.9,6.06], [-.23,-7.03,13.4,1.3], [-.22,-.51,12.85,1.08],
  [0,1.03,17.25,.32],                // main observation rail
  [-8.57,1.65,.28,1.30], [8.57,1.65,.28,1.30],
  [-6.92,6.18,7.0,2.30],             // fiberglass display plinth
  [6.57,7.68,.31,.44], [11.06,7.68,.31,.44],
  [-3.30,7.55,.20,.26], [-4.58,2.11,.49,.39], [4.58,2.11,.49,.39],
  [-9.85,-2.34,1.15,1.1], [10.39,-4.56,1.02,1.0],
];
export function gatorEncounterBodyParts(factor) {
  return obstacles.map(([x,z,w,d])=>({x:x*factor,z:z*factor,halfW:w*factor/2,halfD:d*factor/2,heading:0}));
}
