import * as THREE from "three";
import { WORLD_SIGN_LAYER } from "./world-sign.js";
import { createStudioDrawQueue } from "./studio-draw-queue.js";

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
  uniform vec2 uTexelSize;
  uniform float uOutlineStrength;
  uniform float uDepthThreshold;
  uniform float uNormalThreshold;
  uniform vec3 uOutlineColor;

  varying vec2 vUv;

  float readDepth(vec2 uv) {
    return texture2D(tDepth, uv).r;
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

  void main() {
    vec3 baseLinear = texture2D(tColor, vUv).rgb;
    vec3 base = linearToSRGB(baseLinear);

    if (uOutlineStrength <= 0.001) {
      gl_FragColor = vec4(base, 1.0);
      return;
    }

    float dC = readDepth(vUv);
    float dL = readDepth(vUv + vec2(-uTexelSize.x, 0.0));
    float dR = readDepth(vUv + vec2( uTexelSize.x, 0.0));
    float dU = readDepth(vUv + vec2(0.0,  uTexelSize.y));
    float dD = readDepth(vUv + vec2(0.0, -uTexelSize.y));

    // Only outline the closer pixel (prevents double-thick 2px outlines)
    float depthDiff = 0.0;
    depthDiff = max(depthDiff, max(0.0, dL - dC));
    depthDiff = max(depthDiff, max(0.0, dR - dC));
    depthDiff = max(depthDiff, max(0.0, dU - dC));
    depthDiff = max(depthDiff, max(0.0, dD - dC));
    float depthEdge = step(uDepthThreshold, depthDiff);

    // Subtle crease edge from normal discontinuity (roof eaves, wall corners)
    vec3 nC = readNormal(vUv);
    vec3 nR = readNormal(vUv + vec2( uTexelSize.x, 0.0));
    vec3 nU = readNormal(vUv + vec2(0.0,  uTexelSize.y));

    float nDiff = max(length(nC - nR), length(nC - nU));
    float normalEdge = step(uNormalThreshold, nDiff);

    // Combine: crisp silhouette outline + softer interior crease
    float edge = clamp(max(depthEdge, normalEdge * 0.42), 0.0, 1.0) * uOutlineStrength;

    // Darken toward deep ink-slate (tinted slightly by base color for cozy pixel art look)
    vec3 inkColor = mix(uOutlineColor, base * 0.22, 0.22);
    vec3 finalRgb = mix(base, inkColor, edge);

    gl_FragColor = vec4(finalRgb, 1.0);
  }
`;

export class PixelBuildingRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.pixelScale = 3;
    this.outlineStrength = 0.85;
    this.zoom = 1.0;
    this.maxZoom = 3.5;

    // Isometric camera orbit state (matches Ref #6 angle: +X down-right, +Z down-left)
    this.azimuth = Math.PI * 0.25; // 45 deg
    this.elevation = Math.atan(Math.sin(Math.PI / 4)); // ~35.26 deg true isometric
    this.target = new THREE.Vector3(0, 1.1, 0);
    this.distance = 22;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#303030");

    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 80);
    this.camera.layers.enable(WORLD_SIGN_LAYER);

    // Warm sun + cool purple-slate ambient fill (matching the reference palette)
    this.hemiLight = new THREE.HemisphereLight(0xdce4ff, 0x675a8f, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4de, 1.65);
    this.sunLight.position.set(12, 19, 10);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 45;
    const s = 12;
    this.sunLight.shadow.camera.left = -s;
    this.sunLight.shadow.camera.right = s;
    this.sunLight.shadow.camera.top = s;
    this.sunLight.shadow.camera.bottom = -s;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);

    // Post-process fullscreen quad
    this.normalMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.postUniforms = {
      tColor: { value: null },
      tDepth: { value: null },
      tNormal: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 320, 1 / 180) },
      uOutlineStrength: { value: this.outlineStrength },
      uDepthThreshold: { value: 0.0045 },
      uNormalThreshold: { value: 0.65 },
      uOutlineColor: { value: new THREE.Color("#1b1926") },
    };

    const postGeo = new THREE.PlaneGeometry(2, 2);
    const postMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: this.postUniforms,
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(postGeo, postMat));

    this.colorTarget = null;
    this.normalTarget = null;
    this.drawQueue = createStudioDrawQueue({
      requestFrame: fn => requestAnimationFrame(fn), cancelFrame: id => cancelAnimationFrame(id),
      draw: () => this._renderNow(), visible: !document.hidden,
    });
    document.addEventListener("visibilitychange", () => this.drawQueue.setVisible(!document.hidden));

    this._setupPointerControls();
    this.resize();
    this._updateCamera();
  }

  _setupPointerControls() {
    let dragMode = null;
    let pointerId = null;
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    let lastX = 0;
    let lastY = 0;

    this.canvas.addEventListener("pointerdown", (e) => {
      if (pointerId !== null) return;
      if (e.button === 0 && !e.shiftKey) {
        dragMode = "orbit";
      } else if ([0, 1, 2].includes(e.button)) {
        dragMode = "pan";
      } else {
        return;
      }
      e.preventDefault();
      pointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (pointerId !== e.pointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (dragMode === "orbit") {
        this.azimuth -= dx * 0.008;
        this.elevation = Math.max(0.22, Math.min(1.25, this.elevation + dy * 0.006));
      } else {
        this.onPan?.();
        this.camera.updateMatrixWorld();
        const unitsPerPixel =
          (this.camera.top - this.camera.bottom) /
          Math.max(1, this.canvas.clientHeight || window.innerHeight);
        const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
        // Keep the orbit pivot on the same horizontal plane while panning.
        const up = new THREE.Vector3(-Math.sin(this.azimuth), 0, -Math.cos(this.azimuth))
          .divideScalar(Math.sin(this.elevation));
        this.target
          .addScaledVector(right, -dx * unitsPerPixel)
          .addScaledVector(up, dy * unitsPerPixel);
      }
      this._updateCamera();
      this.render();
    });

    const endDrag = (e) => {
      if (pointerId !== e.pointerId) return;
      pointerId = null;
      dragMode = null;
    };
    this.canvas.addEventListener("pointerup", endDrag);
    this.canvas.addEventListener("pointercancel", endDrag);
    this.canvas.addEventListener("lostpointercapture", endDrag);

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 800 : 1);
        const factor = Math.exp(-Math.max(-200, Math.min(200, delta)) * (e.ctrlKey ? 0.01 : 0.0015));
        this.zoom = Math.max(.05, Math.min(this.maxZoom, this.zoom * factor));
        this._updateCamera();
        this.render();
      },
      { passive: false }
    );
  }

  /** Set the camera zoom and target for the current model. */
  setView(zoom, targetY, targetX = 0, targetZ = 0) {
    this.zoom = zoom;
    this.target.set(targetX, targetY, targetZ);
    this._updateCamera();
    this.render();
  }

  setPixelScale(scale) {
    const next = Math.max(1, Math.min(6, Math.round(scale)));
    if (next === this.pixelScale) return;
    this.pixelScale = next;
    this.resize();
    this.render();
  }

  setOutlineStrength(strength) {
    this.outlineStrength = strength;
    this.postUniforms.uOutlineStrength.value = strength;
    this.render();
  }

  snapIso(quadrant = 0, zoom = 1) {
    this.azimuth = Math.PI * 0.25 + quadrant * (Math.PI * 0.5);
    this.elevation = Math.atan(Math.sin(Math.PI / 4));
    this.zoom = zoom;
    this._updateCamera();
    this.render();
  }

  setSunAngle(deg) {
    const rad = (deg * Math.PI) / 180;
    this.sunLight.position.set(Math.cos(rad) * 14, 18, Math.sin(rad) * 14);
    this.render();
  }

  _updateCamera() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    const frustumHalfH = 5.8 / this.zoom;

    this.camera.left = -frustumHalfH * aspect;
    this.camera.right = frustumHalfH * aspect;
    this.camera.top = frustumHalfH;
    this.camera.bottom = -frustumHalfH;
    const distance = Math.max(this.distance, frustumHalfH * 1.2);
    this.camera.far = Math.max(80, distance + frustumHalfH * 1.4);
    this.camera.updateProjectionMatrix();

    const cosE = Math.cos(this.elevation);
    const x = this.target.x + distance * cosE * Math.sin(this.azimuth);
    const y = this.target.y + distance * Math.sin(this.elevation);
    const z = this.target.z + distance * cosE * Math.cos(this.azimuth);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target);
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);

    if (w !== this.outputWidth || h !== this.outputHeight) {
      this.renderer.setSize(w, h, false);
      this.outputWidth = w;
      this.outputHeight = h;
    }

    const lowW = Math.max(64, Math.floor(w / this.pixelScale));
    const lowH = Math.max(64, Math.floor(h / this.pixelScale));

    if (this.colorTarget?.width === lowW && this.colorTarget?.height === lowH && this.normalTarget) {
      this._updateCamera();
      return;
    }
    if (this.colorTarget) this.colorTarget.dispose();
    if (this.normalTarget) this.normalTarget.dispose();

    const depthTex = new THREE.DepthTexture(lowW, lowH);
    depthTex.type = THREE.UnsignedShortType;
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;

    this.colorTarget = new THREE.WebGLRenderTarget(lowW, lowH, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      depthTexture: depthTex,
    });

    this.normalTarget = new THREE.WebGLRenderTarget(lowW, lowH, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
    });

    this.postUniforms.tColor.value = this.colorTarget.texture;
    this.postUniforms.tDepth.value = depthTex;
    this.postUniforms.tNormal.value = this.normalTarget.texture;
    this.postUniforms.uTexelSize.value.set(1 / lowW, 1 / lowH);

    this._updateCamera();
  }

  render() { this.drawQueue.request(); }
  setContinuous(active) { this.drawQueue.setContinuous(active); }
  renderNow() { this.drawQueue.flush(true); }

  _renderNow() {
    // 1. Render main shaded color + depth at low pixel resolution
    this.camera.layers.enable(1);
    this.scene.overrideMaterial = null;
    this.renderer.setRenderTarget(this.colorTarget);
    this.renderer.render(this.scene, this.camera);

    // 2. Render normals at low pixel resolution for crisp crease outlines
    // The shader bypasses its outline samples at zero.
    if (this.outlineStrength > .001) {
      this.camera.layers.disable(1);
      this.scene.overrideMaterial = this.normalMaterial;
      this.renderer.setRenderTarget(this.normalTarget);
      this.renderer.render(this.scene, this.camera);
      this.scene.overrideMaterial = null;
      this.camera.layers.enable(1);
    }

    // 3. Composite pixel-art image + outlines onto full canvas
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
    this.onAfterRender?.(this.camera);
  }
}
