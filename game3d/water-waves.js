import {
  distanceToPolygonEdges2D,
  getIslandBoundsZ,
  getIslandHalfLen,
  getPierDefs,
  isOnLandOrBridge,
  isOnPier,
  isPointInPolygon2D,
} from "../shared/island-math.js";
import { landParts } from "../shared/island-map-schema.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { getYacht } from "../shared/yachts.js";

/**
 * Shared directional ocean swell components used identically by the 3D ocean
 * vertex displacement, fragment crest shading (`game3d/water.js`), and CPU
 * watercraft buoyancy/bouncing (`game3d/car.js`).
 */
export const OCEAN_WAVE_COMPONENTS = Object.freeze([
  // Primary coastal groundswell (~23m wavelength)
  Object.freeze({ dx: 0.86, dz: 0.51, k: 0.27, w: 1.85, amp: 0.28, sharp: 0.36 }),
  // Secondary cross-swell (~13.6m wavelength) creating sculpted 3D peaks
  Object.freeze({ dx: -0.44, dz: 0.898, k: 0.46, w: 2.35, amp: 0.16, sharp: 0.30 }),
  // Brisk wind chop (~7.5m wavelength) for lively high-speed jetski bounce
  Object.freeze({ dx: 0.34, dz: -0.94, k: 0.84, w: 3.10, amp: 0.075, sharp: 0.24 }),
]);

export const OCEAN_WAVE_MAX_AMP = OCEAN_WAVE_COMPONENTS.reduce(
  (sum, c) => sum + c.amp * (1 + 0.5 * c.sharp),
  0,
);

/**
 * Matching GLSL helper injected into both `OCEAN_VERT` and `OCEAN_FRAG`.
 * Returns `vec3(heightMeters, dHdx, dHdz)` at world `(p.x, p.y = z)` and `t`.
 */
export const OCEAN_SWELL_GLSL = /* glsl */ `
  vec3 sampleOceanSwell(vec2 p, float t) {
    float h = 0.0;
    vec2 grad = vec2(0.0);
${OCEAN_WAVE_COMPONENTS.map((c, i) => `    {
      vec2 dir${i} = vec2(${c.dx.toFixed(4)}, ${c.dz.toFixed(4)});
      float ph${i} = dot(p, dir${i}) * ${c.k.toFixed(4)} - t * ${c.w.toFixed(4)};
      float s${i} = sin(ph${i});
      float c${i} = cos(ph${i});
      h += ${c.amp.toFixed(4)} * (s${i} + ${c.sharp.toFixed(4)} * (s${i} * s${i} - 0.5));
      float d${i} = ${c.amp.toFixed(4)} * ${c.k.toFixed(4)} * c${i} * (1.0 + ${(2 * c.sharp).toFixed(4)} * s${i});
      grad += dir${i} * d${i};
    }`).join("\n")}
    return vec3(h, grad.x, grad.y);
  }
`;

export const WAVE_MASK_SIZE = 128;
const WAVE_MASK_PAD = 36;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates ocean wave height (m), spatial slope (dH/dx, dH/dz), and local
 * vertical velocity (dH/dt, m/s) at world `(x, z)` and shader `time`.
 */
export function evaluateOceanWave(x, z, time, calmFactor = 1, out = { h: 0, dhdx: 0, dhdz: 0, dhdt: 0 }) {
  const scale = clamp(Number(calmFactor) || 0, 0, 1.5);
  if (scale <= 0.0001) {
    out.h = out.dhdx = out.dhdz = out.dhdt = 0;
    return out;
  }
  const t = Number(time) || 0;
  let h = 0;
  let dhdx = 0;
  let dhdz = 0;
  let dhdt = 0;
  for (let i = 0; i < OCEAN_WAVE_COMPONENTS.length; i++) {
    const c = OCEAN_WAVE_COMPONENTS[i];
    const phase = (x * c.dx + z * c.dz) * c.k - t * c.w;
    const s = Math.sin(phase);
    const cs = Math.cos(phase);
    const amp = c.amp * scale;
    h += amp * (s + c.sharp * (s * s - 0.5));
    const dPhase = amp * cs * (1 + 2 * c.sharp * s);
    dhdx += dPhase * c.k * c.dx;
    dhdz += dPhase * c.k * c.dz;
    dhdt -= dPhase * c.w;
  }
  out.h = h;
  out.dhdx = dhdx;
  out.dhdz = dhdz;
  out.dhdt = dhdt;
  return out;
}

