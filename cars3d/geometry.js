import * as THREE from "three";
import { WRAP_BANDS, WRAP_TEX_H } from "./textures.js";

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Generates CCW profile vertices along the bottom underbody, carving clean
 * polygonal wheel-well cutouts at rear and front axle coordinates.
 */
export function buildBottomProfilePoints({ xRear, xFront, yBottom, wheels }) {
  const sorted = [...wheels].sort((a, b) => a.x - b.x);
  const pts = [{ x: xRear, y: yBottom, tag: "underbody" }];

  for (const w of sorted) {
    const r = w.archR;
    const archTop = w.y + r;
    const shoulder = w.y + r * 0.72;
    if (w.flatArch) {
      for (const [x, y] of flatWheelArch(w, yBottom)) pts.push({ x, y, tag: "underbody" });
      continue;
    }
    pts.push({ x: w.x - r, y: yBottom, tag: "underbody" });
    pts.push({ x: w.x - r * 0.74, y: shoulder, tag: "underbody" });
    pts.push({ x: w.x, y: archTop, tag: "underbody" });
    pts.push({ x: w.x + r * 0.74, y: shoulder, tag: "underbody" });
    pts.push({ x: w.x + r, y: yBottom, tag: "underbody" });
  }

  pts.push({ x: xFront, y: yBottom, tag: "front" });
  return pts;
}

/** Flat-topped, faceted opening for angular truck fenders. */
export function flatWheelArch({ x, y, archR: r }, bottomY) {
  return [
    [x - r, bottomY], [x - r * 0.91, y + r * 0.46],
    [x - r * 0.60, y + r * 0.87], [x + r * 0.60, y + r * 0.87],
    [x + r * 0.91, y + r * 0.46], [x + r, bottomY],
  ];
}

/**
 * Computes bounding box of an array of { x, y } points.
 */
export function computeProfileBounds(points) {
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const p of points) {
    if (p.x < xMin) xMin = p.x;
    if (p.x > xMax) xMax = p.x;
    if (p.y < yMin) yMin = p.y;
    if (p.y > yMax) yMax = p.y;
  }
  return { xMin, xMax, yMin, yMax };
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const rx = px - projX;
  const ry = py - projY;
  return rx * rx + ry * ry;
}

/**
 * Folds the outer quarter of the nose back. The upper edge stays on the
 * original hood plane, including where the light strip wraps the corners.
 */
export function frontCornerPoint(x, y, z, halfW, corner) {
  const widthWeight = clamp((Math.abs(z) / halfW - 0.75) * 4, 0, 1);
  const lengthWeight = clamp((x - corner.startX) / (corner.endX - corner.startX), 0, 1);
  const shift = corner.depth * widthWeight * lengthWeight;
  const deckWeight = clamp((y - corner.noseY + 0.085) / 0.085, 0, 1);
  return [x - shift, y + shift * corner.deckSlope * deckWeight, z];
}

/**
 * Builds an extruded 2D side-profile car body using THREE.ExtrudeGeometry
 * with crisp planar UVs for the side caps (Group 0) and tagged-band UVs
 * for the extruded perimeter wrap (Group 1).
 *
 * Supports optional organic low-poly sculpting (`shaping`) so cabins taper
 * smoothly inward above the beltline (tumblehome), roofs have a subtle
 * arched crown instead of a flat slab, and noses/tails gently round in.
 */
