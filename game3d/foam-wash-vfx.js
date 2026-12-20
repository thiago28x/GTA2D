import * as THREE from "three";
import { WASH_SECONDS } from "../shared/sudden-foam.js";

const clamp = x => Math.min(1, Math.max(0, x));
const fract = x => x - Math.floor(x);
const random = i => fract(Math.sin(i * 78.233 + 1.37) * 43758.5453);
const up = new THREE.Vector3(0, 1, 0);
const water = [0x4dcaff, 0x93eaff, 0xd8faff];
const suds = [0xaedff6, 0xe4faff, 0xffffff, 0xffffff];

// One dynamic draw per wash. Seeds stay fixed so the bubbles cling to the
// panels as the spray passes, then slide off behind the rinse.
function makeWash() {
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial(), 256
  );
  mesh.name = "Sudden Foam spray";
  mesh.layers.set(1); // Keep the outline pass off individual droplets.
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return { mesh, elapsed: 0 };
}

export class FoamWashVfx {
  constructor(scene) {
    this.scene = scene;
    this.active = new Map();
    this.particle = new THREE.Object3D();
    this.axis = new THREE.Vector3();
    this.color = new THREE.Color();
  }

  update(vehicles, dt, driver, onComplete) {
    for (const car of vehicles) {
      if (!car.washLeft || car.damage?.exploded) continue;
      let wash = this.active.get(car);
      if (!wash) {
        wash = makeWash();
        this.scene.add(wash.mesh);
        this.active.set(car, wash);
      }
      wash.elapsed = Math.max(wash.elapsed + dt, WASH_SECONDS - car.washLeft);
      this.draw(wash.mesh, car, wash.elapsed);
    }
    for (const [car, { mesh }] of this.active) {
      if (car.washLeft && !car.damage?.exploded && vehicles.includes(car)) continue;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
      this.active.delete(car);
      if (car === driver && !car.washLeft && !car.damage?.exploded) onComplete();
    }
  }

  draw(mesh, car, time) {
    mesh.position.copy(car.group.position);
    mesh.rotation.y = car.heading;
    const w = car.halfW, d = car.halfD;
    const t = clamp(time / WASH_SECONDS);
    const fade = clamp(t * 12) * clamp((1 - t) * 10);
    const p = this.particle;
    let count = 0;
    const put = (x, y, z, r, color, length = r) => {
      if (r < .004) return;
      p.position.set(x, y, z);
      p.scale.set(r, length, r);
      p.updateMatrix();
      mesh.setMatrixAt(count, p.matrix);
      mesh.setColorAt(count++, this.color.setHex(color));
    };

    // Twin fans sweep from bumper to bumper and reverse for the rinse.
    const sweep = .5 - .5 * Math.cos(t * Math.PI * 2);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const x = side * (w + .94), y = 2.36 - j * .46;
        const z = (2 * sweep - 1) * d * .92;
        const hitX = side * w * (.24 + j * .37);
        const hitY = j === 0 ? 1.32 - .42 * Math.abs(z / d) : 1.28 - j * .41;
        const hitZ = z + (j - 1) * .32;
        const axis = this.axis.set(hitX - x, hitY - y, hitZ - z);
        const length = axis.length();
        p.quaternion.setFromUnitVectors(up, axis.normalize());
        for (let i = 0; i < 9; i++) {
          const u = fract(i / 9 + time * 3.8);
          const spread = u * u * .13;
          put(x + axis.x * length * u, y + axis.y * length * u + spread * Math.sin(i * 8 + time * 43),
            z + axis.z * length * u + spread * Math.cos(i * 7 + time * 35),
            (.035 + u * .038) * fade, water[i % 3], length * .086);
        }
        p.quaternion.identity();
        for (let i = 0; i < 9; i++) {
          const u = fract(time * 2.4 + i / 9);
          put(hitX + side * u * random(i) * .77, hitY + 1.25 * u - 1.6 * u * u,
            hitZ + u * (random(i + j * 9) - .5) * 1.35,
            .09 * (1 - u) * fade, water[i % 3]);
        }
      }
    }

    for (let i = 0; i < 136; i++) {
      const u = random(i), side = i % 2 ? 1 : -1;
      const rise = clamp((t - u * .39) * 9);
      const drain = clamp((t - .53 - (1 - u) * .3) * 6);
      const roof = i % 3 === 0;
      const x = side * w * (roof ? random(i + 147) * .86 : 1 + .12 * random(i + 161));
      const z = (u * 2 - 1) * d;
      const y = roof ? 1.43 - .55 * clamp((Math.abs(z / d) - .38) * 3)
        : .12 + random(i + 314) * .88;
      const radius = (.08 + random(i + 456) * .16) * rise * (1 - drain);
      put(x + side * drain * .42, Math.max(.08, y - drain * .82) + .035 * Math.sin(time * 9 + i),
        z, radius, suds[i % 4]);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (count) mesh.instanceColor.needsUpdate = true;
  }
}
