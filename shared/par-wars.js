// The parcel is not a collider: paths and putting greens are open to visitors.
export const PAR_WARS = Object.freeze({width:23.8, depth:18.4});
const obstacles = [
  [-8.6,4.62,3.8,2.7],  // ticket kiosk
  [-7.8,-3.65,2.9,4.65], // raised alligator sculpture
  [7.75,-4.90,4.45,4.25], // sheet-metal volcano
  [7.75,-1.20,3.9,3.0], // catch pool
  [-4.2,7.35,.26,.26], [4.2,7.35,.26,.26], // entry marquee posts
];
export function parWarsBodyParts(factor) {
  return obstacles.map(([x,z,w,d])=>({x:x*factor,z:z*factor,
    halfW:w*factor/2,halfD:d*factor/2,heading:0}));
}
