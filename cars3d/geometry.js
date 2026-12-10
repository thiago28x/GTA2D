import * as THREE from "three";
import { WRAP_BANDS, WRAP_TEX_H } from "./textures.js";

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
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
    pts.push({ x: w.x - r, y: yBottom, tag: "underbody" });
    pts.push({ x: w.x - r * 0.74, y: shoulder, tag: "underbody" });
    pts.push({ x: w.x, y: archTop, tag: "underbody" });
    pts.push({ x: w.x + r * 0.74, y: shoulder, tag: "underbody" });
    pts.push({ x: w.x + r, y: yBottom, tag: "underbody" });
  }

  pts.push({ x: xFront, y: yBottom, tag: "front" });
  return pts;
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
 * Builds an extruded 2D side-profile car body using THREE.ExtrudeGeometry
 * with crisp planar UVs for the side caps (Group 0) and tagged-band UVs
 * for the extruded perimeter wrap (Group 1).
 */
export function createExtrudedCarBody(profilePoints, width, sideMaterial, wrapMaterial) {
  const shape = new THREE.Shape();
  shape.moveTo(profilePoints[0].x, profilePoints[0].y);
  for (let i = 1; i < profilePoints.length; i++) {
    shape.lineTo(profilePoints[i].x, profilePoints[i].y);
  }
  shape.closePath();

  let geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
    steps: 1,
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

          const u = clamp((vz + width * 0.5) / width, 0.015, 0.985);
          const v = vBottom + t * (vTop - vBottom);
          uv.setXY(i + j, u, v);
        }
      }
    }
  }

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
