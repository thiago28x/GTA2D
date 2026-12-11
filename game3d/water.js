import * as THREE from "three";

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
  uniform vec3 uDeepColor;
  uniform vec3 uMidColor;
  uniform vec3 uCrestColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uCameraPos;
  uniform float uSunIntensity;
  uniform float uTwilight;
  uniform float uNightAmount;

  varying vec3 vWorldPos;

  void main() {
    vec2 p = vWorldPos.xz;
    vec3 toCam = uCameraPos - vWorldPos;
    float dist = length(toCam);
    vec3 viewDir = toCam / max(dist, 0.001);

    // Distance fade for ripples so distant water stays calm and crisp at low pixelScale
    float rippleFade = 1.0 - smoothstep(85.0, 310.0, dist);

    // Low-complexity stylized 2-layer coastal wavelets (crisp horizontal-ish 2.5D pixel-art bands)
    float w1 = sin(p.x * 0.34 + p.y * 0.16 + uTime * 1.15)
             + sin(p.x * 0.14 - p.y * 0.38 + uTime * 0.85) * 0.72;
    float w2 = sin(p.x * 0.68 - p.y * 0.42 - uTime * 1.50 + sin(p.y * 0.22) * 1.3) * 0.55
             + cos(p.x * 0.28 + p.y * 0.58 + uTime * 1.10) * 0.45;
    float wave = (w1 * 0.54 + w2 * 0.46) * 0.5 + 0.5;

    // Gentle radial depth gradient: brighter turquoise near the island, deeper offshore
    vec2 islandNorm = vec2(p.x / 145.0, p.y / 65.0);
    float offshore = smoothstep(0.75, 2.5, length(islandNorm));
    vec3 baseWater = mix(uMidColor, uDeepColor, offshore);

    // Crisp stylized cel-banded wave troughs + sunlit crest streaks
    float trough = smoothstep(0.34, 0.18, wave) * rippleFade;
    float crest = smoothstep(0.66, 0.73, wave) * rippleFade;
    float fineGlint = smoothstep(0.81, 0.86, wave) * rippleFade;
    vec3 col = mix(baseWater, uDeepColor * 0.82, trough * 0.42);
    col = mix(col, uCrestColor, crest * (0.40 - uNightAmount * 0.14));
    col = mix(col, mix(uCrestColor, vec3(1.0, 0.99, 0.95), 0.45), fineGlint * (0.34 - uNightAmount * 0.20));

    // Perturbed wave normal for sun/moon specular shimmer path
    float nx = cos(p.x * 0.38 + p.y * 0.22 + uTime * 1.15) * 0.09
             + cos(p.x * 0.64 - p.y * 0.38 - uTime * 1.50) * 0.06;
    float nz = sin(p.x * 0.20 - p.y * 0.42 + uTime * 0.95) * 0.09
             + sin(p.x * 0.44 + p.y * 0.54 + uTime * 1.25) * 0.06;
    vec3 n = normalize(vec3(nx * rippleFade, 1.0, nz * rippleFade));

    // Sun reflection shimmer path across the water
    vec3 sunDir = normalize(uSunDir);
    if (uSunIntensity > 0.02 && sunDir.y > -0.04) {
      vec3 halfVec = normalize(sunDir + viewDir);
      float spec = max(dot(n, halfVec), 0.0);
      // Broad warm sheen + crisp stylized pixel sparkles along the sun lane
      float sheen = pow(spec, 30.0) * (0.24 + uTwilight * 0.40);
      float sparkle = smoothstep(0.985, 0.995, spec) * (0.58 + uTwilight * 0.35);
      float shimmerMask = smoothstep(0.42, 0.72, wave + 0.15);
      vec3 glintColor = mix(vec3(1.0, 0.98, 0.90), uSunColor, 0.55 + uTwilight * 0.35);
      col += glintColor * (sheen + sparkle * shimmerMask) * uSunIntensity;
    }

    // Subtle moonlit glint at night
    if (uNightAmount > 0.15) {
      vec3 moonDir = normalize(vec3(-sunDir.x, max(0.18, -sunDir.y * 0.85 + 0.12), -sunDir.z));
      vec3 moonHalf = normalize(moonDir + viewDir);
      float mSpec = max(dot(n, moonHalf), 0.0);
      float moonGlint = (pow(mSpec, 42.0) * 0.22 + smoothstep(0.990, 0.997, mSpec) * 0.38);
      col += vec3(0.76, 0.86, 1.0) * moonGlint * uNightAmount;
    }

    // Subtle Fresnel sky tint + coastal horizon mist (kept restrained so twilight water stays rich & vibrant)
    float ndv = clamp(viewDir.y, 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.4);
    float horizonFog = smoothstep(180.0, 460.0, dist);
    float skyBlend = clamp(fresnel * (0.22 - uTwilight * 0.06) + horizonFog * 0.36, 0.0, 0.46);
    col = mix(col, uHorizonColor, skyBlend);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const SHOAL_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uShoalColor;
  uniform vec3 uCrestColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uCameraPos;
  uniform float uNightAmount;

  varying vec3 vWorldPos;

  void main() {
    vec2 p = vWorldPos.xz;
    float dist = length(uCameraPos - vWorldPos);

    // Gentle sunlit reef caustics / ripple shimmer in the shallows
    float caustic = sin(p.x * 0.45 + uTime * 1.2) * cos(p.y * 0.48 - uTime * 0.95) * 0.5 + 0.5;
    float band = smoothstep(0.62, 0.78, caustic);

    vec3 col = mix(uShoalColor, uCrestColor, band * (0.28 - uNightAmount * 0.14));
    float horizonFog = smoothstep(160.0, 420.0, dist);
    col = mix(col, uHorizonColor, horizonFog * 0.40);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const FOAM_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uFoamColor;
  uniform vec3 uShoalColor;

  varying vec3 vWorldPos;

  void main() {
    vec2 p = vWorldPos.xz;
    // Soft shoreline foam modulation so the surf ribbon feels alive
    float surf = sin(p.x * 0.35 + p.y * 0.25 + uTime * 1.9) * 0.5 + 0.5;
    vec3 col = mix(uShoalColor, uFoamColor, 0.72 + surf * 0.28);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Low-complexity stylized 2.5D ocean, shallow reef, and seafoam shader system.
 * Synchronizes its palette and sun/moon reflections with DayNightController.
 */
export class WaterSystem {
  constructor() {
    this.elapsedTime = 0;
    this.foamMesh = null;
    this.foamBaseY = -0.68;

    this.sharedUniforms = {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color("#148e9e") },
      uMidColor: { value: new THREE.Color("#25b4b8") },
      uShoalColor: { value: new THREE.Color("#52d6ce") },
      uCrestColor: { value: new THREE.Color("#7ef0e6") },
      uFoamColor: { value: new THREE.Color("#daf8f0") },
      uHorizonColor: { value: new THREE.Color("#9cf0e6") },
      uSunColor: { value: new THREE.Color("#fff2c8") },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      uCameraPos: { value: new THREE.Vector3() },
      uSunIntensity: { value: 1.0 },
      uTwilight: { value: 0.0 },
      uNightAmount: { value: 0.0 },
    };

    this.oceanMaterial = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
      uniforms: this.sharedUniforms,
      fog: false,
    });

    this.shoalMaterial = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: SHOAL_FRAG,
      uniforms: this.sharedUniforms,
      fog: false,
    });

    this.foamMaterial = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: FOAM_FRAG,
      uniforms: this.sharedUniforms,
      fog: false,
    });
  }

  attachFoamMesh(mesh) {
    this.foamMesh = mesh;
    this.foamBaseY = mesh ? mesh.position.y : -0.68;
  }

  setAtmosphere({
    deepColor,
    midColor,
    shoalColor,
    crestColor,
    foamColor,
    horizonColor,
    sunColor,
    sunDir,
    sunIntensity = 1,
    twilight = 0,
    nightAmount = 0,
  }) {
    const u = this.sharedUniforms;
    if (deepColor) u.uDeepColor.value.copy(deepColor);
    if (midColor) u.uMidColor.value.copy(midColor);
    if (shoalColor) u.uShoalColor.value.copy(shoalColor);
    if (crestColor) u.uCrestColor.value.copy(crestColor);
    if (foamColor) u.uFoamColor.value.copy(foamColor);
    if (horizonColor) u.uHorizonColor.value.copy(horizonColor);
    if (sunColor) u.uSunColor.value.copy(sunColor);
    if (sunDir) u.uSunDir.value.copy(sunDir).normalize();
    u.uSunIntensity.value = sunIntensity;
    u.uTwilight.value = twilight;
    u.uNightAmount.value = nightAmount;
  }

  update(dt, camera) {
    const elapsed = Math.max(0, Number(dt) || 0);
    this.elapsedTime += elapsed;
    this.sharedUniforms.uTime.value = this.elapsedTime;

    if (camera) {
      this.sharedUniforms.uCameraPos.value.copy(camera.position);
    }

    // Subtle shoreline wave lap on the seafoam ribbon
    if (this.foamMesh) {
      const wave = Math.sin(this.elapsedTime * 1.7);
      this.foamMesh.position.y = this.foamBaseY + wave * 0.018;
      const pulse = 1.0 + wave * 0.004;
      this.foamMesh.scale.set(pulse, 1, pulse);
    }
  }
}
