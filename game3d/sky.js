import * as THREE from "three";

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  precision highp float;

  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform float uTwilight;
  uniform float uNightAmount;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    // Camera pitch in third-person sees roughly y = 0.0 (horizon) to y = 0.36 (top of frame).
    // Shape the vertical curve so the 3-stop gradient is clearly visible right in the player's view.
    float h = clamp(dir.y, 0.0, 1.0);

    // Horizon -> Mid-sky (0.0 to ~0.18 elevation), Mid-sky -> Zenith (~0.12 to ~0.55 elevation)
    float lowerBlend = smoothstep(0.0, 0.17, h);
    float upperBlend = smoothstep(0.11, 0.48, h);

    vec3 col = mix(uHorizonColor, uMidColor, lowerBlend);
    col = mix(col, uZenithColor, upperBlend);

    // Subtle warm horizon band right along the coastal skyline
    float horizonBand = exp(-pow(h / 0.055, 2.0));
    col = mix(col, uHorizonColor * (1.06 + uTwilight * 0.10), horizonBand * 0.35);

    // Directional sun scatter: warmer & brighter on the sun side of the sky
    vec3 sunDir = normalize(uSunDir);
    float sunDot = max(dot(dir, sunDir), 0.0);
    float sunAngle = acos(clamp(dot(dir, sunDir), -1.0, 1.0));

    // Wide atmospheric glow around the sun
    float sunScatter = pow(sunDot, 5.0) * (0.14 + uTwilight * 0.28) * uSunIntensity;
    float horizonSunGlow = pow(sunDot, 3.0) * exp(-h * 7.5) * (0.16 + uTwilight * 0.34) * uSunIntensity;
    col += uSunColor * (sunScatter + horizonSunGlow);

    // Stylized crisp sun disk + inner halo (pixelated naturally by low-res colorTarget)
    float diskRadius = mix(0.022, 0.032, uTwilight);
    float sunDisk = 1.0 - smoothstep(diskRadius * 0.82, diskRadius * 1.08, sunAngle);
    float sunInnerHalo = exp(-pow(sunAngle / (diskRadius * 2.8), 2.0));
    float aboveHorizon = smoothstep(-0.02, 0.025, dir.y);
    vec3 diskCol = mix(vec3(1.0, 0.98, 0.88), vec3(1.0, 0.86, 0.56), uTwilight);
    col += uSunColor * sunInnerHalo * (0.28 + uTwilight * 0.35) * uSunIntensity * aboveHorizon;
    col = mix(col, diskCol, sunDisk * uSunIntensity * aboveHorizon * 0.94);

    // Subtle pale moon opposite the sun at night
    if (uNightAmount > 0.05) {
      vec3 moonDir = normalize(vec3(-sunDir.x, max(0.18, -sunDir.y * 0.85 + 0.12), -sunDir.z));
      float moonAngle = acos(clamp(dot(dir, moonDir), -1.0, 1.0));
      float moonDisk = 1.0 - smoothstep(0.017, 0.022, moonAngle);
      float moonHalo = exp(-pow(moonAngle / 0.08, 2.0));
      vec3 moonCol = vec3(0.84, 0.90, 1.0);
      col += moonCol * moonHalo * 0.14 * uNightAmount * aboveHorizon;
      col = mix(col, moonCol, moonDisk * uNightAmount * aboveHorizon * 0.85);

      // Crisp pixel-friendly stars in upper sky (fade in only during deep dusk & night)
      float starFade = smoothstep(0.38, 0.78, uNightAmount);
      float starMask = smoothstep(0.06, 0.26, h) * starFade;
      if (starMask > 0.01) {
        vec2 skyUv = dir.xz / (h + 0.22);
        vec2 grid = floor(skyUv * 42.0);
        vec2 cell = fract(skyUv * 42.0) - 0.5;
        float rnd = hash21(grid);
        if (rnd > 0.968) {
          float dist = length(cell);
          float twinkle = 0.65 + 0.35 * sin(uTime * 1.8 + rnd * 90.0);
          float star = (1.0 - smoothstep(0.08, 0.22, dist)) * twinkle;
          vec3 starTint = mix(vec3(0.82, 0.88, 1.0), vec3(1.0, 0.92, 0.78), fract(rnd * 17.3));
          col += starTint * star * starMask * 0.75;
        }
      }
    }

    // Smoothly hold horizon color below y = 0 so the distant ocean meets the sky without a dark seam
    if (dir.y < 0.0) {
      col = mix(uHorizonColor, uHorizonColor * 0.90, smoothstep(0.0, -0.25, dir.y));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const CLOUD_VERT = /* glsl */ `
  attribute float aLocalY;

  varying vec3 vNormalWorld;
  varying float vLocalY;
  varying vec3 vWorldPos;

  void main() {
    vLocalY = aLocalY;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CLOUD_FRAG = /* glsl */ `
  precision highp float;

  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uShadowColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uCameraPos;
  uniform float uTwilight;
  uniform float uOpacity;
  uniform float uFadeStart;
  uniform float uFadeEnd;

  varying vec3 vNormalWorld;
  varying float vLocalY;
  varying vec3 vWorldPos;

  void main() {
    vec3 n = normalize(vNormalWorld);
    vec3 sunDir = normalize(uSunDir);
    vec3 viewDir = normalize(vWorldPos - uCameraPos);

    // Stylized 2.5D 3-tone shading: crisp flat underside shadow, clean mid-body, sunlit upper puffs
    float ndl = dot(n, sunDir) * 0.5 + 0.5;
    float heightFactor = clamp(vLocalY, 0.0, 1.0);
    float upFactor = n.y * 0.5 + 0.5;

    // Combine normal orientation + local puff height into a stylized cel-like value
    float shade = heightFactor * 0.58 + upFactor * 0.24 + ndl * 0.28;

    // Soft-stepped bands to keep the chunky pixel-art / cel-shaded 2.5D vibe
    float midStep = smoothstep(0.26, 0.42, shade);
    float topStep = smoothstep(0.62, 0.80, shade);

    vec3 col = mix(uShadowColor, uMidColor, midStep);
    col = mix(col, uTopColor, topStep);

    // Subtle warm sun-side rim glow during sunrise & sunset
    float sunAlign = pow(max(dot(viewDir, sunDir), 0.0), 4.0);
    float rimGlow = sunAlign * (0.20 + uTwilight * 0.45) * (0.4 + heightFactor * 0.6);
    col += uSunColor * rimGlow * 0.42;

    // Gentle atmospheric blend toward horizon color at far distances
    float horizDist = length(vWorldPos.xz - uCameraPos.xz);
    float haze = smoothstep(uFadeStart * 0.65, uFadeEnd, horizDist);
    col = mix(col, uHorizonColor, haze * 0.48);

    // Seamless distance fade so clouds never pop at wrap boundaries
    float alpha = uOpacity * (1.0 - smoothstep(uFadeStart, uFadeEnd, horizDist));
    if (alpha <= 0.01) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a single flat-bottomed stylized 2.5D cumulus cloud cluster by merging
 * stepped boxy puffs, tagging each vertex with normalized height `aLocalY` [0..1].
 */
function buildCloudClusterGeometry(puffs) {
  let maxY = 0.001;
  for (const p of puffs) {
    maxY = Math.max(maxY, p.y + p.h * 0.5);
  }

  const positions = [];
  const normals = [];
  const localYs = [];
  const indices = [];
  let vertexOffset = 0;

  for (const p of puffs) {
    const box = new THREE.BoxGeometry(p.w, p.h, p.d);
    const posAttr = box.attributes.position;
    const normAttr = box.attributes.normal;
    const idxAttr = box.index;

    for (let i = 0; i < posAttr.count; i += 1) {
      const vx = posAttr.getX(i) + p.x;
      const vy = posAttr.getY(i) + p.y;
      const vz = posAttr.getZ(i) + p.z;
      positions.push(vx, vy, vz);
      normals.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
      localYs.push(THREE.MathUtils.clamp(vy / maxY, 0, 1));
    }

    for (let i = 0; i < idxAttr.count; i += 1) {
      indices.push(idxAttr.getX(i) + vertexOffset);
    }
    vertexOffset += posAttr.count;
    box.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("aLocalY", new THREE.Float32BufferAttribute(localYs, 1));
  geo.setIndex(indices);
  return geo;
}

function createCloudVariants() {
  // 4 distinct flat-bottomed coastal cumulus silhouettes (chunky 2.5D stepped shapes)
  const specs = [
    // Classic wide cumulus
    [
      { x: 0, y: 1.0, z: 0, w: 26, h: 2.0, d: 11 },
      { x: -3, y: 3.1, z: 0.4, w: 15, h: 3.2, d: 8.5 },
      { x: 5.5, y: 2.7, z: -0.6, w: 11, h: 2.6, d: 7.5 },
      { x: -1.5, y: 5.0, z: 0.2, w: 8.5, h: 2.2, d: 6.2 },
    ],
    // Long coastal cloud bank
    [
      { x: 0, y: 0.85, z: 0, w: 34, h: 1.7, d: 10 },
      { x: -7, y: 2.5, z: 0.5, w: 14, h: 2.6, d: 8 },
      { x: 6, y: 2.8, z: -0.4, w: 16, h: 3.0, d: 8.2 },
      { x: 8.5, y: 4.6, z: -0.2, w: 8.5, h: 2.0, d: 6.0 },
    ],
    // Compact puffy tuft
    [
      { x: 0, y: 0.9, z: 0, w: 16, h: 1.8, d: 9.5 },
      { x: -1.5, y: 2.7, z: 0.3, w: 10.5, h: 2.8, d: 7.2 },
      { x: 3.2, y: 2.2, z: -0.5, w: 7.5, h: 2.0, d: 6.5 },
    ],
    // Wispy stretched coastal strip
    [
      { x: 0, y: 0.65, z: 0, w: 28, h: 1.3, d: 7.5 },
      { x: -4, y: 1.7, z: 0.2, w: 14, h: 1.6, d: 5.8 },
      { x: 7, y: 1.5, z: -0.3, w: 10, h: 1.3, d: 5.2 },
    ],
  ];
  return specs.map(buildCloudClusterGeometry);
}

/**
 * Stylized 2.5D Sky Dome gradient + drifting flat-bottomed cumulus cloud system.
 * Lives on layer 1 with depthWrite disabled so it pixelates with the low-res target
 * without triggering harsh black depth/normal ink outlines.
 */
export class SkyWeatherSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "SkyWeatherSystem";
    this.elapsedTime = 0;
    this.pendingDrift = 0;

    // 1. Sky Dome (follows camera position, always inside perspective far=500)
    this.skyUniforms = {
      uZenithColor: { value: new THREE.Color("#148da6") },
      uMidColor: { value: new THREE.Color("#25b8c0") },
      uHorizonColor: { value: new THREE.Color("#96ebe3") },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      uSunColor: { value: new THREE.Color("#fff2c8") },
      uSunIntensity: { value: 1.0 },
      uTwilight: { value: 0.0 },
      uNightAmount: { value: 0.0 },
      uTime: { value: 0.0 },
    };

    const domeGeo = new THREE.SphereGeometry(430, 32, 20);
    const domeMat = new THREE.ShaderMaterial({
      vertexShader: SKY_DOME_VERT,
      fragmentShader: SKY_DOME_FRAG,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(domeGeo, domeMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -1000;
    this.skyDome.layers.set(1);
    this.group.add(this.skyDome);

    // 2. Stylized 2.5D Clouds Canopy
    this.cloudUniforms = {
      uTopColor: { value: new THREE.Color("#fffdf6") },
      uMidColor: { value: new THREE.Color("#dff7f7") },
      uShadowColor: { value: new THREE.Color("#79c5d3") },
      uHorizonColor: { value: new THREE.Color("#96ebe3") },
      uSunColor: { value: new THREE.Color("#fff2c8") },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      uCameraPos: { value: new THREE.Vector3() },
      uTwilight: { value: 0.0 },
      uOpacity: { value: 0.94 },
      uFadeStart: { value: 230.0 },
      uFadeEnd: { value: 355.0 },
    };

    this.cloudMaterial = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      uniforms: this.cloudUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });

    this.cloudsGroup = new THREE.Group();
    this.cloudsGroup.name = "CloudsCanopy";
    this.group.add(this.cloudsGroup);

    this.wrapSpan = 640; // [-320..320] around camera
    this.clouds = [];
    this._buildCloudField();

    this.scene.add(this.group);
  }

  _buildCloudField() {
    const rng = makeRng(2027);
    const variants = createCloudVariants();

    // 36 clouds distributed on a jittered 6x6 grid so the sky always feels balanced from every heading
    const cols = 6;
    const rows = 6;
    const cellW = this.wrapSpan / cols;
    const cellD = this.wrapSpan / rows;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const variantIndex = Math.floor(rng() * variants.length);
        const mesh = new THREE.Mesh(variants[variantIndex], this.cloudMaterial);
        mesh.layers.set(1);
        mesh.renderOrder = -900;
        mesh.frustumCulled = false;

        // Jittered grid coordinates
        const baseX = (c + 0.18 + rng() * 0.64) * cellW - this.wrapSpan * 0.5;
        const baseZ = (r + 0.18 + rng() * 0.64) * cellD - this.wrapSpan * 0.5;

        // Mix of lower horizon-framing clouds and higher mid-sky cumulus
        const isHighLayer = (r + c) % 2 === 0;
        const y = isHighLayer ? 30 + rng() * 18 : 20 + rng() * 12;

        const scaleXZ = (isHighLayer ? 0.95 : 1.15) + rng() * 0.65;
        const scaleY = (isHighLayer ? 0.85 : 0.72) + rng() * 0.45;
        mesh.scale.set(scaleXZ, scaleY, scaleXZ * (0.8 + rng() * 0.35));
        mesh.rotation.y = (rng() - 0.5) * 0.65;

        const speed = (isHighLayer ? 2.1 : 1.35) + rng() * 1.1;
        this.cloudsGroup.add(mesh);
        this.clouds.push({
          mesh,
          x: baseX,
          y,
          z: baseZ,
          speed,
          driftZ: (rng() - 0.5) * 0.35,
          bobPhase: rng() * Math.PI * 2,
          bobAmp: 0.18 + rng() * 0.25,
        });
      }
    }
  }

  // Only the sky leaves the hidden exterior during open-air room visits.
  // The outdoor clock supplies fresh uniforms on the first frame back.
  setRoomSky(scene, atmosphere) {
    const active = Boolean(atmosphere);
    const parent = active ? scene : this.scene;
    if (!active && this.group.parent === parent) return;
    if (this.group.parent !== parent) parent.add(this.group);
    if (active) this.setAtmosphere(atmosphere);
    for (const { mesh } of this.clouds) mesh.frustumCulled = active;
  }

  /** Apply time-of-day sky gradient & cloud palette colors. */
  setAtmosphere({
    zenithColor,
    midColor,
    horizonColor,
    sunColor,
    sunDir,
    sunIntensity = 1,
    twilight = 0,
    nightAmount = 0,
    cloudTopColor,
    cloudMidColor,
    cloudShadowColor,
    cloudOpacity = 0.94,
  }) {
    if (zenithColor) this.skyUniforms.uZenithColor.value.copy(zenithColor);
    if (midColor) this.skyUniforms.uMidColor.value.copy(midColor);
    if (horizonColor) {
      this.skyUniforms.uHorizonColor.value.copy(horizonColor);
      this.cloudUniforms.uHorizonColor.value.copy(horizonColor);
    }
    if (sunColor) {
      this.skyUniforms.uSunColor.value.copy(sunColor);
      this.cloudUniforms.uSunColor.value.copy(sunColor);
    }
    if (sunDir) {
      this.skyUniforms.uSunDir.value.copy(sunDir).normalize();
      this.cloudUniforms.uSunDir.value.copy(this.skyUniforms.uSunDir.value);
    }
    this.skyUniforms.uSunIntensity.value = sunIntensity;
    this.skyUniforms.uTwilight.value = twilight;
    this.skyUniforms.uNightAmount.value = nightAmount;

    if (cloudTopColor) this.cloudUniforms.uTopColor.value.copy(cloudTopColor);
    if (cloudMidColor) this.cloudUniforms.uMidColor.value.copy(cloudMidColor);
    if (cloudShadowColor) this.cloudUniforms.uShadowColor.value.copy(cloudShadowColor);
    this.cloudUniforms.uTwilight.value = twilight;
    this.cloudUniforms.uOpacity.value = cloudOpacity;
  }

  /** Advance cloud drift and anchor sky/clouds seamlessly to the active camera. */
  advanceTime(dt) {
    const elapsed = Math.max(0, Number(dt) || 0);
    this.elapsedTime += elapsed;
    this.pendingDrift += elapsed;
  }

  update(dt, camera, { isOverview = false } = {}) {
    const step = Math.max(0, Number(dt) || 0);
    this.elapsedTime += step;
    this.skyUniforms.uTime.value = this.elapsedTime;

    // Hide sky dome & clouds in top-down orthographic map overview so they never obstruct the island
    this.skyDome.visible = !isOverview;
    this.cloudsGroup.visible = !isOverview;
    if (!camera || isOverview) return;
    const elapsed = step + this.pendingDrift;
    this.pendingDrift = 0;

    const camPos = camera.position;
    this.skyDome.position.copy(camPos);
    this.cloudUniforms.uCameraPos.value.copy(camPos);

    const halfSpan = this.wrapSpan * 0.5;
    for (const cloud of this.clouds) {
      cloud.x += cloud.speed * elapsed;
      cloud.z += cloud.driftZ * elapsed;

      // Wrap relative to camera so the sky canopy is always evenly populated around the player
      let relX = ((cloud.x - camPos.x + halfSpan) % this.wrapSpan + this.wrapSpan) % this.wrapSpan - halfSpan;
      let relZ = ((cloud.z - camPos.z + halfSpan) % this.wrapSpan + this.wrapSpan) % this.wrapSpan - halfSpan;

      const bob = Math.sin(this.elapsedTime * 0.35 + cloud.bobPhase) * cloud.bobAmp;
      cloud.mesh.position.set(camPos.x + relX, cloud.y + bob, camPos.z + relZ);
    }
  }
}
