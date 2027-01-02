import * as THREE from "three";

import { meadowBladeRoots } from "../shared/foliage-brush.js";
import { bindVisualPolishUniforms } from "./visual-polish.js";

const CELL_SIZE = 18;
const WIND_REACH = 0.45;
// Tuft counts per density tier (meadow, light, lush). Each tuft fans 3–4
// tapered, curved blades so neighboring clumps form a continuous sea of grass.
const TUFT_COUNTS = [132, 76, 184];
const TIER_HEIGHT = [1.0, 0.84, 1.12];
const TO_LINEAR = new THREE.Color();
const windTime = { value: 0 };
const benderUniform = { value: new THREE.Vector4(0, 0, 1.25, 0) };
const geometries = [];
let material;

const animateWind = () => {
  windTime.value = performance.now() * 0.001;
};

export function setMeadowBender(x, z, radius = 1.25, strength = 1) {
  benderUniform.value.set(x, z, radius, strength);
}

export function clearMeadowBender() {
  benderUniform.value.w = 0;
}

export function meadowDensity(seed = 1) {
  return ((Math.max(1, Math.trunc(seed) || 1) - 1) % TUFT_COUNTS.length);
}

function grassMaterial() {
  if (material) return material;
  material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.name = "Meadow grass";
  material.onBeforeCompile = shader => {
    bindVisualPolishUniforms(shader);
    shader.uniforms.uMeadowTime = windTime;
    shader.uniforms.uMeadowBender = benderUniform;

    shader.vertexShader =
      `uniform float uMeadowTime;
uniform vec4 uMeadowBender;
attribute vec2 meadowBend;
varying float vMeadowTip;
` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      float tipT = meadowBend.y;
      vMeadowTip = tipT;
      vec4 root = vec4(position.x, 0.0, position.z, 1.0);
      #ifdef USE_INSTANCING
        root = instanceMatrix * root;
        vec3 col0 = instanceMatrix[0].xyz;
        vec3 col2 = instanceMatrix[2].xyz;
      #else
        vec3 col0 = modelMatrix[0].xyz;
        vec3 col2 = modelMatrix[2].xyz;
      #endif
      float scaleSq = max(0.01, dot(col0, col0));
      float instScale = sqrt(scaleSq);
      vec2 worldXZ = (modelMatrix * root).xz;

      // Preserve natural meadow blade height on smaller feathered rim clumps
      // so edges read as soft knee-high tufts rather than tiny specks.
      float rimLift = mix(1.0, clamp(0.68 / max(instScale, 0.18), 1.0, 2.7), smoothstep(0.72, 0.18, instScale));
      float heightWave = 0.85 + 0.18 * sin(worldXZ.x * 0.16 + worldXZ.y * 0.11)
        + 0.11 * cos(worldXZ.y * 0.23 - worldXZ.x * 0.14);
      if (transformed.y > 0.0) {
        transformed.y *= rimLift * heightWave;
      }

      // Layered rolling Hyrule-field wind waves moving seamlessly in world space.
      float w1 = sin(dot(worldXZ, vec2(0.145, 0.095)) - uMeadowTime * 1.85);
      float w2 = sin(dot(worldXZ, vec2(-0.075, 0.175)) - uMeadowTime * 1.15 + 1.3);
      float w3 = sin(dot(worldXZ, vec2(0.58, -0.44)) - uMeadowTime * 3.3);
      float gust = clamp(0.42 + 0.36 * w1 + 0.16 * w2 + 0.08 * w3, 0.0, 1.18);

      // Cohesive diagonal wind comb + subtle cross-eddy curl.
      vec2 windDir = normalize(vec2(1.0, 0.38));
      vec2 crossDir = vec2(-windDir.y, windDir.x);
      float bendAmp = meadowBend.x * heightWave;
      vec2 worldDisp = windDir * (bendAmp * (0.14 + 0.24 * gust))
        + crossDir * (bendAmp * (0.045 * w2 + 0.022 * w3));

      // Gentle player / vehicle grass parting around feet and tires.
      float benderPush = 0.0;
      if (uMeadowBender.w > 0.001) {
        vec2 away = worldXZ - uMeadowBender.xy;
        float dist = length(away);
        benderPush = smoothstep(uMeadowBender.z, 0.15, dist) * uMeadowBender.w;
        if (benderPush > 0.001) {
          vec2 pushDir = dist > 0.001 ? away / dist : windDir;
          worldDisp += pushDir * (0.58 * benderPush * tipT);
        }
      }

      vec3 localDisp = vec3(
        col0.x * worldDisp.x + col0.z * worldDisp.y,
        0.0,
        col2.x * worldDisp.x + col2.z * worldDisp.y
      ) / scaleSq;
      transformed += localDisp;

      // Arc-preserving vertical drop so bending blades curve smoothly instead of stretching.
      float worldBendLen = length(worldDisp);
      float arcDrop = (worldBendLen * worldBendLen * 0.30 + 0.26 * benderPush * tipT) / max(instScale, 0.22);
      if (transformed.y > 0.0) {
        transformed.y = max(0.02, transformed.y - arcDrop * tipT);
      }

      // World-space painterly color swells + rolling sunlit wind-wave sheen.
      #ifdef USE_COLOR
        float macroA = sin(worldXZ.x * 0.085 + worldXZ.y * 0.065) * cos(worldXZ.y * 0.075 - worldXZ.x * 0.045);
        float macroB = sin(worldXZ.x * 0.21 - worldXZ.y * 0.17 + 1.4);
        float warmPatch = 0.5 + 0.35 * macroA + 0.15 * macroB;
        vec3 patchTint = mix(vec3(0.91, 1.01, 0.96), vec3(1.10, 1.04, 0.85), warmPatch);
        vColor *= mix(vec3(1.0), patchTint, 0.30 + 0.70 * tipT);

        float sheen = smoothstep(0.40, 1.05, gust) * tipT * tipT;
        vColor *= 1.0 + 0.20 * sheen;
        vColor += vec3(0.042, 0.064, 0.008) * sheen;
      #endif`,
      );

    shader.fragmentShader =
      "varying float vMeadowTip;\n" +
      shader.fragmentShader
        // Thin blades transmit sky and sun light equally through both faces.
        .replace(
          "#include <normal_fragment_begin>",
          "#include <normal_fragment_begin>\nnormal *= faceDirection;",
        )
        // Soft sunlit translucency on upper tips; keeps cast shadows crisp and night dark.
        .replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
      float tipGlow = vMeadowTip * vMeadowTip;
      reflectedLight.directDiffuse += reflectedLight.directDiffuse * (vec3(0.22, 0.28, 0.06) * tipGlow);
      reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * (vec3(0.10, 0.14, 0.04) * tipGlow);`,
        );
  };
  return material;
}

function bladeGeometry(level) {
  if (geometries[level]) return geometries[level];
  let state = 71931 + level * 1931;
  const rand = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);

  const positions = [];
  const normals = [];
  const colors = [];
  const bends = [];
  const indices = [];

  // Ground-blended warm roots (#7dc243 island lawn) rising into luminous Hyrule sunlit tips.
  const roots = ["#6bb43b", "#72bc3e", "#76bf41", "#68b03a", "#78c142"];
  const lowMids = ["#7cc743", "#84ce47", "#74c141", "#8ad24a", "#70bd44"];
  const hiMids = ["#9ce053", "#a6e55b", "#92da4f", "#b0e862", "#96dc57"];
  const tips = ["#c0ee72", "#ccf27c", "#b5ea68", "#d6f584", "#bee96e"];

  function pushVertex(x, y, z, nx, ny, nz, colorHex, bendAmt, tipT) {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    TO_LINEAR.set(colorHex).toArray(colors, colors.length);
    bends.push(bendAmt, tipT);
  }

  const tierHeight = TIER_HEIGHT[level] ?? 1.0;

  for (const [tx, tz, feather] of meadowBladeRoots(TUFT_COUNTS[level])) {
    const mound = 0.5 + 0.5 * Math.sin(tx * 1.15 + tz * 1.65) * Math.cos(tz * 1.25 - tx * 0.9);
    const tuftAngle = rand() * Math.PI * 2;
    const tuftPalette = Math.floor(rand() * roots.length);
    const bladeCount = rand() < 0.28 ? 4 : 3;

    for (let b = 0; b < bladeCount; b++) {
      const a = tuftAngle + (b * Math.PI * 2) / bladeCount + (rand() - 0.5) * 0.65;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const offset = 0.03 + rand() * 0.095;
      const x = tx + dx * offset;
      const z = tz + dz * offset;

      const isAccentWisp = b === 3;
      const h = (isAccentWisp ? 0.62 + 0.28 * rand() : 0.44 + 0.26 * rand() + 0.16 * mound) * tierHeight * feather;
      const halfW = (isAccentWisp ? 0.034 + rand() * 0.014 : 0.044 + rand() * 0.020) * (0.76 + 0.24 * feather);
      const lean = (0.11 + rand() * 0.17) * (0.65 + 0.35 * feather) * (isAccentWisp ? 1.25 : 1.0);
      const p = (tuftPalette + (rand() < 0.35 ? 1 : 0)) % roots.length;

      // Subtle upward-biased normal keeps the field velvety and seam-free.
      const nLen = Math.hypot(dx * 0.16, 1.0, dz * 0.16);
      const nx = (dx * 0.16) / nLen;
      const ny = 1.0 / nLen;
      const nz = (dz * 0.16) / nLen;

      const baseIdx = positions.length / 3;
      const x1 = x + dx * lean * 0.14;
      const z1 = z + dz * lean * 0.14;
      const x2 = x + dx * lean * 0.52;
      const z2 = z + dz * lean * 0.52;
      const x3 = x + dx * lean;
      const z3 = z + dz * lean;

      // 3-segment gracefully curved, sharply pointed BOTW grass blade (7 verts, 5 tris).
      pushVertex(x - dz * halfW, -0.04, z + dx * halfW, nx, ny, nz, roots[p], 0.0, 0.0);
      pushVertex(x + dz * halfW, -0.04, z - dx * halfW, nx, ny, nz, roots[p], 0.0, 0.0);

      const w1 = halfW * 0.72;
      pushVertex(x1 - dz * w1, h * 0.35, z1 + dx * w1, nx, ny, nz, lowMids[p], 0.15 * h, 0.35);
      pushVertex(x1 + dz * w1, h * 0.35, z1 - dx * w1, nx, ny, nz, lowMids[p], 0.15 * h, 0.35);

      const w2 = halfW * 0.36;
      pushVertex(x2 - dz * w2, h * 0.70, z2 + dx * w2, nx, ny, nz, hiMids[p], 0.54 * h, 0.70);
      pushVertex(x2 + dz * w2, h * 0.70, z2 - dx * w2, nx, ny, nz, hiMids[p], 0.54 * h, 0.70);

      pushVertex(x3, h, z3, nx, ny, nz, tips[p], 1.25 * h, 1.0);

      indices.push(
        baseIdx, baseIdx + 1, baseIdx + 2,
        baseIdx + 1, baseIdx + 3, baseIdx + 2,
        baseIdx + 2, baseIdx + 3, baseIdx + 4,
        baseIdx + 3, baseIdx + 5, baseIdx + 4,
        baseIdx + 4, baseIdx + 5, baseIdx + 6,
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("meadowBend", new THREE.Float32BufferAttribute(bends, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += WIND_REACH;
  return (geometries[level] = geometry);
}

export function createMeadowGrass(seed) {
  const mesh = new THREE.Mesh(bladeGeometry(meadowDensity(seed)), grassMaterial());
  mesh.name = "Meadow grass";
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.onBeforeRender = animateWind;
  return mesh;
}

// One instanced draw per local cell and painted density. No individual
// grass roots in the gameplay scene; the editor retains its per-patch handles.
export function batchMeadowGrass(plants) {
  const cells = new Map();
  for (const plant of plants) {
    const ix = Math.floor(plant.position.x / CELL_SIZE);
    const iz = Math.floor(plant.position.z / CELL_SIZE);
    const key = ix + ":" + iz + ":" + plant.geometry.id;
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = { x: (ix + 0.5) * CELL_SIZE, z: (iz + 0.5) * CELL_SIZE, plants: [] }));
    cell.plants.push(plant);
  }
  return [...cells.values()].map(({ x, z, plants: group }) => {
    const { geometry, material } = group[0];
    const mesh = new THREE.InstancedMesh(geometry, material, group.length);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < group.length; i++) {
      const plant = group[i];
      plant.updateMatrix();
      matrix.copy(plant.matrix);
      matrix.elements[12] -= x;
      matrix.elements[14] -= z;
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.name = "Meadow grass cell";
    mesh.position.set(x, 0, z);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    // Color/depth only: don't submit a second, windless silhouette or
    // put heavy normal-edge ink on every individual blade.
    mesh.layers.set(1);
    // Draw callbacks never run for culled cells or indoor-hidden world.
    mesh.onBeforeRender = animateWind;
    mesh.userData.meadowGrassBatch = true;
    return { obj: mesh, x, z, tier: "grass" };
  });
}