export function createExtrudedCarBody(
  profilePoints,
  width,
  sideMaterial,
  wrapMaterial,
  shaping = {}
) {
  const shape = new THREE.Shape();
  shape.moveTo(profilePoints[0].x, profilePoints[0].y);
  for (let i = 1; i < profilePoints.length; i++) {
    shape.lineTo(profilePoints[i].x, profilePoints[i].y);
  }
  shape.closePath();

  const roofCrown = shaping.roofCrown ?? 0.045;
  const hoodCrown = shaping.hoodCrown ?? 0.018;
  const cabinTaper = shaping.cabinTaper ?? 0.16;
  const noseTaper = shaping.noseTaper ?? 0.05;
  const tailTaper = shaping.tailTaper ?? 0.035;
  const noseRound = shaping.noseRound ?? 0.035;
  const useMultiSlice = roofCrown > 0.001 || hoodCrown > 0.001 || noseRound > 0.001;

  let geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
    steps: shaping.frontCorner ? 8 : useMultiSlice ? 4 : 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -width * 0.5);

  if (geo.index) {
    geo = geo.toNonIndexed();
  }

  // Build tagged segment table with cumulative arc lengths per tag
  const edges = [];
  const spanTotals = new Map();
  const n = profilePoints.length;
  for (let i = 0; i < n; i++) {
    const p0 = profilePoints[i];
    const p1 = profilePoints[(i + 1) % n];
    const tag = p0.tag || "underbody";
    const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const startDist = spanTotals.get(tag) || 0;
    spanTotals.set(tag, startDist + len);
    edges.push({ p0, p1, tag, len, startDist });
  }
  for (const e of edges) {
    e.spanLen = Math.max(1e-5, spanTotals.get(e.tag) || 1);
  }

  const bounds = computeProfileBounds(profilePoints);
  const spanX = Math.max(1e-5, bounds.xMax - bounds.xMin);
  const spanY = Math.max(1e-5, bounds.yMax - bounds.yMin);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const halfTexelV = 0.35 / WRAP_TEX_H;
  const halfW = Math.max(1e-5, width * 0.5);

  // Track which vertices belong to roof/windshield/hood for smooth crowning
  const vCount = pos.count;
  const vertexTags = new Array(vCount);

  for (const group of geo.groups) {
    const start = group.start;
    const end = group.start + group.count;

    if (group.materialIndex === 0) {
      // Group 0: Side profile caps (left and right sides of the car)
      for (let i = start; i < end; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const u = clamp((x - bounds.xMin) / spanX, 0.002, 0.998);
        const v = clamp((y - bounds.yMin) / spanY, 0.002, 0.998);
        uv.setXY(i, u, v);
        vertexTags[i] = "side";
      }
    } else {
      // Group 1: Extruded perimeter (front, hood, windshield, roof, rearWindow, trunk, rear, underbody)
      for (let i = start; i < end; i += 3) {
        const mx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
        const my = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;

        let bestEdge = edges[0];
        let bestDist = Infinity;
        for (let k = 0; k < edges.length; k++) {
          const e = edges[k];
          const d = pointToSegmentDistSq(mx, my, e.p0.x, e.p0.y, e.p1.x, e.p1.y);
          if (d < bestDist) {
            bestDist = d;
            bestEdge = e;
          }
        }

        const band = WRAP_BANDS[bestEdge.tag] || WRAP_BANDS.underbody;
        const vBottom = 1 - band.y1 / WRAP_TEX_H + halfTexelV;
        const vTop = 1 - band.y0 / WRAP_TEX_H - halfTexelV;

        if (bestEdge.tag === "underbody") {
          const midV = (vBottom + vTop) * 0.5;
          for (let j = 0; j < 3; j++) {
            uv.setXY(i + j, 0.5, midV);
            vertexTags[i + j] = "underbody";
          }
          continue;
        }

        const dx = bestEdge.p1.x - bestEdge.p0.x;
        const dy = bestEdge.p1.y - bestEdge.p0.y;
        const lenSq = Math.max(1e-9, dx * dx + dy * dy);

        for (let j = 0; j < 3; j++) {
          const vx = pos.getX(i + j);
          const vy = pos.getY(i + j);
          const vz = pos.getZ(i + j);

          const segT = clamp(((vx - bestEdge.p0.x) * dx + (vy - bestEdge.p0.y) * dy) / lenSq, 0, 1);
          const t = (bestEdge.startDist + segT * bestEdge.len) / bestEdge.spanLen;

          const u = clamp((vz + halfW) / width, 0.015, 0.985);
          const v = vBottom + t * (vTop - vBottom);
          uv.setXY(i + j, u, v);
          vertexTags[i + j] = bestEdge.tag;
        }
      }
    }
  }

  // Apply watertight sculpted deformation AFTER UVs are assigned:
  // 1) Tumblehome: narrow the cabin/greenhouse cleanly above beltlineY
  // 2) Roof/hood crown: gently arch interior Z slices (0 at side caps => 100% watertight!)
  // 3) Subtle nose & tail rounding/taper so cars feel sleek rather than brick-like
  const beltY = shaping.beltlineY ?? (bounds.yMin + spanY * 0.54);
  const upperSpan = Math.max(0.08, bounds.yMax - beltY);
  const frontStart = bounds.xMax - spanX * 0.22;
  const rearEnd = bounds.xMin + spanX * 0.18;

  for (let i = 0; i < vCount; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const uZ = clamp(z / halfW, -1, 1);
    const edgeFactor = uZ * uZ; // 0 at center, 1 at outer side caps
    const crownProfile = Math.max(0, 1 - edgeFactor); // 1 at center, 0 at outer side caps

    // Tumblehome width scale above beltline
    let zScale = 1.0;
    if (cabinTaper > 0.001 && y > beltY) {
      const tUp = smoothstep((y - beltY) / upperSpan);
      zScale *= 1 - cabinTaper * tUp;
    }

    // Subtle nose & tail width taper
    if (noseTaper > 0.001 && x > frontStart) {
      const tFront = smoothstep((x - frontStart) / Math.max(0.05, bounds.xMax - frontStart));
      zScale *= 1 - noseTaper * tFront;
    }
    if (tailTaper > 0.001 && x < rearEnd) {
      const tRear = smoothstep((rearEnd - x) / Math.max(0.05, rearEnd - bounds.xMin));
      zScale *= 1 - tailTaper * tRear;
    }

    z *= zScale;

    // Subtle roof & hood crown along interior Z slices (leaves outer edge & underbody untouched)
    if (crownProfile > 0.001 && y > bounds.yMin + 0.16) {
      if (y >= beltY - 0.03) {
        const tUp = smoothstep((y - (beltY - 0.03)) / (upperSpan + 0.03));
        const lift = hoodCrown + (roofCrown - hoodCrown) * tUp;
        y += lift * crownProfile;
      } else if (hoodCrown > 0.001 && x > bounds.xMin + spanX * 0.55) {
        const tHood = smoothstep((y - (bounds.yMin + 0.16)) / Math.max(0.05, beltY - bounds.yMin - 0.16));
        y += hoodCrown * tHood * crownProfile;
      }
    }

    // Gentle front/rear curvature across Z (center protrudes slightly vs outer corners)
    if (noseRound > 0.001 && crownProfile > 0.001 && y > bounds.yMin + 0.04) {
      if (x > frontStart) {
        const tFront = smoothstep((x - frontStart) / Math.max(0.05, bounds.xMax - frontStart));
        x += noseRound * tFront * crownProfile;
      } else if (x < rearEnd) {
        const tRear = smoothstep((rearEnd - x) / Math.max(0.05, rearEnd - bounds.xMin));
        x -= noseRound * 0.65 * tRear * crownProfile;
      }
    }

    if (shaping.frontCorner && x > shaping.frontCorner.startX) {
      [x, y, z] = frontCornerPoint(x, y, z, halfW, shaping.frontCorner);
      // Reproject moved side vertices so the front fold cannot stretch the
      // planar artwork across untouched door and fender panels.
      if (vertexTags[i] === "side") {
        uv.setXY(i, clamp((x - bounds.xMin) / spanX, 0.002, 0.998),
          clamp((y - bounds.yMin) / spanY, 0.002, 0.998));
      }
    }
    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, [sideMaterial, wrapMaterial]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a single 3D pixel-art wheel cylinder aligned along Z axis.
 */
export function createCarWheel(radius, tireWidth, tireMat, capMat) {
  const geo = new THREE.CylinderGeometry(radius, radius, tireWidth, 12);
  geo.rotateX(Math.PI / 2);

  const mesh = new THREE.Mesh(geo, [tireMat, capMat, capMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
