import * as THREE from "three";

const DASH = 0.88, PERIOD = 1.46, WIDTH = 0.11;
const GROUND_OFFSET = 0.14;

// One instanced draw for the entire trail. Measure from the goal so the
// gaps stay in place as the player moves and the first road segment changes.
export class WalkingTrail {
  constructor(scene, heightAt) {
    this.scene = scene;
    this.heightAt = heightAt;
    this.heights = new WeakMap();
    this.matrix = new THREE.Matrix4();
    this.geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.material = new THREE.MeshBasicMaterial({
      color: 0x19bcff, toneMapped: false, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
  }

  reserve(count) {
    if (this.mesh?.instanceMatrix.count >= count) return;
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.dispose();
    }
    const capacity = THREE.MathUtils.ceilPowerOfTwo(Math.max(64, count));
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    mesh.name = "Walking trail";
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.layers.set(1); // color pass only
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.mesh = mesh;
  }

  segment(a, b, trim = 0) {
    const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y;
    const length = Math.hypot(dx, dz);
    if (length <= trim + 0.001) return;
    const wx = WIDTH * dz / length, wz = -WIDTH * dx / length;
    for (let start = -(a.distance % PERIOD); start < length - trim; start += PERIOD) {
      const lo = Math.max(0, start), hi = Math.min(length - trim, start + DASH);
      if (hi <= lo) continue;
      const mid = (lo + hi) / (2 * length), scale = (hi - lo) / length;
      this.matrix.set(
        wx, 0, dx * scale, a.x + dx * mid,
        0, 1, dy * scale, a.y + dy * mid + GROUND_OFFSET,
        wz, 0, dz * scale, a.z + dz * mid,
        0, 0, 0, 1,
      );
      this.mesh.setMatrixAt(this.mesh.count++, this.matrix);
    }
  }

  build(route) {
    this.route = route;
    const points = this.points = [];
    let distance = 0;
    for (let i = route.length - 1; i >= 0; i--) {
      const [x, z] = route[i];
      const prev = points.at(-1);
      if (prev) {
        const length = Math.hypot(x - prev.x, z - prev.z);
        // Road samples are already close together. Subdivide longer walks
        // through open ground so dashes follow the grade there too.
        const steps = Math.ceil(length / 4.2);
        for (let j = 1; j < steps; j++) {
          const t = j / steps, px = prev.x + (x - prev.x) * t, pz = prev.z + (z - prev.z) * t;
          points.push({ x: px, z: pz, y: this.heightAt(px, pz), distance: distance + length * t });
        }
        distance += length;
      }
      // Road graph nodes are shared across replans.
      if (!this.heights.has(route[i])) this.heights.set(route[i], this.heightAt(x, z));
      points.push({ x, z, y: this.heights.get(route[i]), distance });
    }
    this.reserve(Math.ceil(distance / PERIOD) + points.length + 4);
    this.mesh.count = 0;
    // MissionNav can reuse this path for 2.5 m. Keep the section at the
    // player's feet dynamic without re-uploading the rest of the island.
    let i = 0;
    while (i + 1 < points.length && distance - points[i + 1].distance > 2.5) {
      this.segment(points[i], points[i + 1]);
      i++;
    }
    this.anchor = i;
    this.fixedCount = this.mesh.count;
  }

  update(route, x, z) {
    const end = route?.at(-1);
    if (!end || route.length < 2 || Math.hypot(x - end[0], z - end[1]) < 0.5) {
      if (this.mesh) this.mesh.visible = false;
      return;
    }
    const changed = this.route !== route;
    if (changed) this.build(route);
    this.mesh.visible = true;
    if (!changed && Math.hypot(this.x - x, this.z - z) < 0.12) return;
    this.x = x;
    this.z = z;
    this.mesh.count = this.fixedCount;
    let a = this.points[this.anchor];
    for (let i = this.anchor + 1; i < this.points.length - 1; i++) {
      const b = this.points[i];
      if ((x - b.x) * (a.x - b.x) + (z - b.z) * (a.z - b.z) >= 0) break;
      this.segment(a, b);
      a = b;
    }
    // Leave a little space at the feet so the paint doesn't clip the shoes.
    this.segment(a, { x, z, y: this.heightAt(x, z) }, 0.45);
    const buffer = this.mesh.instanceMatrix;
    const first = changed ? 0 : this.fixedCount;
    if (this.mesh.count > first) {
      buffer.addUpdateRange(first * 16, (this.mesh.count - first) * 16);
      buffer.needsUpdate = true;
    }
  }
}
