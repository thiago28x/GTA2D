export const FENDER_BENDER_ASSET = "prop:fender-bender";
export const FENDER_BENDER_POST_X = Object.freeze([-2.62, 2.62]);
export const FENDER_BENDER_POST_Z = -.26;

// Only the two poles and their feet occupy ground. The space below the
// elevated board must not become an invisible wall between posts.
export function fenderBenderColliders(entry) {
  if (entry.assetType !== FENDER_BENDER_ASSET) return [];
  const scale = Number(entry.scale) || 1, rotY = Number(entry.rotY) || 0;
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const halfW = .48 * scale, halfD = .50 * scale;
  const postZ = FENDER_BENDER_POST_Z * scale;
  const body = { halfW, halfD, offsetZ: 0 };
  return FENDER_BENDER_POST_X.map(dx => ({
    x: (Number(entry.pos?.[0]) || 0) + dx * scale * c + postZ * s,
    z: (Number(entry.pos?.[2]) || 0) - dx * scale * s + postZ * c,
    halfW: Math.abs(c) * halfW + Math.abs(s) * halfD,
    halfD: Math.abs(s) * halfW + Math.abs(c) * halfD,
    rotY, body, drivingFootprint: body,
  }));
}
