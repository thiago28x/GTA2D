import * as THREE from "three";

// One unlit mesh for three painted arrows. A slightly longer footprint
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

export class TurnMarkers {
  constructor(scene, heightAt) {
    this.heightAt = heightAt;
    const geometry = new THREE.BufferGeometry();
    const indices = [], colors = [];
    const rim = new THREE.Color(0xe1fbff), blue = new THREE.Color(0x257eff);
    for (let base = 0; base < 3 * shape.length; base += shape.length) {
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
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * shape.length * 3), 3));
    this.centers = [];
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.94, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    }));
    this.mesh.layers.set(1); // world color only, skip the normal/outline pass
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  place({ x, z, inX, inZ, outX, outZ }) {
    const geometry = this.mesh.geometry;
    const position = geometry.attributes.position;
    let index = 0;
    this.centers.length = 0;
    // Quadratic arc through the junction, with tangents along the two roads.
    for (const t of [0.05, 0.5, 0.95]) {
      const u = 1 - t;
      const cx = x + 4 * (t * t * outX - u * u * inX);
      const cz = z + 4 * (t * t * outZ - u * u * inZ);
      const dx = u * inX + t * outX, dz = u * inZ + t * outZ;
      const len = Math.hypot(dx, dz) || 1;
      const fx = dx / len, fz = dz / len;
      this.centers.push({ cx, cz, fx, fz, alpha: -1 });

      // Fit one plane to the road under the tip and both rear corners.
      // Sample only when the turn changes, never during the per-frame fade.
      const halfLength = 1.3 * LENGTH_SCALE, halfWidth = 1.45 * WIDTH_SCALE;
      const rearX = cx - fx * halfLength, rearZ = cz - fz * halfLength;
      const tip = this.heightAt(cx + fx * halfLength, cz + fz * halfLength);
      const left = this.heightAt(rearX + fz * halfWidth, rearZ - fx * halfWidth);
      const right = this.heightAt(rearX - fz * halfWidth, rearZ + fx * halfWidth);
      const rear = (left + right) / 2;
      const rise = (tip - rear) / (2 * halfLength);
      const bank = (right - left) / (2 * halfWidth);
      const cy = (tip + rear) / 2 + PAINT_Y;
      for (const [side, forward] of shape) {
        const s = side * WIDTH_SCALE, f = forward * LENGTH_SCALE;
        position.setXYZ(index++, cx + f * fx - s * fz, cy + f * rise + s * bank, cz + f * fz + s * fx);
      }
    }
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  update(turn, x, z) {
    this.mesh.visible = !!turn;
    if (!turn) return;
    if (this.turn !== turn) {
      this.place(turn);
      this.turn = turn;
    }
    const color = this.mesh.geometry.attributes.color;
    for (let i = 0; i < this.centers.length; i++) {
      const c = this.centers[i];
      const dx = c.cx - x, dz = c.cz - z;
      const passed = (x - turn.x) * turn.inX + (z - turn.z) * turn.inZ >= -1 &&
        dx * c.fx + dz * c.fz <= 0;
      const alpha = passed ? 0 : Math.min(1, Math.max(0, (Math.hypot(dx, dz) - 2) / 2));
      if (alpha === c.alpha) continue;
      c.alpha = alpha;
      for (let j = 0; j < shape.length; j++) color.setW(i * shape.length + j, alpha);
      color.needsUpdate = true;
    }
  }
}
