import * as THREE from "three";

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const addRgb = (a, b, k = 1) => [
  Math.min(255, a[0] + b[0] * k),
  Math.min(255, a[1] + b[1] * k),
  Math.min(255, a[2] + b[2] * k),
];

function paintShaderHook(finish) {
  if (finish !== "pearl" && finish !== "chrome" && finish !== "metallic") return null;

  const fragmentBody = finish === "pearl" ? `
    vec3 pfViewDir = normalize(vViewPosition);
    float pfNdotV = clamp(abs(dot(normalize(normal), pfViewDir)), 0.0, 1.0);
    float pfFresnel = pow(1.0 - pfNdotV, 1.85);
    float pfDiag = dot(vPaintPos, vec3(0.24, 0.56, 0.34));
    float pfGrad = clamp(pfDiag * 0.56 + 0.30 + (pfFresnel - 0.35) * 0.48 + pfViewDir.x * 0.08, 0.0, 1.0);

    vec3 pfC0 = pow(vec3(0.259, 0.133, 0.361), vec3(2.2)); // #42225c deep plum
    vec3 pfC1 = pow(vec3(0.957, 0.600, 0.647), vec3(2.2)); // #f499a5 rose pink
    vec3 pfC2 = pow(vec3(1.000, 0.886, 0.776), vec3(2.2)); // #ffe2c6 warm peach
    vec3 pfC3 = pow(vec3(0.494, 0.373, 0.796), vec3(2.2)); // #7e5fcb sunset violet

    vec3 pfRamp = mix(pfC0, pfC1, smoothstep(0.02, 0.38, pfGrad));
    pfRamp = mix(pfRamp, pfC2, smoothstep(0.36, 0.56, pfGrad));
    pfRamp = mix(pfRamp, pfC3, smoothstep(0.56, 0.94, pfGrad));

    // Preserve dark trim/glass/rubber when a canvas map is used on the body.
    float pfMask = 1.0;
    #ifdef USE_MAP
      float pfLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      float pfMaxC = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
      float pfSat = pfMaxC > 0.001 ? (pfMaxC - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / pfMaxC : 0.0;
      pfMask = smoothstep(0.035, 0.16, pfLum) * smoothstep(0.06, 0.25, pfSat);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, pfRamp, 0.86 * pfMask);
  ` : finish === "chrome" ? `
    vec3 pfViewDir = normalize(vViewPosition);
    vec3 pfRefl = reflect(-pfViewDir, normalize(normal));
    float pfSweep = clamp(
      dot(vPaintPos, vec3(0.26, 0.54, 0.30)) * 0.55 + 0.32
      + pfRefl.y * 0.30 + pfRefl.x * 0.16,
      0.0, 1.0
    );

    vec3 pfS0 = pow(vec3(0.192, 0.239, 0.322), vec3(2.2)); // #313d52 steel dark
    vec3 pfS1 = pow(vec3(0.812, 0.902, 0.957), vec3(2.2)); // #cfe6f4 icy silver
    vec3 pfS2 = pow(vec3(1.000, 0.973, 0.855), vec3(2.2)); // #fff8da warm flash
    vec3 pfS3 = pow(vec3(0.388, 0.443, 0.510), vec3(2.2)); // #637182 horizon band
    vec3 pfS4 = pow(vec3(0.933, 0.973, 1.000), vec3(2.2)); // #eef8ff sky glint
    vec3 pfS5 = pow(vec3(0.314, 0.341, 0.443), vec3(2.2)); // #505771 cool shadow

    vec3 pfChrome = mix(pfS0, pfS1, smoothstep(0.02, 0.28, pfSweep));
    pfChrome = mix(pfChrome, pfS2, smoothstep(0.28, 0.40, pfSweep));
    pfChrome = mix(pfChrome, pfS3, smoothstep(0.41, 0.50, pfSweep));
    pfChrome = mix(pfChrome, pfS4, smoothstep(0.52, 0.68, pfSweep));
    pfChrome = mix(pfChrome, pfS5, smoothstep(0.70, 0.96, pfSweep));

    float pfMask = 1.0;
    #ifdef USE_MAP
      float pfLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      pfMask = smoothstep(0.08, 0.32, pfLum);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, pfChrome, 0.84 * pfMask);
  ` : `
    vec3 pfViewDir = normalize(vViewPosition);
    vec3 pfNorm = normalize(normal);
    float pfSweep = clamp(
      dot(vPaintPos, vec3(0.24, 0.52, 0.32)) * 0.58 + 0.32
      + (dot(pfNorm, pfViewDir) - 0.5) * 0.24,
      0.0, 1.0
    );
    float pfBand = exp(-pow((pfSweep - 0.49) / 0.105, 2.0));
    float pfEdgeShade = mix(0.68, 1.0, smoothstep(0.0, 0.26, pfSweep) * (1.0 - smoothstep(0.74, 1.0, pfSweep)));
    vec3 pfHi = pow(vec3(1.0, 0.99, 0.84), vec3(2.2)); // warm metalflake ribbon

    float pfMask = 1.0;
    #ifdef USE_MAP
      float pfLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      float pfMaxC = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
      float pfSat = pfMaxC > 0.001 ? (pfMaxC - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / pfMaxC : 0.0;
      pfMask = smoothstep(0.035, 0.16, pfLum) * smoothstep(0.06, 0.25, pfSat);
    #endif
    vec3 pfBase = diffuseColor.rgb * mix(1.0, pfEdgeShade, 0.72 * pfMask);
    diffuseColor.rgb = mix(pfBase, pfHi, pfBand * 0.34 * pfMask);
  `;

  const outgoingBody = finish === "pearl" ? `
    // Subtle iridescent sheen glow so sunset pearl stays luminous in shaded bays.
    float pfGlowBand = exp(-pow((pfGrad - 0.50) / 0.22, 2.0));
    float pfRimGlow = pow(1.0 - pfNdotV, 2.6);
    outgoingLight += pfRamp * (0.14 + 0.20 * pfGlowBand + 0.16 * pfRimGlow) * pfMask;
  ` : finish === "chrome" ? `
    // Crisp specular mirror streaks that read clearly even under orthographic cameras.
    float pfSpec1 = exp(-pow((pfSweep - 0.38) / 0.055, 2.0));
    float pfSpec2 = exp(-pow((pfSweep - 0.67) / 0.075, 2.0));
    float pfRim = pow(1.0 - clamp(abs(dot(normalize(normal), pfViewDir)), 0.0, 1.0), 2.2);
    vec3 pfWarmFlash = pow(vec3(1.0, 0.975, 0.88), vec3(2.2));
    vec3 pfCoolFlash = pow(vec3(0.86, 0.94, 1.0), vec3(2.2));
    outgoingLight = mix(outgoingLight, pfChrome * 0.95, 0.34 * pfMask);
    outgoingLight += (pfWarmFlash * pfSpec1 * 0.42 + pfCoolFlash * (pfSpec2 * 0.32 + pfRim * 0.22)) * pfMask;
  ` : `
    // Fine metallic flake sparkle + crisp diagonal clearcoat glint.
    vec3 pfCell = floor(vPaintPos * 95.0);
    float pfHash = fract(sin(dot(pfCell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float pfFlake = smoothstep(0.86, 1.0, pfHash) * (0.35 + 0.65 * pfBand);
    outgoingLight += pfHi * (pfBand * 0.22 + pfFlake * 0.18) * pfMask;
  `;

  return {
    customProgramCacheKey: () => `paint-finish-v2-${finish}`,
    onBeforeCompile(shader, renderer) {
      THREE.Material.prototype.onBeforeCompile.call(this, shader, renderer);
      shader.vertexShader =
        "varying vec3 vPaintPos;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvPaintPos = position;"
        );
      shader.fragmentShader =
        "varying vec3 vPaintPos;\n" +
        shader.fragmentShader
          .replace("#include <lights_physical_fragment>", `${fragmentBody}\n#include <lights_physical_fragment>`)
          .replace("#include <opaque_fragment>", `${outgoingBody}\n#include <opaque_fragment>`);
    },
  };
}

