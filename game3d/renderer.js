import * as THREE from "three";
import { coastalHazeBand } from "./culling.js";
import { normalizePixelScale } from "./graphics-quality.js";
import { SceneRenderTargets } from "./scene-render-targets.js";
import { setWorldSignDepth, WORLD_SIGN_LAYER } from "../buildings3d/world-sign.js";
import { DEFAULT_CAMERA_SETTINGS, normalizeCameraSettings } from "./render-settings.js";
import { WalkCameraInput } from "./camera-follow.js";
import {
  BLOOM_BLUR_FRAG,
  BLOOM_EXTRACT_FRAG,
  beginVisualPolishPass,
  endVisualPolishPass,
  installVisualPolishShader,
  normalizeVisualPolishMode,
} from "./visual-polish.js";

const NORMAL_FADE_END = 82;
const WORLD_OUTLINE_STRENGTH = 0.22;
const DAYLIT_OUTLINE_STRENGTH = 0.045;
const STREET_ZOOM_MIN = 0.6, STREET_ZOOM_MAX = 1.8;
const INTERIOR_FOLLOW_MAX = 4.60, INTERIOR_FOLLOW_MIN = 2.75;
const INTERIOR_ZOOM_MAX = INTERIOR_FOLLOW_MAX / INTERIOR_FOLLOW_MIN;

const POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const POST_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform sampler2D tBloom;
  uniform bool uBloomEnabled;
  uniform vec2 uTexelSize;
  uniform vec2 uProjScale;
  uniform float uVisualPolish;
  uniform float uOutlineStrength;
  uniform float uDepthThreshold;
  uniform float uNormalThreshold;
  uniform bool uNormalEdges;
  uniform float uIsPerspective;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform vec3 uOutlineColor;
  uniform vec3 uHorizonColor;
  uniform bool uUseCoastalHaze;
  uniform vec2 uHazeBand;
  uniform vec2 uHazeOrigin;
  uniform vec2 uHazeRayCenter;
  uniform vec2 uHazeRayX;
  uniform vec2 uHazeRayY;
  uniform float uTwilight;
  uniform float uNightAmount;
  uniform float uHarborLook;
  uniform float uSunVisibility;
  uniform vec2 uSunScreenPosition;
  uniform float uAspect;
  uniform float uInteriorMode;
  uniform float uDaylitInterior;

  varying vec2 vUv;

  float readDepth(vec2 uv) {
    float d = texture2D(tDepth, uv).r;
    if (uIsPerspective < 0.5) return d;
    float z = d * 2.0 - 1.0;
    float viewZ = (2.0 * uCameraNear * uCameraFar) / (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
    return clamp(viewZ / uCameraFar, 0.0, 1.0);
  }

  vec3 readNormal(vec2 uv) {
    return texture2D(tNormal, uv).rgb * 2.0 - 1.0;
  }

  vec3 linearToSRGB(vec3 c) {
    return mix(
      c * 12.92,
      1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
      step(vec3(0.0031308), c)
    );
  }

  vec3 viewPosFromDepth(vec2 uv, float viewDist) {
    return vec3((uv * 2.0 - 1.0) * uProjScale * viewDist, -viewDist);
  }

  // Stylized low-res contact/crevice AO using depth-reconstructed plane normals.
  // Works identically on Low/Medium/High quality with zero flat-ground bias or foreground halos.
  float computeStylizedAO(vec2 uv, float viewDist) {
    float aoFade = 1.0 - smoothstep(38.0, 74.0, viewDist);
    if (aoFade <= 0.001) return 0.0;

    float worldRadius = mix(0.72, 0.78, uInteriorMode);
    vec2 uvRadius = vec2(0.5 * worldRadius) / max(vec2(viewDist) * uProjScale, vec2(0.01));
    uvRadius = clamp(uvRadius, uTexelSize * 1.2, uTexelSize * 6.5);

    vec3 posC = viewPosFromDepth(uv, viewDist);
    vec2 uvR = clamp(uv + vec2(uTexelSize.x, 0.0), uTexelSize, vec2(1.0) - uTexelSize);
    vec2 uvL = clamp(uv - vec2(uTexelSize.x, 0.0), uTexelSize, vec2(1.0) - uTexelSize);
    vec2 uvU = clamp(uv + vec2(0.0, uTexelSize.y), uTexelSize, vec2(1.0) - uTexelSize);
    vec2 uvD = clamp(uv - vec2(0.0, uTexelSize.y), uTexelSize, vec2(1.0) - uTexelSize);
    vec3 posR = viewPosFromDepth(uvR, readDepth(uvR) * uCameraFar);
    vec3 posL = viewPosFromDepth(uvL, readDepth(uvL) * uCameraFar);
    vec3 posU = viewPosFromDepth(uvU, readDepth(uvU) * uCameraFar);
    vec3 posD = viewPosFromDepth(uvD, readDepth(uvD) * uCameraFar);
    vec3 ddx = abs(posR.z - posC.z) < abs(posL.z - posC.z) ? (posR - posC) : (posC - posL);
    vec3 ddy = abs(posU.z - posC.z) < abs(posD.z - posC.z) ? (posU - posC) : (posC - posD);
    vec3 nRaw = cross(ddx, ddy);
    float nLen = length(nRaw);
    if (nLen < 1e-6) return 0.0;
    vec3 nC = nRaw / nLen;

    float occ = 0.0;
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float angle = fi * 0.7853982;
      float ring = (mod(fi, 2.0) < 0.5) ? 0.50 : 1.0;
      vec2 dir = vec2(cos(angle), sin(angle));
      vec2 uvS = clamp(uv + dir * uvRadius * ring, uTexelSize, vec2(1.0) - uTexelSize);
      float zS = readDepth(uvS) * uCameraFar;
      vec3 posS = viewPosFromDepth(uvS, zS);
      vec3 diff = posS - posC;
      float dist = length(diff);
      float rangeCheck = smoothstep(worldRadius * 1.05, worldRadius * 0.15, dist);
      float nd = dot(nC, diff / max(dist, 0.0001));
      float horizon = smoothstep(0.22, 0.76, nd);
      occ += horizon * rangeCheck;
    }

    float rawOcc = (occ / 8.0) * mix(1.35, 1.72, uInteriorMode);
    float cleanOcc = smoothstep(0.06, 0.65, rawOcc) * 0.58;
    return cleanOcc * aoFade;
  }

  void main() {
    vec4 sceneColor = texture2D(tColor, vUv);
    vec3 base = linearToSRGB(sceneColor.rgb);
    // Bright glass/ceramic atria should retain texture and white detail
    // rather than entering the same highlight ramp as a dark nightclub.
    base /= 1.0 + max(base - vec3(0.76), vec3(0.0)) * (0.32 * uDaylitInterior);
    float dC = readDepth(vUv);
    float skyMask = smoothstep(0.992, 0.9999, dC);
    float viewDist = dC * uCameraFar;
    bool openWater = abs(sceneColor.a - 0.25) < 0.012;

    if (uVisualPolish > 0.5 && uIsPerspective > 0.5 && skyMask < 0.98 && !openWater) {
      float ao = computeStylizedAO(vUv, viewDist);
      vec3 aoTint = mix(vec3(0.30, 0.27, 0.52), vec3(0.44, 0.24, 0.50), uTwilight);
      aoTint = mix(aoTint, vec3(0.32, 0.26, 0.44), uInteriorMode);
      aoTint = mix(aoTint, vec3(0.48, 0.66, 0.76), uDaylitInterior);
      base *= mix(vec3(1.0), aoTint, ao * mix(1.0, 0.68, uDaylitInterior) * (1.0 - skyMask));
    }

    float luminance = dot(base, vec3(0.2126, 0.7152, 0.0722));
    if (uInteriorMode < 0.5 && uIsPerspective > 0.5) {
      // Keep the existing sky grade; don't grade streets and characters like the sky.
      vec3 skyGrade = mix(vec3(luminance), base, mix(1.06 + uTwilight * .24,.91,uHarborLook*(1.0-uNightAmount*.32)));
      skyGrade = (skyGrade - 0.5) * (1.04 + uTwilight * 0.08) + 0.5;
      vec3 nightGrade = skyGrade * vec3(0.46, 0.55, 0.90) - vec3(0.012, 0.008, 0.0);
      skyGrade = mix(skyGrade, nightGrade, uNightAmount * 0.58);
      vec3 sunsetGrade = skyGrade * vec3(1.12, 0.83, 0.72) + vec3(0.035, 0.006, 0.0);
      skyGrade = mix(skyGrade, sunsetGrade, uTwilight * 0.30);

      // A little coolness in the darks, without tinting lamps or windows.
      float coolShadows = uNightAmount * (1.0 - smoothstep(0.22, 0.68, luminance));
      vec3 streetGrade = base * mix(vec3(1.0), vec3(0.92, 0.98, 1.035), coolShadows);
      streetGrade += coolShadows * (vec3(0.050, 0.059, 0.068) + base * 0.14);
      base = mix(streetGrade, skyGrade, skyMask);
    }

    if (uVisualPolish > 0.5) {
      vec3 worldGraded = base;
      float gLum = dot(worldGraded, vec3(0.2126, 0.7152, 0.0722));
      float maxC = max(worldGraded.r, max(worldGraded.g, worldGraded.b));
      float minC = min(worldGraded.r, min(worldGraded.g, worldGraded.b));
      float sat = maxC - minC;

      if (uInteriorMode < 0.5) {
        // Lift murky olive-brown sunset foliage/grass while preserving golden warmth.
        float greenDom = smoothstep(0.01, 0.14, worldGraded.g - max(worldGraded.r, worldGraded.b) * 0.80);
        worldGraded = mix(
          worldGraded,
          worldGraded * vec3(0.92, 1.14, 1.16) + vec3(0.0, 0.016, 0.018),
          greenDom * uTwilight * 0.72
        );

        // Warm-key / cool-shadow split-tone tied to time of day.
        float shMask = 1.0 - smoothstep(0.10, 0.56, gLum);
        float hiMask = smoothstep(0.46, 0.92, gLum);
        vec3 shadowSplit = mix(vec3(0.94, 0.97, 1.08), vec3(0.93, 0.87, 1.11), uTwilight);
        shadowSplit = mix(shadowSplit, vec3(0.91, 0.96, 1.08), uNightAmount);
        vec3 hiSplit = mix(vec3(1.04, 1.015, 0.965), vec3(1.07, 0.95, 0.94), uTwilight);
        hiSplit = mix(hiSplit, vec3(1.03, 1.00, 0.96), uNightAmount);
        worldGraded *= mix(vec3(1.0), shadowSplit, shMask * 0.75);
        worldGraded *= mix(vec3(1.0), hiSplit, hiMask * 0.65);

        // Vibrance: gently boost muted surfaces without clipping already-vivid colors.
        float vibAmt = (0.14 + uTwilight * 0.10) * (1.0 - clamp(sat, 0.0, 1.0) * 0.65);
        worldGraded = mix(vec3(gLum), worldGraded, 1.0 + vibAmt);
      } else {
        float vibAmt = mix(0.10, 0.035, uDaylitInterior) * (1.0 - clamp(sat, 0.0, 1.0) * 0.65);
        worldGraded = mix(vec3(gLum), worldGraded, 1.0 + vibAmt);
      }

      // Gentle S-curve micro-contrast for punchy sunlit/shaded separation.
      vec3 sCurve = clamp(worldGraded, 0.0, 1.0);
      sCurve = sCurve * sCurve * (3.0 - 2.0 * sCurve);
      worldGraded = mix(worldGraded, sCurve, mix(mix(0.15, 0.12, uNightAmount), 0.055, uDaylitInterior));
      base = mix(worldGraded, base, skyMask * (1.0 - uInteriorMode));

      if (uBloomEnabled) {
        // Wide multi-pass selective bloom with soft highlight rolloff so neon/lamps keep rich color.
        vec3 wideBloom = texture2D(tBloom, vUv).rgb;
        float bloomGain = mix(0.24, 0.52, uTwilight);
        bloomGain = mix(bloomGain, 0.72, uNightAmount);
        bloomGain = mix(bloomGain, 0.84, uInteriorMode);
        // The mall is a daylit white-tile space; only its true highlights glow.
        bloomGain = mix(bloomGain, 0.15, uDaylitInterior);
        vec3 softBloom = (wideBloom * bloomGain) / (1.0 + wideBloom * 0.36);
        base += softBloom;
      }

      // Soft highlight shoulder + very light viewport framing vignette.
      base = base / (1.0 + max(base - vec3(0.88), vec3(0.0)) * 0.30);
      vec2 vCentered = vUv * 2.0 - 1.0;
      float vig = 1.0 - dot(vCentered, vCentered) * mix(0.055, 0.095, max(uNightAmount, uInteriorMode));
      base *= clamp(vig, 0.82, 1.0);
    } else if (uBloomEnabled) {
      vec2 blurStep = uTexelSize * 2.0;
      vec3 bloom = vec3(0.0);
      float bloomThresh = mix(mix(0.78, 0.68, uInteriorMode), 0.96, uDaylitInterior);
      bloom += max(linearToSRGB(texture2D(tColor, vUv + vec2( blurStep.x, 0.0)).rgb) - vec3(bloomThresh), 0.0);
      bloom += max(linearToSRGB(texture2D(tColor, vUv + vec2(-blurStep.x, 0.0)).rgb) - vec3(bloomThresh), 0.0);
      bloom += max(linearToSRGB(texture2D(tColor, vUv + vec2(0.0,  blurStep.y)).rgb) - vec3(bloomThresh), 0.0);
      bloom += max(linearToSRGB(texture2D(tColor, vUv + vec2(0.0, -blurStep.y)).rgb) - vec3(bloomThresh), 0.0);
      base += bloom * mix(mix(0.10 + uTwilight * 0.24, 0.18, uInteriorMode), 0.035, uDaylitInterior);
    }

    if (uInteriorMode < 0.5 && uIsPerspective > 0.5) {
      vec2 sunDelta = (vUv - uSunScreenPosition) * vec2(uAspect, 1.0);
      float sunDistance = length(sunDelta);
      float sunHalo = exp(-sunDistance * sunDistance * 60.0);
      vec3 warmGlow = vec3(1.0, 0.42, 0.22) * (sunHalo * 0.10);
      base += warmGlow * skyMask * uSunVisibility;
    }

    vec3 horizonSRGB = linearToSRGB(uHorizonColor);
    float haze = 0.0;
    if (uIsPerspective > 0.5 && uInteriorMode < 0.5) {
      haze = smoothstep(78.0, 145.0, viewDist) * 0.34;
      if (uUseCoastalHaze) {
        vec2 ndc = vUv * 2.0 - 1.0;
        vec2 cameraOffset = viewDist * (uHazeRayCenter + ndc.x * uHazeRayX + ndc.y * uHazeRayY);
        // Water marks itself in alpha. Keep surf and the near bay unchanged;
        // only the open sea melts into the horizon, regardless of city settings.
        if (openWater) {
          float seaMist = smoothstep(155.0, 390.0, length(cameraOffset));
          haze = mix(haze, 0.73, seaMist);
        } else {
          // Match the culler's horizontal distance from the follow target,
          // even at screen edges, with a tilted camera, or when orbiting.
          haze = smoothstep(uHazeBand.x, uHazeBand.y, length(uHazeOrigin + cameraOffset)) * 0.68;
        }
      }
      haze *= 1.0 - skyMask;
    }

    if (uOutlineStrength <= 0.001) {
      gl_FragColor = vec4(mix(base, horizonSRGB, haze), 1.0);
      return;
    }

    float dL = readDepth(vUv + vec2(-uTexelSize.x, 0.0));
    float dR = readDepth(vUv + vec2( uTexelSize.x, 0.0));
    float dU = readDepth(vUv + vec2(0.0,  uTexelSize.y));
    float dD = readDepth(vUv + vec2(0.0, -uTexelSize.y));

    float lapH = (dL + dR) * 0.5 - dC;
    float lapV = (dU + dD) * 0.5 - dC;
    float depthDiff = max(0.0, max(lapH, lapV));
    float adaptiveThreshold = uIsPerspective > 0.5
      ? max(uDepthThreshold, dC * 0.012 + dC * dC * 0.18)
      : uDepthThreshold;
    float depthEdge = step(adaptiveThreshold, depthDiff);

    float normalEdge = 0.0;
    if (uNormalEdges) {
      vec3 nC = readNormal(vUv);
      vec3 nR = readNormal(vUv + vec2( uTexelSize.x, 0.0));
      vec3 nU = readNormal(vUv + vec2(0.0,  uTexelSize.y));
      float nDiff = max(length(nC - nR), length(nC - nU));
      normalEdge = step(uNormalThreshold, nDiff);
    }

    // Distance-based outline softening: keep foreground (player, cars, nearby buildings)
    // crisp and punchy, while shifting distant outlines toward a dark tinted horizon color
    // and suppressing interior normal-edge static on far roofs & fences.
    float distOutlineT = uIsPerspective > 0.5
      ? smoothstep(32.0, max(95.0, uHazeBand.y), viewDist)
      : 0.0;
    float normalDistFade = uIsPerspective > 0.5
      ? (1.0 - smoothstep(26.0, ${NORMAL_FADE_END.toFixed(1)}, viewDist))
      : 1.0;

    // Fade outlines on far grazing geometry (eliminates the dark outline bar along the distant ocean horizon)
    float farOutlineFade = uIsPerspective > 0.5
      ? (1.0 - smoothstep(0.38, 0.62, dC))
      : 1.0;

    float edgeWeight = max(depthEdge, normalEdge * 0.30 * normalDistFade);
    // A little more definition on strong, nearby silhouettes keeps walking
    // characters readable without inking distant exhibit details or creases.
    float closeSilhouette = uDaylitInterior * uIsPerspective * depthEdge
      * (1.0 - smoothstep(4.0, 9.0, viewDist)) * smoothstep(adaptiveThreshold, adaptiveThreshold * 2.0, depthDiff);
    float edge = (clamp(edgeWeight, 0.0, 1.0) * uOutlineStrength + 0.09 * closeSilhouette)
      * (1.0 - distOutlineT * 0.48) * farOutlineFade;

    vec3 nearInk = mix(uOutlineColor, base * 0.42, 0.22);
    nearInk = mix(nearInk, mix(vec3(0.08, 0.30, 0.39), base, 0.20), uDaylitInterior);
    vec3 farInk = mix(horizonSRGB * 0.34, uOutlineColor, 0.24);
    vec3 inkColor = mix(nearInk, farInk, distOutlineT * 0.85);
    vec3 outCol = mix(base, inkColor, edge);

    gl_FragColor = vec4(mix(outCol, horizonSRGB, haze), 1.0);
  }
