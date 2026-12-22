import * as THREE from "three";

// One unlit mesh for all three arrows. Each V has a pale rim and two
// shaded halves. Lift the nose so it's readable from a low chase camera.
const shape = [
  [0, 1.3], [-1.45, -0.25], [-1.45, -1.3], [0, 0.05], [1.45, -1.3], [1.45, -0.25],
  [0, 1.04], [-1.27, -0.32], [-1.27, -0.9], [0, 0.29], [1.27, -0.9], [1.27, -0.32],
];

export class TurnMarkers {
  constructor(scene, heightAt) {
    this.heightAt = heightAt;
    const geometry = new THREE.BufferGeometry();
    const indices = [], colors = [];
    const rim = new THREE.Color(0xe1fbff), blue = new THREE.Color(0x1660ff), light = new THREE.Color(0x30adff);
    for (let base = 0; base < 3 * shape.length; base += shape.length) {
      for (let i = 0; i < 6; i++) {
        const a = base + i, b = base + (i + 1) % 6;
        indices.push(a, b, b + 6, a, b + 6, a + 6);
        colors.push(rim.r, rim.g, rim.b, 1);
      }
      for (const i of [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]) indices.push(base + 6 + i);
      for (const c of [blue, light, light, blue, blue, blue]) colors.push(c.r, c.g, c.b, 1);
    }
    geometry.setIndex(indices);
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * shape.length * 3), 3));
    this.centers = [];
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.94, depthWrite: false, toneMapped: false,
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
    for (const t of [0.08, 0.5, 0.92]) {
      const u = 1 - t;
      const cx = x + 5 * (t * t * outX - u * u * inX);
      const cz = z + 5 * (t * t * outZ - u * u * inZ);
      const cy = this.heightAt(cx, cz) + 0.85;
      const dx = u * inX + t * outX, dz = u * inZ + t * outZ;
      const len = Math.hypot(dx, dz) || 1;
      this.centers.push({ cx, cz, fx: dx / len, fz: dz / len, alpha: -1 });
      for (const [side, forward] of shape) {
        position.setXYZ(index++, cx + 0.68 * (forward * dx - side * dz) / len,
          cy + forward * 0.38, cz + 0.68 * (forward * dz + side * dx) / len);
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
      const alpha = passed ? 0 : Math.min(1, Math.max(0, (Math.hypot(dx, dz) - 3) / 3));
      if (alpha === c.alpha) continue;
      c.alpha = alpha;
      for (let j = 0; j < shape.length; j++) color.setW(i * shape.length + j, alpha);
      color.needsUpdate = true;
    }
  }
}
