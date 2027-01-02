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
  uniform float uTwilight;
  uniform float uNightAmount;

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
    vec3 base = linearToSRGB(texture2D(tColor, vUv).rgb);

    float luminance = dot(base, vec3(0.2126, 0.7152, 0.0722));
    base = mix(vec3(luminance), base, 1.0 + uTwilight * 0.15);
    base = (base - 0.5) * (1.0 + uTwilight * 0.04) + 0.5;

    vec3 nightGrade = base * vec3(0.66, 0.72, 0.86);
    base = mix(base, nightGrade, uNightAmount * 0.55);
    vec3 sunsetGrade = base * vec3(1.12, 0.84, 0.72) + vec3(0.03, 0.005, 0.0);
    base = mix(base, sunsetGrade, uTwilight * 0.30);

    if (uOutlineStrength <= 0.001) {
      gl_FragColor = vec4(base, 1.0);
      return;
    }

    float dC = readDepth(vUv);
    float dL = readDepth(vUv + vec2(-uTexelSize.x, 0.0));
    float dR = readDepth(vUv + vec2( uTexelSize.x, 0.0));
    float dU = readDepth(vUv + vec2(0.0,  uTexelSize.y));
    float dD = readDepth(vUv + vec2(0.0, -uTexelSize.y));

    float depthDiff = 0.0;
    depthDiff = max(depthDiff, max(0.0, dL - dC));
    depthDiff = max(depthDiff, max(0.0, dR - dC));
    depthDiff = max(depthDiff, max(0.0, dU - dC));
    depthDiff = max(depthDiff, max(0.0, dD - dC));
    float depthEdge = step(uDepthThreshold, depthDiff);

    vec3 nC = readNormal(vUv);
    vec3 nR = readNormal(vUv + vec2( uTexelSize.x, 0.0));
    vec3 nU = readNormal(vUv + vec2(0.0,  uTexelSize.y));
    float nDiff = max(length(nC - nR), length(nC - nU));
    float normalEdge = step(uNormalThreshold, nDiff);

    float edge = clamp(max(depthEdge, normalEdge * 0.30), 0.0, 1.0) * uOutlineStrength;
    vec3 inkColor = mix(uOutlineColor, base * 0.38, 0.22);
    gl_FragColor = vec4(mix(base, inkColor, edge), 1.0);
  }