// Shared with the Afterhours garage. Stock cars stay on their cheap material.
export function paintFinishSettings(finish, tint) {
  if (finish === "matte") {
    return { metalness: 0.06, roughness: 0.86, clearcoat: 0, envMapIntensity: 0.30 };
  }
  if (finish === "metallic") {
    return {
      metalness: 0.60, roughness: 0.24, clearcoat: 0.80, clearcoatRoughness: 0.12,
      envMapIntensity: 1.35, ...paintShaderHook("metallic"),
    };
  }
  if (finish === "pearl") {
    return {
      metalness: 0.38, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08,
      iridescence: 1, iridescenceIOR: 1.65, iridescenceThicknessRange: [200, 460],
      sheen: 0.72, sheenColor: new THREE.Color(tint || "#f499a5"),
      envMapIntensity: 1.35, ...paintShaderHook("pearl"),
    };
  }
  if (finish === "chrome") {
    return {
      metalness: 0.94, roughness: 0.11, clearcoat: 1, clearcoatRoughness: 0.06,
      envMapIntensity: 2.1, ...paintShaderHook("chrome"),
    };
  }
  return { metalness: 0.09, roughness: 0.54, clearcoat: 0.4, clearcoatRoughness: 0.26, envMapIntensity: 0.65 };
}

