// Author and place with +Z pointing inland. The rear slip is open water.
export const POND_HOPPER_AIR=Object.freeze({
  width:17.6,depth:18.2,apronDepth:9.54,apronZ:3.42,shoreZ:-1.35,
  dock:Object.freeze({x:0,z:-4.94,w:2.15,d:7.18}),
  plane:Object.freeze({x:3.5,z:-5.98,floatline:.30}),
  palm:Object.freeze({x:-6.95,z:.06}),
});

export const POND_HOPPER_HANGARS=Object.freeze([
  Object.freeze({x:-4.25,z:1.53,w:5.31,d:4.23,h:2.93}),
  Object.freeze({x:4.27,z:1.70,w:5.32,d:4.41,h:3.24}),
]);

export function pondHopperBodyParts(scale) {
  return [...POND_HOPPER_HANGARS,
    {x:-1.31,z:4.55,w:.16,d:.17},{x:1.31,z:4.55,w:.16,d:.17},
    {x:2.07,z:-1.17,w:.14,d:.14},
    {x:POND_HOPPER_AIR.palm.x,z:POND_HOPPER_AIR.palm.z,w:.31,d:.31},
    {x:POND_HOPPER_AIR.palm.x-1.59,z:POND_HOPPER_AIR.palm.z+.04,w:.10,d:.10},
  ].map(({x,z,w,d})=>({x:x*scale,z:z*scale,halfW:w*scale/2,halfD:d*scale/2,heading:0}));
}
