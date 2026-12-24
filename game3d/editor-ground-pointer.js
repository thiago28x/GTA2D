import { landHeight } from "../shared/island-math.js";

// Each iteration intersects the same immutable ray with a horizontal plane.
// Once the sampled plane is bit-identical, the remaining iterations would
// repeat the exact point. No tolerance, approximation, or height change.
export function refineEditorGroundHit(ray, plane, point, map, sample = landHeight) {
  let previous;
  for (let i = 0; i < 4; i++) {
    const height = sample(point.x, point.z, map);
    if (i && Object.is(height, previous)) break;
    plane.constant = -height;
    if (!ray.intersectPlane(plane, point)) return null;
    previous = height;
  }
  return point;
}