let reflection;
function reflectionTexture() {
  if (reflection) return reflection;
  // Shared smooth equirectangular studio/sunset light rig; paid finishes get
  // crisp reflections on the road and in Pay 'n Spray without cubemap passes.
  const w = 256, h = 128, rgba = new Uint8Array(w * h * 4);
  const zenith = [42, 62, 98];
  const midSky = [132, 182, 224];
  const horizonSky = [255, 226, 194];
  const horizonBand = [58, 56, 74];
  const groundBounce = [156, 118, 128];
  const groundDark = [38, 36, 46];
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      let col;
      if (v < 0.50) {
        const t = v / 0.50;
        col = t < 0.68
          ? mixRgb(zenith, midSky, smoothstep(0, 0.68, t))
          : mixRgb(midSky, horizonSky, smoothstep(0.68, 1.0, t));
      } else if (v < 0.56) {
        col = mixRgb(horizonSky, horizonBand, smoothstep(0.50, 0.56, v));
      } else {
        const t = (v - 0.56) / 0.44;
        col = mixRgb(groundBounce, groundDark, smoothstep(0.0, 0.72, t));
      }
      // Smooth overhead studio softbox strips & sun highlight
      const strip1 = Math.exp(-Math.pow((v - 0.16) / 0.055, 2)) * (smoothstep(0.08, 0.14, u) * (1 - smoothstep(0.36, 0.42, u)));
      const strip2 = Math.exp(-Math.pow((v - 0.22) / 0.045, 2)) * (smoothstep(0.58, 0.64, u) * (1 - smoothstep(0.90, 0.96, u)));
      const horizonGlow = Math.exp(-Math.pow((v - 0.49) / 0.035, 2)) * (0.45 + 0.55 * Math.cos((u - 0.30) * Math.PI * 2));
      const warmBounce = Math.exp(-Math.pow((v - 0.61) / 0.04, 2)) * (smoothstep(0.10, 0.22, u) * (1 - smoothstep(0.50, 0.62, u)));
      col = addRgb(col, [255, 250, 232], strip1 * 0.95);
      col = addRgb(col, [224, 244, 255], strip2 * 0.85);
      col = addRgb(col, [255, 224, 186], Math.max(0, horizonGlow) * 0.42);
      col = addRgb(col, [214, 148, 178], warmBounce * 0.30);

      const offset = (y * w + x) * 4;
      rgba[offset] = Math.round(col[0]);
      rgba[offset + 1] = Math.round(col[1]);
      rgba[offset + 2] = Math.round(col[2]);
      rgba[offset + 3] = 255;
    }
  }
  reflection = new THREE.DataTexture(rgba, w, h);
  reflection.mapping = THREE.EquirectangularReflectionMapping;
  reflection.colorSpace = THREE.SRGBColorSpace;
  reflection.minFilter = reflection.magFilter = THREE.LinearFilter;
  reflection.needsUpdate = true;
  return reflection;
}
export function roadFinishSettings(finish, tint = "#f499a5") {
  const settings = paintFinishSettings(finish, tint);
  if (finish && finish !== "stock") settings.envMap = reflectionTexture();
  return settings;
}
