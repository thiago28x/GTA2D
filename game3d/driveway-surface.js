import * as THREE from "three";

// Derive the pad's actual top-face UV transform instead of guessing its tile
// size. This also keeps rotated, resized and clipped pads exactly in phase.
export function padTopUv(mesh) {
  const { position, uv, normal } = mesh.geometry.attributes;
  if (!position || !uv || !normal) return null;
  const { index } = mesh.geometry;
  const at = i => index ? index.getX(i) : i;
  const local = new THREE.Vector3();
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    if (normal.getY(a) < 0.5 || normal.getY(b) < 0.5 || normal.getY(c) < 0.5) continue;
    const p = [a, b, c].map(j => local.fromBufferAttribute(position, j).applyMatrix4(mesh.matrixWorld).clone());
    const bx = p[1].x - p[0].x, bz = p[1].z - p[0].z;
    const cx = p[2].x - p[0].x, cz = p[2].z - p[0].z;
    const det = bx * cz - bz * cx;
    if (Math.abs(det) < 1e-6) continue;
    const u = uv.getX(a), v = uv.getY(a);
    const bu = uv.getX(b) - u, bv = uv.getY(b) - v;
    const cu = uv.getX(c) - u, cv = uv.getY(c) - v;
    return (x, z) => {
      const dx = x - p[0].x, dz = z - p[0].z;
      const s = (dx * cz - dz * cx) / det, t = (dz * bx - dx * bz) / det;
      return [u + s * bu + t * cu, v + s * bv + t * cv];
    };
  }
  return null;
}

export function applyPadTopUv(geometry, project) {
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, ...project(position.getX(i), position.getZ(i)));
  }
  uv.needsUpdate = true;
}

export function drivewaySource(patch, pads, clippedSurfaces = []) {
  if (!pads?.length && !clippedSurfaces.length) return null;
  const { port, target, width } = patch;
  const dx = target[0] - port[0], dz = target[1] - port[1];
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return null;
  const x = dx / len, z = dz / len;
  const ray = new THREE.Raycaster();
  const candidates = [];
  for (const pad of pads || []) {
    const data = pad.userData;
    // The connection should inherit paving, not grass, a parking stripe,
    // a curb or a walkway detail painted on top of a larger pad.
    if (!pad.visible || !data.groundPad || data.lawn ||
        data.groundPad.width < 1.2 || data.groundPad.depth < 1.2 ||
        !pad.material?.isMaterial) continue;
    const project = padTopUv(pad);
    if (!project) continue;
    candidates.push({ material: pad.material, project, pad,
      priority: data.isDriveway ? 2 : data.parking ? 1 : 0 });
  }
  for (const surface of clippedSurfaces) candidates.push(surface);
  if (!candidates.length) return null;

  // Search along the way out of the property, just beyond the road-facing
  // connection port (which is normally placed slightly outside the pad).
  // Prefer the pad that actually meets the connector, never an unrelated lot.
  const lateral = Math.min(0.75, width * 0.24);
  for (const t of [0, .25, -.25, .55, -.55, .85, -.85, 1.25, -1.25]) {
    let best = null, score = -Infinity;
    for (const candidate of candidates) {
      let coverage = 0, center = false, height = -Infinity;
      for (const side of [0, -lateral, lateral]) {
        const px = port[0] + x * t - z * side, pz = port[1] + z * t + x * side;
        if (candidate.pad) {
          ray.ray.origin.set(px, 5000, pz);
          ray.ray.direction.set(0, -1, 0);
          const hit = ray.intersectObject(candidate.pad, false)[0];
          if (!hit) continue;
          height = Math.max(height, hit.point.y);
        } else if (!candidate.contains(px, pz)) continue;
        coverage++;
        if (!side) center = true;
      }
      if (!coverage) continue;
      const value = (center ? 6 : 0) + coverage + candidate.priority * 0.25 + Math.min(.2, Math.max(-.2, height)) * .01;
      if (value > score) { score = value; best = candidate; }
    }
    if (best) return best;
  }
  return null;
}

export function cloneDrivewayMaterial(source) {
  const material = source.clone();
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -2;
  return material;
}