`;

// Studio only: neutral material inspection without changing Three's shared shader chunks.
export class PixelNpcRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.pixelScale = options.pixelScale ?? 2;
    this.outlineStrength = options.outlineStrength ?? 0.24;
    this.zoom = options.zoom ?? 1.0;
    this.baseFrustumHalfH = options.frustumHalfH ?? 3.6;

    this.azimuth = options.azimuth ?? Math.PI * 0.22;
    this.elevation = options.elevation ?? Math.atan(Math.sin(Math.PI / 4));
    this.target = options.target ? options.target.clone() : new THREE.Vector3(0, 0.85, 0);
    this.distance = options.distance ?? 26;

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
    this.scene.background = new THREE.Color(options.background ?? "#5da846");
    this.coastalBackground = this.scene.background.getHex();
    this.conceptLook = false;

    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);

    this.hemiLight = new THREE.HemisphereLight(0xfffaf1, 0xd6cdbd, 1.82);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff2dd, 1.48);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const s = 18;
    this.sunLight.shadow.camera.left = -s;
    this.sunLight.shadow.camera.right = s;
    this.sunLight.shadow.camera.top = s;
    this.sunLight.shadow.camera.bottom = -s;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.normalMaterial = new THREE.MeshNormalMaterial();
    this.viewMode = options.viewMode ?? "solid";
    this._viewOverlays = [];
    this._flatNormalMaterial = new THREE.MeshNormalMaterial({ flatShading: true });
    this._edgeMaterial = new THREE.LineBasicMaterial({ color: 0xffd23f });
    this._vertexMaterial = new THREE.PointsMaterial({ color: 0xff3860, size: 3, sizeAttenuation: false });
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.postUniforms = {
      tColor: { value: null },
      tDepth: { value: null },
      tNormal: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 320, 1 / 180) },
      uOutlineStrength: { value: this.outlineStrength },
      uDepthThreshold: { value: 0.0022 },
      uNormalThreshold: { value: 0.68 },
      uOutlineColor: { value: new THREE.Color("#39312d") },
      uTwilight: { value: 0 },
      uNightAmount: { value: 0 },
    };

    const postMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: this.postUniforms,
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));

    this.colorTarget = null;
    this.normalTarget = null;

    this.setSunAngle(options.sunAngle ?? 130, false);
    this.setLightingPreset("noon", false);
    this._setupPointerControls();
    this.resize();
    this._updateCamera();
  }

  _setupPointerControls() {
    let owner = null;
    let panning = false;
    let lastX = 0;
    let lastY = 0;

    this.canvas.addEventListener("pointerdown", (e) => {
      if (owner !== null) return;
      if (e.button === 1) panning = true;
      else if (e.button === 0) panning = false;
      else return;
      owner = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
      if (panning) e.preventDefault();
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (owner !== e.pointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (panning) {
        this._panBy(dx, dy);
      } else {
        this.azimuth -= dx * 0.008;
        this.elevation = Math.max(0.16, Math.min(1.28, this.elevation + dy * 0.006));
        this._updateCamera();
      }
    });

    // Middle-button press also starts browser autoscroll on mousedown; suppress it.
    this.canvas.addEventListener("mousedown", (e) => {
      if (e.button === 1) e.preventDefault();
    });

    const endDrag = (e) => {
      if (owner === e.pointerId) owner = null;
    };
    this.canvas.addEventListener("pointerup", endDrag);
    this.canvas.addEventListener("pointercancel", endDrag);
    this.canvas.addEventListener("lostpointercapture", endDrag);

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.92 : 1.08;
        this.zoom = Math.max(0.35, Math.min(3.4, this.zoom * factor));
        this._updateCamera();
      },
      { passive: false }
    );
  }

  // Grab-pan along the camera's screen plane: content follows the cursor.
  // World-per-pixel comes from the orthographic frustum, so pan speed tracks zoom.
  _panBy(dx, dy) {
    const h = this.canvas.clientHeight || window.innerHeight;
    const worldPerPixel = (2 * (this.baseFrustumHalfH / this.zoom)) / Math.max(1, h);
    this.camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.target
      .addScaledVector(right, -dx * worldPerPixel)
      .addScaledVector(up, dy * worldPerPixel);
    this.sunLight.target.position.copy(this.target);
    this.sunLight.target.updateMatrixWorld();
    this.setSunAngle(this.sunAngle);
    this._updateCamera();
  }

  setPixelScale(scale) {
    const next = Math.max(1, Math.min(6, Math.round(scale)));
    if (next === this.pixelScale) return;
    this.pixelScale = next;
    this.resize();
  }

  setOutlineStrength(strength) {
    this.outlineStrength = strength;
    this.postUniforms.uOutlineStrength.value = strength;
    this.onInvalidate?.();
  }

  setFocus(targetVec, zoom = 1.0, baseFrustumHalfH = null, orbit = null) {
    if (orbit) {
      this.azimuth = orbit.azimuth;
      this.elevation = orbit.elevation;
    }
    this.target.copy(targetVec);
    this.zoom = zoom;
    if (baseFrustumHalfH != null) {
      this.baseFrustumHalfH = baseFrustumHalfH;
    }
    this.sunLight.target.position.copy(this.target);
    this.sunLight.target.updateMatrixWorld();
    this.setSunAngle(this.sunAngle);
    this._updateCamera();
  }

  snapIso(quadrant = 0) {
    this.azimuth = Math.PI * 0.25 + quadrant * (Math.PI * 0.5);
    this.elevation = Math.atan(Math.sin(Math.PI / 4));
    this._updateCamera();
  }

  setSunAngle(deg) {
    this.sunAngle = deg;
    const rad = (deg * Math.PI) / 180;
    this.sunLight.position.set(
      this.target.x + Math.cos(rad) * 16,
      this.conceptLook ? this.target.y + 14 : 22,
      this.target.z + Math.sin(rad) * 16
    );
    this.onInvalidate?.();
  }

  setConceptLook(enabled) {
    if (this.conceptLook === enabled) return;
    this.conceptLook = enabled;
    const s = enabled ? 2.6 : 18;
    const shadow = this.sunLight.shadow;
    Object.assign(shadow.camera, { left:-s, right:s, top:s, bottom:-s });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = enabled ? -.00013 : -.0005;
    shadow.normalBias = enabled ? .0035 : .025;
    this.scene.background.setHex(enabled ? 0xc6c1b5 : this.coastalBackground);
    this.postUniforms.uDepthThreshold.value = enabled ? .00048 : .0022;
    this.postUniforms.uNormalThreshold.value = enabled ? .40 : .68;
    this.setLightingPreset(this.lightingPreset);
    this.setSunAngle(this.sunAngle);
  }

  setLightingPreset(preset = "noon") {
    this.lightingPreset = preset;
    if (preset === "sunset") {
      this.sunLight.color.setHex(0xffa96b);
      this.sunLight.intensity = 1.85;
      this.hemiLight.color.setHex(0xffd0b0);
      this.hemiLight.groundColor.setHex(0x9c8280);
      this.hemiLight.intensity = 0.92;
      this.postUniforms.uTwilight.value = 0.85;
      this.postUniforms.uNightAmount.value = 0.08;
    } else if (preset === "night") {
      this.sunLight.color.setHex(0x88a8ff);
      this.sunLight.intensity = 0.95;
      this.hemiLight.color.setHex(0x6c80c4);
      this.hemiLight.groundColor.setHex(0x484d5c);
      this.hemiLight.intensity = 0.82;
      this.postUniforms.uTwilight.value = 0.0;
      this.postUniforms.uNightAmount.value = 0.82;
    } else if (this.conceptLook) {
      this.sunLight.color.setHex(0xffeee0);
      this.sunLight.intensity = 1.71;
      this.hemiLight.color.setHex(0xfffbf4);
      this.hemiLight.groundColor.setHex(0xb9afa4);
      this.hemiLight.intensity = 1.69;
      this.postUniforms.uTwilight.value = 0;
      this.postUniforms.uNightAmount.value = 0;
    } else {
      this.sunLight.color.setHex(0xfff2dd);
      this.sunLight.intensity = 1.48;
      this.hemiLight.color.setHex(0xfffaf1);
      this.hemiLight.groundColor.setHex(0xd6cdbd);
      this.hemiLight.intensity = 1.82;
      this.postUniforms.uTwilight.value = 0.0;
      this.postUniforms.uNightAmount.value = 0.0;
    }
    this.onInvalidate?.();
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

    const cosE = Math.cos(this.elevation);
    this.camera.position.set(
      this.target.x + this.distance * cosE * Math.sin(this.azimuth),
      this.target.y + this.distance * Math.sin(this.elevation),
      this.target.z + this.distance * cosE * Math.cos(this.azimuth)
    );
    this.camera.lookAt(this.target);
    this.onInvalidate?.();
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

  setViewMode(mode) {
    if (!["solid", "faces", "edges", "vertices"].includes(mode) || mode === this.viewMode) return;
    this._clearViewOverlays();
    this.viewMode = mode;
    this._syncViewOverlays();
    this.onInvalidate?.();
  }

  _clearViewOverlays() {
    for (const overlay of this._viewOverlays) {
      overlay.parent?.remove(overlay);
      // Points share the mesh geometry; only edge geometry is owned here.
      if (overlay.isLineSegments) overlay.geometry.dispose();
    }
    this._viewOverlays = [];
  }

  // Edges/vertices are child overlays inheriting each mesh's transform.
  // Re-synced every frame so meshes rebuilt while a mode is active pick it up.
  _syncViewOverlays() {
    if (this.viewMode !== "edges" && this.viewMode !== "vertices") return;
    const meshes = [];
    this.scene.traverse((obj) => {
      if (obj.isMesh && obj.geometry?.attributes?.position) meshes.push(obj);
    });
    const found = [];
    for (const mesh of meshes) {
      const existing = mesh.children.find((c) => c.userData.isViewOverlay);
      if (existing) {
        found.push(existing);
        continue;
      }
      const overlay = this.viewMode === "edges"
        ? new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), this._edgeMaterial)
        : new THREE.Points(mesh.geometry, this._vertexMaterial);
      overlay.userData.isViewOverlay = true;
      overlay.frustumCulled = false;
      mesh.add(overlay);
      found.push(overlay);
    }
    // Rebuilt meshes drop their old overlays with them; keep only live ones.
    this._viewOverlays = found;
  }

  render() {
    this._syncViewOverlays();
    this.scene.overrideMaterial = this.viewMode === "faces" ? this._flatNormalMaterial : null;
    this.renderer.setRenderTarget(this.colorTarget);
    this.renderer.render(this.scene, this.camera);

    // The zero-outline shader returns before any normal/depth edge sample.
    if (this.outlineStrength > .001) {
      // Overlays must not leak into the normal pass as fake surface edges.
      for (const overlay of this._viewOverlays) overlay.visible = false;
      this.scene.overrideMaterial = this.normalMaterial;
      this.renderer.setRenderTarget(this.normalTarget);
      this.renderer.render(this.scene, this.camera);
      this.scene.overrideMaterial = null;
      for (const overlay of this._viewOverlays) overlay.visible = true;
    }

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