function wetlandCalm(x, z, terrain) {
  let calm = 1.0;
  if (terrain?.marshTint?.length === 4) {
    const [mx, mz, rx, rz] = terrain.marshTint;
    const d = Math.hypot((x - mx) / Math.max(0.01, rx), (z - mz) / Math.max(0.01, rz));
    const marsh = (1 - smoothstep(0.64, 1.14, d)) * 0.95;
    calm *= 1 - marsh * 0.90;
  }
  if (terrain?.backwaterTint?.length === 4) {
    const [bx, bz, rx, rz] = terrain.backwaterTint;
    const ox = (x - bx) / Math.max(0.01, rx);
    const oz = (z - bz) / Math.max(0.01, rz);
    const bw = 1 - smoothstep(0.48, 1.0, ox * ox + oz * oz);
    calm *= 1 - bw * 0.86;
  }
  return calm;
}

/**
 * Bakes a compact 128x128 wave amplitude mask (RGBA Uint8Array, 64 KB) once per
 * map load using a 2-pass Chamfer distance transform.
 *   - 0.0 on land, beaches, seawalls, and piers (zero 3D wave clipping!)
 *   - Smooth ramp 0.0 -> 1.0 across 2m..22m offshore
 *   - Attenuated inside marshes & backwaters
 * Shared between GPU `OCEAN_VERT` (1 texture lookup, 0 loops) and CPU watercraft.
 */
