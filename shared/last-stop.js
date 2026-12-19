// The convenience store and both drive-through tunnel walls are solid; the
// full parcel remains indexed, but neither the forecourt nor the tunnel floor
// should become a parcel-sized blocker.
export const LAST_STOP = Object.freeze({
  lotW: 24.6, lotD: 22.0,
  shop: Object.freeze({ x: -4.0, z: -1.15, w: 12.5, d: 8.1 }),
  wash: Object.freeze({ x: 6.8, z: -.65, w: 6.5, d: 10.4, wall: .38, clearance: 3.38 }),
  posts: Object.freeze([{ x:-9.65, z:5.18 }, { x:1.65, z:5.18 }].map(Object.freeze)),
});

export function lastStopShell() {
  const { shop, wash, posts } = LAST_STOP;
  return [
    shop,
    ...[-1, 1].map(side => ({
      x: wash.x + side * (wash.w - wash.wall) / 2,
      z: wash.z, w: wash.wall, d: wash.d,
    })),
    ...posts.map(({ x, z }) => ({ x, z, w:.42, d:.42 })),
  ];
}

export function lastStopBodyParts(factor) {
  return lastStopShell().map(({ x, z, w, d }) => ({
    x:x*factor, z:z*factor, heading:0, halfW:w*factor/2, halfD:d*factor/2,
  }));
}
