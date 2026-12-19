export const MANATEE_MAILBOX_ASSET = "prop:manatee-mailbox";

// Keep only the stone body and plinth solid; the little flag doesn't block the driveway.
// Used by both the authored-world renderer and the server's static collision layout.
export function manateeMailboxCollider(entry) {
  if (entry.assetType !== MANATEE_MAILBOX_ASSET) return null;
  const scale = Number(entry.scale) || 1, rotY = Number(entry.rotY) || 0;
  const halfW = .54 * scale, halfD = .57 * scale, localZ = -.10 * scale;
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const body = { halfW, halfD, offsetZ: 0 };
  return {
    x: (Number(entry.pos?.[0]) || 0) + localZ * s,
    z: (Number(entry.pos?.[2]) || 0) + localZ * c,
    halfW: Math.abs(c) * halfW + Math.abs(s) * halfD,
    halfD: Math.abs(s) * halfW + Math.abs(c) * halfD,
    rotY, body, drivingFootprint: body,
  };
}
