import * as THREE from "three";
import { dividedRoadLayout, getRoadTypeSpec } from "../shared/road-network.js";

const SPACING = 5.4;
const COUNT = 10;
const REACH = SPACING * COUNT;
const SMOOTH = 2.4;

// One unlit mesh for the road preview. A slightly longer footprint
// keeps the V legible when viewed at a shallow angle from behind the car.
const WIDTH_SCALE = 0.72;
const LENGTH_SCALE = 0.88;
// Road surfaces sit up to 0.087 above the terrain, plus 0.023 on grades
// and 0.006 for lane paint (see buildSingleRoadMesh).
const PAINT_Y = 0.12;
const shape = [
  [0, 1.3], [-1.45, -0.25], [-1.45, -1.3], [0, 0.05], [1.45, -1.3], [1.45, -0.25],
  [0, 1.04], [-1.27, -0.32], [-1.27, -0.9], [0, 0.29], [1.27, -0.9], [1.27, -0.32],
];

function sampleRoad(route, start, distance) {
  for (let i = start + 1; i < route.length; i++) {
    const [x, z] = route[i - 1];
    const dx = route[i][0] - x, dz = route[i][1] - z;
    const length = Math.hypot(dx, dz);
    if (length && distance <= length) {
      const t = Math.max(0, distance / length);
      return [x + dx * t, z + dz * t];
    }
    distance -= length;
  }
  return route.at(-1);
}

export function roadLaneOffsetAt(x, z, sampledRoads) {
  if (!Array.isArray(sampledRoads) || !Number.isFinite(x) || !Number.isFinite(z)) return 0;
  let bestDistSq = Infinity;
  let bestRoad = null;
  for (const road of sampledRoads) {
    const samples = road?.samples;
    if (!Array.isArray(samples) || samples.length < 2) continue;
    const maxDist = (road.width || 6) * 0.65 + 1.5;
    const maxDistSq = maxDist * maxDist;
    for (let i = 0; i + 1 < samples.length; i++) {
      const [ax, az] = samples[i];
      const [bx, bz] = samples[i + 1];
      const dx = bx - ax, dz = bz - az;
      const lenSq = dx * dx + dz * dz;
      const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq)) : 0;
      const px = ax + dx * t - x;
      const pz = az + dz * t - z;
      const dSq = px * px + pz * pz;
      if (dSq <= maxDistSq && dSq < bestDistSq) {
        bestDistSq = dSq;
        bestRoad = road;
      }
    }
  }
  if (!bestRoad) return 0;
  const spec = getRoadTypeSpec(bestRoad.road?.type);
  const divided = spec ? dividedRoadLayout(spec) : null;
  if (divided) return divided.offset;
  if ((bestRoad.width || 0) >= 5) return Math.max(1.4, bestRoad.width * 0.25);
  return 0;
}

