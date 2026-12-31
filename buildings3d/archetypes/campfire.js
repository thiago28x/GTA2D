import * as THREE from "three";

// Animate only submitted vertices. The logs stay fixed and the night lighting
// clock drives both the fire and its sparks, including after an interior visit.
function compileFire(shader) {
  shader.uniforms.fireTime = this.userData.nightGlow.time;
  shader.vertexShader = `
    uniform float fireTime;
    attribute vec2 motion;
  ` + shader.vertexShader.replace("#include <begin_vertex>", /* glsl */ `
    vec3 transformed = position;
    float phase = motion.x;
    float height = motion.y;
    float t = fireTime;
    if (height >= 0.0) {
      float wave = sin(t * 5.3 + phase - height * 1.7);
      transformed.x += height * (.034 * wave + .025 * sin(t * 3.7));
      transformed.z += height * .04 * cos(t * 4.6 + phase);
      transformed.y *= 1.0 + height * (.10 * wave + .045 * sin(t * 9.1 + phase));
    } else {
      float age = fract(t * (.64 + .13 * sin(phase)) + phase);
      float size = smoothstep(0.0, .14, age) * (1.0 - smoothstep(.58, 1.0, age));
      transformed *= size;
      transformed.x += .19 * sin(phase * 8.0) + age * (.17 + .11 * sin(t * 3.1 + phase));
      transformed.z += .15 * cos(phase * 5.0) + age * .12 * sin(t * 2.4 + phase);
      transformed.y += .28 + age * (1.03 + .31 * cos(phase * 3.0));
      vColor.rgb *= vec3(1.0, 1.0 - age * .86, 1.0 - age);
    }
  `);
}

export function createCampfireFX() {
  const positions = [], colors = [], motion = [], indices = [];
  function vertex(x, y, z, color, phase, height) {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    motion.push(phase, height);
  }

  // A tapered waist lets each tip bend independently above a stationary base.
  const orange = new THREE.Color("#ff5916"), gold = new THREE.Color("#ffbd37");
  for (const [x, z, h, lean, tint] of [
    [-.16, 0, .48, -.09, orange], [.04, -.06, .73, .09, orange],
    [.18, .05, .41, .09, orange], [-.06, .13, .45, -.07, gold], [.09, -.19, .35, .06, gold],
  ]) {
    const base = positions.length / 3;
    const phase = base * .17;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, dx = Math.cos(a), dz = Math.sin(a);
      vertex(x + .15 * dx, 0, z + .15 * dz, tint, phase, 0);
      vertex(x + .098 * dx, h * .42, z + .098 * dz, tint, phase, .42);
      const j = base + i * 2, k = base + (i + 1) % 6 * 2;
      indices.push(j, j+1, k, k, j+1, k+1, j+1, base+12, k+1);
    }
    vertex(x + lean, h, z, orange, phase, 1);
  }

  // Tiny faceted coals share the flame draw. Stagger the lifetimes and
  // shrink each spark to zero before it cycles back under the flame tips.
  for (let i = 0; i < 10; i++) {
    const base = positions.length / 3, phase = i * .618;
    const r = .016 + .004 * (i % 3);
    vertex(0, r * 1.65, 0, gold, phase, -1);
    vertex(0, -r * 1.65, 0, gold, phase, -1);
    for (let j = 0; j < 4; j++) {
      const a = j * Math.PI / 2;
      vertex(r * Math.cos(a), 0, r * Math.sin(a), gold, phase, -1);
      const p = base + 2 + j, q = base + 2 + (j + 1) % 4;
      indices.push(p, base, q, p, q, base+1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("motion", new THREE.Float32BufferAttribute(motion, 2));
  geometry.setIndex(indices);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .8, 0), 1.1);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, visible: false });
  material.userData.nightGlow = { flame: true, time: { value: 0 } };
  material.onBeforeCompile = compileFire;
  return new THREE.Mesh(geometry, material);
}
