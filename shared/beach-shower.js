export const BEACH_SHOWER_ASSET = "prop:beach-shower";

const supports = Object.freeze([
  // Only the pipe and the two thin signposts block movement. The stained
  // slab, shallow puddle, and drain are entirely walkable.
  { x: -.91, z: -.47, halfW: .21, halfD: .21 },
  { x: .30, z: -.99, halfW: .06, halfD: .06 },
  { x: 1.24, z: -.99, halfW: .06, halfD: .06 },
]);

export function beachShowerColliders(entry) {
  if (entry.assetType !== BEACH_SHOWER_ASSET) return [];
  const scale = Number(entry.scale) || 1;
  const rotY = Number(entry.rotY) || 0;
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const x = Number(entry.pos?.[0]) || 0, z = Number(entry.pos?.[2]) || 0;
  return supports.map(part => {
    const halfW = part.halfW * scale, halfD = part.halfD * scale;
    const body = { halfW, halfD, offsetZ: 0 };
    return {
      x: x + scale * (part.x * c + part.z * s),
      z: z + scale * (-part.x * s + part.z * c),
      halfW: Math.abs(c) * halfW + Math.abs(s) * halfD,
      halfD: Math.abs(s) * halfW + Math.abs(c) * halfD,
      rotY, body, drivingFootprint: body,
    };
  });
}
