export const yardWidth = 14;
export const yardDepth = 10;
export const rearYardZ = -8.6;

// Local [x, z, width, depth]. Leave the forward half of the right side open.
export const yardFences = [
  [0, -5, 14, .1], [0, 5, 14, .1], [-7, 0, .1, 10], [7, -2.5, .1, 5],
];
export const yardShed = [5.25, -3.35, 2.8, 2.6];

export function impoundColliders(entry) {
  const attached = entry.assetType === "house:policeStation" && entry.buildingProps?.impoundYard;
  if (!attached && entry.assetType !== "house:impoundYard") return [];
  return yardColliders(entry, [...yardFences, yardShed], attached ? rearYardZ : 0);
}

export function yardColliders(entry, sections, offsetZ = 0, maxLength = 2.8) {
  const rotY = entry.rotY || 0, scale = entry.scale || 1;
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const walls = [];
  for (const [x, z, w, d] of sections) {
    // Short sections keep the world-aligned broad phase clear of the driving aisle.
    const count = Math.ceil(Math.max(w, d) / maxLength);
    const dx = w > d ? w / count : 0, dz = d > w ? d / count : 0;
    const halfW = (dx || w) * scale / 2, halfD = (dz || d) * scale / 2;
    for (let i = 0; i < count; i++) {
      const t = i + .5 - count / 2;
      const u = (x + t * dx) * scale, v = (z + t * dz + offsetZ) * scale;
      walls.push({
        x: entry.pos[0] + u*c + v*s, z: entry.pos[2] - u*s + v*c, rotY,
        halfW: Math.abs(c)*halfW + Math.abs(s)*halfD,
        halfD: Math.abs(s)*halfW + Math.abs(c)*halfD,
        body: { halfW, halfD, offsetZ: 0 },
      });
    }
  }
  return walls;
}