`;

export class PixelGameRenderer {
  constructor(canvas, quality = {}, pixelScale = 2) {
    this.canvas = canvas;
    this.pixelScale = normalizePixelScale(pixelScale);
    this.normalOutlines = quality.normalOutlines ?? true;
    this.outlineStrength = WORLD_OUTLINE_STRENGTH;
    this.daylitInterior = false;
    this.nativeDaylit = quality.id !== "low";
    this.visualPolish = "enhanced";
    this.worldTime = 11 / 24;
    this.twilightAmount = 0;
    this.nightAmount = 0;
    this._bloomTexelSize = new THREE.Vector2(1 / 160, 1 / 90);
    installVisualPolishShader();
    this._sunDirection = new THREE.Vector3();
    this._sunProjection = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
    this._aimHit = new THREE.Vector3();
    this.shakeOffset = { offsetX: 0, offsetY: 0 };

    // Camera modes: "thirdPerson" (default 3D chase) | "follow" (3D chase) | "overview" (orthographic island map)
    this.mode = "thirdPerson";
    this.overviewOutline = null;
    this.overviewPan = { x: 0, z: 0 }; // map pan offset from island center
    this.azimuth = Math.PI * 0.25;
    this.elevation = THREE.MathUtils.degToRad(DEFAULT_CAMERA_SETTINGS.drivingTilt);
    this.zoom = 1.0;
    this.target = new THREE.Vector3(0, 1.2, 0);
    this.desiredTarget = new THREE.Vector3(0, 1.2, 0);
    this.lookTarget = new THREE.Vector3(0, 2.2, 0);
    this._currentFov = 54;
    this._currentSpeedFactor = 0;
    this.distance = 140;
    this.isOrbiting = false;
    this.walkCameraInput = new WalkCameraInput();
    this._lastManualOrbitAt = 0;
    this.mobileAutoFollow = true;
    this.interiorCamera = false;
    this.cameraSettings = { ...DEFAULT_CAMERA_SETTINGS };

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = quality.shadows ?? true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.autoUpdateShadows = true;
    this._shadowNeedsUpdate = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#2bb5b8");
    const mapBackgroundCanvas = document.createElement("canvas");
    mapBackgroundCanvas.width = 4;
    mapBackgroundCanvas.height = 256;
    const mapBackgroundContext = mapBackgroundCanvas.getContext("2d");
    const mapGradient = mapBackgroundContext.createLinearGradient(0, 0, 0, 256);
    mapGradient.addColorStop(0, "#101f35");
    mapGradient.addColorStop(0.55, "#142b42");
    mapGradient.addColorStop(1, "#1b354b");
    mapBackgroundContext.fillStyle = mapGradient;
    mapBackgroundContext.fillRect(0, 0, 4, 256);
    this.mapBackground = new THREE.CanvasTexture(mapBackgroundCanvas);
    this.mapBackground.colorSpace = THREE.SRGBColorSpace;

    this.perspectiveCamera = new THREE.PerspectiveCamera(54, 1, 0.5, 500);
    this.orthoCamera = new THREE.OrthographicCamera(-20, 20, 20, -20, 0.5, 1000);
    this.camera = this.perspectiveCamera;

    // Ambient bounce preserves the original colors of shadowed surfaces.
    this.hemiLight = new THREE.HemisphereLight(0xf4f8ff, 0xb5b1a5, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1cf, 2.05);
    this.sunLight.position.set(-44, 72, 42);
    this.sunLight.castShadow = this.renderer.shadowMap.enabled;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 230;
    this._updateShadowCamera();
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Post-processing pixelation + outline quad
    // DoubleSide matches DoubleSide coachwork/foliage so back-wound panels
    // are never culled in the normal pass (which lets opposing tires/interiors
    // bleed outlines through windshields, roofs, and hoods).
    this.normalMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    this.normalCamera = new THREE.PerspectiveCamera();
    this._worldSignBufferSize = new THREE.Vector2();
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.postUniforms = {
      tColor: { value: null },
      tDepth: { value: null },
      tNormal: { value: null },
      tBloom: { value: null },
      uBloomEnabled: { value: true },
      uTexelSize: { value: new THREE.Vector2(1 / 320, 1 / 180) },
      uProjScale: { value: new THREE.Vector2(0.85, 0.5) },
      uVisualPolish: { value: 1.0 },
      uOutlineStrength: { value: this.outlineStrength },
      uDepthThreshold: { value: 0.0014 },
      uNormalThreshold: { value: 0.72 },
      uNormalEdges: { value: true },
      uIsPerspective: { value: 1.0 },
      uCameraNear: { value: 0.5 },
      uCameraFar: { value: 500.0 },
      uOutlineColor: { value: new THREE.Color("#272136") },
      uHorizonColor: { value: new THREE.Color("#9cf0e6") },
      uUseCoastalHaze: { value: false },
      uHazeBand: { value: new THREE.Vector2(78, 123.25) },
      uHazeOrigin: { value: new THREE.Vector2() },
      uHazeRayCenter: { value: new THREE.Vector2() },
      uHazeRayX: { value: new THREE.Vector2() },
      uHazeRayY: { value: new THREE.Vector2() },
      uTwilight: { value: 0 },
      uNightAmount: { value: 0 },
      uHarborLook: { value: 0 },
      uSunVisibility: { value: 0 },
      uSunScreenPosition: { value: new THREE.Vector2(0.5, 0.5) },
      uAspect: { value: 1 },
      uInteriorMode: { value: 0 },
      uDaylitInterior: { value: 0 },
    };

    const postMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: this.postUniforms,
      depthTest: false,
      depthWrite: false,
    });
    const screenQuad = new THREE.PlaneGeometry(2, 2);
    this.postScene.add(new THREE.Mesh(screenQuad, postMat));

    this.bloomExtractUniforms = {
      tColor: { value: null },
      tDepth: { value: null },
      uIsPerspective: this.postUniforms.uIsPerspective,
      uCameraNear: this.postUniforms.uCameraNear,
      uCameraFar: this.postUniforms.uCameraFar,
      uTwilight: this.postUniforms.uTwilight,
      uNightAmount: this.postUniforms.uNightAmount,
      uInteriorMode: this.postUniforms.uInteriorMode,
      uDaylitInterior: this.postUniforms.uDaylitInterior,
    };
    this.bloomExtractScene = new THREE.Scene();
    this.bloomExtractScene.add(new THREE.Mesh(screenQuad, new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: BLOOM_EXTRACT_FRAG,
      uniforms: this.bloomExtractUniforms,
      depthTest: false,
      depthWrite: false,
    })));

    this.bloomBlurUniforms = {
      tInput: { value: null },
      uStep: { value: new THREE.Vector2(1 / 160, 0) },
    };
    this.bloomBlurScene = new THREE.Scene();
    this.bloomBlurScene.add(new THREE.Mesh(screenQuad, new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: BLOOM_BLUR_FRAG,
      uniforms: this.bloomBlurUniforms,
      depthTest: false,
      depthWrite: false,
    })));
    // The post shader already outputs sRGB. Copy those pixels verbatim and
    // leave the native drawing buffer available for sharp sign lettering.
    this.copyScene = new THREE.Scene();
    this.copyMaterial = new THREE.ShaderMaterial({
      uniforms: { pixels: { value: null } },
      vertexShader: POST_VERT,
      fragmentShader: `
        uniform sampler2D pixels;
        varying vec2 vUv;
        void main() { gl_FragColor = texture2D(pixels, vUv); }
      `,
      depthTest: false,
      depthWrite: false,
    });
    this.copyScene.add(new THREE.Mesh(screenQuad, this.copyMaterial));

    this.targets = new SceneRenderTargets();

    this._setupPointerControls();
    this.resize();
  }

  _setupPointerControls() {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let orbitReleaseTimer = null;

    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    this.canvas.addEventListener("pointerdown", (e) => {
      // Left-click stays available for aiming; right/middle drag orbits.
      if (e.button !== 2 && e.button !== 1) return;
      e.preventDefault();
      clearTimeout(orbitReleaseTimer);
      orbitReleaseTimer = null;
      dragging = true;
      this.isOrbiting = true;
      lastX = e.clientX;
      lastY = e.clientY;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or inactive pointers have nothing to capture.
      }
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      this.orbitBy(dx, dy);
    });

    const end = () => {
      if (!dragging) return;
      this.noteManualOrbit();
      dragging = false;
      this.isOrbiting = false;
    };
    this.canvas.addEventListener("pointerup", end);
    this.canvas.addEventListener("pointercancel", end);

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        if (e.deltaY !== 0) {
          const factor = e.deltaY > 0 ? 0.9 : 1.1;
          if (this.interiorCamera && this.mode !== "overview") {
            this._interiorZoom = THREE.MathUtils.clamp((this._interiorZoom ?? 1) * factor, 1, INTERIOR_ZOOM_MAX);
          } else if (this.mode === "overview") {
            this.zoom = THREE.MathUtils.clamp(this.zoom * factor, this.overviewOutline ? 1 : 0.35, 6);
            this.clampOverviewPan();
          } else if (this._walkingOutside) {
            this._walkZoom = THREE.MathUtils.clamp(this._walkZoom * factor, STREET_ZOOM_MIN, STREET_ZOOM_MAX);
          } else {
            this.zoom = THREE.MathUtils.clamp(this.zoom * factor, STREET_ZOOM_MIN, STREET_ZOOM_MAX);
          }
        }
      },
      { passive: false }
    );
  }

  noteManualOrbit(now = performance.now()) {
    this._lastManualOrbitAt = now;
  }

  orbitBy(dx, dy) {
    this.orbitByAngles(-dx * 0.006, dy * 0.005);
  }

  orbitByAngles(deltaAzimuth, deltaElevation) {
    this.azimuth += deltaAzimuth;
    const minElev = this.mode === "overview" ? 0.28 : -0.95;
    this.elevation = Math.max(minElev, Math.min(1.28, this.elevation + deltaElevation));
  }

  _overviewFitHeight(aspect) {
    const outline = this.overviewOutline;
    if (!outline) return 76;
    const absSin = Math.abs(Math.sin(this.azimuth)), absCos = Math.abs(Math.cos(this.azimuth));
    return Math.max(
      (outline.spanX * absCos + outline.spanZ * absSin) / (2 * aspect),
      (outline.spanX * absSin + outline.spanZ * absCos) * Math.sin(this.elevation) / 2 + 23,
    ) * 1.10;
  }

  clampOverviewPan(aspect) {
    const outline = this.overviewOutline;
    if (!outline) return;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const a = aspect ?? w / Math.max(1, h);
    const frustumHalfH = this._overviewFitHeight(a) / this.zoom;
    const frustumHalfW = frustumHalfH * a;
    const padX = 16;
    const padZ = 16;
    const maxPanX = Math.max(0, outline.spanX * 0.5 + padX - frustumHalfW);
    const maxPanZ = Math.max(0, outline.spanZ * 0.5 + padZ - frustumHalfH);
    this.overviewPan.x = Math.max(-maxPanX, Math.min(maxPanX, this.overviewPan.x));
    this.overviewPan.z = Math.max(-maxPanZ, Math.min(maxPanZ, this.overviewPan.z));
  }

  setOverviewOutline(polygon) {
    const xs = polygon.map((point) => point[0]);
    const zs = polygon.map((point) => point[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minZ = Math.min(...zs), maxZ = Math.max(...zs);
    this.orthoCamera.far = Math.max(1000, Math.hypot(maxX-minX,maxZ-minZ)*1.45);
    this.orthoCamera.updateProjectionMatrix();
    this.overviewOutline = {
      x: (maxX + minX) / 2, z: (maxZ + minZ) / 2,
      spanX: maxX - minX, spanZ: maxZ - minZ,
    };
  }

  get activePixelScale() {
    return this.daylitInterior && this.nativeDaylit ? 1 : this.pixelScale;
  }

  setInteriorPostProfile(profile) {
    // Homes already bake lamp bounce into surfaces. Keep their normal resolution and outlines.
    this.postUniforms.uBloomEnabled.value = profile !== "home";
    const daylit = profile === "daylit";
    if (this.daylitInterior === daylit) return;
    this.daylitInterior = daylit;
    this.postUniforms.uDaylitInterior.value = +daylit;
    this.postUniforms.uOutlineStrength.value = daylit ? DAYLIT_OUTLINE_STRENGTH : this.outlineStrength;
    this.resize();
  }

  setInteriorCamera(active) {
    if (this.interiorCamera === active) return;
    if (active) {
      this._outdoorZoom = this.zoom;
      const current = Math.max(INTERIOR_FOLLOW_MIN, this.cameraSettings.walkingViewHeight / this.zoom);
      this._interiorZoom = THREE.MathUtils.clamp(INTERIOR_FOLLOW_MAX / current, 1, INTERIOR_ZOOM_MAX);
      this._interiorDistanceCap = INTERIOR_FOLLOW_MAX;
    } else if (this.mode === "overview") {
      this._resumeOutdoorZoom = this._outdoorZoom;
    } else {
      this.zoom = this._outdoorZoom ?? this.zoom;
    }
    this.interiorCamera = active;
    if (!active) this.setInteriorPostProfile(null);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === "overview") {
      this.camera = this.orthoCamera;
      this.azimuth = 0; // literal top-down, north up, long island horizontal
      this.elevation = 1.45;
      this.overviewPan = { x: 0, z: 0 };
      this.zoom = this.overviewOutline ? 1 : 2.2;
      this.postUniforms.uIsPerspective.value = 0.0;
      this.postUniforms.uCameraFar.value = this.orthoCamera.far;
      this.postUniforms.uDepthThreshold.value = 0.00036;
    } else {
      this.camera = this.perspectiveCamera;
      this.elevation = THREE.MathUtils.degToRad(this.cameraSettings.drivingTilt);
      this.zoom = this._resumeOutdoorZoom ?? 1.0;
      this._resumeOutdoorZoom = null;
      this.postUniforms.uIsPerspective.value = 1.0;
      this.postUniforms.uCameraNear.value = this.perspectiveCamera.near;
      this.postUniforms.uCameraFar.value = this.perspectiveCamera.far;
      this.postUniforms.uDepthThreshold.value = 0.0014;
    }
    this._updateShadowCamera();
  }

  _updateShadowCamera() {
    // Halving both the coverage and map dimensions preserves street-level
    // shadow detail. Overview always covers the complete island.
    const overview = this.mode === "overview";
    const compact = !overview && this.shortShadows;
    const shadow = this.sunLight.shadow;
    const size = compact ? 1024 : 2048;
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.setScalar(size);
      shadow.map?.dispose();
      shadow.map = null;
    }
    const outline = this.overviewOutline;
    const extent = overview
      ? (outline ? Math.max(outline.spanX, outline.spanZ) * 0.70 : 138)
      : (compact ? 34 : 68);
    shadow.camera.left = shadow.camera.bottom = -extent;
    shadow.camera.right = shadow.camera.top = extent;
    shadow.camera.updateProjectionMatrix();
    this.requestShadowUpdate();
  }

  setVisualPolish(mode) {
    const next = normalizeVisualPolishMode(mode);
    if (this.visualPolish === next) return;
    this.visualPolish = next;
    this.postUniforms.uVisualPolish.value = next === "enhanced" ? 1.0 : 0.0;
    this.resize();
  }

  setPixelScale(scale) {
    const next = normalizePixelScale(scale);
    if (this.pixelScale === next) return;
    this.pixelScale = next;
    this.resize();
  }

  setGraphicsQuality({ id, shadows, normalOutlines }) {
    const nativeDaylit = id == null ? this.nativeDaylit : id !== "low";
    const resize = this.normalOutlines !== normalOutlines || (this.daylitInterior && this.nativeDaylit !== nativeDaylit);
    this.nativeDaylit = nativeDaylit;
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      // The changed light list also invalidates materials compiled with shadows.
      this.sunLight.castShadow = shadows;
      if (!shadows) {
        // Release the old 1K/2K target when dropping to Low; it will be
        // recreated by the next valid shadow refresh if the player upgrades.
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.requestShadowUpdate();
    }
    this.normalOutlines = normalOutlines;
    if (resize) this.resize();
  }

  setShakeOffset(offsetX = 0, offsetY = 0) {
    this.shakeOffset.offsetX = Number.isFinite(offsetX) ? offsetX : 0;
    this.shakeOffset.offsetY = Number.isFinite(offsetY) ? offsetY : 0;
  }

  screenToWorld(clientX, clientY, planeY = 1.0) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this._ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._raycaster.setFromCamera(this._ndc, this.camera);
    this._aimPlane.constant = -planeY;
    const hit = this._raycaster.ray.intersectPlane(this._aimPlane, this._aimHit);
    return hit ? { x: hit.x, z: hit.z } : null;
  }

  setCameraSettings(settings = {}) {
    this.cameraSettings = normalizeCameraSettings({ ...this.cameraSettings, ...settings });
    this.mobileAutoFollow = this.cameraSettings.mobileAutoFollow;
  }

  setHorizonColor(color) {
    if (color?.isColor) {
      this.postUniforms.uHorizonColor.value.copy(color);
    }
  }

  setHarborLook(enabled) {
    this.postUniforms.uHarborLook.value = enabled ? 1 : 0;
  }

  setDrawDistance({ shortShadows = false, depthOnly = false }) {
    if (this.shortShadows !== shortShadows) {
      this.shortShadows = shortShadows;
      this._updateShadowCamera();
    }
    this.depthOnly = depthOnly;
  }

  setCoastalHaze(distance) {
    if (distance === this.hazeDistance) return;
    this.hazeDistance = distance;
    this.postUniforms.uUseCoastalHaze.value = true;
    const { start, end } = coastalHazeBand(distance);
    this.postUniforms.uHazeBand.value.set(start, end);
  }

  _updateCoastalHazeRays() {
    const camera = this.camera;
    camera.updateMatrixWorld();
    const m = camera.matrixWorld.elements;
    const p = camera.projectionMatrix.elements;
    const u = this.postUniforms;
    u.uHazeOrigin.value.set(m[12] - this.target.x, m[14] - this.target.z);
    u.uHazeRayX.value.set(m[0] / p[0], m[2] / p[0]);
    u.uHazeRayY.value.set(m[4] / p[5], m[6] / p[5]);
    u.uHazeRayCenter.value.copy(u.uHazeRayX.value).multiplyScalar(p[8])
      .addScaledVector(u.uHazeRayY.value, p[9]);
    u.uHazeRayCenter.value.x -= m[8];
    u.uHazeRayCenter.value.y -= m[10];
  }

  setTimeOfDay(time) {
    this.worldTime = ((time % 1) + 1) % 1;
    const wrappedDistance = (point) => {
      const distance = Math.abs(this.worldTime - point);
      return Math.min(distance, 1 - distance);
    };
    const bell = (point, width) => Math.exp(-0.5 * (wrappedDistance(point) / width) ** 2);
    const sunrise = (4 * 60 + 3) / (24 * 60);
    const sunset = (20 * 60 + 47) / (24 * 60);
    this.twilightAmount = Math.max(bell(sunrise, 0.055), bell(sunset, 0.065));
    const daylightProgress = (this.worldTime - sunrise) / (sunset - sunrise);
    const solarHeight = daylightProgress >= 0 && daylightProgress <= 1
      ? Math.sin(Math.PI * daylightProgress)
      : -Math.sin(Math.PI * Math.min(1, Math.max(0, (this.worldTime - sunset) / (1 - sunset + sunrise))));
    const daylight = THREE.MathUtils.smoothstep(solarHeight, -0.15, 1.0);
    const nightAmount = (1 - daylight) * (1 - this.twilightAmount * 0.75);
    this.nightAmount = nightAmount;
    this.postUniforms.uTwilight.value = this.twilightAmount;
    this.postUniforms.uNightAmount.value = nightAmount;
  }

  // Used by the opt-in real frame/city profiling probes.
  get colorTarget() { return this.targets.colorTarget; }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const useBloom = this.visualPolish === "enhanced";
    const scale = this.activePixelScale;
    // The bright atrium omits the normal pass, and its soft highlight halo
    // does not need a larger render target just because the scene is native.
    const normalOutlines = this.normalOutlines && !this.daylitInterior;
    const bloomScale = this.daylitInterior ? Math.max(2, this.pixelScale) : scale;
    const { screenChanged, passesChanged, lowWidth, lowHeight, bloomWidth, bloomHeight } =
      this.targets.resize(w, h, scale, normalOutlines, useBloom, bloomScale);
    if (screenChanged) {
      this.renderer.setSize(w, h, false);
      this.perspectiveCamera.aspect = w / h;
      this.perspectiveCamera.updateProjectionMatrix();
    }
    if (!passesChanged) return;
    const { colorTarget, normalTarget, postTarget, bloomA } = this.targets;
    this.copyMaterial.uniforms.pixels.value = postTarget?.texture ?? null;
    this.postUniforms.tColor.value = colorTarget.texture;
    this.postUniforms.tDepth.value = colorTarget.depthTexture;
    this.postUniforms.tNormal.value = normalTarget?.texture ?? null;
    if (this.postUniforms.tBloom) this.postUniforms.tBloom.value = bloomA?.texture ?? null;
    this.postUniforms.uTexelSize.value.set(1 / lowWidth, 1 / lowHeight);
    if (this.bloomExtractUniforms) {
      this.bloomExtractUniforms.tColor.value = colorTarget.texture;
      this.bloomExtractUniforms.tDepth.value = colorTarget.depthTexture;
    }
    this._bloomTexelSize?.set(1 / Math.max(1, bloomWidth || 1), 1 / Math.max(1, bloomHeight || 1));
  }

  updateCamera(carX, carZ, dt, heading = 0, isWalking = false, speed = 0, targetY = 0, cinematic = false, walkOptions = null) {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);

    const actorFocus = THREE.MathUtils.clamp(walkOptions?.actorFocus ?? 0,0,1);
    // The short, deliberately framed handoff follows the open approach at a
    // higher angle; the ordinary street collision camera would collapse to
    // a huge close-up beside a door or canopy.
    const constrainCamera = this.mode !== "overview" && !this.interiorCamera && !cinematic && actorFocus<.08;
    if (!constrainCamera) this.cameraCollision?.reset();
    if (this.mode === "overview") {
      this.camera = this.orthoCamera;
      const outline = this.overviewOutline;
      // Fit large authored islands at entry, then allow the normal scroll zoom.
      // Project the outline's bounding box through the active orbit heading.
      const fitHeight = this._overviewFitHeight(aspect);
      this.clampOverviewPan(aspect);
      this.desiredTarget.set((outline?.x ?? 0) + this.overviewPan.x, 0, (outline?.z ?? 2) + this.overviewPan.z);
      const lerpAmt = 1 - Math.exp(-this.cameraSettings.followSpeed * 6 * dt);
      this.target.lerp(this.desiredTarget, lerpAmt);
      const frustumHalfH = fitHeight / this.zoom;
      this.orthoCamera.left = -frustumHalfH * aspect + this.shakeOffset.offsetX;
      this.orthoCamera.right = frustumHalfH * aspect + this.shakeOffset.offsetX;
      this.orthoCamera.top = frustumHalfH + this.shakeOffset.offsetY;
      this.orthoCamera.bottom = -frustumHalfH + this.shakeOffset.offsetY;
      this.orthoCamera.updateProjectionMatrix();

      const cosE = Math.cos(this.elevation);
      const distance = outline ? Math.max(this.distance, Math.hypot(outline.spanX, outline.spanZ) * 0.62) : this.distance;
      this.orthoCamera.position.set(
        this.target.x + distance * cosE * Math.sin(this.azimuth),
        this.target.y + distance * Math.sin(this.elevation),
        this.target.z + distance * cosE * Math.cos(this.azimuth),
      );
      this.orthoCamera.lookAt(this.target);
    } else {
      this.camera = this.perspectiveCamera;
      const onFoot = isWalking && !this.interiorCamera && !cinematic;
      // Start at the widest walking view and keep wheel changes separate from vehicles.
      this._walkingOutside = onFoot;
      this._walkZoom ??= STREET_ZOOM_MIN;
      const cycling = !isWalking && !this.interiorCamera && walkOptions?.isBicycle && !cinematic;
      const pivotHeight = onFoot ? 0.74 : isWalking ? 1.1 : 1.2;
      this.desiredTarget.set(carX, (targetY || 0) + pivotHeight, carZ);

      if (!isWalking && (!this.isOrbiting || actorFocus>0)) {
        let followAzimuth = this.isOrbiting
          ? (Number.isFinite(walkOptions?.actorBaseAzimuth)?walkOptions.actorBaseAzimuth:this.azimuth)
          : Math.atan2(-Math.sin(heading), -Math.cos(heading));
        if (actorFocus>0 && Number.isFinite(walkOptions?.actorAzimuth)) {
          const delta=Math.atan2(Math.sin(walkOptions.actorAzimuth-followAzimuth),Math.cos(walkOptions.actorAzimuth-followAzimuth));
          followAzimuth+=delta*actorFocus;
        }
        const angleDelta = Math.atan2(
          Math.sin(followAzimuth - this.azimuth),
          Math.cos(followAzimuth - this.azimuth),
        );
        // Slightly snappier alignment when moving so turns feel responsive
        const speedBoost = 1 + Math.min(1, Math.abs(speed) / 14) * 0.75;
        this.azimuth += angleDelta * (1 - Math.exp(-this.cameraSettings.followSpeed * speedBoost * dt));
      } else if (isWalking && Number.isFinite(walkOptions?.moveHeading) && !cinematic) {
        this.azimuth += this.walkCameraInput.follow({
          azimuth: this.azimuth,
          heading: walkOptions.moveHeading,
          speed: walkOptions.moveSpeed ?? speed,
          dt,
          followSpeed: this.cameraSettings.followSpeed,
          enabled: this.mobileAutoFollow,
          isOrbiting: this.isOrbiting,
          isAiming: Boolean(walkOptions.isAiming),
          lastManualOrbitAt: this._lastManualOrbitAt,
          now: performance.now(),
        });
      }

      if (!this.isOrbiting || actorFocus>0) {
        const ordinaryElevation = this.isOrbiting && Number.isFinite(walkOptions?.actorBaseElevation)
          ? walkOptions.actorBaseElevation : isWalking || this.interiorCamera
          ? THREE.MathUtils.degToRad(this.cameraSettings.walkingTilt)
          : THREE.MathUtils.degToRad(cycling ? 11 : this.cameraSettings.drivingTilt);
        const targetElevation = ordinaryElevation+(Math.PI*.285-ordinaryElevation)*actorFocus;
        this.elevation += (targetElevation - this.elevation) * (1 - Math.exp(-4 * dt));
      }

      const targetSpeedFactor = isWalking ? 0 : Math.min(1, Math.abs(speed) / 26);
      this._currentSpeedFactor += (targetSpeedFactor - this._currentSpeedFactor) * (1 - Math.exp(-4 * dt));

      // The street avatar is about 1.2 m tall. Frame the full stride at
      // default distance and restore peripheral vision when zooming out.
      const baseDist = isWalking || this.interiorCamera
        ? this.cameraSettings.walkingViewHeight
        : cycling ? 5 : this.cameraSettings.drivingViewHeight;
      const distance = baseDist / (onFoot ? this._walkZoom : this.zoom);
      const walkFov = 34 + 18 * THREE.MathUtils.smoothstep(distance, 3.2, 6.2);
      const targetFov = onFoot ? walkFov : isWalking ? 52 : (cycling ? 48 : 54) + this._currentSpeedFactor * 6;
      this._currentFov += (targetFov - this._currentFov) * (1 - Math.exp(-4 * dt));
      if (
        Math.abs(this.perspectiveCamera.fov - this._currentFov) > 0.02 ||
        Math.abs(this.perspectiveCamera.aspect - aspect) > 0.0005
      ) {
        this.perspectiveCamera.fov = this._currentFov;
        this.perspectiveCamera.aspect = aspect;
        this.perspectiveCamera.updateProjectionMatrix();
      }

      // Smoothly track the car/player anchor
      const posLerp = 1 - Math.exp(-(onFoot ? 40 : isWalking ? 12 : 16) * dt);
      this.target.lerp(this.desiredTarget, posLerp);

      const speedPullback = isWalking ? 0 : this._currentSpeedFactor * (cycling ? 0.8 : 1.4);
      const ordinaryDist = Math.max(onFoot ? 2.4 : cycling ? 3.5 : 4, distance + speedPullback);
      let camDist = ordinaryDist+(Math.max(9.2,ordinaryDist)-ordinaryDist)*actorFocus;
      if (this.interiorCamera) {
        // Keep the close follow framing in every gameplay interior. Tiny
        // authored rooms may pull in farther without changing orbit input.
        const limit = THREE.MathUtils.clamp(walkOptions?.interiorFollowDistance ?? INTERIOR_FOLLOW_MAX,
          INTERIOR_FOLLOW_MIN, INTERIOR_FOLLOW_MAX);
        const cap = this._interiorDistanceCap ?? INTERIOR_FOLLOW_MAX;
        this._interiorDistanceCap = cap+(limit-cap)*(1-Math.exp(-8*dt));
        camDist = Math.max(INTERIOR_FOLLOW_MIN,this._interiorDistanceCap/(this._interiorZoom ?? 1));
      }

      const cosE = Math.cos(this.elevation);
      const sinA = Math.sin(this.azimuth);
      const cosA = Math.cos(this.azimuth);

      // Screen-right vector for subtle 3D camera shake
      const shakeX = this.shakeOffset.offsetX * 0.35;
      const shakeY = this.shakeOffset.offsetY * 0.35;
      const rightX = cosA;
      const rightZ = -sinA;

      const minCamY = Math.max(1.2, (targetY || 0) + 1.2);
      const desiredCamY = this.target.y + camDist * Math.sin(this.elevation) + shakeY;
      const camX = this.target.x + camDist * cosE * sinA + rightX * shakeX;
      const camY = Math.max(minCamY, desiredCamY);
      const camZ = this.target.z + camDist * cosE * cosA + rightZ * shakeX;
      this.perspectiveCamera.position.set(camX, camY, camZ);

      // Look ahead of the car and slightly above roof height so the car sits in the
      // lower third of the frame and the player has a full sightline to the horizon.
      // When elevation goes negative and camY clamps at ground level, pitch the look
      // target upward so the player can orbit up to see signs, rooftops, and sky.
      const defaultLookAhead = this.interiorCamera ? 0.42 : onFoot ? 0.6 : isWalking ? 1.6
        : cycling ? 1.5 : 3 + this._currentSpeedFactor * 2.5;
      const lookAhead = defaultLookAhead * (1-actorFocus);
      // Lower the aim slightly at close zoom so shoes stay in frame.
      const lookLift = onFoot ? Math.min(0, (camDist - 3.2) * 0.22)
        : isWalking ? 0.1 : cycling ? -0.15 : 0;
      const baseLookY = this.target.y + lookLift * (1 - actorFocus);
      const clampRise = camY - desiredCamY;
      const lookY = baseLookY + clampRise;
      this.lookTarget.set(
        this.target.x - sinA * lookAhead + rightX * shakeX * 0.5,
        lookY + shakeY * 0.5,
        this.target.z - cosA * lookAhead + rightZ * shakeX * 0.5,
      );
      if (constrainCamera) {
        this.cameraCollision?.resolve(this.desiredTarget, this.perspectiveCamera.position, this.lookTarget, dt);
      }
      this.perspectiveCamera.lookAt(this.lookTarget);
    }

    // Move shadow light target with camera; sunLight.position is computed from worldTime below
    this.sunLight.target.position.copy(this.target);
    this.sunLight.target.updateMatrixWorld();

    const solarAngle = Math.PI * 2 * (this.worldTime - 0.25);
    this._sunDirection.set(
      Math.cos(solarAngle),
      Math.sin(solarAngle),
      Math.sin(Math.PI * 2 * this.worldTime) * 0.30,
    ).normalize();
    this.sunLight.position.copy(this.target).addScaledVector(this._sunDirection, 110);
    this.sunLight.target.position.copy(this.target);
    this.sunLight.target.updateMatrixWorld();

    this._sunProjection.copy(this.target).addScaledVector(this._sunDirection, 500).project(this.camera);
    const sunInView = this._sunProjection.z >= -1 && this._sunProjection.z <= 1
      && this._sunProjection.x >= -1.2 && this._sunProjection.x <= 1.2
      && this._sunProjection.y >= -1.2 && this._sunProjection.y <= 1.2;
    this.postUniforms.uSunScreenPosition.value.set(
      (this._sunProjection.x + 1) * 0.5,
      (this._sunProjection.y + 1) * 0.5,
    );
    this.postUniforms.uSunVisibility.value = sunInView ? this.twilightAmount : 0;
    this.postUniforms.uAspect.value = aspect;
  }

  requestShadowUpdate() {
    this._shadowNeedsUpdate = true;
  }

  render({ skipShadowUpdate = false, nativeSigns = true, observePass } = {}) {
    this.postUniforms.uInteriorMode.value = this.interiorCamera ? 1.0 : 0.0;
    if (this.postUniforms.uUseCoastalHaze.value && this.camera.isPerspectiveCamera && !this.interiorCamera) {
      this._updateCoastalHazeRays();
    }
    this.camera.layers.enable(1);
    this.scene.overrideMaterial = null;
    const worldBackground = this.scene.background;
    if (this.mode === "overview") this.scene.background = this.mapBackground;
    // Color and outline passes share the same geometry and sunlight.
    if (this.renderer.shadowMap.enabled && !skipShadowUpdate && (this.autoUpdateShadows || this._shadowNeedsUpdate)) {
      this.renderer.shadowMap.needsUpdate = true;
      this._shadowNeedsUpdate = false;
    }
    this.renderer.setRenderTarget(this.targets.colorTarget);
    beginVisualPolishPass({
      mode: this.visualPolish,
      twilight: this.twilightAmount,
      nightAmount: this.nightAmount,
      interior: this.interiorCamera,
      overview: this.mode === "overview",
      camera: this.camera,
    });
    try {
      this.renderer.render(this.scene, this.camera);
    } finally {
      endVisualPolishPass();
    }
    observePass?.("color", this.renderer.info.render);

    // Near keeps the silhouette ink from the color pass's depth texture.
    const normalEdges = Boolean(this.targets.normalTarget) && this.outlineStrength > 0.001 &&
      (!this.depthOnly || this.mode === "overview");
    this.postUniforms.uNormalEdges.value = normalEdges;
    if (normalEdges) {
      // Beyond the normal fade only color and depth contribute to the
      // image. Keep a small margin for the neighbouring texel samples.
      const camera = this.camera.isPerspectiveCamera
        ? this.normalCamera.copy(this.camera, false)
        : this.camera;
      if (camera === this.normalCamera) {
        camera.far = Math.min(camera.far, NORMAL_FADE_END + 2);
        camera.updateProjectionMatrix();
      }
      camera.layers.disable(1);
      this.scene.overrideMaterial = this.normalMaterial;
      this.renderer.setRenderTarget(this.targets.normalTarget);
      // Reuse the color pass transforms for the identical scene.
      this.scene.matrixWorldAutoUpdate = false;
      this.renderer.render(this.scene, camera);
      this.scene.matrixWorldAutoUpdate = true;
      this.scene.overrideMaterial = null;
      camera.layers.enable(1);
      observePass?.("normal", this.renderer.info.render);
    }

    this.scene.background = worldBackground;

    if (this.camera.isPerspectiveCamera) {
      const p = this.camera.projectionMatrix.elements;
      this.postUniforms.uProjScale.value.set(
        1 / Math.max(0.0001, p[0]),
        1 / Math.max(0.0001, p[5]),
      );
    }

    const enhanced = this.visualPolish === "enhanced";
    if (this.postUniforms.uVisualPolish) this.postUniforms.uVisualPolish.value = enhanced ? 1.0 : 0.0;
    if (enhanced && this.postUniforms.uBloomEnabled.value && this.targets.bloomA && this.targets.bloomB) {
      const { bloomA, bloomB } = this.targets;
      const bx = this._bloomTexelSize.x;
      const by = this._bloomTexelSize.y;
      this.renderer.setRenderTarget(bloomA);
      this.renderer.render(this.bloomExtractScene, this.postCamera);

      // Two-stage separable blur: tight core halo + wide atmospheric glow.
      this.bloomBlurUniforms.tInput.value = bloomA.texture;
      this.bloomBlurUniforms.uStep.value.set(bx * 1.4, 0);
      this.renderer.setRenderTarget(bloomB);
      this.renderer.render(this.bloomBlurScene, this.postCamera);

      this.bloomBlurUniforms.tInput.value = bloomB.texture;
      this.bloomBlurUniforms.uStep.value.set(0, by * 1.4);
      this.renderer.setRenderTarget(bloomA);
      this.renderer.render(this.bloomBlurScene, this.postCamera);

      this.bloomBlurUniforms.tInput.value = bloomA.texture;
      this.bloomBlurUniforms.uStep.value.set(bx * 2.5, 0);
      this.renderer.setRenderTarget(bloomB);
      this.renderer.render(this.bloomBlurScene, this.postCamera);

      this.bloomBlurUniforms.tInput.value = bloomB.texture;
      this.bloomBlurUniforms.uStep.value.set(0, by * 2.5);
      this.renderer.setRenderTarget(bloomA);
      this.renderer.render(this.bloomBlurScene, this.postCamera);
      observePass?.("bloom", this.renderer.info.render);
    }

    this.renderer.setRenderTarget(this.targets.postTarget);
    this.renderer.render(this.postScene, this.postCamera);
    observePass?.("post", this.renderer.info.render);
    if (this.targets.postTarget) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.copyScene, this.postCamera);
      observePass?.("copy", this.renderer.info.render);
    }

    if (!nativeSigns) return;

    // The scene remains pixelated; only sign glyphs are sampled at native
    // resolution. They are still geometry, using this camera and world depth.
    const previousLayerMask = this.camera.layers.mask;
    const background = this.scene.background;
    const autoClear = this.renderer.autoClear;
    const updateWorld = this.scene.matrixWorldAutoUpdate;
    this.camera.layers.set(WORLD_SIGN_LAYER);
    this.scene.background = null;
    this.renderer.autoClear = false;
    this.scene.matrixWorldAutoUpdate = false;
    const viewport = this.renderer.getDrawingBufferSize(this._worldSignBufferSize);
    setWorldSignDepth(this.targets.colorTarget.depthTexture, viewport.x, viewport.y, this.activePixelScale);
    try {
      this.renderer.render(this.scene, this.camera);
    } finally {
      setWorldSignDepth(null, 1, 1);
      this.renderer.autoClear = autoClear;
      this.scene.matrixWorldAutoUpdate = updateWorld;
      this.scene.background = background;
      this.camera.layers.mask = previousLayerMask;
    }
    observePass?.("nativeSigns", this.renderer.info.render);
  }
}
