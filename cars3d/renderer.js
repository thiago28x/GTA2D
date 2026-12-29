import * as THREE from "three";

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

    // Subtle crease edge from normal discontinuity (hood, windshield, roof, bumpers)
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

export class PixelCarRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.pixelScale = options.pixelScale ?? 3;
    this.outlineStrength = options.outlineStrength ?? 0.85;
    this.zoom = options.zoom ?? 1.0;
    this.minimumZoom = options.minimumZoom ?? 0.45;
    this.baseFrustumHalfH = options.frustumHalfH ?? 4.2;

    // Isometric camera orbit state (matches cars.png: +X down-right, +Z down-left)
    this.azimuth = options.azimuth ?? Math.PI * 0.25;
    this.elevation = options.elevation ?? Math.atan(Math.sin(Math.PI / 4));
    this.target = options.target ? options.target.clone() : new THREE.Vector3(0, 0.45, 0);
    this.distance = options.distance ?? 24;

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
    this.scene.background = new THREE.Color(options.background ?? "#737579");

    // Distance is free with an ortho camera (frustum size unchanged), so sit
    // far back that foreground ground never crosses the near plane and
    // vanishes into the background colour at wide zooms.
    const camNear = Math.max(0.1, this.distance - 140);
    const camFar = this.distance + 180;
    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, camNear, camFar);
    this._depthRange = camFar - camNear;
    // Perspective chase camera for driving (professional third-person:
    // low behind the car, horizon visible, road converging). The ortho
    // camera above stays for lots / inspection / iso views.
    this.chaseCamera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 700);
    this.chaseActive = false;
    this._orthoBackground = null;

    // Warm sun + cool purple-slate ambient fill (matching buildings3d & cars.png)
    this.hemiLight = new THREE.HemisphereLight(0xdce4ff, 0x675a8f, 0.98);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4de, 1.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 80;
    const s = 11;
    this.sunLight.shadow.camera.left = -s;
    this.sunLight.shadow.camera.right = s;
    this.sunLight.shadow.camera.top = s;
    this.sunLight.shadow.camera.bottom = -s;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.setSunAngle(options.sunAngle ?? 120, false);

    // Post-process fullscreen quad
    // DoubleSide matches DoubleSide coachwork/foliage so back-wound panels
    // are never culled in the normal pass (which lets opposing tires/interiors
    // bleed outlines through windshields, roofs, and hoods).
    this.normalMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.postUniforms = {
      tColor: { value: null },
      tDepth: { value: null },
      tNormal: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 320, 1 / 180) },
      uOutlineStrength: { value: this.outlineStrength },
      uDepthThreshold: { value: 0.256 / this._depthRange },
      uNormalThreshold: { value: 0.55 },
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

    this._setupPointerControls();
    this.resize();
    this._updateCamera();
  }

  _setupPointerControls() {
    let dragging = false;
    let dragMode = null; // "orbit" | "pan"
    let lastX = 0;
    let lastY = 0;

    const panBy = (dx, dy) => {
      const frustumHalfH = this.baseFrustumHalfH / this.zoom;
      const h = this.canvas.clientHeight || window.innerHeight;
      const scale = (2 * frustumHalfH) / Math.max(1, h);
      const cosA = Math.cos(this.azimuth);
      const sinA = Math.sin(this.azimuth);
      const cosE = Math.cos(this.elevation);
      const sinE = Math.sin(this.elevation);
      const rightX = cosA, rightZ = -sinA;
      const upX = -sinE * sinA, upY = cosE, upZ = -sinE * cosA;
      this.target.x += (-dx * rightX + dy * upX) * scale;
      this.target.y += dy * upY * scale;
      this.target.z += (-dx * rightZ + dy * upZ) * scale;
    };

    // Normal mouse-wheel zoom: normalize line/page deltas to pixels and use an
    // exponential factor so every device zooms at roughly the same rate. Ctrl
    // (trackpad pinch) gets a higher sensitivity so pinching still feels right.
    const zoomBy = (delta, pinch = false) => {
      const step = Math.max(-200, Math.min(200, delta));
      const factor = Math.exp(-step * (pinch ? 0.01 : 0.0015));
      this.zoom = Math.max(this.minimumZoom, Math.min(3.5, this.zoom * factor));
    };

    // Suppress the browser's middle-click autoscroll and the context menu so
    // middle/right-drag can pan unobstructed.
    this.canvas.addEventListener("mousedown", (e) => {
      if (e.button === 1) e.preventDefault();
    });
    this.canvas.addEventListener("auxclick", (e) => {
      if (e.button === 1) e.preventDefault();
    });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.button === 0) {
        // Left button orbits, except with Shift held (pan).
        dragMode = e.shiftKey ? "pan" : "orbit";
      } else if (e.button === 1 || e.button === 2) {
        // Middle or right button pans (standard 3-button mouse convention).
        e.preventDefault();
        dragMode = "pan";
      } else {
        return; // ignore any other buttons
      }
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic / inactive pointers have nothing to capture.
      }
      this.canvas.style.cursor = dragMode === "pan" ? "move" : "grabbing";
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (!dragging || !dragMode) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (dragMode === "pan") {
        panBy(dx, dy);
      } else {
        this.azimuth -= dx * 0.008;
        this.elevation = Math.max(0.03, Math.min(1.28, this.elevation + dy * 0.006));
      }
      this._updateCamera();
      this.render();
    });

    const endDrag = () => {
      dragging = false;
      dragMode = null;
      this.canvas.style.cursor = "";
    };
    this.canvas.addEventListener("pointerup", endDrag);
    this.canvas.addEventListener("pointercancel", endDrag);

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        // Wheel always zooms (normal mouse behaviour). Trackpad pinch arrives
        // as ctrl+wheel and is zoomed too, just with a higher sensitivity.
        const h = this.canvas.clientHeight || window.innerHeight;
        const deltaY = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h : 1);
        if (deltaY !== 0) zoomBy(deltaY, e.ctrlKey || e.metaKey);
        this._updateCamera();
        this.render();
      },
      { passive: false }
    );
  }

  setPixelScale(scale) {
    this.pixelScale = Math.max(1, Math.min(6, Math.round(scale)));
    this.resize();
    this.render();
  }

  setOutlineStrength(strength) {
    this.outlineStrength = strength;
    this.postUniforms.uOutlineStrength.value = strength;
    this.render();
  }

  setFocus(targetVec, zoom = 1.0) {
    this.target.copy(targetVec);
    this.zoom = zoom;
    this._updateCamera();
    this.render();
  }

  setChaseCamera(position, lookAt, fov = 62) {
    if (!this.chaseActive) {
      this.chaseActive = true;
      this._orthoBackground = this.scene.background;
      this.scene.background = new THREE.Color("#8fc3e8"); // sky at horizon
    }
    this.chaseCamera.position.set(position.x, position.y, position.z);
    this.chaseCamera.lookAt(lookAt.x, lookAt.y, lookAt.z);
    if (Math.abs(this.chaseCamera.fov - fov) > 0.01) {
      this.chaseCamera.fov = fov;
      this.chaseCamera.updateProjectionMatrix();
    }
    // Keep sun/shadows centred on the car, not the old orbit target.
    this.target.copy(lookAt);
    this._positionSun();
  }

  clearChaseCamera() {
    if (!this.chaseActive) return;
    this.chaseActive = false;
    if (this._orthoBackground) this.scene.background = this._orthoBackground;
    this._updateCamera();
  }

  snapIso(quadrant = 0) {
    this.azimuth = Math.PI * 0.25 + quadrant * (Math.PI * 0.5);
    this.elevation = Math.atan(Math.sin(Math.PI / 4));
    this._updateCamera();
    this.render();
  }

  setSunAngle(deg, shouldRender = true) {
    const rad = (deg * Math.PI) / 180;
    this._sunOffset = new THREE.Vector3(Math.cos(rad) * 14, 19, Math.sin(rad) * 14);
    this._positionSun();
    if (shouldRender) this.render();
  }

  // Keep the shadow camera centred on the camera target so car shadows stay
  // crisp wherever you pan/drive (the 10x lot + test track reach far past the
  // original ±42-unit shadow box around the origin).
  _positionSun() {
    if (!this.sunLight || !this._sunOffset) return;
    this.sunLight.position.copy(this.target).add(this._sunOffset);
    this.sunLight.target.position.copy(this.target);
    this.sunLight.target.updateMatrixWorld();
  }

  _updateCamera() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    const frustumHalfH = this.baseFrustumHalfH / this.zoom;

    this.camera.left = -frustumHalfH * aspect;
    this.camera.right = frustumHalfH * aspect;
    this.camera.top = frustumHalfH;
    this.camera.bottom = -frustumHalfH;
    this.camera.updateProjectionMatrix();

    this.chaseCamera.aspect = aspect;
    this.chaseCamera.updateProjectionMatrix();
    const cosE = Math.cos(this.elevation);
    const x = this.target.x + this.distance * cosE * Math.sin(this.azimuth);
    const y = this.target.y + this.distance * Math.sin(this.elevation);
    const z = this.target.z + this.distance * cosE * Math.cos(this.azimuth);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target);
    this._positionSun();
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);

    this.renderer.setSize(w, h, false);

    const lowW = Math.max(64, Math.floor(w / this.pixelScale));
    const lowH = Math.max(64, Math.floor(h / this.pixelScale));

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

  render() {
    // Depth-outline threshold must scale with the world size of a pixel:
    // on flat ground the view-depth change between vertically adjacent
    // low-res pixels grows as you zoom out, and past a fixed threshold
    // every ground pixel reads as an "edge" and gets inked black.
    if (this.colorTarget) {
      const halfH = this.baseFrustumHalfH / this.zoom;
      const groundStep =
        ((2 * halfH) / Math.max(1, this.colorTarget.height)) *
        (Math.cos(this.elevation) / Math.max(0.05, Math.sin(this.elevation)));
      this.postUniforms.uDepthThreshold.value = this.chaseActive
        // Perspective depth is nonlinear: tiny threshold near the car,
        // far ground differences stay below it.
        ? 0.00035
        : Math.max(0.256, groundStep * 3) / this._depthRange;
    }
    const activeCamera = this.chaseActive ? this.chaseCamera : this.camera;

    this.scene.overrideMaterial = null;
    this.renderer.setRenderTarget(this.colorTarget);
    this.renderer.render(this.scene, activeCamera);

    this.scene.overrideMaterial = this.normalMaterial;
    this.renderer.setRenderTarget(this.normalTarget);
    this.renderer.render(this.scene, activeCamera);
    this.scene.overrideMaterial = null;

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
