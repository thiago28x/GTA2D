// Local coordinates for the park; the forecourt and perimeter walk stay open.
export const SLIP_AND_SUE = Object.freeze({ width:29.6, depth:23.0 });
const obstacles = [
  [-10.3,-1.1,3.7,13.4], // entry platform, pink flume and splash basin
  [-5.0,-8.0,6.7,3.9],  // tower columns and rear access landing
  [-4.2,-.65,6.9,13.65], // aqua flume and splash basin
  [2.6,-.30,6,14.05],    // enclosed flume and its runout
  [9.2,-3.9,6.2,5.8],   // climb stairs and switchback platform
  [9.25,5.1,2.7,2.65],  // lifeguard kiosk
  [10.65,8.56,.36,.46],[13.75,8.56,.36,.46], // billboard posts only
  [-9.1,9.2,.32,.43],[-1.5,9.2,.32,.43],    // park marquee posts
];
export function slipAndSueBodyParts(factor) {
  return obstacles.map(([x,z,w,d])=>({x:x*factor,z:z*factor,halfW:w*factor/2,halfD:d*factor/2,heading:0}));
}
