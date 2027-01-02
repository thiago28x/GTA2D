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

    // Use curvature as well as signed depth: a sloped surface or grid line
    // isn't a silhouette. Keep the stroke on the nearer side of the edge.
    float farDelta = max(max(dL,dR),max(dU,dD)) - dC;
    float bend = max(dL + dR, dU + dD) - 2.0 * dC;
    float depthEdge = smoothstep(uDepthThreshold, uDepthThreshold * 3.2,
      min(farDelta, bend));
    vec3 nC = readNormal(vUv);
    vec3 nR = readNormal(vUv + vec2(uTexelSize.x, 0.0));
    vec3 nU = readNormal(vUv + vec2(0.0, uTexelSize.y));
    float crease = smoothstep(uNormalThreshold, 1.0, max(length(nC - nR), length(nC - nU)));
    float edge = max(depthEdge, crease * 0.24) * uOutlineStrength;
    vec3 ink = base * vec3(0.44, 0.40, 0.43) + vec3(0.050, 0.040, 0.045);
    gl_FragColor = vec4(mix(base, ink, edge), 1.0);
  }
`;

// One render profile for every preview. Lighting buttons change only the
// palette of this rig, not the stage, pixel scale, outline or render path.
export const NPC_STUDIO_LOOK = Object.freeze({
  pixelScale: 1, outlineStrength: .38, sunAngle: 105,
  azimuth: -.55, elevation: .23,
});

const STUDIO_LIGHTS = {
  noon: { key: 0xffeee2, keyPower: 1.46, sky: 0xfff9f2, bounce: 0xc9bcb2, fill: 0xe2e6f4, fillPower: .31, ambient: 1.48 },
  sunset: { key: 0xffb482, keyPower: 1.61, sky: 0xffd6bd, bounce: 0xa58a83, fill: 0xb9bdd7, fillPower: .24, ambient: 1.26 },
  night: { key: 0xa6bdf4, keyPower: .95, sky: 0xaab4d8, bounce: 0x757188, fill: 0xdfb9d2, fillPower: .23, ambient: .99 },
};

function makeStudioFloor(backdrop) {
  const groundFocus = { value: new THREE.Vector2() };
  const visibleSpan = { value: 1 };
  const fadeColor = { value: backdrop };
  const mat = new THREE.MeshLambertMaterial({ color: "#dbd5c9" });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { groundFocus, visibleSpan, fadeColor });
    shader.vertexShader = "varying vec2 vCeramic;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvCeramic = (modelMatrix * vec4(position, 1.0)).xz;",
    );
    shader.fragmentShader = "varying vec2 vCeramic;\nuniform vec2 groundFocus;\nuniform float visibleSpan;\nuniform vec3 fadeColor;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      vec2 cell = (vCeramic + vec2(.08, .04)) / .32;
      vec2 seam = min(fract(cell), 1.0 - fract(cell));
      vec2 aa = max(fwidth(cell), vec2(.002));
      vec2 tile = smoothstep(vec2(.004), vec2(.004) + aa, seam);
      float d = length(vCeramic - groundFocus);
      float grid = (1.0 - min(tile.x, tile.y)) * .13;
      float fade = smoothstep(visibleSpan * .75, visibleSpan * 3.5, d);
      outgoingLight = mix(outgoingLight * (1.0 - grid), fadeColor, fade);
      #include <opaque_fragment>
      `,
    );
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120,120), mat);
  floor.name = "NPC Studio Ceramic Floor";
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.006;
  floor.receiveShadow = true;
  floor.userData.studioScenery = true;
  return { floor, groundFocus, visibleSpan };
}

// Studio only: neutral material inspection without changing Three's shared shader chunks.
export class PixelNpcRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.pixelScale = options.pixelScale ?? NPC_STUDIO_LOOK.pixelScale;
    this.outlineStrength = options.outlineStrength ?? NPC_STUDIO_LOOK.outlineStrength;
    this.zoom = options.zoom ?? 1.0;
    this.baseFrustumHalfH = options.frustumHalfH ?? 3.6;

    this.azimuth = options.azimuth ?? NPC_STUDIO_LOOK.azimuth;
    this.elevation = options.elevation ?? NPC_STUDIO_LOOK.elevation;
    this.target = options.target ? options.target.clone() : new THREE.Vector3(0, 0.85, 0);
    this.distance = options.distance ?? 26;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(options.background ?? "#c7c1b8");
    this.studio = makeStudioFloor(this.scene.background);
    this.scene.add(this.studio.floor);

    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);

    this.hemiLight = new THREE.HemisphereLight();
    this.fillLight = new THREE.DirectionalLight();
    this.fillLight.position.set(-7,5,-6);
    this.sunLight = new THREE.DirectionalLight();
    this.sunLight.castShadow = true;
    const shadow = this.sunLight.shadow;
    shadow.mapSize.set(1024,1024);
    shadow.camera.near = 2;
    shadow.camera.far = 42;
    shadow.bias = -.00018;
    shadow.normalBias = .004;
    shadow.radius = 2.25;
    shadow.intensity = .81;
    this.scene.add(this.hemiLight, this.fillLight, this.sunLight, this.sunLight.target);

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
      uDepthThreshold: { value: .00034 },
      uNormalThreshold: { value: .52 },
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

    this.setSunAngle(options.sunAngle ?? NPC_STUDIO_LOOK.sunAngle);
    this.setLightingPreset("noon");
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
      this.target.y + 12,
      this.target.z + Math.sin(rad) * 16
    );
    this.onInvalidate?.();
  }

  setLightingPreset(preset = "noon") {
    const rig = STUDIO_LIGHTS[preset] ?? STUDIO_LIGHTS.noon;
    this.sunLight.color.setHex(rig.key);
    this.sunLight.intensity = rig.keyPower;
    this.fillLight.color.setHex(rig.fill);
    this.fillLight.intensity = rig.fillPower;
    this.hemiLight.color.setHex(rig.sky);
    this.hemiLight.groundColor.setHex(rig.bounce);
    this.hemiLight.intensity = rig.ambient;
    this.onInvalidate?.();
  }

  _updateCamera() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    const frustumHalfH = this.baseFrustumHalfH / this.zoom;
    if (this.studio) {
      const span = Math.max(2.15, this.baseFrustumHalfH * 1.55);
      const shadowCamera = this.sunLight.shadow.camera;
      if (shadowCamera.right !== span) {
        Object.assign(shadowCamera, { left:-span, right:span, top:span, bottom:-span });
        shadowCamera.updateProjectionMatrix();
      }
      this.studio.groundFocus.value.set(this.target.x,this.target.z);
      this.studio.visibleSpan.value = Math.max(1.0, frustumHalfH*.70);
    }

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
      if (obj.isMesh && !obj.userData.studioScenery && obj.geometry?.attributes?.position) meshes.push(obj);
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
      const autoUpdate = this.renderer.shadowMap.autoUpdate;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.render(this.scene, this.camera);
      this.renderer.shadowMap.autoUpdate = autoUpdate;
      this.scene.overrideMaterial = null;
      for (const overlay of this._viewOverlays) overlay.visible = true;
    }

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