export function buildWaveMaskData(map = null, size = WAVE_MASK_SIZE) {
  const terrain = map?.terrain;
  const rgba = new Uint8Array(size * size * 4);

  if (terrain?.polygon?.length === 0) {
    rgba.fill(255);
    return { valid: false, size, bounds: [0, 0, 1, 1], rgba };
  }

  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  const hasPoly = Array.isArray(terrain?.polygon) && terrain.polygon.length >= 3;
  if (hasPoly) {
    for (const part of landParts(terrain)) {
      for (const ring of part) {
        for (const p of ring) {
          if (p[0] < minX) minX = p[0];
          if (p[0] > maxX) maxX = p[0];
          if (p[1] < minZ) minZ = p[1];
          if (p[1] > maxZ) maxZ = p[1];
        }
      }
    }
  } else {
    const halfLen = getIslandHalfLen(map);
    const hw = (terrain?.halfWidth ?? 42) + (terrain?.tipHalfWidth ?? 16) + 25;
    minX = -halfLen;
    maxX = halfLen;
    minZ = -hw;
    maxZ = hw;
  }

  const piers = getPierDefs(map, true) || [];
  for (const p of piers) {
    const r = Math.max(p.width || 6, p.length || 14) * 0.65 + 4;
    if (p.x - r < minX) minX = p.x - r;
    if (p.x + r > maxX) maxX = p.x + r;
    if (p.zCenter - r < minZ) minZ = p.zCenter - r;
    if (p.zCenter + r > maxZ) maxZ = p.zCenter + r;
  }
  if (terrain?.marshTint?.length === 4) {
    const [mx, mz, rx, rz] = terrain.marshTint;
    minX = Math.min(minX, mx - rx * 1.2);
    maxX = Math.max(maxX, mx + rx * 1.2);
    minZ = Math.min(minZ, mz - rz * 1.2);
    maxZ = Math.max(maxZ, mz + rz * 1.2);
  }
  if (terrain?.backwaterTint?.length === 4) {
    const [bx, bz, rx, rz] = terrain.backwaterTint;
    minX = Math.min(minX, bx - rx * 1.2);
    maxX = Math.max(maxX, bx + rx * 1.2);
    minZ = Math.min(minZ, bz - rz * 1.2);
    maxZ = Math.max(maxZ, bz + rz * 1.2);
  }

  if (!Number.isFinite(minX) || maxX <= minX || maxZ <= minZ) {
    rgba.fill(255);
    return { valid: false, size, bounds: [0, 0, 1, 1], rgba };
  }

  minX -= WAVE_MASK_PAD;
  maxX += WAVE_MASK_PAD;
  minZ -= WAVE_MASK_PAD;
  maxZ += WAVE_MASK_PAD;

  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const stepX = spanX / size;
  const stepZ = spanZ / size;
  const stepDiag = Math.hypot(stepX, stepZ);
  const parts = hasPoly ? landParts(terrain) : null;

  const dist = new Float32Array(size * size);
  const INF = 1e4;
  dist.fill(INF);

  function rasterizeRing(ring, value) {
    const len = ring.length;
    if (len < 3) return;
    let rMinZ = Infinity, rMaxZ = -Infinity;
    for (let i = 0; i < len; i++) {
      const z = ring[i][1];
      if (z < rMinZ) rMinZ = z;
      if (z > rMaxZ) rMaxZ = z;
    }
    const izStart = clamp(Math.floor((rMinZ - minZ) / stepZ), 0, size - 1);
    const izEnd = clamp(Math.ceil((rMaxZ - minZ) / stepZ), 0, size - 1);
    const xs = [];
    for (let iz = izStart; iz <= izEnd; iz++) {
      const wz = minZ + (iz + 0.5) * stepZ;
      xs.length = 0;
      let prev = ring[len - 1];
      for (let i = 0; i < len; i++) {
        const curr = ring[i];
        const az = prev[1], bz = curr[1];
        if ((az > wz) !== (bz > wz)) {
          xs.push(prev[0] + ((wz - az) * (curr[0] - prev[0])) / (bz - az));
        }
        prev = curr;
      }
      if (xs.length < 2) continue;
      xs.sort((a, b) => a - b);
      const row = iz * size;
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const ix0 = clamp(Math.ceil((xs[k] - minX) / stepX - 0.5), 0, size - 1);
        const ix1 = clamp(Math.floor((xs[k + 1] - minX) / stepX - 0.5), 0, size - 1);
        for (let ix = ix0; ix <= ix1; ix++) dist[row + ix] = value;
      }
    }
  }

  if (parts) {
    for (let k = 0; k < parts.length; k++) {
      const [outer, ...holes] = parts[k];
      rasterizeRing(outer, 0);
      for (let h = 0; h < holes.length; h++) rasterizeRing(holes[h], INF);
    }
  } else {
    for (let ix = 0; ix < size; ix++) {
      const wx = minX + (ix + 0.5) * stepX;
      const b = getIslandBoundsZ(wx, map);
      if (!b) continue;
      const iz0 = clamp(Math.ceil((b.northZ - minZ) / stepZ - 0.5), 0, size - 1);
      const iz1 = clamp(Math.floor((b.southZ - minZ) / stepZ - 0.5), 0, size - 1);
      for (let iz = iz0; iz <= iz1; iz++) dist[iz * size + ix] = 0;
    }
  }

  // Stamp pier footprints directly without calling isOnPier per cell.
  for (let i = 0; i < piers.length; i++) {
    const p = piers[i];
    const halfW = (p.width || 6) * 0.5 + 1.2;
    const halfL = (p.length || 14) * 0.5 + 1.2;
    const rot = p.rotY || 0;
    const c = Math.cos(rot), s = Math.sin(rot);
    const extX = Math.abs(c) * halfW + Math.abs(s) * halfL;
    const extZ = Math.abs(s) * halfW + Math.abs(c) * halfL;
    const ix0 = clamp(Math.floor((p.x - extX - minX) / stepX), 0, size - 1);
    const ix1 = clamp(Math.ceil((p.x + extX - minX) / stepX), 0, size - 1);
    const iz0 = clamp(Math.floor((p.zCenter - extZ - minZ) / stepZ), 0, size - 1);
    const iz1 = clamp(Math.ceil((p.zCenter + extZ - minZ) / stepZ), 0, size - 1);
    for (let iz = iz0; iz <= iz1; iz++) {
      const dz = minZ + (iz + 0.5) * stepZ - p.zCenter;
      const row = iz * size;
      for (let ix = ix0; ix <= ix1; ix++) {
        const dx = minX + (ix + 0.5) * stepX - p.x;
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        if (Math.abs(lx) <= halfW && Math.abs(lz) <= halfL) dist[row + ix] = 0;
      }
    }
  }

  // Forward Chamfer pass
  for (let iz = 0; iz < size; iz++) {
    const row = iz * size;
    const prevRow = (iz - 1) * size;
    for (let ix = 0; ix < size; ix++) {
      let d = dist[row + ix];
      if (d === 0) continue;
      if (ix > 0) d = Math.min(d, dist[row + ix - 1] + stepX);
      if (iz > 0) {
        d = Math.min(d, dist[prevRow + ix] + stepZ);
        if (ix > 0) d = Math.min(d, dist[prevRow + ix - 1] + stepDiag);
        if (ix + 1 < size) d = Math.min(d, dist[prevRow + ix + 1] + stepDiag);
      }
      dist[row + ix] = d;
    }
  }

  // Backward Chamfer pass
  for (let iz = size - 1; iz >= 0; iz--) {
    const row = iz * size;
    const nextRow = (iz + 1) * size;
    for (let ix = size - 1; ix >= 0; ix--) {
      let d = dist[row + ix];
      if (d === 0) continue;
      if (ix + 1 < size) d = Math.min(d, dist[row + ix + 1] + stepX);
      if (iz + 1 < size) {
        d = Math.min(d, dist[nextRow + ix] + stepZ);
        if (ix + 1 < size) d = Math.min(d, dist[nextRow + ix + 1] + stepDiag);
        if (ix > 0) d = Math.min(d, dist[nextRow + ix - 1] + stepDiag);
      }
      dist[row + ix] = d;
    }
  }

  for (let iz = 0; iz < size; iz++) {
    const wz = minZ + (iz + 0.5) * stepZ;
    const row = iz * size;
    for (let ix = 0; ix < size; ix++) {
      const wx = minX + (ix + 0.5) * stepX;
      const d = dist[row + ix];
      const shoreFade = smoothstep(2.0, 22.0, d);
      const maskVal = clamp(shoreFade * wetlandCalm(wx, wz, terrain), 0, 1);
      const byte = Math.round(maskVal * 255);
      const o = (row + ix) * 4;
      rgba[o] = byte;
      rgba[o + 1] = byte;
      rgba[o + 2] = byte;
      rgba[o + 3] = 255;
    }
  }

  return { valid: true, size, bounds: [minX, minZ, maxX, maxZ], rgba };
}

