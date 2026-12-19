export const FISHERMANS_TROPHY_WALL = Object.freeze({
  lotW:11.4, lotD:8.8, bodyX:-.67, bodyZ:-1.37, bodyW:8.15, bodyD:4.05,
});

export function fishermansTrophyBodyParts(scale) {
  const c=FISHERMANS_TROPHY_WALL;
  return [
    [c.bodyX,c.bodyZ,c.bodyW,c.bodyD],
    [4.39,-1.37,.94,1.12], // bait cages beside the shack, not across the apron
    [-4.56,1.39,.53,.55], // barrel at the end of the frontage
  ].map(([x,z,w,d])=>({x:x*scale,z:z*scale,heading:0,halfW:w*scale/2,halfD:d*scale/2}));
}
