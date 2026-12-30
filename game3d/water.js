import * as THREE from "three";
import { saturatedShoreBounds, SATURATED_SHORE_DISTANCE } from "./water-shore-bounds.js";
import { buildShoreIndex, SHORE_INDEX_TEXTURE_WIDTH } from "./water-shore-index.js";
import { OCEAN_SWELL_GLSL, WAVE_MASK_SIZE, buildWaveMaskData } from "./water-waves.js";
import { DEFAULT_TERRAIN, DEFAULT_ROADS, MAX_COAST_EDGES, landParts } from "../shared/island-map-schema.js";

export const OCEAN_GRID_SNAP = 3.0;

/**
 * Compact concentric ocean geometry (73x73 = 5,329 vertices, 1 draw call).
 * Inner ±96m uses uniform 3.0m spacing for crisp 3D wave silhouettes with
 * zero vertex swimming when snapped to OCEAN_GRID_SNAP around the player;
 * 4 outer skirt rings reach ±1400m completely flat at OCEAN_SURFACE_Y.
 */
export function createOceanWaveGeometry() {
  const coords = [-1400, -520, -240, -130];
  for (let v = -96; v <= 96; v += OCEAN_GRID_SNAP) coords.push(v);
  coords.push(130, 240, 520, 1400);

  const n = coords.length;
  const positions = new Float32Array(n * n * 3);
  const normals = new Float32Array(n * n * 3);
  let p = 0;
  for (let iy = 0; iy < n; iy++) {
    const y = coords[iy];
    for (let ix = 0; ix < n; ix++) {
      positions[p] = coords[ix];
      positions[p + 1] = y;
      positions[p + 2] = 0;
      normals[p] = 0;
      normals[p + 1] = 0;
      normals[p + 2] = 1;
      p += 3;
    }
  }

  const cells = n - 1;
  const indices = new Uint16Array(cells * cells * 6);
  let idx = 0;
  for (let iy = 0; iy < cells; iy++) {
    const row = iy * n;
    const nextRow = row + n;
    for (let ix = 0; ix < cells; ix++) {
      const a = row + ix;
      const b = a + 1;
      const c = nextRow + ix;
      const d = c + 1;
      indices[idx++] = a;
      indices[idx++] = b;
      indices[idx++] = d;
      indices[idx++] = a;
      indices[idx++] = d;
      indices[idx++] = c;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

const OCEAN_VERT = /* glsl */ `
  uniform float uTime;
  uniform bool uMotionPreview;
  uniform bool uEditorFlatPreview;
  uniform float uVertexWaves;
  uniform bool uWaveMaskValid;
  uniform vec4 uWaveMaskBounds;
  uniform sampler2D uWaveMask;

  varying vec3 vWorldPos;
  varying float vWaveMask;
${OCEAN_SWELL_GLSL}
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float mask = 1.0;
    if (uWaveMaskValid) {
      vec2 mUv = (worldPos.xz - uWaveMaskBounds.xy) / max(uWaveMaskBounds.zw - uWaveMaskBounds.xy, vec2(0.001));
      if (mUv.x >= 0.0 && mUv.x <= 1.0 && mUv.y >= 0.0 && mUv.y <= 1.0) {
        mask = texture2D(uWaveMask, mUv).r;
      }
    }
    vWaveMask = mask;
    if (uVertexWaves > 0.5 && !uEditorFlatPreview && !uMotionPreview) {
      float dLocal = max(abs(position.x), abs(position.y));
      float gridFade = 1.0 - smoothstep(70.0, 93.0, dLocal);
      if (gridFade > 0.001 && mask > 0.001) {
        vec3 swell = sampleOceanSwell(worldPos.xz, uTime);
        worldPos.y += swell.x * mask * gridFade;
      }
    }
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const OCEAN_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform bool uMotionPreview;
  uniform bool uEditorFlatPreview;
  uniform vec3 uEditorFlatColor;
  uniform vec3 uShallowColor;
  uniform vec3 uMidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uCrestColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSkyMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uCameraPos;
  uniform vec4 uMarshTint;
  uniform float uMarshEnabled;
  uniform vec4 uBackwaterTint;
  uniform bool uBackwaterEnabled;
  uniform float uSunIntensity;
  uniform float uTwilight;
  uniform float uNightAmount;
  uniform float uEnhancedWater;
  uniform float uHalfLen;
  uniform float uBridgeExtent;
  uniform float uHalfWidth;
  uniform float uTipHalfWidth;
  uniform float uTaperPow;
  uniform float uCurveAmp;
  uniform float uCurveCosAmp;
  uniform float uCurveTilt;
  uniform float uNorthFactor;
  uniform float uSouthFactor;
  uniform float uMainCurveAmp;
  uniform float uPostSceneAlpha;
  uniform float uMainCurveTilt;
  uniform float uMainCurveFreq;
  uniform int uPolyCount;
  uniform bool uCoastBoundsValid;
  uniform vec4 uCoastSaturatedBounds;
  uniform highp sampler2D uEdges;
  uniform bool uShoreIndexValid;
  uniform highp sampler2D uShoreIndex;
  uniform vec4 uShoreIndexGrid; // origin x/z, reciprocal cell size, columns
  uniform int uShoreIndexRows;

  varying vec3 vWorldPos;
  varying float vWaveMask;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
${OCEAN_SWELL_GLSL}
  vec4 shoreIndexTexel(int i) {
    return texelFetch(uShoreIndex,
      ivec2(i % ${SHORE_INDEX_TEXTURE_WIDTH}, i / ${SHORE_INDEX_TEXTURE_WIDTH}), 0);
  }

  void sampleShoreEdge(vec2 p, vec4 edge, bool nearest, bool parity,
                       inout float minDistSq, inout bool inside) {
    vec2 prev = edge.xy;
    vec2 curr = edge.zw;
    if (nearest) {
      vec2 ab = curr - prev;
      float lenSq = dot(ab, ab);
      float t = lenSq > 1e-8 ? clamp(dot(p - prev, ab) / lenSq, 0.0, 1.0) : 0.0;
      vec2 diff = p - (prev + t * ab);
      minDistSq = min(minDistSq, dot(diff, diff));
    }
    if (parity && ((prev.y > p.y) != (curr.y > p.y))) {
      float xInt = prev.x + (p.y - prev.y) * (curr.x - prev.x) / (curr.y - prev.y);
      if (p.x < xInt) inside = !inside;
    }
  }

  // Exact near-shore distance. Beyond the padded coast bounds every
  // consumer is already fully saturated, so the costly edge loop cannot
  // change the final color, foam, AO, or wetland tint.
  float polygonShoreDist(vec2 p) {
    if (uCoastBoundsValid &&
        (p.x < uCoastSaturatedBounds.x || p.y < uCoastSaturatedBounds.y ||
         p.x > uCoastSaturatedBounds.z || p.y > uCoastSaturatedBounds.w)) {
      return ${SATURATED_SHORE_DISTANCE.toFixed(1)};
    }
    if (uShoreIndexValid) {
      ivec2 cell = ivec2(floor((p - uShoreIndexGrid.xy) * uShoreIndexGrid.z));
      int cols = int(uShoreIndexGrid.w);
      if (cell.x >= 0 && cell.y >= 0 && cell.x < cols && cell.y < uShoreIndexRows) {
        vec4 header = shoreIndexTexel(cell.y * cols + cell.x);
        float minDistSq = ${(SATURATED_SHORE_DISTANCE ** 2).toFixed(1)};
        bool inside = header.z > 0.5;
        int begin = int(header.x);
        int end = begin + int(header.y);
        for (int k = 0; k < ${MAX_COAST_EDGES}; k++) {
          int at = begin + k;
          if (at >= end) break;
          int packedEdge = int(shoreIndexTexel(at / 4)[at % 4]);
          vec4 edge = texelFetch(uEdges, ivec2(packedEdge / 4, 0), 0);
          sampleShoreEdge(p, edge, (packedEdge & 1) != 0, (packedEdge & 2) != 0, minDistSq, inside);
        }
        return inside ? 0.0 : sqrt(minDistSq);
      }
    }
    float minDistSq = 1e9;
    bool inside = false;
    for (int i = 0; i < ${MAX_COAST_EDGES}; i++) {
      if (i >= uPolyCount) break;
      sampleShoreEdge(p, texelFetch(uEdges, ivec2(i, 0), 0), true, true, minDistSq, inside);
    }
    return inside ? 0.0 : sqrt(minDistSq);
  }

  // Exact analytical distance (meters) from the island seawall contour (shared/island-math.js)
  float islandShoreDist(vec2 p) {
    if (uPolyCount < 0) return 1e4;
    if (uPolyCount >= 3) {
      return polygonShoreDist(p);
    }
    float cx = clamp(p.x, -uHalfLen, uHalfLen);
    float t = cx / uHalfLen;
    float taper = pow(max(0.0, 1.0 - t * t), uTaperPow);
    float halfW = uHalfWidth * taper + uTipHalfWidth;
    float centerShift = sin(t * 3.14159265) * uCurveAmp + cos(t * 1.5707963) * uCurveCosAmp + t * uCurveTilt;
    float northZ = centerShift - halfW * uNorthFactor;
    float southZ = centerShift + halfW * uSouthFactor;
    float dx = max(abs(p.x) - uHalfLen, 0.0);
    float dz = max(max(northZ - p.y, p.y - southZ), 0.0);
    return length(vec2(dx, dz));
  }

  // Bridge centerline Z for east/west causeways
  float bridgeCenterZ(float side) {
    float bx = max(10.0, uHalfLen - 5.0);
    float t = (side * bx) / uHalfLen;
    return sin(t * 3.14159265 * uMainCurveFreq) * uMainCurveAmp + t * uMainCurveTilt;
  }

  // A second, independent wetland can make protected shallows look silty
  // without changing the old Lowbank tint, shoreline geometry or water physics.
  float backwaterAt(vec2 p) {
    if (!uBackwaterEnabled) return 0.0;
    vec2 offset = (p - uBackwaterTint.xy) / uBackwaterTint.zw;
    return 1.0 - smoothstep(0.48, 1.0, dot(offset, offset));
  }

  // Stylized submerged fish silhouette + soft seabed shadow in clear coastal shallows.
  // Returns vec4(fishColor.rgb, fishAlpha) and writes seabed shadow into shadowOut.
  vec4 sampleFishLayer(vec2 bedP, float cellSize, float seedOffset, out float shadowOut) {
    vec2 scaled = bedP / cellSize;
    vec2 cellId = floor(scaled);
    vec2 local = fract(scaled) - 0.5;
    float h = hash21(cellId + vec2(seedOffset, seedOffset * 1.73));
    shadowOut = 0.0;
    if (h < 0.46) return vec4(0.0);

    float spd = 0.48 + fract(h * 13.7) * 0.44;
    float ang = uTime * spd + h * 6.28318;
    float freqY = 0.68 + fract(h * 7.3) * 0.24;
    vec2 center = vec2(sin(ang) * 0.26, cos(ang * freqY + h * 4.2) * 0.24);
    vec2 vel = vec2(cos(ang) * 0.26 * spd, -sin(ang * freqY + h * 4.2) * 0.24 * freqY * spd);
    vec2 fwd = normalize(vel + vec2(0.0001));
    vec2 right = vec2(-fwd.y, fwd.x);

    vec2 rel = (local - center) * cellSize;
    float lx = dot(rel, fwd);
    float ly = dot(rel, right);

    float sizeScale = 0.80 + fract(h * 29.1) * 0.55;
    lx /= sizeScale;
    ly /= sizeScale;

    float wiggle = sin(uTime * 9.0 + h * 45.0) * smoothstep(0.10, -0.34, lx) * 0.055;
    float fy = abs(ly + wiggle);

    // Tapered body + small forked tail fin
    float bodyHalfW = 0.072 * smoothstep(-0.24, 0.06, lx) * smoothstep(0.24, 0.04, lx);
    float body = 1.0 - smoothstep(bodyHalfW * 0.65, bodyHalfW + 0.014, fy);
    body *= step(-0.24, lx) * step(lx, 0.24);

    float tailHalfW = mix(0.015, 0.068, clamp((-lx - 0.18) / 0.16, 0.0, 1.0));
    float tail = 1.0 - smoothstep(tailHalfW * 0.65, tailHalfW + 0.012, fy);
    tail *= step(-0.34, lx) * step(lx, -0.17);

    float mask = clamp(max(body, tail), 0.0, 1.0);

    // Soft cast shadow slightly offset on the sandy floor below the fish
    vec2 sRel = (local - center - vec2(0.032, 0.036)) * cellSize / sizeScale;
    float slx = dot(sRel, fwd);
    float sly = dot(sRel, right);
    shadowOut = (1.0 - smoothstep(0.05, 0.18, length(vec2(slx * 0.62, sly * 1.65)))) * 0.34;

    float species = fract(h * 19.3);
    vec3 col = species < 0.55
      ? vec3(0.09, 0.30, 0.38)       // reef snapper / teal silhouette
      : (species < 0.82
        ? vec3(0.76, 0.42, 0.20)     // warm tropical coral-gold fish
        : vec3(0.24, 0.56, 0.60));   // silver-aqua bonefish
    return vec4(col, mask);
  }

  void main() {
    // Editor Fast mode intentionally skips every shoreline edge, animation
    // and shading sample. Gameplay never sets this uniform.
    if (uEditorFlatPreview) {
      gl_FragColor = vec4(uEditorFlatColor, uPostSceneAlpha);
      return;
    }
    vec2 p = vWorldPos.xz;
    float backwater = backwaterAt(p);
    // Keep the shore gradient while skipping animated water detail in editor motion.
    if (uMotionPreview) {
      float shore = islandShoreDist(p);
      vec3 simpleWater = mix(uShallowColor, uMidColor, smoothstep(5.5, 13.0, shore));
      simpleWater = mix(simpleWater, uDeepColor, smoothstep(28.0, 95.0, shore));
      if (uMarshEnabled > 0.5) {
        float marsh = 1.0 - smoothstep(0.64, 1.14, length((p - uMarshTint.xy) / uMarshTint.zw));
        simpleWater = mix(simpleWater, vec3(0.091, 0.138, 0.080), marsh * 0.95);
      }
      simpleWater = mix(simpleWater, vec3(0.11, 0.24, 0.15), backwater * 0.82);
      gl_FragColor = vec4(simpleWater, uPostSceneAlpha);
      return;
    }
    vec3 toCam = uCameraPos - vWorldPos;
    float dist = length(toCam);
    vec3 viewDir = toCam / max(dist, 0.001);

    // 1. Dual scrolling value-noise wave layers + synchronized 3-wave directional swells
    // Stretched slightly to form organic coastal swells rather than grid blobs
    mat2 rotA = mat2(0.927, -0.375, 0.375, 0.927);  // +22 deg
    mat2 rotB = mat2(0.857,  0.515, -0.515, 0.857); // -31 deg
    vec2 uvA = (rotA * p) * vec2(0.11, 0.24) + vec2(uTime * 0.36, uTime * 0.14);
    vec2 uvB = (rotB * p) * vec2(0.19, 0.39) - vec2(uTime * 0.23, -uTime * 0.17);

    float nA = vnoise(uvA);
    float nB = vnoise(uvB);
    // Combine by difference + product so crests break up naturally without repeating rows
    float noiseWave = clamp(0.5 + (nA - nB) * 0.65 + (nA * nB - 0.25) * 0.55, 0.0, 1.0);

    // Fade wave contrast smoothly with distance so far water stays calm with zero aliasing
    float waveContrast = 1.0 - smoothstep(55.0, 210.0, dist);

    // 2. Depth-based coastal color gradient: shallow turquoise -> mid teal/cerulean -> deep offshore
    float shoreDist = islandShoreDist(p);
    // Slightly modulate shallow edge with wave noise so the reef feels organic
    float organicShore = shoreDist + (nA - 0.5) * 1.4;
    float shallowToMid = uEnhancedWater > 0.5
      ? smoothstep(12.0, 32.0, organicShore)
      : smoothstep(5.5, 13.0, organicShore);
    float midToDeep = uEnhancedWater > 0.5
      ? smoothstep(42.0, 95.0, organicShore)
      : smoothstep(28.0, 95.0, organicShore);

    vec3 waterBase = mix(uShallowColor, uMidColor, shallowToMid);
    waterBase = mix(waterBase, uDeepColor, midToDeep);

    // Tint base water with time-of-day sky color so sunrise/sunset reflects warm coral & violet
    vec3 skyTint = mix(uSkyMidColor, uHorizonColor, 0.42);
    float skyTintAmt = 0.16 + uTwilight * 0.28 + uNightAmount * 0.14;
    waterBase = mix(waterBase, waterBase * 0.45 + skyTint * 0.55, skyTintAmt);

    float marshMask = 0.0;
    if (uMarshEnabled > 0.5) {
      float dMarshCheck = length((p - uMarshTint.xy) / uMarshTint.zw);
      marshMask = (1.0 - smoothstep(0.64, 1.14, dMarshCheck)) * 0.95;
    }

    // Directional ocean swells synchronized with 3D vertex displacement and CPU watercraft.
    // Calm near beaches/piers and in sheltered marshes/backwaters; fuller offshore.
    float swellCalm = (1.0 - marshMask * 0.90) * (1.0 - backwater * 0.86);
    float shoreSwell = smoothstep(2.0, 22.0, shoreDist);
    float swellStrength = min(shoreSwell, vWaveMask) * swellCalm;
    vec3 swell = sampleOceanSwell(p, uTime) * swellStrength;
    float swellNorm = clamp(0.5 + swell.x * 1.45, 0.0, 1.0);
    float waveRaw = mix(noiseWave, clamp(swellNorm * 0.72 + noiseWave * 0.34, 0.0, 1.0), 0.25 + swellStrength * 0.70);
    float wave = mix(0.46, waveRaw, waveContrast);

    // 3. Posterize/step wave field into 4 crisp 2.5D pixel-art color bands
    float bandTrough = 1.0 - smoothstep(0.32, 0.36, wave);
    float bandMidLight = smoothstep(0.56, 0.60, wave);
    float bandCrest = smoothstep(0.73, 0.77, wave);

    vec3 troughCol = waterBase * (uEnhancedWater > 0.5 ? 0.82 : 0.78);
    vec3 midLightCol = mix(waterBase, uCrestColor, uEnhancedWater > 0.5 ? 0.42 : 0.36);
    vec3 crestCol = mix(uCrestColor, skyTint, 0.16 + uTwilight * 0.22);

    vec3 col = waterBase;
    col = mix(col, troughCol, bandTrough * (uEnhancedWater > 0.5 ? 0.72 : 0.78) * waveContrast);
    col = mix(col, midLightCol, bandMidLight * (uEnhancedWater > 0.5 ? 0.64 : 0.72) * waveContrast);
    col = mix(col, crestCol, bandCrest * (uEnhancedWater > 0.5 ? 0.68 : 0.84) * waveContrast);

    // Bold 3D swell slope lighting + crisp foamy ridge crests so 3D waves read clearly
    vec3 waveNormal = normalize(vec3(-swell.y * 2.8, 1.0, -swell.z * 2.8));
    vec3 lightDir = normalize(vec3(uSunDir.x, max(0.35, uSunDir.y), uSunDir.z));
    float slopeLight = dot(waveNormal, lightDir);
    float slopeShade = clamp((slopeLight - 0.68) * 2.1, -0.28, 0.26) * waveContrast * swellStrength;
    // Extra deep shadow tucked into the trough face right behind each steep crest
    float troughDepth = smoothstep(-0.04, -0.28, swell.x) * swellStrength * waveContrast;
    col *= (1.0 + slopeShade - troughDepth * 0.16);

    float steepness = length(swell.yz);
    float ridgeHighlight = smoothstep(0.14, 0.32, swell.x) * smoothstep(0.05, 0.18, steepness) * swellStrength * waveContrast;
    col = mix(col, mix(uCrestColor, uFoamColor, 0.45), ridgeHighlight * (0.48 - uNightAmount * 0.22));

    float whitecap = smoothstep(0.20, 0.34, swell.x + (nB - 0.5) * 0.13)
                   * smoothstep(0.08, 0.22, steepness)
                   * swellStrength * waveContrast;
    col = mix(col, mix(uFoamColor, vec3(1.0, 0.99, 0.98), 0.30 * (1.0 - uNightAmount)), whitecap * (0.82 - uNightAmount * 0.40));

    // 3b. Enhanced dreamy transparent shallows: visible sandy floor, dancing caustics & swimming fish
    if (uEnhancedWater > 0.5) {
      float clearZone = (1.0 - smoothstep(2.5, 31.0, organicShore))
                      * (1.0 - backwater * 0.92)
                      * (1.0 - marshMask);
      float nearCam = 1.0 - smoothstep(42.0, 96.0, dist);
      float shallowVis = clearZone * nearCam;

      if (shallowVis > 0.005) {
        // Refractive parallax offset makes seabed & fish genuinely sit below the surface as you move.
        float waterDepthM = clamp(organicShore * 0.095, 0.08, 2.5);
        vec2 refrOffset = (-viewDir.xz / max(viewDir.y, 0.32)) * (waterDepthM * 0.50);
        vec2 bedP = p + refrOffset;

        // Sunlit golden sand shelf with subtle underwater ripples
        float sandRipple = sin(organicShore * 2.1 + nA * 3.8) * 0.5 + 0.5;
        float bedGrain = vnoise(bedP * 1.6) * 0.62 + vnoise(bedP * 4.8) * 0.38;
        vec3 sandTint = mix(vec3(0.84, 0.78, 0.58), vec3(0.97, 0.92, 0.74), bedGrain * 0.68 + sandRipple * 0.32);
        vec3 bedCol = sandTint * mix(vec3(1.0), uSunColor * 1.12, 0.25 + uTwilight * 0.35);
        bedCol *= (1.0 - uNightAmount * 0.76);

        // Shimmering underwater caustic net projected onto the sandy seabed
        // Bright & crisp in midday sun, soft at sunset, subtle moonlit shimmer at night.
        vec2 cUv1 = bedP * 0.72 + vec2(uTime * 0.34, -uTime * 0.21);
        vec2 cUv2 = bedP * 0.94 + vec2(-uTime * 0.26, uTime * 0.29);
        float c1 = abs(vnoise(cUv1) - 0.5) * 2.0;
        float c2 = abs(vnoise(cUv2) - 0.5) * 2.0;
        float caustic = pow(1.0 - min(c1, c2), 3.6);
        float causticStrength = (0.50 * uSunIntensity * (1.0 - uTwilight * 0.50)) * (1.0 - uNightAmount * 0.88)
                              + 0.035 * uNightAmount;
        bedCol += mix(vec3(0.58, 1.0, 0.96), uSunColor, 0.32) * caustic * causticStrength;

        // Animated schools of stylized fish swimming beneath the clear water near beaches, piers & islets
        float fishZone = smoothstep(0.9, 2.8, shoreDist) * (1.0 - smoothstep(18.0, 28.0, shoreDist));
        if (fishZone > 0.01) {
          vec2 fishP = p + refrOffset * 0.65;
          float sh1 = 0.0, sh2 = 0.0;
          vec4 f1 = sampleFishLayer(fishP, 4.6, 1.3, sh1);
          vec4 f2 = sampleFishLayer(fishP + vec2(2.3, 1.7), 6.2, 7.9, sh2);
          float fishShadow = clamp(sh1 + sh2, 0.0, 0.45) * fishZone;
          bedCol *= (1.0 - fishShadow);
          vec3 fishCol = mix(f1.rgb, f2.rgb, f2.a / max(f1.a + f2.a, 0.001));
          fishCol *= (1.0 - uNightAmount * 0.62);
          float fishAlpha = clamp(max(f1.a, f2.a), 0.0, 1.0) * fishZone;
          bedCol = mix(bedCol, fishCol, fishAlpha * 0.88);
        }

        // Dreamy aquamarine glass absorption + subtle Fresnel sky reflection at grazing angles
        float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.6) * 0.52;
        float tintDepth = clamp(0.20 + smoothstep(0.5, 27.0, organicShore) * 0.68 + fresnel, 0.20, 0.94);
        vec3 translucentCol = mix(bedCol * mix(vec3(0.86, 1.0, 0.98), uShallowColor * 1.18, 0.36), col, tintDepth);
        col = mix(col, translucentCol, shallowVis * 0.92);
      }
    }

    // 4. Pixel-snapped 1-2px specular sparkles twinkling on the highest dual-wave peaks
    vec2 sunDir = normalize(uSunDir.xz);
    vec2 viewXZ = normalize(-viewDir.xz + vec2(0.0001));
    float sunAlign = max(dot(viewXZ, sunDir), 0.0);

    // Fine specular glints gated by wave crest peaks (finer & softer dots in Enhanced mode
    // so near-shore water doesn't show big square tiles right next to piers).
    float glintFreq = uEnhancedWater > 0.5 ? 5.2 : 2.4;
    vec2 glintPos = (p + vec2(uTime * 0.55, uTime * 0.22)) * glintFreq;
    vec2 glintCell = floor(glintPos);
    float cellRnd = hash21(glintCell);
    float twinkle = sin(uTime * 3.4 + cellRnd * 62.8318) * 0.5 + 0.5;
    float sunBias = pow(sunAlign, 3.0) * uSunIntensity;
    float crestGate = smoothstep(0.64 - sunBias * 0.10, 0.78, waveRaw);
    float glintShape = uEnhancedWater > 0.5
      ? (1.0 - smoothstep(0.16, 0.42, length(fract(glintPos) - 0.5)))
      : 1.0;
    float shallowGlintFade = uEnhancedWater > 0.5 ? smoothstep(2.5, 9.0, shoreDist) : 1.0;
    float sparkle = step(0.91 - sunBias * 0.06, cellRnd) * step(0.68, twinkle) * crestGate * glintShape * shallowGlintFade;
    sparkle *= (1.0 - smoothstep(45.0, 185.0, dist));

    vec3 glintColor = mix(vec3(1.0, 0.99, 0.93), uSunColor, 0.40 + uTwilight * 0.45);
    float glintStrength = (0.55 + sunBias * 0.40) * (uSunIntensity * 0.95 + uNightAmount * 0.25);
    col = mix(col, glintColor, sparkle * clamp(glintStrength, 0.0, 0.92));

    // Subtle directional sun sheen along the water surface
    if (uSunIntensity > 0.02 && uSunDir.y > -0.04) {
      float sheen = pow(sunAlign, 6.0) * smoothstep(20.0, 160.0, dist) * (0.14 + uTwilight * 0.26);
      col += uSunColor * sheen * uSunIntensity * (0.65 + bandMidLight * 0.35);
    }

    // 5. Bridge deck & seawall dark AO contact shadow + pulsing 1-2px shoreline foam
    float side = p.x >= 0.0 ? 1.0 : -1.0;
    float bz = bridgeCenterZ(side);
    float bridgeStartX = max(10.0, uHalfLen - 5.0);
    float inBridgeX = smoothstep(bridgeStartX - 0.8, bridgeStartX + 0.4, abs(p.x)) * (1.0 - smoothstep(uBridgeExtent - 0.5, uBridgeExtent + 0.8, abs(p.x)));
    float distBridgeZ = abs(p.y - bz);
    // Dark AO shadow directly under the bridge deck (width ~11m -> half-width 5.5m)
    float bridgeDeckAO = inBridgeX * (1.0 - smoothstep(4.8, 7.2, distBridgeZ));

    // Seawall AO band directly hugging the coast
    float seawallAO = (1.0 - smoothstep(0.0, 1.05, shoreDist)) * (1.0 - inBridgeX * 0.7);
    float contactAO = clamp(max(seawallAO * 0.42, bridgeDeckAO * 0.46), 0.0, 0.52);
    col *= (1.0 - contactAO);

    // Animated shoreline foam + rolling inward foamy surf waves (enhanced mode)
    float calmFactor = (1.0 - backwater * 0.86) * (1.0 - marshMask * 0.90);
    if (uEnhancedWater > 0.5) {
      float surfDistFade = 1.0 - smoothstep(95.0, 225.0, dist);
      float surfEnvelope = smoothstep(0.6, 2.8, shoreDist) * (1.0 - smoothstep(24.0, 38.0, shoreDist));
      if (surfEnvelope * surfDistFade * calmFactor > 0.005) {
        // Organic curved wave fronts rolling steadily INWARD toward every beach and islet
        float coastWarp = (nA - 0.5) * 2.4 + sin(p.x * 0.08 + p.y * 0.07) * 0.95;
        float warpedShore = shoreDist + coastWarp;
        float waveSpacing = 9.6;
        float cycle = fract(warpedShore / waveSpacing + uTime * 0.22);

        // Frothy bubbly edge breakup
        float frothTex = vnoise(p * 1.1 + vec2(uTime * 0.25, -uTime * 0.18)) * 0.60
                       + vnoise(p * 2.7 - vec2(uTime * 0.16, uTime * 0.22)) * 0.40;
        float edgeJitter = (frothTex - 0.5) * 0.09;

        // Subtle aqua shadow/curl trough just ahead (shoreward) of each breaking crest for 3D roll volume
        float curlTrough = smoothstep(0.06, 0.15, cycle) * (1.0 - smoothstep(0.16, 0.24, cycle));
        col = mix(col, col * vec3(0.76, 0.90, 0.95), curlTrough * surfEnvelope * surfDistFade * calmFactor * 0.55);

        // Crisp bright rolling white-aqua foam crest band (inspired by coastal surf rollers)
        float crestFront = smoothstep(0.17 + edgeJitter, 0.22 + edgeJitter, cycle);
        float crestBack = 1.0 - smoothstep(0.28 + edgeJitter, 0.37 + edgeJitter * 1.4, cycle);
        float rollerCore = crestFront * crestBack;

        // Lacy receding bubbly foam wake trailing behind each breaking wave
        float wakeSpan = smoothstep(0.26, 0.33, cycle) * (1.0 - smoothstep(0.36, 0.60, cycle));
        float lacyWake = wakeSpan * smoothstep(0.46, 0.72, frothTex) * 0.58;

        // Waves grow slightly frothier as they approach the beach shallows
        float shoreBoost = mix(1.0, 0.52, smoothstep(8.0, 34.0, shoreDist));
        float surfFoam = clamp(max(rollerCore * 0.95, lacyWake), 0.0, 1.0) * surfEnvelope * shoreBoost * surfDistFade * calmFactor;
        vec3 surfColor = mix(uFoamColor, vec3(1.0, 0.99, 0.98), 0.38 * (1.0 - uNightAmount));
        col = mix(col, surfColor, surfFoam * (0.94 - uNightAmount * 0.38));
      }

      // Soft pulsing lacy shore-wash rim right along beaches & islet edges
      float swashCycle = sin(uTime * 2.1 + p.x * 0.22 + p.y * 0.20) * 0.55 + (nB - 0.5) * 0.65;
      float swashOuter = 1.65 + swashCycle;
      float swashLace = smoothstep(0.34, 0.66, vnoise(p * 1.9 + vec2(uTime * 0.18, 0.0)));
      float swashBand = (1.0 - smoothstep(swashOuter - 0.22, swashOuter, shoreDist))
                      * smoothstep(max(0.0, swashOuter - 1.15), max(0.08, swashOuter - 0.55), shoreDist);
      float shoreKiss = 1.0 - smoothstep(0.26, 0.68, shoreDist);
      float swashMask = clamp(max(swashBand * (0.55 + swashLace * 0.45), shoreKiss * 0.88), 0.0, 1.0);
      swashMask *= (1.0 - smoothstep(95.0, 220.0, dist)) * calmFactor;
      col = mix(col, uFoamColor, swashMask * (0.92 - uNightAmount * 0.36));
    } else {
      // Animated 1-2px white/cyan shoreline foam pulsing inward & outward with sin(time + worldPos)
      float foamPulse = sin(uTime * 2.3 + p.x * 0.35 + p.y * 0.32) * 0.34 + (nB - 0.5) * 0.55;
      float shoreFoamOuter = 1.15 + foamPulse;
      float shoreFoamInner = max(0.0, shoreFoamOuter - 0.72);
      float shoreFoam = (1.0 - smoothstep(shoreFoamOuter - 0.14, shoreFoamOuter, shoreDist))
                      * smoothstep(shoreFoamInner - 0.12, shoreFoamInner + 0.08, shoreDist);
      // Keep a crisp thin inner foam kiss right on the seawall too
      float seawallKiss = 1.0 - smoothstep(0.28, 0.55, shoreDist);
      float foamMask = clamp(max(shoreFoam, seawallKiss * 0.85), 0.0, 1.0);
      foamMask *= (1.0 - smoothstep(90.0, 220.0, dist));
      col = mix(col, uFoamColor, foamMask * (0.92 - uNightAmount * 0.35) * (1.0 - backwater * 0.76));
    }

    if (backwater > 0.0) {
      vec3 silt = mix(vec3(0.045, 0.126, 0.097), vec3(0.185, 0.249, 0.094),
        clamp(0.40 + 0.24 * nB - shoreDist * 0.057, 0.0, 1.0));
      silt *= 1.0 - uNightAmount * 0.60;
      col = mix(col, silt, backwater * 0.82);
    }

    // This small sheltered marsh traps sediment. Fade it into the open bay
    // over several metres rather than changing the ocean or the beaches.
    if(uMarshEnabled > 0.5){
      float dMarsh = length((p-uMarshTint.xy) / uMarshTint.zw);
      float marsh = (1.0-smoothstep(0.64,1.14,dMarsh)) * 0.95;
      vec3 brackish = mix(vec3(0.044,0.083,0.056),vec3(0.137,0.193,0.103),clamp(nB*0.62 + (1.0-smoothstep(0.0,10.0,shoreDist))*0.40,0.0,1.0));
      brackish *= 1.0-(uNightAmount*0.66);
      col = mix(col,brackish,marsh);
    }

    // 6. Gentle horizon atmospheric blend (smoothly meets sky horizon with no harsh black bar)
    float horizonFog = smoothstep(230.0, 485.0, dist);
    col = mix(col, uHorizonColor, horizonFog * 0.58);

    gl_FragColor = vec4(col, uPostSceneAlpha);
  }
`;

/**
 * Stylized 2.5D ocean water shader with dual-layer scrolling value noise,
 * posterized color bands, depth gradient, pixel sparkles, shoreline foam,
 * and seawall/bridge contact AO.
 */
export class WaterSystem {
  constructor(map = null, { indexShoreline = false } = {}) {
    this.indexShoreline = indexShoreline;
    this.elapsedTime = 0;
    const tCfg = map?.terrain || DEFAULT_TERRAIN;
    const rCfg = map?.roads || DEFAULT_ROADS;

    this.sharedUniforms = {
      uTime: { value: 0 },
      uPostSceneAlpha: { value: 1 },
      uMotionPreview: { value: false },
      uEditorFlatPreview: { value: false },
      uEditorFlatColor: { value: new THREE.Color("#133357") },
      uShallowColor: { value: new THREE.Color("#45d4cc") },
      uMidColor: { value: new THREE.Color("#20a8b5") },
      uDeepColor: { value: new THREE.Color("#147b96") },
      uCrestColor: { value: new THREE.Color("#88f2ea") },
      uFoamColor: { value: new THREE.Color("#e8fcf6") },
      uSkyMidColor: { value: new THREE.Color("#25b8c0") },
      uHorizonColor: { value: new THREE.Color("#9cf0e6") },
      uSunColor: { value: new THREE.Color("#fff2c8") },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      uCameraPos: { value: new THREE.Vector3() },
      uMarshEnabled: { value:tCfg.marshTint?.length===4?1:0 },
      uMarshTint: { value:new THREE.Vector4(...(tCfg.marshTint ?? [0,0,1,1])) },
      uBackwaterEnabled: { value: false },
      uBackwaterTint: { value: new THREE.Vector4(0, 0, 1, 1) },
      uSunIntensity: { value: 1.0 },
      uTwilight: { value: 0.0 },
      uNightAmount: { value: 0.0 },
      uEnhancedWater: { value: 1.0 },
      uVertexWaves: { value: 1.0 },
      uWaveMaskValid: { value: false },
      uWaveMaskBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
      uWaveMask: { value: (() => {
        const tex = new THREE.DataTexture(new Uint8Array(WAVE_MASK_SIZE * WAVE_MASK_SIZE * 4),
          WAVE_MASK_SIZE, WAVE_MASK_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        return tex;
      })() },
      uHalfLen: { value: tCfg.halfLen ?? DEFAULT_TERRAIN.halfLen },
      uBridgeExtent: { value: tCfg.bridgeExtent ?? DEFAULT_TERRAIN.bridgeExtent },
      uHalfWidth: { value: tCfg.halfWidth ?? DEFAULT_TERRAIN.halfWidth },
      uTipHalfWidth: { value: tCfg.tipHalfWidth ?? DEFAULT_TERRAIN.tipHalfWidth },
      uTaperPow: { value: tCfg.taperPow ?? DEFAULT_TERRAIN.taperPow },
      uCurveAmp: { value: tCfg.curveAmp ?? DEFAULT_TERRAIN.curveAmp },
      uCurveCosAmp: { value: tCfg.curveCosAmp ?? DEFAULT_TERRAIN.curveCosAmp },
      uCurveTilt: { value: tCfg.curveTilt ?? DEFAULT_TERRAIN.curveTilt },
      uNorthFactor: { value: tCfg.northFactor ?? DEFAULT_TERRAIN.northFactor },
      uSouthFactor: { value: tCfg.southFactor ?? DEFAULT_TERRAIN.southFactor },
      uMainCurveAmp: { value: rCfg.mainCurveAmp ?? DEFAULT_ROADS.mainCurveAmp },
      uMainCurveTilt: { value: rCfg.mainCurveTilt ?? DEFAULT_ROADS.mainCurveTilt },
      uMainCurveFreq: { value: rCfg.mainCurveFreq ?? DEFAULT_ROADS.mainCurveFreq },
      uPolyCount: { value: 0 },
      uCoastBoundsValid: { value: false },
      uCoastSaturatedBounds: { value: new THREE.Vector4() },
      uShoreIndexValid: { value: false },
      uShoreIndex: { value: null },
      uShoreIndexGrid: { value: new THREE.Vector4() },
      uShoreIndexRows: { value: 0 },
      uEdges: { value: new THREE.DataTexture(new Float32Array(MAX_COAST_EDGES * 4),
        MAX_COAST_EDGES, 1, THREE.RGBAFormat, THREE.FloatType) },
    };

    this.oceanMesh = null;
    this.waveMask = null;
    this._lastMap = null;
    this.updateTerrain(map);

    this.oceanMaterial = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
      uniforms: this.sharedUniforms,
      fog: false,
    });
  }

  attachOceanMesh(mesh) {
    this.oceanMesh = mesh || null;
  }

  setVertexWavesEnabled(enabled) {
    const next = enabled ? 1.0 : 0.0;
    this.sharedUniforms.uVertexWaves.value = next;
    if (next > 0.5 && !this.waveMask && this._lastMap !== null) {
      this._refreshWaveMask(this._lastMap);
    }
  }

  _refreshWaveMask(map) {
    const u = this.sharedUniforms;
    const mask = buildWaveMaskData(map, WAVE_MASK_SIZE);
    this.waveMask = mask;
    u.uWaveMaskValid.value = mask.valid;
    u.uWaveMaskBounds.value.set(...mask.bounds);
    u.uWaveMask.value.image.data.set(mask.rgba);
    u.uWaveMask.value.needsUpdate = true;
  }

  setCoastalHazeMask(enabled) {
    // Ocean is opaque. The game post pass reads this marker from the existing
    // color target to apply separate, fixed-distance sea mist without another pass.
    this.sharedUniforms.uPostSceneAlpha.value = enabled ? 0.25 : 1;
  }

  setMotionPreview(active) {
    this.sharedUniforms.uMotionPreview.value = active;
  }

  setEditorFlatPreview(active) {
    this.sharedUniforms.uEditorFlatPreview.value = Boolean(active);
  }

  updateTerrain(map = null) {
    const tCfg = map?.terrain || DEFAULT_TERRAIN;
    const rCfg = map?.roads || DEFAULT_ROADS;
    const u = this.sharedUniforms;
    u.uMarshEnabled.value=tCfg.marshTint?.length===4?1:0;
    u.uMarshTint.value.set(...(tCfg.marshTint ?? [0,0,1,1]));
    u.uBackwaterEnabled.value = tCfg.backwaterTint?.length === 4;
    u.uBackwaterTint.value.set(...(tCfg.backwaterTint ?? [0, 0, 1, 1]));
    u.uHalfLen.value = tCfg.halfLen ?? DEFAULT_TERRAIN.halfLen;
    u.uBridgeExtent.value = Array.isArray(rCfg.paths) ? -2 : tCfg.bridgeExtent ?? DEFAULT_TERRAIN.bridgeExtent;
    u.uHalfWidth.value = tCfg.halfWidth ?? DEFAULT_TERRAIN.halfWidth;
    u.uTipHalfWidth.value = tCfg.tipHalfWidth ?? DEFAULT_TERRAIN.tipHalfWidth;
    u.uTaperPow.value = tCfg.taperPow ?? DEFAULT_TERRAIN.taperPow;
    u.uCurveAmp.value = tCfg.curveAmp ?? DEFAULT_TERRAIN.curveAmp;
    u.uCurveCosAmp.value = tCfg.curveCosAmp ?? DEFAULT_TERRAIN.curveCosAmp;
    u.uCurveTilt.value = tCfg.curveTilt ?? DEFAULT_TERRAIN.curveTilt;
    u.uNorthFactor.value = tCfg.northFactor ?? DEFAULT_TERRAIN.northFactor;
    u.uSouthFactor.value = tCfg.southFactor ?? DEFAULT_TERRAIN.southFactor;
    u.uMainCurveAmp.value = rCfg.mainCurveAmp ?? DEFAULT_ROADS.mainCurveAmp;
    u.uMainCurveTilt.value = rCfg.mainCurveTilt ?? DEFAULT_ROADS.mainCurveTilt;
    u.uMainCurveFreq.value = rCfg.mainCurveFreq ?? DEFAULT_ROADS.mainCurveFreq;

    const poly = Array.isArray(tCfg.polygon) && tCfg.polygon.length >= 3 ? tCfg.polygon : null;
    let count = 0;
    if (poly) {
      // Explicit edge pairs keep water between detached islands free of phantom seams.
      const data = u.uEdges.value.image.data;
      for (const part of landParts(tCfg)) {
        for (const ring of part) {
          let prev = ring.at(-1);
          for (const p of ring) {
            data.set([prev[0], prev[1], p[0], p[1]], count++ * 4);
            prev = p;
          }
        }
      }
    }
    // Use the exact packed Float32 edge positions, including all holes and
    // detached islets. Recompute on every live terrain edit; malformed or
    // over-capacity input keeps the previous full-scan path.
    const bounds = saturatedShoreBounds(u.uEdges.value.image.data, count);
    u.uCoastBoundsValid.value = Boolean(bounds);
    if (bounds) u.uCoastSaturatedBounds.value.set(...bounds);
    // Zero selects the analytical island. No coast at all means open ocean.
    u.uPolyCount.value = tCfg.polygon?.length === 0 ? -1 : count;
    u.uEdges.value.needsUpdate = true;

    const index = this.indexShoreline ? buildShoreIndex(u.uEdges.value.image.data, count) : null;
    u.uShoreIndexValid.value = false;
    u.uShoreIndex.value?.dispose();
    u.uShoreIndex.value = null;
    if (index) {
      const tex = new THREE.DataTexture(index.data, SHORE_INDEX_TEXTURE_WIDTH, index.height,
        THREE.RGBAFormat, THREE.FloatType);
      tex.needsUpdate = true;
      u.uShoreIndex.value = tex;
      u.uShoreIndexGrid.value.set(...index.origin, 1 / index.cellSize, index.size[0]);
      u.uShoreIndexRows.value = index.size[1];
      u.uShoreIndexValid.value = true;
    }

    this._lastMap = map;
    if (u.uVertexWaves.value > 0.5) {
      this._refreshWaveMask(map);
    } else {
      this.waveMask = null;
      u.uWaveMaskValid.value = false;
    }
  }

  setAtmosphere({
    deepColor,
    midColor,
    shoalColor,
    crestColor,
    foamColor,
    skyMidColor,
    horizonColor,
    sunColor,
    sunDir,
    sunIntensity = 1,
    twilight = 0,
    nightAmount = 0,
    enhanced = true,
  }) {
    const u = this.sharedUniforms;
    if (shoalColor) u.uShallowColor.value.copy(shoalColor);
    if (midColor) u.uMidColor.value.copy(midColor);
    if (deepColor) u.uDeepColor.value.copy(deepColor);
    if (crestColor) u.uCrestColor.value.copy(crestColor);
    if (foamColor) u.uFoamColor.value.copy(foamColor);
    if (skyMidColor) u.uSkyMidColor.value.copy(skyMidColor);
    if (horizonColor) u.uHorizonColor.value.copy(horizonColor);
    if (sunColor) u.uSunColor.value.copy(sunColor);
    if (sunDir) u.uSunDir.value.copy(sunDir).normalize();
    u.uSunIntensity.value = sunIntensity;
    u.uTwilight.value = twilight;
    u.uNightAmount.value = nightAmount;
    u.uEnhancedWater.value = enhanced ? 1.0 : 0.0;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.oceanMesh = null;
    this.oceanMaterial.dispose();
    this.sharedUniforms.uEdges.value.dispose();
    this.sharedUniforms.uShoreIndex.value?.dispose();
    this.sharedUniforms.uWaveMask.value.dispose();
  }

  advanceTime(dt) {
    this.elapsedTime += Math.max(0, Number(dt) || 0);
  }

  update(dt, camera, focus = null) {
    this.advanceTime(dt);
    this.sharedUniforms.uTime.value = this.elapsedTime;

    if (camera) {
      this.sharedUniforms.uCameraPos.value.copy(camera.position);
    }

    // Keep the fine 3D wave grid centered around the player/camera snapped to exact
    // grid cells so vertices never swim and outer flat skirt reaches the horizon.
    const mesh = this.oceanMesh;
    const anchor = focus || camera?.position;
    if (mesh && anchor && mesh.matrixAutoUpdate &&
        this.sharedUniforms.uVertexWaves.value > 0.5 &&
        !this.sharedUniforms.uEditorFlatPreview.value &&
        !this.sharedUniforms.uMotionPreview.value) {
      const sx = Math.round(anchor.x / OCEAN_GRID_SNAP) * OCEAN_GRID_SNAP;
      const sz = Math.round(anchor.z / OCEAN_GRID_SNAP) * OCEAN_GRID_SNAP;
      if (mesh.position.x !== sx || mesh.position.z !== sz) {
        mesh.position.x = sx;
        mesh.position.z = sz;
      }
    }
  }
}
