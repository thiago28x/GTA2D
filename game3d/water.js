import * as THREE from "three";
import { saturatedShoreBounds, SATURATED_SHORE_DISTANCE } from "./water-shore-bounds.js";
import { DEFAULT_TERRAIN, DEFAULT_ROADS, MAX_COAST_EDGES, landParts } from "../shared/island-map-schema.js";

const OCEAN_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const OCEAN_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform bool uMotionPreview;
  uniform bool uEditorFlatPreview;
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

  varying vec3 vWorldPos;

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

  // Exact near-shore distance. Beyond the padded coast bounds every
  // consumer is already fully saturated, so the costly edge loop cannot
  // change the final color, foam, AO, or wetland tint.
  float polygonShoreDist(vec2 p) {
    if (uCoastBoundsValid &&
        (p.x < uCoastSaturatedBounds.x || p.y < uCoastSaturatedBounds.y ||
         p.x > uCoastSaturatedBounds.z || p.y > uCoastSaturatedBounds.w)) {
      return ${SATURATED_SHORE_DISTANCE.toFixed(1)};
    }
    float minDistSq = 1e9;
    bool inside = false;
    for (int i = 0; i < ${MAX_COAST_EDGES}; i++) {
      if (i >= uPolyCount) break;
      vec4 edge = texelFetch(uEdges, ivec2(i, 0), 0);
      vec2 prev = edge.xy;
      vec2 curr = edge.zw;
      vec2 ab = curr - prev;
      float lenSq = dot(ab, ab);
      float t = lenSq > 1e-8 ? clamp(dot(p - prev, ab) / lenSq, 0.0, 1.0) : 0.0;
      vec2 diff = p - (prev + t * ab);
      minDistSq = min(minDistSq, dot(diff, diff));
      if ((prev.y > p.y) != (curr.y > p.y)) {
        float xInt = prev.x + (p.y - prev.y) * (curr.x - prev.x) / (curr.y - prev.y);
        if (p.x < xInt) inside = !inside;
      }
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

  void main() {
    // Editor Fast mode intentionally skips every shoreline edge, animation
    // and shading sample. Gameplay never sets this uniform.
    if (uEditorFlatPreview) {
      gl_FragColor = vec4(uMidColor, uPostSceneAlpha);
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

    // 1. Dual scrolling value-noise wave layers at different angles, scales, and speeds
    // Stretched slightly to form organic coastal swells rather than grid blobs
    mat2 rotA = mat2(0.927, -0.375, 0.375, 0.927);  // +22 deg
    mat2 rotB = mat2(0.857,  0.515, -0.515, 0.857); // -31 deg
    vec2 uvA = (rotA * p) * vec2(0.11, 0.24) + vec2(uTime * 0.36, uTime * 0.14);
    vec2 uvB = (rotB * p) * vec2(0.19, 0.39) - vec2(uTime * 0.23, -uTime * 0.17);

    float nA = vnoise(uvA);
    float nB = vnoise(uvB);
    // Combine by difference + product so crests break up naturally without repeating rows
    float waveRaw = clamp(0.5 + (nA - nB) * 0.65 + (nA * nB - 0.25) * 0.55, 0.0, 1.0);

    // Fade wave contrast smoothly with distance so far water stays calm with zero aliasing
    float waveContrast = 1.0 - smoothstep(55.0, 210.0, dist);
    float wave = mix(0.46, waveRaw, waveContrast);

    // 2. Depth-based coastal color gradient: shallow turquoise -> mid teal/cerulean -> deep offshore
    float shoreDist = islandShoreDist(p);
    // Slightly modulate shallow edge with wave noise so the reef feels organic
    float organicShore = shoreDist + (nA - 0.5) * 1.4;
    float shallowToMid = smoothstep(5.5, 13.0, organicShore);
    float midToDeep = smoothstep(28.0, 95.0, organicShore);

    vec3 waterBase = mix(uShallowColor, uMidColor, shallowToMid);
    waterBase = mix(waterBase, uDeepColor, midToDeep);

    // Tint base water with time-of-day sky color so sunrise/sunset reflects warm coral & violet
    vec3 skyTint = mix(uSkyMidColor, uHorizonColor, 0.42);
    float skyTintAmt = 0.16 + uTwilight * 0.28 + uNightAmount * 0.14;
    waterBase = mix(waterBase, waterBase * 0.45 + skyTint * 0.55, skyTintAmt);

    // 3. Posterize/step wave field into 4 crisp 2.5D pixel-art color bands
    float bandTrough = 1.0 - smoothstep(0.31, 0.34, wave);
    float bandMidLight = smoothstep(0.57, 0.60, wave);
    float bandCrest = smoothstep(0.75, 0.78, wave);

    vec3 troughCol = waterBase * 0.84;
    vec3 midLightCol = mix(waterBase, uCrestColor, 0.30);
    vec3 crestCol = mix(uCrestColor, skyTint, 0.22 + uTwilight * 0.22);

    vec3 col = waterBase;
    col = mix(col, troughCol, bandTrough * 0.72 * waveContrast);
    col = mix(col, midLightCol, bandMidLight * 0.68 * waveContrast);
    col = mix(col, crestCol, bandCrest * 0.78 * waveContrast);

    // 4. Pixel-snapped 1-2px specular sparkles twinkling on the highest dual-wave peaks
    vec2 sunDir = normalize(uSunDir.xz);
    vec2 viewXZ = normalize(-viewDir.xz + vec2(0.0001));
    float sunAlign = max(dot(viewXZ, sunDir), 0.0);

    // Fine ~0.4m pixel-snapped cells gated by wave crest peaks so glints stay tiny even in foreground
    vec2 glintCell = floor((p + vec2(uTime * 0.55, uTime * 0.22)) * 2.4);
    float cellRnd = hash21(glintCell);
    float twinkle = sin(uTime * 3.4 + cellRnd * 62.8318) * 0.5 + 0.5;
    float sunBias = pow(sunAlign, 3.0) * uSunIntensity;
    float crestGate = smoothstep(0.64 - sunBias * 0.10, 0.78, waveRaw);
    float sparkle = step(0.91 - sunBias * 0.06, cellRnd) * step(0.68, twinkle) * crestGate;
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
  constructor(map = null) {
    this.elapsedTime = 0;
    const tCfg = map?.terrain || DEFAULT_TERRAIN;
    const rCfg = map?.roads || DEFAULT_ROADS;

    this.sharedUniforms = {
      uTime: { value: 0 },
      uPostSceneAlpha: { value: 1 },
      uMotionPreview: { value: false },
      uEditorFlatPreview: { value: false },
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
      uEdges: { value: new THREE.DataTexture(new Float32Array(MAX_COAST_EDGES * 4),
        MAX_COAST_EDGES, 1, THREE.RGBAFormat, THREE.FloatType) },
    };

    this.updateTerrain(map);

    this.oceanMaterial = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
      uniforms: this.sharedUniforms,
      fog: false,
    });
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
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.oceanMaterial.dispose();
    this.sharedUniforms.uEdges.value.dispose();
  }

  update(dt, camera) {
    const elapsed = Math.max(0, Number(dt) || 0);
    this.elapsedTime += elapsed;
    this.sharedUniforms.uTime.value = this.elapsedTime;

    if (camera) {
      this.sharedUniforms.uCameraPos.value.copy(camera.position);
    }
  }
}
