import * as THREE from "three";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";

let rippleMat;

function createRippleMaterial() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, sea: { value: OCEAN_SURFACE_Y } },
    vertexShader: `
      uniform float sea;
      attribute vec4 footprint;
      attribute float wavePhase;
      varying vec2 offset, halfSize;
      varying float phase;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        offset = uv;
        halfSize = footprint.xy;
        phase = wavePhase;
        float top = world.y + modelMatrix[1].y * footprint.z;
        float bottom = world.y + modelMatrix[1].y * footprint.w;
        world.y = sea + 0.009;
        gl_Position = (bottom < sea && top > sea)
          ? projectionMatrix * viewMatrix * world : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec2 offset, halfSize;
      varying float phase;
      void main() {
        float t = time * 1.9 + phase;
        // Preserve the round timber ripple, rounding the corners of larger columns.
        vec2 edge = abs(offset) - max(halfSize - 0.125, vec2(0.0));
        float r = length(max(edge, 0.0));
        float wave = sin(offset.x * 21.0 + t) * cos(offset.y * 17.0 - t);
        float shadow = 0.49 * (1.0 - smoothstep(0.13, 0.49, r + wave * 0.025));
        float ring = abs(r - 0.29 - 0.04 * sin(t) - wave * 0.035);
        float foam = (1.0 - smoothstep(0.014, 0.039, ring))
                   * smoothstep(-0.35, 0.3, wave) * 0.54;
        gl_FragColor = vec4(mix(vec3(0.012,0.034,0.046), vec3(0.83,0.96,0.94), foam * 1.75),
                            max(shadow, foam));
        #include <colorspace_fragment>
      }`,
  });
  material.onBeforeRender = () => { material.uniforms.time.value = performance.now() * .001; };
  return material;
}

// Batch all supports of one structure, in its local XZ coordinates.
export function waterContactGeometry(supports) {
  const vertices = [], offsets = [], footprints = [], phases = [], indices = [];
  for (const {x, z, width, depth, top, bottom, angle = 0} of supports) {
    const base = vertices.length / 3;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const [u, v] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
      const dx = u * (width / 2 + .44), dz = v * (depth / 2 + .44);
      vertices.push(x + c*dx + s*dz, 0, z - s*dx + c*dz);
      offsets.push(dx, dz);
      footprints.push(width / 2, depth / 2, top, bottom);
      phases.push(x * 2.7 + z * 1.3);
    }
    indices.push(base, base+1, base+2, base, base+2, base+3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(offsets, 2));
  geometry.setAttribute("footprint", new THREE.Float32BufferAttribute(footprints, 4));
  geometry.setAttribute("wavePhase", new THREE.Float32BufferAttribute(phases, 1));
  geometry.setIndex(indices);
  return geometry;
}

export function addWaterContacts(parent, supports) {
  if (supports.length === 0) return;
  rippleMat ??= createRippleMaterial();
  const geometry = supports.isBufferGeometry ? supports : waterContactGeometry(supports);
  const mesh = new THREE.Mesh(geometry, rippleMat);
  mesh.layers.set(1); // Keep transparent rectangles out of the outline pass.
  mesh.raycast = () => {};
  parent.add(mesh);
}
