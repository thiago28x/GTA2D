import * as THREE from "three";
import { bindVisualPolishUniforms } from "./visual-polish.js";
import { isTurfSurface, createTurfMask, paintSoftSegment } from "./turf-surface.js";

// Paint a multi-surface mask on the existing plateau (R=sand, G=concrete, B=asphalt).
// The land triangles clip it to the coast with zero extra geometry or z-fighting.
export function createBeachSurface(grass, sand, uvMeters=4, wetShore=false, extras={}) {
  const concrete = extras.concrete || sand;
  const asphalt = extras.asphalt || sand;
  const canvas = document.createElement("canvas");
  // Black means grass. An opaque backing keeps partial RGB coverage at soft edges.
  const ctx = canvas.getContext("2d", { alpha: false });
  const mask = new THREE.CanvasTexture(canvas);
  mask.flipY = false;
  mask.generateMipmaps = false;
  // Keep painted edges crisp in the mask. The shader applies a small color
  // transition using the mask's neighboring samples for sand.
  mask.minFilter = mask.magFilter = THREE.NearestFilter;
  const tide = document.createElement("canvas");
  const tideTexture = new THREE.CanvasTexture(tide);
  tideTexture.flipY = false;
  tideTexture.generateMipmaps = false;
  tideTexture.minFilter = tideTexture.magFilter = THREE.LinearFilter;
  let showTide = wetShore;
  const bounds = new THREE.Vector4();
  let turf = null;
  let showTurf = false;
  const material = grass.clone();
  material.customProgramCacheKey = () => "terrain-surface-v3:"+uvMeters+":"+showTide+":"+showTurf;
  material.onBeforeCompile = shader => {
    bindVisualPolishUniforms(shader);
    shader.uniforms.beachMask = { value: mask };
    shader.uniforms.beachTide = { value: tideTexture };
    shader.uniforms.beachBounds = { value: bounds };
    shader.uniforms.beachSand = { value: sand };
    shader.uniforms.surfaceConcrete = { value: concrete };
    shader.uniforms.surfaceAsphalt = { value: asphalt };
    if (showTurf) shader.uniforms.surfaceTurf = { value: turf.texture };
    shader.fragmentShader = `
      uniform sampler2D beachMask, beachSand, beachTide, surfaceConcrete, surfaceAsphalt;
      uniform vec4 beachBounds;
      ${showTurf ? "uniform sampler2D surfaceTurf;" : ""}
      float _vpHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float _vpNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(_vpHash(i), _vpHash(i + vec2(1.0, 0.0)), u.x),
          mix(_vpHash(i + vec2(0.0, 1.0)), _vpHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
    ` + shader.fragmentShader.replace("#include <map_fragment>", `
      vec2 ground = vMapUv * ${uvMeters.toFixed(3)};
      vec2 maskUv = (ground - beachBounds.xy) / beachBounds.zw;
      vec4 surfMask = texture2D(beachMask, maskUv);
      float sandAmount = surfMask.r;
      float concreteAmount = surfMask.g;
      float asphaltAmount = surfMask.b;
      float urbanAmount = clamp(concreteAmount + asphaltAmount, 0.0, 1.0);
      vec2 maskStep = 1.0 / vec2(textureSize(beachMask, 0));
      float nearbySand = 0.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
        nearbySand = max(nearbySand, texture2D(beachMask, maskUv + vec2(float(x), float(y)) * maskStep).r);
      }
      float sandBlend = max(sandAmount, nearbySand * 0.18) * (1.0 - urbanAmount);
      vec4 wetSand = texture2D(beachSand, ground / 3.0);
      ${showTide ? `float tide = texture2D(beachTide, maskUv).a;
      wetSand.rgb *= mix(vec3(1.0), vec3(0.71, 0.65, 0.56), tide);` : ""}
      vec4 concreteCol = texture2D(surfaceConcrete, ground / 3.2);
      vec4 asphaltCol = texture2D(surfaceAsphalt, ground / 3.5);
      vec4 baseGrass = diffuseColor * texture2D(map, vMapUv);
      ${showTurf ? `
        // The turf mask only affects grass; sand, pavement and their edges still blend normally.
        vec4 turfSample = texture2D(surfaceTurf, maskUv);
        vec3 tint = turfSample.r * vec3(1.48, 0.62, 1.34)
          + turfSample.g * vec3(0.63, 0.90, 0.57)
          + turfSample.b * vec3(1.55, 0.30, 1.13);
        float turfWeight = max(dot(turfSample.rgb, vec3(1.0)), 0.001);
        baseGrass.rgb *= mix(vec3(1.0), tint / turfWeight, turfSample.a);
      ` : ""}
      vec4 surfaceCol = mix(baseGrass, ${uvMeters===4?"diffuseColor * wetSand":"wetSand"}, sandBlend);
      surfaceCol = mix(surfaceCol, concreteCol, concreteAmount);
      surfaceCol = mix(surfaceCol, asphaltCol, asphaltAmount);
      if (uVpEnabled > 0.5) {
        float grassWeight = (1.0 - sandBlend) * (1.0 - urbanAmount);
        float macroA = _vpNoise(ground * 0.048);
        float macroB = _vpNoise(ground * 0.135 + vec2(17.3, 9.1));
        float macro = macroA * 0.65 + macroB * 0.35;
        // Calm uniform neon-lime lawns into richer warm-olive / cool-emerald patches.
        vec3 grassVar = mix(vec3(0.84, 0.92, 0.94), vec3(1.04, 0.97, 0.85), macro);
        surfaceCol.rgb *= mix(vec3(1.0), grassVar, grassWeight * 0.82);
        // Subtle tonal wear across concrete driveways and asphalt.
        float wear = mix(0.94, 1.05, _vpNoise(ground * 0.11 + vec2(3.7, 21.4)));
        surfaceCol.rgb *= mix(1.0, wear, urbanAmount * 0.85);
      }
      diffuseColor = surfaceCol;
    `);
    if(uvMeters!==4) shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>", `
      float paintedSurface = clamp(surfMask.r + surfMask.g + surfMask.b, 0.0, 1.0);
      #if defined( USE_COLOR_ALPHA )
        diffuseColor *= mix(vColor, vec4(1.0), paintedSurface);
      #elif defined( USE_COLOR )
        diffuseColor.rgb *= mix(vColor, vec3(1.0), paintedSurface);
      #endif
    `);
  };

  function surfaceRGB(surface) {
    if (surface === "concrete") return "0,255,0";
    if (surface === "asphalt") return "0,0,255";
    return "255,0,0";
  }

  function drawPolygon({ erase, surface, points }) {
    if (isTurfSurface(surface)) {
      turf?.polygon({ erase, surface, points });
      return;
    }
    if (!points || points.length < 6) return;
    const color = `rgb(${surfaceRGB(surface)})`;
    ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
    mask.needsUpdate = true;
  }

  function drawLandSegment(stroke, i) {
    const { erase, surface } = stroke;
    const grass = isTurfSurface(surface);
    if (grass && !turf) {
      turf = createTurfMask();
      turf.reset(bounds.x, bounds.y, bounds.z, bounds.w);
      showTurf = true;
      material.needsUpdate = true;
    }
    // Reveal the tinted grass through any existing sand or paving.
    if (grass || erase) turf?.segment(stroke, i);
    paintSoftSegment(ctx, grass ? { ...stroke, erase: true } : stroke, i, surfaceRGB(surface));
    mask.needsUpdate = true;
    const wetSand = surface === "wet-sand";
    if (wetSand && !showTide) {
      showTide = true;
      resetTide();
      material.needsUpdate = true;
    }
    if (showTide && !erase && (wetSand || !surface || surface === "sand")) {
      paintSoftSegment(tide.getContext("2d"), { ...stroke, erase: !wetSand }, i, "0,0,0");
      tideTexture.needsUpdate = true;
    }
  }

  // Round caps cover clicks and join consecutive samples even across fast drags.
  function drawSegment(stroke, i) {
    if (stroke.blend) return drawLandSegment(stroke, i);
    const { radius, erase, surface, points } = stroke;
    if (isTurfSurface(surface)) {
      turf?.segment(stroke, i);
      return;
    }
    const color = `rgb(${surfaceRGB(surface)})`;
    ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.beginPath();
    if (i === 0) {
      ctx.arc(points[0], points[1], radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.lineWidth = radius * 2;
      ctx.lineCap = "round";
      ctx.moveTo(points[i - 2], points[i - 1]);
      ctx.lineTo(points[i], points[i + 1]);
      ctx.stroke();
    }
    mask.needsUpdate = true;
  }

  function resetTide() {
    if (tide.width !== canvas.width || tide.height !== canvas.height) {
      tideTexture.dispose();
      tide.width = canvas.width;
      tide.height = canvas.height;
    }
    const wet = tide.getContext("2d");
    wet.resetTransform();
    wet.clearRect(0, 0, tide.width, tide.height);
    wet.setTransform(ctx.getTransform());
    wet.globalCompositeOperation = "source-over";
    tideTexture.needsUpdate = true;
    return wet;
  }

  function rebuild(poly, widths, strokes = [], islets = []) {
    const vertices = poly.concat(...islets.map(part => part[0]));
    const xs = vertices.map(p => p[0]), zs = vertices.map(p => p[1]);
    const x = Math.min(...xs), z = Math.min(...zs);
    const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...zs) - z);
    bounds.set(x, z, w, h);
    const scale = Math.min(6, 2048 / Math.max(w, h));
    const width = Math.ceil(w * scale), height = Math.ceil(h * scale);
    if (canvas.width !== width || canvas.height !== height) {
      mask.dispose();
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / w, 0, 0, height / h, -x * width / w, -z * height / h);
    ctx.clearRect(x - 1, z - 1, w + 2, h + 2);
    ctx.globalCompositeOperation = "source-over";
    const wet = showTide ? resetTide() : null;
    if (wetShore) {
      wet.lineJoin = "round";
      for (const ring of [poly, ...islets.map(part => part[0])]) {
        wet.beginPath();
        wet.moveTo(...ring[0]);
        for (const point of ring.slice(1)) wet.lineTo(...point);
        wet.closePath();
        for (let i = 12; i > 0; i--) {
          wet.lineWidth = i * 0.65;
          wet.strokeStyle = "rgba(0,0,0,0.15)";
          wet.stroke();
        }
      }
    }
    const hasTurf = strokes.some(({ surface }) => isTurfSurface(surface));
    if (hasTurf !== showTurf) {
      showTurf = hasTurf;
      material.needsUpdate = true;
    }
    if (showTurf) {
      turf ??= createTurfMask();
      turf.reset(x, z, w, h);
    } else if (turf) {
      turf.texture.dispose();
      turf = null;
    }
    if (widths) paintCoast(poly, widths);
    for (const stroke of strokes) {
      if (stroke.shape === "polygon") drawPolygon(stroke);
      else for (let i = 0; i < stroke.points.length; i += 2) drawSegment(stroke, i);
    }
    mask.needsUpdate = true;
    return material;
  }

  function paintCoast(poly, widths) {
    const sign = THREE.ShapeUtils.area(poly.map(p => new THREE.Vector2(...p))) >= 0 ? 1 : -1;
    const normals = poly.map(([ax, az], i) => {
      const [bx, bz] = poly[(i + 1) % poly.length];
      return new THREE.Vector2(az - bz, bx - ax).normalize().multiplyScalar(sign);
    });
    // Wind all strips and corner joins consistently so overlapping bends stay filled.
    ctx.beginPath();
    poly.forEach(([ax, az], i) => {
      const j = (i + 1) % poly.length;
      const [bx, bz] = poly[j], a = widths[i], b = widths[j];
      if (!a && !b) return;
      const n = normals[i], next = normals[j];
      ctx.moveTo(ax, az);
      ctx.lineTo(bx, bz);
      ctx.lineTo(bx + n.x * b, bz + n.y * b);
      ctx.lineTo(ax + n.x * a, az + n.y * a);
      ctx.closePath();
      if (b && sign * n.cross(next) < 0) {
        ctx.moveTo(bx, bz);
        ctx.arc(bx, bz, b, next.angle(), n.angle(), sign < 0);
        ctx.closePath();
      }
    });
    ctx.fillStyle = "#ff0000";
    ctx.fill();
  }
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    mask.dispose();
    tideTexture.dispose();
    turf?.texture.dispose();
    turf = null;
    material.dispose();
  }
  return { rebuild, drawSegment, drawPolygon, material, dispose };
}
