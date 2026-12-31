// World-space catalog dimensions are also used by the raised pool's collider.
export const POOL_PROPS = Object.freeze([
  { type: "prop:pool-splash", id: "poolSplash", label: "Pool — inflatable splash", w: 2.18, d: 2.18 },
  { type: "prop:pool-frame", id: "poolFrame", label: "Pool — large above-ground frame", w: 5.6, d: 3.65, solid: true },
  { type: "prop:pool-backyard", id: "poolBackyard", label: "Pool — backyard in-ground", w: 7.6, d: 5.05 },
  { type: "prop:pool-lap", id: "poolLap", label: "Pool — community lap", w: 15.4, d: 9.4 },
  { type: "prop:pool-resort", id: "poolResort", label: "Pool — luxury resort", w: 15.2, d: 10.0 },
].map(Object.freeze));

// Keep the same local contour for the mesh, ground opening, and movement.
export function roundedPoolLoop(w, d, r) {
  return [[1,1],[-1,1],[-1,-1],[1,-1]].flatMap(([sx,sz], q) =>
    Array.from({length:4}, (_,i) => {
      const a = Math.PI * (q+i/3)/2;
      return [sx*(w/2-r)+r*Math.cos(a), sz*(d/2-r)+r*Math.sin(a)];
    }));
}

// The existing resort's closed forty-point outline, sampled once.
const resortOutline = [
  [-6,-.3],[-5.92285,-.97566],[-5.67685,-1.61640],[-5.24120,-2.08706],[-4.52842,-2.36228],
  [-3.71054,-2.49431],[-2.92320,-2.53424],[-2.11390,-2.45778],[-1.35,-2.31],[-.76267,-2.08651],
  [-.20859,-1.83312],[.39797,-1.73391],[1.06951,-1.84369],[1.77534,-2.00557],[2.63048,-2.11661],
  [3.60874,-2.21794],[4.47,-2.14],[5.02833,-1.88255],[5.48871,-1.50487],[5.77065,-1.04964],
  [5.87423,-.48778],[5.82681,.09970],[5.61359,.66613],[5.21586,1.22866],[4.71,1.66],
  [4.07176,1.90001],[3.33616,1.98973],[2.57207,1.98230],[1.73799,1.79774],[.90616,1.61010],
  [.17915,1.61399],[-.48709,1.73007],[-1.17,1.88],[-1.98992,2.12665],[-2.83043,2.37712],
  [-3.62336,2.39140],[-4.39904,2.18511],[-5.08018,1.80994],[-5.56136,1.24170],[-5.87924,.47169],
];
const resortLoop = factor => resortOutline.map(([x,z]) => [x*factor,z*factor+.51]);
const basin = (opening, coping, waterY, floorY, stairX, stairZ) => Object.freeze({
  opening, coping, waterY, floorY,
  treads: stairX == null ? [] : [.23,.05,-.17].map((y,i) => ({ x:stairX-i*.32, z:stairZ, y })),
});
export const POOL_TREAD_WIDTH = .32;
export const POOL_TREAD_DEPTH = 1.25;
export const POOL_COPING_Y = .267;
const basins = new Map([
  ["prop:pool-backyard",basin(roundedPoolLoop(5.62,3.05,.31),roundedPoolLoop(6.02,3.45,.48),.182,-.55,2.65,0)],
  ["prop:pool-lap",basin(roundedPoolLoop(12.2,6.25,.17),roundedPoolLoop(12.62,6.67,.31),.176,-.58)],
  ["prop:pool-resort",basin(resortLoop(1),resortLoop(1.058),.189,-.57,5.69,.51)],
]);
export function poolBasinSpec(type) { return basins.get(type); }

const propsByType = new Map(POOL_PROPS.map(prop => [prop.type, prop]));

// The raised shell is a solid obstacle. In-ground basins use their own
// shared walking/swimming profile rather than a solid foot collider.
export function poolPropCollider(entry) {
  const prop = propsByType.get(entry?.assetType);
  if (!(prop?.solid || poolBasinSpec(entry?.assetType)) || entry.deleted) return null;
  const scale = Number(entry.scale ?? 1);
  const rotY = Number(entry.rotY ?? 0);
  const x = Number(entry.pos?.[0]), z = Number(entry.pos?.[2]);
  if (!(scale > 0) || ![scale, rotY, x, z].every(Number.isFinite)) return null;
  const halfW = prop.w * scale / 2, halfD = prop.d * scale / 2;
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const shape = { halfW, halfD, offsetZ: 0 };
  return { ownerId: entry.id, x, z, rotY, halfW: c * halfW + s * halfD, halfD: s * halfW + c * halfD,
    body: shape, footPassable: !prop.solid, drivingFootprint: shape };
}