/**
 * O(1) bilinear lookup into a baked `buildWaveMaskData` result (matches GPU LinearFilter).
 */
export function sampleWaveMask(mask, x, z) {
  if (!mask || !mask.valid) return 1.0;
  const [minX, minZ, maxX, maxZ] = mask.bounds;
  if (x <= minX || x >= maxX || z <= minZ || z >= maxZ) return 1.0;
  const size = mask.size;
  const fx = ((x - minX) / (maxX - minX)) * size - 0.5;
  const fz = ((z - minZ) / (maxZ - minZ)) * size - 0.5;
  const x0 = clamp(Math.floor(fx), 0, size - 1);
  const z0 = clamp(Math.floor(fz), 0, size - 1);
  const x1 = Math.min(size - 1, x0 + 1);
  const z1 = Math.min(size - 1, z0 + 1);
  const tx = clamp(fx - x0, 0, 1);
  const tz = clamp(fz - z0, 0, 1);
  const rgba = mask.rgba;
  const v00 = rgba[(z0 * size + x0) * 4];
  const v10 = rgba[(z0 * size + x1) * 4];
  const v01 = rgba[(z1 * size + x0) * 4];
  const v11 = rgba[(z1 * size + x1) * 4];
  const top = v00 + (v10 - v00) * tx;
  const bot = v01 + (v11 - v01) * tx;
  return (top + (bot - top) * tz) / 255;
}

function approxShoreDistance(x, z, map) {
  const terrain = map?.terrain;
  if (!terrain) return 96;
  let minDist = Infinity;
  if (Array.isArray(terrain.polygon)) {
    if (terrain.polygon.length === 0) return 96;
    if (terrain.polygon.length >= 3) {
      for (const part of landParts(terrain)) {
        const [outer, ...holes] = part;
        const inOuter = isPointInPolygon2D(x, z, outer);
        if (inOuter) {
          let inHole = false;
          for (const h of holes) {
            if (isPointInPolygon2D(x, z, h)) {
              inHole = true;
              minDist = Math.min(minDist, distanceToPolygonEdges2D(x, z, h));
            }
          }
          if (!inHole) return 0;
        } else {
          minDist = Math.min(minDist, distanceToPolygonEdges2D(x, z, outer));
        }
      }
    }
  } else {
    const halfLen = getIslandHalfLen(map);
    const b = getIslandBoundsZ(clamp(x, -halfLen, halfLen), map);
    if (b) {
      const dx = Math.max(Math.abs(x) - halfLen, 0);
      const dz = Math.max(Math.max(b.northZ - z, z - b.southZ), 0);
      minDist = Math.hypot(dx, dz);
    }
  }
  const piers = getPierDefs(map, true);
  if (piers?.length) {
    for (let i = 0; i < piers.length; i++) {
      const p = piers[i];
      const dx = x - p.x;
      const dz = z - p.zCenter;
      const rot = p.rotY || 0;
      const c = Math.cos(rot), s = Math.sin(rot);
      const lx = Math.max(0, Math.abs(dx * c - dz * s) - (p.width || 6) * 0.5);
      const lz = Math.max(0, Math.abs(dx * s + dz * c) - (p.length || 14) * 0.5);
      minDist = Math.min(minDist, Math.hypot(lx, lz));
    }
  }
  return Number.isFinite(minDist) ? minDist : 96;
}

/**
 * Calm-water attenuation matching the 3D ocean vertex shader:
 * open sea = 1.0, right beside shore/piers = ~0.0, sheltered marsh/backwater = ~0.08.
 */
export function targetWaveCalmFactor(x, z, map = null, waveMask = null) {
  if (waveMask?.valid) {
    return sampleWaveMask(waveMask, x, z);
  }
  const shoreDist = approxShoreDistance(x, z, map);
  const openSea = smoothstep(2.0, 22.0, shoreDist);
  return clamp(openSea * wetlandCalm(x, z, map?.terrain), 0, 1.0);
}