export class TurnMarkers {
  constructor(scene, heightAt, { laneOffsetAt = null } = {}) {
    this.heightAt = heightAt;
    this.laneOffsetAt = laneOffsetAt;
    const geometry = new THREE.BufferGeometry();
    const indices = [], colors = [];
    const rim = new THREE.Color(0xe1fbff), blue = new THREE.Color(0x257eff);
    for (let base = 0; base < COUNT * shape.length; base += shape.length) {
      for (let i = 0; i < 6; i++) {
        const a = base + i, b = base + (i + 1) % 6;
        indices.push(a, b, b + 6, a, b + 6, a + 6);
        colors.push(rim.r, rim.g, rim.b, 1);
      }
      for (const i of [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]) indices.push(base + 6 + i);
      for (let i = 0; i < 6; i++) colors.push(blue.r, blue.g, blue.b, 1);
    }
    geometry.setIndex(indices);
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(COUNT * shape.length * 3), 3));
    this.centers = [];
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.94, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    }));
    this.mesh.layers.set(1); // world color only, skip the normal/outline pass
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  place(route, start) {
    // Measure back from the destination. As the route is replanned, the
    // arrows stay painted on the same spots instead of sliding with the car.
    let total = 0;
    for (let i = start + 1; i < route.length; i++) {
      total += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
    }
    const previous = this.centers;
    this.centers = [];
    const geometry = this.mesh.geometry;
    const position = geometry.attributes.position;
    let index = 0;
    // Leave half a step between the last arrow and the pin.
    const first = (total + SPACING / 2) % SPACING;
    for (let d = first; d < REACH && d <= total - SPACING / 2 + 1e-6; d += SPACING) {
      if (d < 2) continue;
      const before = sampleRoad(route, start, d - SMOOTH);
      const center = sampleRoad(route, start, d);
      const after = sampleRoad(route, start, d + SMOOTH);
      // Round off the tip of sharp corners and face down the next street.
      let cx = (before[0] + 2 * center[0] + after[0]) / 4;
      let cz = (before[1] + 2 * center[1] + after[1]) / 4;
      const dx = after[0] - before[0], dz = after[1] - before[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.1) continue;
      const fx = dx / len, fz = dz / len;
      const laneOffset = this.laneOffsetAt ? this.laneOffsetAt(cx, cz) : 0;
      if (laneOffset) {
        cx -= fz * laneOffset;
        cz += fx * laneOffset;
      }
      const old = previous.find(c => Math.abs(c.cx - cx) < 0.01 && Math.abs(c.cz - cz) < 0.01 &&
        c.fx * fx + c.fz * fz > 0.9999);
      const plane = old || this.roadPlane(cx, cz, fx, fz);
      const { cy, rise, bank } = plane;
      this.centers.push({ cx, cz, fx, fz, cy, rise, bank, distance: d, alpha: -1 });
      for (const [side, forward] of shape) {
        const s = side * WIDTH_SCALE, f = forward * LENGTH_SCALE;
        position.setXYZ(index++, cx + f * fx - s * fz, cy + f * rise + s * bank, cz + f * fz + s * fx);
      }
    }
    geometry.setDrawRange(0, this.centers.length * geometry.index.count / COUNT);
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  roadPlane(cx, cz, fx, fz) {
    // Fit one plane to the road under the tip and both rear corners.
    // Sample only for new arrows, never during the per-frame fade.
    const halfLength = 1.3 * LENGTH_SCALE, halfWidth = 1.45 * WIDTH_SCALE;
    const rearX = cx - fx * halfLength, rearZ = cz - fz * halfLength;
    const tip = this.heightAt(cx + fx * halfLength, cz + fz * halfLength);
    const left = this.heightAt(rearX + fz * halfWidth, rearZ - fx * halfWidth);
    const right = this.heightAt(rearX - fz * halfWidth, rearZ + fx * halfWidth);
    const rear = (left + right) / 2;
    const rise = (tip - rear) / (2 * halfLength);
    const bank = (right - left) / (2 * halfWidth);
    const cy = (tip + rear) / 2 + PAINT_Y;
    return { cy, rise, bank };
  }

  update(route, x, z, start = 0) {
    this.mesh.visible = !!route && route.length > start + 1;
    if (!this.mesh.visible) return;
    if (this.route !== route) {
      this.place(route, start);
      this.route = route;
    }
    const moved = Math.hypot(x - route[0][0], z - route[0][1]);
    const color = this.mesh.geometry.attributes.color;
    for (let i = 0; i < this.centers.length; i++) {
      const c = this.centers[i];
      const near = (Math.hypot(c.cx - x, c.cz - z) - 2) / 2;
      const far = (REACH - c.distance + moved) / 20;
      const alpha = Math.max(0, Math.min(1, near, far));
      if (alpha === c.alpha) continue;
      c.alpha = alpha;
      for (let j = 0; j < shape.length; j++) color.setW(i * shape.length + j, alpha);
      color.needsUpdate = true;
    }
  }
}
