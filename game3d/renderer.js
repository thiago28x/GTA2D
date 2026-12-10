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
    vec3 base = linearToSRGB(texture2D(tColor, vUv).rgb);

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

    float edge = clamp(max(depthEdge, normalEdge * 0.38), 0.0, 1.0) * uOutlineStrength;
    vec3 inkColor = mix(uOutlineColor, base * 0.22, 0.22);
    gl_FragColor = vec4(mix(base, inkColor, edge), 1.0);
  }
`;

export class PixelGameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.pixelScale = 3;
    this.outlineStrength = 0.8;

    // Camera modes: "follow" (cozy close-up isometric driving) | "overview" (full island map view)
    this.mode = "follow";
    this.azimuth = Math.PI * 0.25;
    this.elevation = Math.atan(Math.sin(Math.PI / 4));
    this.zoom = 1.0;
    this.target = new THREE.Vector3(0, 0.5, 0);
    this.desiredTarget = new THREE.Vector3(0, 0.5, 0);
    this.distance = 140;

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
    this.scene.background = new THREE.Color("#2c9ea3");

    this.camera = new THREE.OrthographicCamera(-20, 20, 20, -20, 0.5, 420);

    // Sunny coastal lighting + cool purple-slate ambient shadows
    this.hemiLight = new THREE.HemisphereLight(0xdce6ff, 0x665a8f, 0.96);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4de, 1.65);
    this.sunLight.position.set(45, 72, 36);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    const s = 48;
    this.sunLight.shadow.camera.left = -s;
    this.sunLight.shadow.camera.right = s;
    this.sunLight.shadow.camera.top = s;
    this.sunLight.shadow.camera.bottom = -s;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Post-processing pixelation + outline quad
    this.normalMaterial = new THREE.MeshNormalMaterial();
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
      uOutlineColor: { value: new THREE.Color("#1b1926") },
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

    this._setupPointerControls();
    this.resize();
  }

  _setupPointerControls() {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    this.canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      this.azimuth -= dx * 0.006;
      this.elevation = Math.max(0.28, Math.min(1.28, this.elevation + dy * 0.005));
    });

    const end = () => {
      dragging = false;
    };
    this.canvas.addEventListener("pointerup", end);
    this.canvas.addEventListener("pointercancel", end);

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.9 : 1.1;
        this.zoom = Math.max(0.35, Math.min(2.2, this.zoom * factor));
      },
      { passive: false }
    );
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === "overview") {
      this.azimuth = 0.08; // View long east-west island horizontally just like reference image!
      this.elevation = 0.72;
      this.zoom = 1.0;
      this.postUniforms.uDepthThreshold.value = 0.0038;
      // Expand shadow frustum to cover the whole island in overview mode
      const s = 145;
      this.sunLight.shadow.camera.left = -s;
      this.sunLight.shadow.camera.right = s;
      this.sunLight.shadow.camera.top = s;
      this.sunLight.shadow.camera.bottom = -s;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    } else {
      this.azimuth = Math.PI * 0.25;
      this.elevation = Math.atan(Math.sin(Math.PI / 4));
      this.zoom = 1.0;
      this.postUniforms.uDepthThreshold.value = 0.0022;
      const s = 48;
      this.sunLight.shadow.camera.left = -s;
      this.sunLight.shadow.camera.right = s;
      this.sunLight.shadow.camera.top = s;
      this.sunLight.shadow.camera.bottom = -s;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }
  }

  setPixelScale(scale) {
    this.pixelScale = Math.max(1, Math.min(5, Math.round(scale)));
    this.resize();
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
  }

  updateCamera(carX, carZ, dt) {
    if (this.mode === "overview") {
      this.desiredTarget.set(0, 0, 2);
    } else {
      this.desiredTarget.set(carX, 0.6, carZ);
    }

    const lerpAmt = 1 - Math.exp(-8 * dt);
    this.target.lerp(this.desiredTarget, lerpAmt);

    // Move shadow light with target so shadows stay crisp across the entire 250m island
    this.sunLight.position.set(this.target.x + 45, 72, this.target.z + 36);
    this.sunLight.target.position.copy(this.target);
    this.sunLight.target.updateMatrixWorld();

    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);

    const baseHalfH = this.mode === "overview" ? 96 : 16.5;
    const frustumHalfH = baseHalfH / this.zoom;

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
  }

  render() {
    this.scene.overrideMaterial = null;
    this.renderer.setRenderTarget(this.colorTarget);
    this.renderer.render(this.scene, this.camera);

    this.scene.overrideMaterial = this.normalMaterial;
    this.renderer.setRenderTarget(this.normalTarget);
    this.renderer.render(this.scene, this.camera);
    this.scene.overrideMaterial = null;

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
