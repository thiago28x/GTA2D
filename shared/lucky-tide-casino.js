// Main shell and parcel are shared by the mesh, map editor, terrain and collision.
export const LUCKY_TIDE_CASINO = Object.freeze({
  label: "Lucky Tide Casino",
  width: 20, depth: 12.2, offsetZ: -2.4, wallHeight: 5.16,
  lotWidth: 23.2, lotDepth: 18.8,
  cornerRadii: Object.freeze([.75, 1.85, 3.05, .85]),
  canopyX: .95, pierX: 4.04, pierFront: 4.3,
  planterX: Object.freeze([-7.42, 7.90]),
});

export function luckyTideCasinoBody(scale = 1, spec = LUCKY_TIDE_CASINO) {
  return { x:0, z:spec.offsetZ*scale, halfW:spec.width*scale/2, halfD:spec.depth*scale/2, heading:0 };
}

/** Stepped approximation of the round shell and its solid street furniture.
 * The canopy itself is overhead: only its piers block the valet lane. */
export function luckyTideCasinoBodyParts(scale = 1, spec = LUCKY_TIDE_CASINO) {
  const { width:w, depth:d, offsetZ:z, cornerRadii:[br,fr,fl,bl], canopyX, pierX, pierFront, planterX } = spec;
  const front=z+d/2, back=z-d/2;
  const rect = (x,z,w,d) => ({x:x*scale,z:z*scale,halfW:w*scale/2,halfD:d*scale/2,heading:0});
  const inset = (r, distance) => distance >= r ? 0 : r - Math.sqrt(Math.max(0,r*r-(r-distance)**2));
  const backBand=Math.max(br,bl), frontBand=Math.max(fr,fl);
  const cuts=[back,back+backBand/2,back+backBand,front-frontBand,
    front-frontBand*.75,front-frontBand*.5,front-frontBand*.25,front];
  const shell=cuts.slice(1).map((end,i) => {
    const start=cuts[i], zz=(start+end)/2;
    const left=Math.max(inset(bl,zz-back),inset(fl,front-zz));
    const right=Math.max(inset(br,zz-back),inset(fr,front-zz));
    return rect((left-right)/2,zz,w-left-right,end-start);
  });
  return [...shell,
    rect(canopyX-pierX,front+pierFront,.62,.85),
    rect(canopyX+pierX,front+pierFront,.62,.85),
    ...planterX.map(x=>rect(x,front+.83,2.50,.96)),
  ];
}