const PROFILES = Object.freeze({
  jetSki: Object.freeze({
    heaveScale: 1.05,
    troughHeaveScale: 0.68,
    freeboardBias: 0.10,
    maxSubmerge: 0.01,
    pitchScale: 1.25,
    maxPitch: 0.42,
    rollScale: 1.05,
    maxRoll: 0.36,
    launchMinSpeed: 6.0,
    launchGain: 0.78,
    crestBoost: 0.44,
    gravity: 13.5,
    maxAirY: 1.25,
    splashThreshold: 1.25,
    springK: 48,
    damping: 9.2,
    planeBowLift: 0.075,
    turnBankGain: 0.22,
    airPitchGain: 0.085,
    idleBobAmp: 0.018,
  }),
  speedboat: Object.freeze({
    heaveScale: 0.98,
    troughHeaveScale: 0.70,
    freeboardBias: 0.105,
    maxSubmerge: 0.01,
    pitchScale: 0.92,
    maxPitch: 0.28,
    rollScale: 0.80,
    maxRoll: 0.24,
    launchMinSpeed: 12.5,
    launchGain: 0.44,
    crestBoost: 0.24,
    gravity: 15.5,
    maxAirY: 0.52,
    splashThreshold: 1.55,
    springK: 34,
    damping: 8.4,
    planeBowLift: 0.055,
    turnBankGain: 0.14,
    airPitchGain: 0.06,
    idleBobAmp: 0.015,
  }),
  airboat: Object.freeze({
    heaveScale: 0.98,
    troughHeaveScale: 0.66,
    freeboardBias: 0.115,
    maxSubmerge: 0.008,
    pitchScale: 0.78,
    maxPitch: 0.22,
    rollScale: 0.78,
    maxRoll: 0.20,
    launchMinSpeed: 11.5,
    launchGain: 0.36,
    crestBoost: 0.18,
    gravity: 16.0,
    maxAirY: 0.36,
    splashThreshold: 1.45,
    springK: 42,
    damping: 9.2,
    planeBowLift: 0.04,
    turnBankGain: 0.08,
    airPitchGain: 0.05,
    idleBobAmp: 0.012,
  }),
  sailboat: Object.freeze({
    heaveScale: 0.90,
    troughHeaveScale: 0.72,
    freeboardBias: 0.09,
    maxSubmerge: 0.01,
    pitchScale: 0.58,
    maxPitch: 0.16,
    rollScale: 0.74,
    maxRoll: 0.22,
    launchMinSpeed: 99,
    launchGain: 0,
    crestBoost: 0,
    gravity: 14,
    maxAirY: 0,
    splashThreshold: 99,
    springK: 18,
    damping: 5.6,
    planeBowLift: 0,
    turnBankGain: 0.06,
    airPitchGain: 0,
    idleBobAmp: 0.016,
  }),
  yachtSmall: Object.freeze({
    heaveScale: 0.80,
    troughHeaveScale: 0.68,
    freeboardBias: 0.10,
    maxSubmerge: 0.01,
    pitchScale: 0.44,
    maxPitch: 0.13,
    rollScale: 0.50,
    maxRoll: 0.15,
    launchMinSpeed: 99,
    launchGain: 0,
    crestBoost: 0,
    gravity: 14,
    maxAirY: 0,
    splashThreshold: 99,
    springK: 15,
    damping: 5.2,
    planeBowLift: 0.02,
    turnBankGain: 0.04,
    airPitchGain: 0,
    idleBobAmp: 0.012,
  }),
  yachtLarge: Object.freeze({
    heaveScale: 0.68,
    troughHeaveScale: 0.62,
    freeboardBias: 0.11,
    maxSubmerge: 0.01,
    pitchScale: 0.32,
    maxPitch: 0.09,
    rollScale: 0.36,
    maxRoll: 0.11,
    launchMinSpeed: 99,
    launchGain: 0,
    crestBoost: 0,
    gravity: 14,
    maxAirY: 0,
    splashThreshold: 99,
    springK: 12,
    damping: 4.8,
    planeBowLift: 0.01,
    turnBankGain: 0.025,
    airPitchGain: 0,
    idleBobAmp: 0.01,
  }),
  seaplane: Object.freeze({
    heaveScale: 0.80,
    troughHeaveScale: 0.68,
    freeboardBias: 0.08,
    maxSubmerge: 0.01,
    pitchScale: 0.48,
    maxPitch: 0.13,
    rollScale: 0.52,
    maxRoll: 0.14,
    launchMinSpeed: 99,
    launchGain: 0,
    crestBoost: 0,
    gravity: 14,
    maxAirY: 0,
    splashThreshold: 99,
    springK: 20,
    damping: 6.2,
    planeBowLift: 0,
    turnBankGain: 0.03,
    airPitchGain: 0,
    idleBobAmp: 0.012,
  }),
});

