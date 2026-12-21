import { pointInParts } from "../shared/ground-resolver.js";
import { isPointInPolygon2D } from "../shared/island-math.js";

const PAD_LABELS = {
  driveway: "Driveway", carPad: "Parking pad", yardBase: "Foundation pad",
  parking: "Parking pad", walkway: "Walkway", sandPad: "Sand pad",
  marking: "Ground marking", playcourt: "Court surface",
};

export function groundPadLabel(part) {
  return PAD_LABELS[part] ?? "Ground pad";
}

export function patchAt(patches, x, z) {
  return patches.filter(p => pointInParts(x, z, p.parts))
    .sort((a, b) => b.height - a.height || b.priority - a.priority)[0] ?? null;
}

export function strokeRing(stroke) {
  const ring = [];
  for (let i = 0; i + 1 < stroke.points.length; i += 2) ring.push([stroke.points[i], stroke.points[i+1]]);
  return ring;
}

function brushContains(stroke, x, z) {
  const radius2 = stroke.radius ** 2;
  let ax = stroke.points[0], az = stroke.points[1];
  for (let i = 0; i + 1 < stroke.points.length; i += 2) {
    const bx = stroke.points[i], bz = stroke.points[i+1], dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 <= radius2) return true;
    ax = bx; az = bz;
  }
  return false;
}

// Only discrete hardscape shapes are Objects. Coast, turf, freely painted
// terrain and roads still use their dedicated editing tools.
export function paintedPadAt(strokes, x, z) {
  for (let i = (strokes?.length ?? 0) - 1; i >= 0; i--) {
    const stroke = strokes[i];
    const hardscape = stroke.surface === "asphalt" || stroke.surface === "concrete";
    if (!hardscape && !stroke.erase) continue;
    const isPolygon = stroke.shape === "polygon";
    const ring = isPolygon ? strokeRing(stroke) : null;
    if (!(isPolygon ? isPointInPolygon2D(x, z, ring) : brushContains(stroke, x, z))) continue;
    return isPolygon && hardscape && !stroke.erase ? { index: i, stroke, ring } : null;
  }
  return null;
}
