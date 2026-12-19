// The factory facade, apron size and loading-bay footprint share these dimensions.
export const CHERRY_POPPERS = Object.freeze({
  lotW: 30.4,
  lotD: 23.8,
  main: Object.freeze({ x: 1.35, z: -4.02, w: 22.6, d: 12.3 }),
  wing: Object.freeze({ x: -10.61, z: 1.35, w: 6.38, d: 7.13 }),
  dispatch: Object.freeze({ x: -2.61, w: 5.65, h: 3.63, recess: 3.4 }),
});

/** Occupied rectangular parts of the factory; the apron and bay recess are vacant. */
export function factoryShell() {
  const { main, wing, dispatch } = CHERRY_POPPERS;
  const minX=main.x-main.w/2, maxX=main.x+main.w/2;
  const front=main.z+main.d/2;
  const left=dispatch.x-dispatch.w/2, right=dispatch.x+dispatch.w/2;
  return [
    { x: main.x, z: main.z-dispatch.recess/2, w: main.w, d: main.d-dispatch.recess },
    { x: (minX+left)/2, z: front-dispatch.recess/2, w: left-minX, d: dispatch.recess },
    { x: (right+maxX)/2, z: front-dispatch.recess/2, w: maxX-right, d: dispatch.recess },
    { ...wing, utility:true },
  ];
}

export function cherryPoppersBodyParts(factor) {
  return factoryShell().map(({ x,z,w,d }) => ({
    x:x*factor, z:z*factor, heading:0, halfW:w*factor/2, halfD:d*factor/2,
  }));
}