export function watercraftWaveProfile(carId, spec = null) {
  if (!isWaterCapableVehicle(spec || { category: getYacht(carId) ? "watercraft" : undefined })) {
    if (carId !== "jetSki" && carId !== "wakeComplaint" && carId !== "speedboat" &&
        carId !== "airboat" && carId !== "sailboat" && carId !== "seaplane" && carId !== "goose" &&
        !getYacht(carId)) {
      return null;
    }
  }
  if (carId === "jetSki" || carId === "wakeComplaint") return PROFILES.jetSki;
  if (carId === "speedboat") return PROFILES.speedboat;
  if (carId === "airboat") return PROFILES.airboat;
  if (carId === "sailboat") return PROFILES.sailboat;
  if (carId === "pierPressure") return PROFILES.yachtLarge;
  if (getYacht(carId)) return PROFILES.yachtSmall;
  if (spec?.flight === "water" || spec?.flight === "amphibian" || carId === "seaplane" || carId === "goose") {
    return PROFILES.seaplane;
  }
  return PROFILES.speedboat;
}

/**
 * Per-vehicle purely visual 3D wave-riding and crest-bouncing state.
 * Uses 3-point hull buoyancy (bow/center/stern) + freeboard protection so
 * hulls ride cleanly ON TOP of the 3D waves instead of submerging into them.
 */
export class WatercraftWaveMotion {
  constructor(carId, spec = null) {
    this.profile = watercraftWaveProfile(carId, spec);
    this.y = 0;
    this.vy = 0;
    this.surfaceY = 0;
    this.pitch = 0;
    this.pitchVel = 0;
    this.roll = 0;
    this.rollVel = 0;
    this.airborne = 0;
    this.calmFactor = 0;
    this._targetCalm = 0;
    this._cachedCalmX = NaN;
    this._cachedCalmZ = NaN;
    this._cachedCalmMap = null;
    this._initialized = false;
    this._lastHeading = null;
    this._sampleC = { h: 0, dhdx: 0, dhdz: 0, dhdt: 0 };
    this._sampleBow = { h: 0, dhdx: 0, dhdz: 0, dhdt: 0 };
    this._sampleStern = { h: 0, dhdx: 0, dhdz: 0, dhdt: 0 };
    this._samplePort = { h: 0, dhdx: 0, dhdz: 0, dhdt: 0 };
    this._sampleStbd = { h: 0, dhdx: 0, dhdz: 0, dhdt: 0 };
  }

  reset() {
    this.y = 0;
    this.vy = 0;
    this.surfaceY = 0;
    this.pitch = 0;
    this.pitchVel = 0;
    this.roll = 0;
    this.rollVel = 0;
    this.airborne = 0;
    this._cachedCalmX = NaN;
    this._cachedCalmZ = NaN;
    this._cachedCalmMap = null;
    this._initialized = false;
    this._lastHeading = null;
  }

