import * as THREE from "three";
import { isOnLandOrBridge, OCEAN_SURFACE_Y } from "../shared/island-math.js";

const CAPACITY = 36;
const BUBBLE_Y = OCEAN_SURFACE_Y + .04;
const EMIT_SPEED = 1.35;

export function canEmitYachtBubbles(vehicle) {
  return vehicle.speed > EMIT_SPEED && !vehicle.sinking && !vehicle.damage?.exploded &&
    !isOnLandOrBridge(vehicle.x, vehicle.z, 0, vehicle.map);
}

/** An instanced, world-space prop wash, allocated only once a yacht moves. */
export function createYachtWake(spec) {
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const opacity = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
  opacity.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("bubbleOpacity", opacity);
  const material = new THREE.ShaderMaterial({
    name: "Yacht water bubbles", transparent: true, depthWrite: false,
    vertexShader: [
      "attribute float bubbleOpacity;",
      "varying float vOpacity;",
      "varying vec2 vUv;",
      "void main() {",
      "  vUv = uv;",
      "  vOpacity = bubbleOpacity;",
      "  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);",
      "}",
    ].join("\n"),
    fragmentShader: [
      "varying float vOpacity;",
      "varying vec2 vUv;",
      "void main() {",
      "  vec2 p = vUv * 2.0 - 1.0;",
      "  float d = length(p);",
      "  float edge = 1.0 - smoothstep(0.76, 1.0, d);",
      "  float ring = smoothstep(0.46, 0.76, d) * edge;",
      "  float shine = (1.0 - smoothstep(.10, .34, length(p - vec2(-.24,.35))));",
      "  gl_FragColor = vec4(.73, .95, .89, clamp(.34 * edge + .70 * ring + .31 * shine, 0.0, 1.0) * vOpacity);",
      "  #include <tonemapping_fragment>",
      "  #include <colorspace_fragment>",
      "}",
    ].join("\n"),
  });
  const mesh = new THREE.InstancedMesh(geo, material, CAPACITY);
  mesh.name = "Yacht stern bubbles";
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;

  const particles = Array.from({ length: CAPACITY }, () => ({ age: 0, life: 0 }));
  const transform = new THREE.Object3D();
  const random = Math.random;
  let next = 0, budget = 0, hadStern = false;
  let lastX = 0, lastZ = 0;

  function clear() {
    for (const p of particles) p.life = 0;
    next = budget = mesh.count = 0;
    mesh.visible = hadStern = false;
  }

  return {
    mesh,
    update(vehicle, frameDt) {
      const dt = Math.max(0, Math.min(.25, frameDt));
      if (!dt) return;
      const emit = canEmitYachtBubbles(vehicle);
      if (!emit && !mesh.count) { budget = 0; hadStern = false; return; }

      const heading = vehicle.heading || 0;
      const fx = Math.sin(heading), fz = Math.cos(heading);
      const sternX = vehicle.x - fx * spec.length * .51;
      const sternZ = vehicle.z - fz * spec.length * .51;
      // Don't draw a line through respawns, prediction jumps or re-entering interest.
      if (hadStern && Math.hypot(sternX - lastX, sternZ - lastZ) > Math.max(2.6, vehicle.speed * dt * 2.5 + 1)) clear();

      if (emit) {
        const strength = Math.min(1, (vehicle.speed - EMIT_SPEED) / 9);
        budget += (6 + 17 * strength) * Math.min(.10, dt);
        const count = Math.floor(budget);
        budget -= count;
        for (let i = 0; i < count; i++) {
          const across = (random() - .5) * spec.width * .44;
          const behind = .10 + random() * .42;
          const along = hadStern ? (i + .5) / count : 1;
          const x = (hadStern ? lastX + (sternX - lastX) * along : sternX) + fz * across - fx * behind;
          const z = (hadStern ? lastZ + (sternZ - lastZ) * along : sternZ) - fx * across - fz * behind;
          if (isOnLandOrBridge(x, z, 0, vehicle.map)) continue;
          const p = particles[next];
          next = (next + 1) % CAPACITY;
          const drift = across * .63 + (random() - .5) * .28;
          const back = .45 + .80 * strength + random() * .46;
          p.x = x;
          p.z = z;
          p.vx = fz * drift - fx * back;
          p.vz = -fx * drift - fz * back;
          p.life = .57 + random() * .47;
          p.age = 0;
          p.size = (.077 + random() * .139) * (.86 + .25 * strength);
          p.opacity = .54 + random() * .27;
          p.squash = .68 + random() * .31;
          p.turn = random() * Math.PI;
        }
      } else {
        budget = 0;
      }
      lastX = sternX;
      lastZ = sternZ;
      hadStern = emit;

      let visible = 0;
      for (const p of particles) {
        if (!p.life) continue;
        p.age += dt;
        if (p.age >= p.life) { p.life = 0; continue; }
        const t = p.age / p.life;
        const size = p.size * (1 + .55 * t);
        transform.position.set(p.x + p.vx * p.age, BUBBLE_Y + .008 * (1 - t), p.z + p.vz * p.age);
        transform.rotation.y = p.turn;
        transform.scale.set(size, 1, size * p.squash);
        transform.updateMatrix();
        mesh.setMatrixAt(visible, transform.matrix);
        opacity.setX(visible++, p.opacity * Math.min(1, t * 11) * (1 - t) ** 1.65);
      }

      mesh.count = visible;
      mesh.visible = visible > 0;
      if (!visible) return;
      // The wake lives under the yacht for resource/visibility cleanup, but its
      // particles stay in world space. Turning only affects future emissions.
      vehicle.group.updateWorldMatrix(true, false);
      mesh.matrix.copy(vehicle.group.matrixWorld).invert();
      mesh.matrixWorldNeedsUpdate = true;
      mesh.instanceMatrix.needsUpdate = opacity.needsUpdate = true;
    },
    clear,
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      geo.dispose();
      material.dispose();
    },
  };
}