  /**
   * Advances wave bobbing, hull pitch/roll, and jetski/speedboat crest hops.
   * Returns `{ y, surfaceY, pitch, roll, airborne, splashIntensity }`.
   */
  update(dt, vehicle, waveTime, waveMask = null) {
    const p = this.profile;
    if (!p || !vehicle) {
      return { y: 0, surfaceY: 0, pitch: 0, roll: 0, airborne: 0, splashIntensity: 0 };
    }
    const step = clamp(Number(dt) || 0, 0, 0.06);
    const isAircraft = vehicle.spec?.flight === "water" || vehicle.spec?.flight === "amphibian";
    const alt = vehicle.altitude || 0;
    const onDryLand = isAircraft && isOnLandOrBridge(vehicle.x, vehicle.z, 0, vehicle.map);
    const disabled = Boolean(vehicle.sinking || vehicle.damage?.exploded || onDryLand || alt > 0.04);

    if (disabled) {
      if (step > 0) {
        const decay = Math.min(1, step * 10);
        this.y += (0 - this.y) * decay;
        this.vy *= Math.max(0, 1 - decay);
        this.surfaceY += (0 - this.surfaceY) * decay;
        this.pitch += (0 - this.pitch) * decay;
        this.pitchVel *= Math.max(0, 1 - decay);
        this.roll += (0 - this.roll) * decay;
        this.rollVel *= Math.max(0, 1 - decay);
        this.airborne = 0;
      }
      return { y: this.y, surfaceY: this.surfaceY, pitch: this.pitch, roll: this.roll, airborne: 0, splashIntensity: 0 };
    }

    if (waveMask?.valid) {
      this._targetCalm = sampleWaveMask(waveMask, vehicle.x, vehicle.z);
    } else if (!this._initialized || this._cachedCalmMap !== vehicle.map ||
        Math.hypot(vehicle.x - this._cachedCalmX, vehicle.z - this._cachedCalmZ) > 2.0) {
      this._targetCalm = targetWaveCalmFactor(vehicle.x, vehicle.z, vehicle.map);
      this._cachedCalmX = vehicle.x;
      this._cachedCalmZ = vehicle.z;
      this._cachedCalmMap = vehicle.map;
    }

    const speed = vehicle.speed || 0;
    const absSpeed = Math.abs(speed);
    const planeFade = isAircraft ? 1 - smoothstep(11, 20, absSpeed) : 1;
    const effectiveTargetCalm = this._targetCalm * planeFade;

    const heading = vehicle.heading || 0;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const halfSpan = clamp((vehicle.halfD || 1.6) * 0.78, 0.85, 4.5);
    const halfBeam = clamp((vehicle.halfW || 0.8) * 0.80, 0.45, 2.5);

    if (!this._initialized) {
      this.calmFactor = effectiveTargetCalm;
      const s0 = evaluateOceanWave(vehicle.x, vehicle.z, waveTime, this.calmFactor, this._sampleC);
      const initWaveH = s0.h >= 0 ? s0.h * p.heaveScale : s0.h * p.troughHeaveScale;
      this.surfaceY = s0.h;
      this.y = initWaveH + p.freeboardBias * this.calmFactor;
      this.vy = s0.dhdt * p.heaveScale;
      this._lastHeading = heading;
      this._initialized = true;
    } else if (step > 0) {
      this.calmFactor += (effectiveTargetCalm - this.calmFactor) * Math.min(1, step * 14);
    }

    // 5-point hull wave sampling (center, bow, stern, port, starboard).
    // Riding above the max hull corner + cushioning negative troughs prevents
    // low-tide wave troughs and 3m mesh chords from ever submerging hulls.
    const sC = evaluateOceanWave(vehicle.x, vehicle.z, waveTime, this.calmFactor, this._sampleC);
    const sBow = evaluateOceanWave(vehicle.x + fx * halfSpan, vehicle.z + fz * halfSpan, waveTime, this.calmFactor, this._sampleBow);
    const sStern = evaluateOceanWave(vehicle.x - fx * halfSpan, vehicle.z - fz * halfSpan, waveTime, this.calmFactor, this._sampleStern);
    const sPort = evaluateOceanWave(vehicle.x + fz * halfBeam, vehicle.z - fx * halfBeam, waveTime, this.calmFactor, this._samplePort);
    const sStbd = evaluateOceanWave(vehicle.x - fz * halfBeam, vehicle.z + fx * halfBeam, waveTime, this.calmFactor, this._sampleStbd);

    const spanAvgH = 0.5 * (sBow.h + sStern.h);
    const beamAvgH = 0.5 * (sPort.h + sStbd.h);
    const maxCornerH = Math.max(sC.h, sBow.h, sStern.h, sPort.h, sStbd.h);
    const hullWaveH = Math.max(sC.h, spanAvgH, beamAvgH, maxCornerH - 0.06);
    const hullWaveDhdt = 0.5 * sC.dhdt + 0.25 * (sBow.dhdt + sStern.dhdt);
    const slopeFwd = (sBow.h - sStern.h) / (2 * halfSpan);
    const slopeLeft = (sPort.h - sStbd.h) / (2 * halfBeam);

    // Gentle non-submerging dockside shimmer when moored in calm nearshore water.
    const idleRipple = p.idleBobAmp * (1 - this.calmFactor) * planeFade *
      (0.5 + 0.5 * Math.sin(waveTime * 2.1 + vehicle.x * 0.23 + vehicle.z * 0.19));

    let yawRate = 0;
    if (step > 0.0005 && this._lastHeading !== null) {
      let dH = heading - this._lastHeading;
      if (dH > Math.PI) dH -= Math.PI * 2;
      if (dH < -Math.PI) dH += Math.PI * 2;
      yawRate = clamp(dH / step, -3.5, 3.5);
    }
    this._lastHeading = heading;

    this.surfaceY = maxCornerH;
    // Asymmetric buoyancy: full height on wave crests, cushioned in negative
    // troughs (low tide) so hulls stay visibly proud above the 3D water mesh.
    const scaledWaveH = hullWaveH >= 0 ? hullWaveH * p.heaveScale : hullWaveH * p.troughHeaveScale;
    const freeboard = p.freeboardBias * this.calmFactor + idleRipple;
    const surfaceY = scaledWaveH + freeboard;
    const surfaceVy = (hullWaveDhdt + slopeFwd * speed) * p.heaveScale;
    const maxSpeed = Math.max(1, vehicle.spec?.maxSpeed || 28);
    const speedNorm = clamp(absSpeed / maxSpeed, 0, 1.15);

    let splashIntensity = 0;

    if (step > 0) {
      const wasAirborne = this.airborne;
      const subDt = step * 0.5;

      for (let i = 0; i < 2; i++) {
        const clearance = this.y - surfaceY;
        if (clearance > 0.025) {
          // Ballistic hop over a wave crest
          this.vy -= p.gravity * subDt;
          this.y += this.vy * subDt;
          if (this.y > surfaceY + p.maxAirY) {
            this.y = surfaceY + p.maxAirY;
            if (this.vy > 0) this.vy *= 0.35;
          }
        } else {
          // Riding water surface with spring buoyancy
          const springAcc = (surfaceY - this.y) * p.springK + (surfaceVy - this.vy) * p.damping;
          this.vy += springAcc * subDt;

          // At high speed, climbing an oncoming wave face imparts upward launch velocity
          if (p.launchGain > 0 && absSpeed >= p.launchMinSpeed && this.calmFactor > 0.18) {
            const rampFactor = clamp((absSpeed - p.launchMinSpeed) / Math.max(4, maxSpeed - p.launchMinSpeed), 0, 1);
            const launchPush = surfaceVy * p.launchGain * (0.55 + 0.65 * rampFactor);
            const crestPop = sC.h > 0.09 && slopeFwd < 0.08
              ? p.crestBoost * rampFactor * clamp(sC.h / 0.30, 0, 1.35) * Math.max(0, speed / maxSpeed) * 4.6
              : 0;
            const desiredVy = launchPush + crestPop;
            if (desiredVy > this.vy && desiredVy > 0.55) {
              this.vy += (desiredVy - this.vy) * Math.min(1, subDt * 18);
            }
          }

          this.y += this.vy * subDt;
          // Tight submerge clamp prevents hulls from ever dipping below the 3D water surface
          const minSubmerge = surfaceY - p.maxSubmerge;
          if (this.y < minSubmerge) {
            this.y = minSubmerge;
            if (this.vy < surfaceVy) this.vy = surfaceVy * 0.7;
          }
        }
      }

      const nowClearance = Math.max(0, this.y - surfaceY);
      this.airborne = nowClearance;

      if (wasAirborne > 0.065 && nowClearance <= 0.025) {
        const impactVy = surfaceVy - this.vy;
        if (impactVy > p.splashThreshold) {
          splashIntensity = clamp((impactVy - p.splashThreshold) / 3.4, 0.25, 1.0);
          this.vy = surfaceVy + Math.min(0.65, impactVy * 0.14);
          this.pitchVel += Math.min(1.8, impactVy * 0.34);
        }
      }

      let targetPitch;
      if (this.airborne > 0.04) {
        targetPitch = clamp(-this.vy * p.airPitchGain - p.planeBowLift * speedNorm * 0.5, -p.maxPitch, p.maxPitch * 0.75);
      } else {
        const waveSlopePitch = -Math.atan(slopeFwd * p.pitchScale);
        const bowLift = speed > 1.5 ? -p.planeBowLift * speedNorm : 0;
        targetPitch = clamp(waveSlopePitch + bowLift, -p.maxPitch, p.maxPitch);
      }

      const waveSlopeRoll = Math.atan(slopeLeft * p.rollScale);
      const turnBank = -yawRate * p.turnBankGain * speedNorm * (speed >= -0.2 ? 1 : -1);
      const targetRoll = clamp(waveSlopeRoll + turnBank, -p.maxRoll, p.maxRoll);

      const attK = p.springK * 0.72;
      const attD = p.damping * 0.92;
      for (let i = 0; i < 2; i++) {
        this.pitchVel += ((targetPitch - this.pitch) * attK - this.pitchVel * attD) * subDt;
        this.pitch += this.pitchVel * subDt;
        this.rollVel += ((targetRoll - this.roll) * attK - this.rollVel * attD) * subDt;
        this.roll += this.rollVel * subDt;
      }
      this.pitch = clamp(this.pitch, -p.maxPitch * 1.15, p.maxPitch * 1.15);
      this.roll = clamp(this.roll, -p.maxRoll * 1.15, p.maxRoll * 1.15);
    }

    return {
      y: this.y,
      surfaceY: this.surfaceY,
      pitch: this.pitch,
      roll: this.roll,
      airborne: this.airborne,
      splashIntensity,
    };
  }
}
