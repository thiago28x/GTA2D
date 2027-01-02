import * as THREE from "three";
import { NPC_WORLD_SCALE } from "./builders.js";
import { PLACEHOLDER_COLORS } from "./archetypes.js";

// Studio-only concept study matching Reference #2 (Goth Girl).
// Dimensions are modeled in unscaled rig units; +Z is front, soles sit at Y=0.
export const GOTH_GIRL_STYLE_B_PRESET = {
  id: "goth_girl_style_b",
  name: "Style B · Goth Girl",
  body: "glam",
  skin: "#f4d9d1",
  topStyle: "clubCorset",
  topColor: "#25202d",
  patternColor: "#583a78",
  bottomStyle: "miniSkirt",
  bottomColor: "#25202d",
  shoesStyle: "platformBoots",
  shoesColor: "#282234",
  hair: "longWavy",
  hairColor: "#261f38",
  glasses: "none",
};

const HIP = 0.755;
const HEIGHT = 1.743;
const SIDE_LIGHT = [1, 0.96, 0.91, 0.87, 0.83, 0.75, 0.67, 0.81];

function shifted(hex, delta, satDelta = 0) {
  const color = new THREE.Color(hex);
  const { h, s, l } = color.getHSL({}, THREE.SRGBColorSpace);
  return color.setHSL(
    h,
    THREE.MathUtils.clamp(s + satDelta, 0, 1),
    THREE.MathUtils.clamp(l + delta, 0, 1),
    THREE.SRGBColorSpace
  );
}

function hexBytes(hex) {
  const c = new THREE.Color(hex);
  const out = { r: 0, g: 0, b: 0 };
  c.getRGB(out, THREE.SRGBColorSpace);
  return [
    Math.round(THREE.MathUtils.clamp(out.r, 0, 1) * 255),
    Math.round(THREE.MathUtils.clamp(out.g, 0, 1) * 255),
    Math.round(THREE.MathUtils.clamp(out.b, 0, 1) * 255),
  ];
}

function mixBytes(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function makeDataTexture(width, height, fillPixel) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = fillPixel(x, y);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Crisp 8x8 diagonal diamond fishnet tile over subtly shaded skin.
function createFishnetTexture(skinHex, netHex) {
  const skin = hexBytes(skinHex);
  const net = hexBytes(netHex);
  const node = mixBytes(net, [14, 10, 20], 0.45);
  const skinUnder = mixBytes(skin, net, 0.14);
  const skinShade = mixBytes(skin, net, 0.24);
  return makeDataTexture(8, 8, (x, y) => {
    const d1 = (x + y) % 4 === 0;
    const d2 = (x - y + 8) % 4 === 0;
    if (d1 && d2) return node;
    if (d1 || d2) return net;
    if ((x + y) % 4 === 1 || (x - y + 8) % 4 === 1) return skinShade;
    return skinUnder;
  });
}

// Sheer smoky-lavender gothic lace/mesh sleeve tile over pale skin.
function createSheerMeshTexture(skinHex, meshHex, accentHex) {
  const skin = hexBytes(skinHex);
  const mesh = hexBytes(meshHex);
  const accent = hexBytes(accentHex);
  const sheerBase = mixBytes(skin, mesh, 0.36);
  const sheerWeave = mixBytes(skin, mesh, 0.48);
  const sheerTint = mixBytes(skin, accent, 0.32);
  const laceMark = mixBytes(mesh, accent, 0.28);
  return makeDataTexture(16, 16, (x, y) => {
    const mx = x % 8;
    const my = y % 8;
    const shift = Math.floor(y / 8) % 2 === 1 ? 4 : 0;
    const sx = (x + shift) % 8;
    // Delicate staggered gothic lace dots/diamonds
    if (
      (sx === 3 && (my === 2 || my === 4)) ||
      (my === 3 && (sx === 2 || sx === 4)) ||
      (sx === 3 && my === 3)
    ) {
      return laceMark;
    }
    if ((x + y) % 4 === 0) return sheerWeave;
    if ((mx === 0 && my === 0) || (mx === 6 && my === 6)) return sheerTint;
    return sheerBase;
  });
}

function pivot(parent, name, x, y, z = 0) {
  const node = new THREE.Group();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Flat-shaded, vertex-colored chamfered voxel sculptor matching Style A's silhouette family.
function sculpt(parent, material) {
  const points = [];
  const colors = [];
  const tri = (a, b, c, color, light = 1) => {
    points.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) {
      colors.push(color.r * light, color.g * light, color.b * light);
    }
  };

  function loft(rows, hex, ox = 0) {
    const rings = rows.map(([y, w, d, z = 0, cut = 0.01]) => {
      const x = w * 0.5;
      const a = z + d * 0.5;
      const b = z - d * 0.5;
      const c = Math.min(cut, x * 0.65, d * 0.32);
      return [
        [ox - x + c, y, a],
        [ox + x - c, y, a],
        [ox + x, y, a - c],
        [ox + x, y, b + c],
        [ox + x - c, y, b],
        [ox - x + c, y, b],
        [ox - x, y, b + c],
        [ox - x, y, a - c],
      ];
    });
    for (let j = 0; j < rings.length - 1; j++) {
      const a = rings[j];
      const b = rings[j + 1];
      const color = new THREE.Color(rows[j + 1][5] ?? hex);
      for (let k = 0; k < 8; k++) {
        const q = (k + 1) % 8;
        tri(a[k], a[q], b[q], color, SIDE_LIGHT[k]);
        tri(a[k], b[q], b[k], color, SIDE_LIGHT[k]);
      }
    }
    const bot = rings[0];
    const top = rings.at(-1);
    const c = new THREE.Color(rows.at(-1)[5] ?? hex);
    const base = new THREE.Color(hex);
    for (let i = 1; i < 7; i++) {
      tri(top[0], top[i], top[i + 1], c, 1.04);
      tri(bot[0], bot[i + 1], bot[i], base, 0.76);
    }
  }

  // Fluted/pleated elliptical skirt loft for gothic layered ruffles.
  function pleatedLoft(rows, hex, segments = 20, pleatAmp = 0.013, ruffleWave = 0) {
    const rings = rows.map(([y, w, d, z = 0, ampScale = 1, hemWave = 0]) => {
      const rx = w * 0.5;
      const rz = d * 0.5;
      const ring = [];
      for (let k = 0; k < segments; k++) {
        const theta = -Math.PI * 0.5 + (k / segments) * Math.PI * 2;
        const isRidge = k % 2 === 0;
        const dr = (isRidge ? 1 : -1) * pleatAmp * ampScale;
        const dy = hemWave ? (isRidge ? -ruffleWave : ruffleWave * 0.7) : 0;
        // Slightly square off the ellipse so it matches the chamfered voxel aesthetic
        const cx = Math.cos(theta);
        const sz = -Math.sin(theta);
        const sx = Math.sign(cx) * Math.pow(Math.abs(cx), 0.86);
        const cz = Math.sign(sz) * Math.pow(Math.abs(sz), 0.86);
        ring.push([sx * (rx + dr), y + dy, z + cz * (rz + dr)]);
      }
      return ring;
    });
    for (let j = 0; j < rings.length - 1; j++) {
      const a = rings[j];
      const b = rings[j + 1];
      const color = new THREE.Color(rows[j + 1][6] ?? hex);
      for (let k = 0; k < segments; k++) {
        const q = (k + 1) % segments;
        const ang = -Math.PI * 0.5 + ((k + 0.5) / segments) * Math.PI * 2;
        // Match SIDE_LIGHT directional falloff + crisp pleat contrast
        const dirLight = 0.84 + 0.16 * Math.sin(-ang + 0.35);
        const pleatShade = k % 2 === 0 ? 1.04 : 0.84;
        const light = THREE.MathUtils.clamp(dirLight * pleatShade, 0.58, 1.08);
        tri(a[k], a[q], b[q], color, light);
        tri(a[k], b[q], b[k], color, light);
      }
    }
    const bot = rings[0];
    const top = rings.at(-1);
    const cTop = new THREE.Color(rows.at(-1)[6] ?? hex);
    const cBot = new THREE.Color(rows[0][6] ?? hex);
    const topCenter = [0, rows.at(-1)[0], rows.at(-1)[3] ?? 0];
    const botCenter = [0, rows[0][0], rows[0][3] ?? 0];
    for (let k = 0; k < segments; k++) {
      const q = (k + 1) % segments;
      tri(topCenter, top[k], top[q], cTop, 1.02);
      tri(botCenter, bot[q], bot[k], cBot, 0.56);
    }
  }

  function box(x, y, z, w, h, d, color, bevel = 0) {
    loft(
      [
        [y - h / 2, w, d, z, bevel],
        [y + h / 2, w, d, z, bevel],
      ],
      color,
      x
    );
  }

  function patch(vertices, hex, light = 1) {
    const color = new THREE.Color(hex);
    for (let i = 1; i < vertices.length - 1; i++) {
      tri(vertices[0], vertices[i], vertices[i + 1], color, light);
    }
  }

  function done() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  return { loft, pleatedLoft, box, patch, done };
}

// Textured octagonal loft sculptor for seamless fishnets & sheer mesh sleeves.
function sculptTextured(parent, material) {
  const points = [];
  const uvs = [];
  const colors = [];

  const tri = (a, b, c, ua, ub, uc, light = 1) => {
    points.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
    for (let i = 0; i < 3; i++) colors.push(light, light, light);
  };

  function loft(rows, uRepeats, vScale, ox = 0) {
    const rings = rows.map(([y, w, d, z = 0, cut = 0.01]) => {
      const x = w * 0.5;
      const a = z + d * 0.5;
      const b = z - d * 0.5;
      const c = Math.min(cut, x * 0.65, d * 0.32);
      return [
        [ox - x + c, y, a],
        [ox + x - c, y, a],
        [ox + x, y, a - c],
        [ox + x, y, b + c],
        [ox + x - c, y, b],
        [ox - x + c, y, b],
        [ox - x, y, b + c],
        [ox - x, y, a - c],
      ];
    });
    const ringU = rings.map((ring) => {
      const acc = [0];
      let total = 0;
      for (let k = 0; k < 8; k++) {
        const p = ring[k];
        const n = ring[(k + 1) % 8];
        total += Math.hypot(n[0] - p[0], n[2] - p[2]);
        acc.push(total);
      }
      return acc.map((dist) => (total > 0 ? (dist / total) * uRepeats : 0));
    });
    const y0 = rows[0][0];
    for (let j = 0; j < rings.length - 1; j++) {
      const a = rings[j];
      const b = rings[j + 1];
      const ua = ringU[j];
      const ub = ringU[j + 1];
      const va = (rows[j][0] - y0) * vScale;
      const vb = (rows[j + 1][0] - y0) * vScale;
      for (let k = 0; k < 8; k++) {
        const q = (k + 1) % 8;
        const light = SIDE_LIGHT[k];
        tri(a[k], a[q], b[q], [ua[k], va], [ua[k + 1], va], [ub[k + 1], vb], light);
        tri(a[k], b[q], b[k], [ua[k], va], [ub[k + 1], vb], [ub[k], vb], light);
      }
    }
    const bot = rings[0];
    const top = rings.at(-1);
    for (let i = 1; i < 7; i++) {
      tri(top[0], top[i], top[i + 1], [0, 0], [0.2, 0], [0.2, 0.2], 0.96);
      tri(bot[0], bot[i + 1], bot[i], [0, 0], [0.2, 0], [0.2, 0.2], 0.72);
    }
  }

  function done() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  return { loft, done };
}

export function buildGothGirlStyleB(config = GOTH_GIRL_STYLE_B_PRESET, options = {}) {
  const { debugPlaceholder = false } = options;
  const scale = Number.isFinite(options.scale) ? options.scale : NPC_WORLD_SCALE;
  const group = new THREE.Group();
  group.name = "NPC_goth_girl_style_b";
  group.scale.setScalar(scale);

  const bodyPivot = pivot(group, "BodyPivot", 0, HIP);
  const headPivot = pivot(bodyPivot, "HeadPivot", 0.008, 0.757, 0.008);
  headPivot.scale.set(1.057, 1.2, 1.093);

  const skin = debugPlaceholder ? PLACEHOLDER_COLORS.skin : (config.skin || GOTH_GIRL_STYLE_B_PRESET.skin);
  const corset = debugPlaceholder ? PLACEHOLDER_COLORS.torsoBase : (config.topColor || GOTH_GIRL_STYLE_B_PRESET.topColor);
  const purple = debugPlaceholder ? PLACEHOLDER_COLORS.pattern : (config.patternColor || GOTH_GIRL_STYLE_B_PRESET.patternColor);
  const skirt = debugPlaceholder ? PLACEHOLDER_COLORS.upperLeg : (config.bottomColor || GOTH_GIRL_STYLE_B_PRESET.bottomColor);
  const boot = debugPlaceholder ? PLACEHOLDER_COLORS.shoe : (config.shoesColor || GOTH_GIRL_STYLE_B_PRESET.shoesColor);
  const hair = config.hairColor || GOTH_GIRL_STYLE_B_PRESET.hairColor;

  // Derived gothic palette tones
  const corsetDark = shifted(corset, -0.055);
  const corsetLight = shifted(corset, 0.065);
  const corsetPanel = shifted(purple, -0.095, -0.06);
  const laceLight = shifted(purple, 0.095, 0.04);
  const purpleDark = shifted(purple, -0.085);
  const skirtDark = shifted(skirt, -0.055);
  const skirtLight = shifted(skirt, 0.048);
  const outsole = shifted(boot, -0.06);
  const bootLight = shifted(boot, 0.075);
  const bootLace = shifted(purple, 0.02, -0.08);
  const hairDark = shifted(hair, -0.065);
  const hairMid = shifted(purple, -0.055, -0.02);
  const hairViolet = shifted(purple, 0.055, 0.05);
  const hairSheen = shifted(purple, 0.13, 0.06);
  const silver = "#d4dae6";
  const silverShade = "#9ca5b8";

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const fishnetTex = createFishnetTexture(skin, debugPlaceholder ? PLACEHOLDER_COLORS.lowerLeg : "#251e2e");
  const fishnetMat = new THREE.MeshLambertMaterial({ map: fishnetTex, vertexColors: true });
  const sleeveTex = createSheerMeshTexture(
    skin,
    debugPlaceholder ? PLACEHOLDER_COLORS.upperSleeve : corset,
    purple
  );
  const sleeveMat = new THREE.MeshLambertMaterial({ map: sleeveTex, vertexColors: true });

  // =========================================================================
  // 1) TRUNK: 3-Tier Ruffled Goth Skirt, Lace-Up Corset, Bare Shoulders, Choker
  // =========================================================================
  const trunk = sculpt(bodyPivot, material);

  // Dark underskirt core so upward angles stay solid
  trunk.loft(
    [
      [-0.085, 0.345, 0.215, -0.002, 0.025],
      [0.02, 0.34, 0.21, -0.002, 0.024],
      [0.148, 0.255, 0.175, 0, 0.018],
    ],
    skirtDark
  );

  // Tier 3 (Bottom gothic ruffle with vibrant purple hem)
  trunk.pleatedLoft(
    [
      [-0.132, 0.472, 0.312, -0.002, 1.15, 1, purple],
      [-0.104, 0.456, 0.3, -0.002, 1.05, 0, purpleDark],
      [-0.066, 0.436, 0.286, -0.002, 0.9, 0, skirt],
      [-0.032, 0.412, 0.27, -0.002, 0.72, 0, skirtDark],
    ],
    skirt,
    20,
    0.013,
    0.006
  );

  // Tier 2 (Middle gothic ruffle with purple lower edge)
  trunk.pleatedLoft(
    [
      [-0.048, 0.43, 0.282, -0.002, 1.1, 1, purple],
      [-0.024, 0.415, 0.272, -0.002, 1.0, 0, purpleDark],
      [0.022, 0.388, 0.254, -0.001, 0.85, 0, skirtLight],
      [0.056, 0.362, 0.238, 0, 0.65, 0, skirt],
    ],
    skirt,
    20,
    0.012,
    0.005
  );

  // Tier 1 (Upper skirt / flared hip yoke meeting the corset waist)
  trunk.pleatedLoft(
    [
      [0.042, 0.376, 0.246, -0.001, 0.92, 0, skirt],
      [0.095, 0.326, 0.214, 0, 0.68, 0, skirtLight],
      [0.152, 0.264, 0.184, 0.001, 0.3, 0, corsetDark],
    ],
    skirt,
    20,
    0.01,
    0
  );

  // Fitted gothic corset bodice (narrow hourglass waist up to sculpted bustline)
  trunk.loft(
    [
      [0.146, 0.266, 0.184, 0.002, 0.02],
      [0.174, 0.25, 0.176, 0.001, 0.02],
      [0.214, 0.256, 0.186, 0.006, 0.022, corset],
      [0.26, 0.282, 0.212, 0.014, 0.025, corsetLight],
      [0.308, 0.322, 0.254, 0.026, 0.03, corset],
      [0.354, 0.336, 0.25, 0.023, 0.029, corsetLight],
      [0.382, 0.32, 0.228, 0.016, 0.026, purpleDark],
      [0.396, 0.312, 0.216, 0.013, 0.025, purple],
    ],
    corset
  );

  // Bare porcelain upper chest, collarbone & shoulders above the corset
  trunk.loft(
    [
      [0.388, 0.308, 0.208, 0.011, 0.024],
      [0.415, 0.304, 0.198, 0.008, 0.023],
      [0.456, 0.332, 0.178, -0.008, 0.022],
      [0.48, 0.3, 0.162, -0.013, 0.021],
    ],
    skin
  );

  // Slim porcelain neck
  trunk.loft(
    [
      [0.469, 0.111, 0.117, 0.005, 0.013],
      [0.512, 0.105, 0.114, 0.002, 0.013],
      [0.582, 0.116, 0.117, 0.006, 0.014],
    ],
    skin
  );

  // Black choker collar + silver pendant charm centered on neck
  trunk.loft(
    [
      [0.508, 0.123, 0.129, 0.003, 0.014],
      [0.535, 0.121, 0.127, 0.003, 0.014],
    ],
    corsetDark
  );
  trunk.box(0, 0.504, 0.072, 0.024, 0.026, 0.01, silver, 0.003);
  trunk.box(0, 0.504, 0.076, 0.012, 0.012, 0.006, corsetDark, 0.001);
  trunk.box(0, 0.522, 0.072, 0.016, 0.01, 0.008, silverShade, 0.002);

  // Thin black spaghetti shoulder straps hugging the bare shoulders (front + top + back)
  const shoulderFrontZ = (y) =>
    y <= 0.456
      ? THREE.MathUtils.lerp(0.115, 0.081, (y - 0.392) / 0.064)
      : THREE.MathUtils.lerp(0.081, 0.068, (y - 0.456) / 0.024);
  for (const s of [-1, 1]) {
    const x0 = s * 0.104;
    const x1 = s * 0.124;
    const strapFront = [
      [x0, 0.392, shoulderFrontZ(0.392) + 0.005],
      [x1, 0.392, shoulderFrontZ(0.392) + 0.004],
      [s * 0.122, 0.456, shoulderFrontZ(0.456) + 0.006],
      [s * 0.102, 0.456, shoulderFrontZ(0.456) + 0.007],
    ];
    trunk.patch(s < 0 ? [...strapFront].reverse() : strapFront, corsetDark);
    const strapUpper = [
      [s * 0.102, 0.456, shoulderFrontZ(0.456) + 0.007],
      [s * 0.122, 0.456, shoulderFrontZ(0.456) + 0.006],
      [s * 0.116, 0.482, 0.068],
      [s * 0.096, 0.482, 0.069],
    ];
    trunk.patch(s < 0 ? [...strapUpper].reverse() : strapUpper, corsetDark);
    // Top cap & back strap over shoulder
    trunk.box(s * 0.108, 0.478, -0.008, 0.022, 0.014, 0.155, corsetDark, 0.003);
    trunk.box(s * 0.108, 0.432, -0.092, 0.022, 0.092, 0.014, corsetDark, 0.003);
  }

  // Front sweetheart bustline purple lace scallops & crisp corset lacing panel
  const corsetFrontZ = (y) => {
    if (y <= 0.174) return THREE.MathUtils.lerp(0.094, 0.089, (y - 0.146) / 0.028);
    if (y <= 0.214) return THREE.MathUtils.lerp(0.089, 0.099, (y - 0.174) / 0.04);
    if (y <= 0.26) return THREE.MathUtils.lerp(0.099, 0.12, (y - 0.214) / 0.046);
    if (y <= 0.308) return THREE.MathUtils.lerp(0.12, 0.153, (y - 0.26) / 0.048);
    if (y <= 0.354) return THREE.MathUtils.lerp(0.153, 0.148, (y - 0.308) / 0.046);
    return THREE.MathUtils.lerp(0.148, 0.121, (y - 0.354) / 0.042);
  };

  // Subtle sweetheart dip at center bustline
  trunk.patch(
    [
      [-0.032, 0.378, corsetFrontZ(0.378) + 0.0055],
      [0.032, 0.378, corsetFrontZ(0.378) + 0.0055],
      [0.046, 0.398, corsetFrontZ(0.398) + 0.0055],
      [-0.046, 0.398, corsetFrontZ(0.398) + 0.0055],
    ],
    skin
  );
  // Purple lace trim across upper bust edge
  trunk.patch(
    [
      [-0.106, 0.374, corsetFrontZ(0.374) + 0.004],
      [0.106, 0.374, corsetFrontZ(0.374) + 0.004],
      [0.114, 0.388, corsetFrontZ(0.388) + 0.004],
      [-0.114, 0.388, corsetFrontZ(0.388) + 0.004],
    ],
    purple
  );

  // Center front lace-up corset panel (y = 0.156 to 0.304)
  const panelSteps = [0.156, 0.188, 0.222, 0.26, 0.302];
  for (let i = 0; i < panelSteps.length - 1; i++) {
    const y0 = panelSteps[i];
    const y1 = panelSteps[i + 1];
    const z0 = corsetFrontZ(y0) + 0.003;
    const z1 = corsetFrontZ(y1) + 0.003;
    trunk.patch(
      [
        [-0.038, y0, z0],
        [0.038, y0, z0],
        [0.04, y1, z1],
        [-0.04, y1, z1],
      ],
      corsetPanel
    );
    // Vertical dark boning frames beside the lacing panel
    for (const s of [-1, 1]) {
      const strip = [
        [s * 0.038, y0, z0 + 0.001],
        [s * 0.05, y0, z0 + 0.001],
        [s * 0.052, y1, z1 + 0.001],
        [s * 0.04, y1, z1 + 0.001],
      ];
      trunk.patch(s < 0 ? [...strip].reverse() : strip, corsetDark);
    }
  }

  // 4 crisp X-lacing ribbons crossing the corset center panel
  const laceRows = [0.165, 0.198, 0.231, 0.264, 0.297];
  const halfRibbon = 0.0055;
  for (let i = 0; i < laceRows.length - 1; i++) {
    const y0 = laceRows[i];
    const y1 = laceRows[i + 1];
    const z0 = corsetFrontZ(y0) + 0.0065;
    const z1 = corsetFrontZ(y1) + 0.0065;
    const lx = 0.033;
    // Diagonal bottom-left to top-right
    trunk.patch(
      [
        [-lx, y0 - halfRibbon, z0],
        [-lx + 0.011, y0 - halfRibbon, z0],
        [lx, y1 + halfRibbon, z1],
        [lx - 0.011, y1 + halfRibbon, z1],
      ],
      laceLight
    );
    // Diagonal bottom-right to top-left
    trunk.patch(
      [
        [lx - 0.011, y0 - halfRibbon, z0],
        [lx, y0 - halfRibbon, z0],
        [-lx + 0.011, y1 + halfRibbon, z1],
        [-lx, y1 + halfRibbon, z1],
      ],
      purple
    );
    // Tiny silver eyelet dots along lacing edges
    for (const s of [-1, 1]) {
      trunk.box(s * 0.042, y0, z0 - 0.001, 0.007, 0.007, 0.005, silverShade, 0.001);
    }
  }

  // Subtle side corset boning seams
  for (const s of [-1, 1]) {
    trunk.box(s * 0.095, 0.23, 0.095, 0.008, 0.125, 0.008, corsetDark, 0.002);
  }
  trunk.done();

  // =========================================================================
  // 2) HEAD: Porcelain Face, Goth Makeup, Ears w/ Silver Piercings, Long Hair
  // =========================================================================
  const head = sculpt(headPivot, material);

  // Porcelain chamfered head sculpt
  head.loft(
    [
      [-0.166, 0.249, 0.245, 0.012, 0.018],
      [-0.137, 0.29, 0.281, 0.005, 0.02],
      [0.055, 0.316, 0.293, 0.001, 0.019],
      [0.14, 0.306, 0.287, -0.002, 0.017],
    ],
    skin
  );

  // Subtle pale nose
  head.box(0, -0.043, 0.15, 0.024, 0.022, 0.011, shifted(skin, 0.02), 0.003);

  // Soft rose-pink cheek blush
  for (const s of [-1, 1]) {
    head.box(s * 0.088, -0.054, 0.15, 0.04, 0.015, 0.005, "#e698a8", 0.002);
  }

  // Dark burgundy-wine goth lipstick
  head.box(0, -0.075, 0.15, 0.058, 0.02, 0.006, "#5b1c2e", 0.002);
  head.box(0, -0.082, 0.151, 0.036, 0.011, 0.006, "#7a2940", 0.002);
  head.box(0, -0.068, 0.151, 0.048, 0.006, 0.005, "#3d111e", 0.001);

  // Expressive goth eyes (thick black winged liner, white sclera, deep violet iris, catchlight)
  for (const s of [-1, 1]) {
    const ex = s * 0.068;
    // White sclera
    head.box(ex, -0.002, 0.15, 0.054, 0.038, 0.006, "#fbf9fe", 0.002);
    // Deep dark-violet iris
    head.box(s * 0.062, -0.004, 0.153, 0.031, 0.035, 0.006, "#28193d", 0.002);
    // Rich violet lower iris gleam
    head.box(s * 0.062, -0.014, 0.154, 0.024, 0.012, 0.005, "#593b7e", 0.001);
    // Crisp white catchlight sparkle
    head.box(s * 0.062 - 0.007, 0.005, 0.155, 0.01, 0.01, 0.005, "#ffffff", 0.001);
    // Thick goth upper eyeliner & outer wing
    head.box(ex, 0.018, 0.153, 0.06, 0.012, 0.007, "#191224", 0.002);
    head.box(s * 0.1, 0.021, 0.152, 0.015, 0.01, 0.006, "#191224", 0.001);
    // Arched dark eyebrow
    head.box(ex, 0.044, 0.15, 0.056, 0.011, 0.006, hairDark, 0.002);
  }

  // Exposed ears with small silver hoop/stud piercings (visible in both front-3/4 and side views)
  for (const s of [-1, 1]) {
    head.box(s * 0.172, -0.024, 0.046, 0.018, 0.068, 0.034, skin, 0.004);
    head.box(s * 0.176, -0.052, 0.048, 0.016, 0.018, 0.02, silver, 0.003);
    head.box(s * 0.175, -0.034, 0.038, 0.014, 0.01, 0.01, silverShade, 0.002);
  }

  // Blocky chamfered crown cap with horizontal violet-indigo highlight bands
  head.loft(
    [
      [0.082, 0.368, 0.314, -0.006, 0.016],
      [0.142, 0.376, 0.324, -0.01, 0.016],
      [0.154, 0.36, 0.312, -0.015, 0.011, hairMid],
      [0.173, 0.352, 0.302, -0.022, 0.011, hair],
      [0.183, 0.336, 0.286, -0.021, 0.009, hairViolet],
      [0.196, 0.322, 0.278, -0.022, 0.008, hair],
    ],
    hair
  );
  // Crisp stepped purple crown highlights on top/sides (matches reference blocky streaks)
  head.box(0.03, 0.168, 0.132, 0.18, 0.02, 0.036, hairViolet, 0.003);
  head.box(-0.04, 0.182, 0.06, 0.16, 0.016, 0.12, hairMid, 0.003);
  head.box(0.08, 0.176, -0.02, 0.12, 0.018, 0.17, hairViolet, 0.003);

  // Side hair panels (parted cleanly around the exposed ear!)
  for (const s of [-1, 1]) {
    // Upper temple cap above the ear
    head.loft(
      [
        [0.008, 0.072, 0.275, -0.018, 0.016],
        [0.076, 0.088, 0.316, -0.008, 0.019],
        [0.132, 0.086, 0.308, -0.011, 0.014],
      ],
      hair,
      s * 0.146
    );
    // Side hair mass flowing behind the ear down past the jawline
    head.loft(
      [
        [-0.225, 0.064, 0.172, -0.076, 0.016],
        [-0.12, 0.072, 0.192, -0.066, 0.017],
        [0.015, 0.078, 0.198, -0.058, 0.017],
      ],
      hairDark,
      s * 0.149
    );
    // Purple highlight ridges along side hair
    head.box(s * 0.182, 0.098, 0.018, 0.014, 0.03, 0.18, hairMid, 0.003);
    head.box(s * 0.186, 0.054, -0.045, 0.014, 0.044, 0.095, hairViolet, 0.003);
    head.box(s * 0.18, -0.085, -0.082, 0.016, 0.08, 0.072, hairMid, 0.004);
  }

  // Asymmetric side-swept bangs (parted toward character's right / viewer's left,
  // sweeping diagonally across forehead and dropping beside character's left temple
  // while keeping BOTH expressive goth eyes clearly visible!)
  for (const [x, w, yBot, yTop, zOff, tone] of [
    // Character's right side (viewer's left): shorter layered dark forehead fringe
    [-0.124, 0.044, 0.014, 0.112, 0.142, hairDark],
    [-0.088, 0.042, 0.052, 0.116, 0.145, hair],
    [-0.052, 0.04, 0.062, 0.118, 0.146, hairMid],
    // Center sweep transitioning into purple diagonal swoop
    [-0.014, 0.042, 0.056, 0.118, 0.148, hairViolet],
    [0.024, 0.044, 0.044, 0.116, 0.15, hairSheen],
    [0.062, 0.044, 0.03, 0.114, 0.151, hairViolet],
    [0.102, 0.046, -0.014, 0.112, 0.15, hairMid],
    [0.138, 0.048, -0.074, 0.108, 0.145, hairViolet],
  ]) {
    head.loft(
      [
        [yBot, w * 0.88, 0.042, zOff, 0.006],
        [yTop, w, 0.054, zOff - 0.003, 0.007],
      ],
      tone,
      x
    );
  }
  // Extra sweeping violet highlight ribbon across the diagonal swoop bang
  head.box(0.068, 0.066, 0.172, 0.105, 0.022, 0.014, hairSheen, 0.003);

  // Two slender front face-framing tendrils hanging past jaw onto collarbone (signature detail!)
  // Viewer's left (-X) tendril curves gently inward beside jaw/neck
  head.loft(
    [
      [-0.275, 0.034, 0.042, 0.102, 0.006, hairViolet],
      [-0.215, 0.044, 0.052, 0.118, 0.008, hairMid],
      [-0.125, 0.048, 0.062, 0.122, 0.008, hair],
      [0.03, 0.052, 0.068, 0.118, 0.009, hairDark],
    ],
    hair,
    -0.142
  );
  head.box(-0.128, -0.258, 0.108, 0.026, 0.038, 0.028, hairViolet, 0.005);

  // Viewer's right (+X) tendril frames cheek and drops in front of shoulder
  head.loft(
    [
      [-0.268, 0.036, 0.046, 0.108, 0.006, hairViolet],
      [-0.195, 0.048, 0.058, 0.124, 0.008, hairMid],
      [-0.08, 0.054, 0.068, 0.126, 0.009, hairViolet],
      [0.05, 0.056, 0.072, 0.122, 0.009, hair],
    ],
    hair,
    0.148
  );
  head.box(0.142, -0.255, 0.112, 0.028, 0.038, 0.028, hairSheen, 0.005);

  // Long layered back hair cascading down behind shoulders to mid-back!
  // Carefully angled slightly backward so the front plane clears back straps & shoulders cleanly.
  head.loft(
    [
      [-0.365, 0.422, 0.108, -0.178, 0.026, hair],
      [-0.265, 0.436, 0.122, -0.172, 0.025, hairDark],
      [-0.16, 0.398, 0.13, -0.148, 0.024, hair],
      [0.055, 0.382, 0.144, -0.104, 0.022, hairDark],
      [0.148, 0.368, 0.136, -0.088, 0.02, hair],
    ],
    hairDark
  );
  // Lower feathered/layered back hair tips (mid-back / upper waist length)
  for (const [lx, lw, yTip, yTop, lz, tone] of [
    [-0.165, 0.092, -0.39, -0.21, -0.166, hairDark],
    [-0.082, 0.104, -0.435, -0.23, -0.178, hair],
    [0.0, 0.116, -0.452, -0.24, -0.182, hairMid],
    [0.086, 0.104, -0.432, -0.23, -0.178, hair],
    [0.168, 0.092, -0.385, -0.21, -0.166, hairDark],
  ]) {
    head.loft(
      [
        [yTip, lw * 0.68, 0.062, lz - 0.008, 0.012, hairMid],
        [yTip + 0.055, lw * 0.94, 0.084, lz, 0.015, tone],
        [yTop, lw, 0.094, lz + 0.012, 0.016, hairDark],
      ],
      tone,
      lx
    );
  }
  // Outer flared shoulder-blade hair locks (gives the iconic layered side-profile silhouette!)
  for (const s of [-1, 1]) {
    head.loft(
      [
        [-0.315, 0.066, 0.092, -0.138, 0.014, hairMid],
        [-0.225, 0.078, 0.112, -0.122, 0.016, hair],
        [-0.115, 0.072, 0.118, -0.102, 0.016, hairDark],
      ],
      hair,
      s * 0.188
    );
    // Subtle purple highlight bar on the flowing back-side hair
    head.box(s * 0.178, -0.23, -0.152, 0.022, 0.078, 0.054, hairViolet, 0.005);
  }
  head.done();

  // =========================================================================
  // 3) ARMS & LEGS (Exact Style A articulated rig + Goth outfit details)
  // =========================================================================
  const parts = {
    bodyPivot,
    headPivot,
    hipY: HIP,
    seatFrame: { active: false },
    seatRig: { depth: 0.214, heelDepth: 0.087 },
  };

  for (const [side, prefix] of [
    [1, "left"],
    [-1, "right"],
  ]) {
    // --- UPPER ARM: Bare pale shoulder + dark trim + sheer lacy mesh sleeve ---
    const arm = (parts[prefix + "ArmPivot"] = pivot(
      bodyPivot,
      prefix + "Shoulder",
      side * 0.18,
      0.472,
      side * 0.004
    ));
    const upperSolid = sculpt(arm, material);
    // Bare pale shoulder/deltoid
    upperSolid.loft(
      [
        [-0.062, 0.1, 0.103, 0.002, 0.014],
        [0.012, 0.106, 0.11, 0, 0.014],
      ],
      skin
    );
    // Crisp dark top band where detached sheer mesh sleeve starts
    upperSolid.loft(
      [
        [-0.072, 0.105, 0.108, 0.002, 0.012],
        [-0.056, 0.106, 0.109, 0.002, 0.012, purpleDark],
      ],
      corsetDark
    );
    upperSolid.done();

    // Sheer lacy mesh upper sleeve
    const upperMesh = sculptTextured(arm, sleeveMat);
    upperMesh.loft(
      [
        [-0.272, 0.082, 0.083, 0, 0.013],
        [-0.165, 0.091, 0.092, 0.001, 0.015],
        [-0.068, 0.101, 0.104, 0.002, 0.014],
      ],
      3,
      9.8
    );
    upperMesh.done();

    // --- FOREARM & HAND: Sheer upper forearm -> Purple Cuff -> Black Fingerless Gauntlet -> Pale Fingers ---
    const elbow = (parts[prefix + "Elbow"] = pivot(arm, prefix + "Elbow", 0, -0.257));
    const lowerSheer = sculptTextured(elbow, sleeveMat);
    lowerSheer.loft(
      [
        [-0.096, 0.078, 0.08, 0.005, 0.012],
        [-0.01, 0.083, 0.084, 0, 0.013],
        [0.014, 0.084, 0.085, 0, 0.012],
      ],
      3,
      10.5
    );
    lowerSheer.done();

    const lowerSolid = sculpt(elbow, material);
    // Purple cuff trim at top of fingerless gauntlet
    lowerSolid.loft(
      [
        [-0.118, 0.084, 0.086, 0.007, 0.011],
        [-0.092, 0.086, 0.088, 0.005, 0.011, purple],
      ],
      purpleDark
    );
    // Solid charcoal-black forearm gauntlet
    lowerSolid.loft(
      [
        [-0.236, 0.066, 0.068, 0.011, 0.009],
        [-0.17, 0.076, 0.078, 0.009, 0.012, corsetLight],
        [-0.114, 0.082, 0.084, 0.007, 0.012],
      ],
      corset
    );
    // Purple wrist band trim
    lowerSolid.loft(
      [
        [-0.238, 0.071, 0.075, 0.011, 0.007],
        [-0.218, 0.073, 0.076, 0.011, 0.007, purple],
      ],
      purpleDark
    );
    // Black fingerless glove covering palm & back of hand
    lowerSolid.loft(
      [
        [-0.276, 0.068, 0.071, 0.013, 0.01],
        [-0.232, 0.065, 0.069, 0.012, 0.009],
      ],
      corsetDark
    );
    // Exposed pale fingertips peeking out of fingerless glove!
    lowerSolid.loft(
      [
        [-0.308, 0.052, 0.054, 0.014, 0.009],
        [-0.288, 0.066, 0.068, 0.013, 0.01],
        [-0.272, 0.065, 0.067, 0.013, 0.009],
      ],
      skin
    );
    // Gloved thumb base + bare pale thumb tip
    lowerSolid.box(-side * 0.029, -0.262, 0.035, 0.026, 0.028, 0.029, corsetDark, 0.005);
    lowerSolid.box(-side * 0.026, -0.281, 0.04, 0.022, 0.022, 0.022, shifted(skin, -0.05), 0.004);
    lowerSolid.done();
    parts[prefix + "HandMount"] = pivot(elbow, prefix + "HandMount", 0, -0.274, 0.049);

    // --- THIGH: Bare pale upper thigh + Black Garter Straps + Stocking Band + Fishnets ---
    const leg = (parts[prefix + "LegPivot"] = pivot(
      bodyPivot,
      prefix + "Hip",
      side * 0.096,
      -0.032,
      side * 0.022
    ));
    const thighSolid = sculpt(leg, material);
    // Bare porcelain upper thigh peeking cleanly below the ruffled mini skirt
    thighSolid.loft(
      [
        [-0.172, 0.146, 0.156, 0.003, 0.015],
        [-0.118, 0.163, 0.177, 0.002, 0.016],
        [-0.003, 0.178, 0.189, 0, 0.015],
      ],
      skin
    );
    // Two contoured vertical black garter straps + tiny silver clips per thigh
    for (const gx of [-0.026, 0.028]) {
      const strapX = gx * side;
      thighSolid.loft(
        [
          [-0.172, 0.013, 0.01, 0.081, 0.002],
          [-0.118, 0.013, 0.01, 0.09, 0.002],
          [-0.082, 0.013, 0.01, 0.092, 0.002],
        ],
        corsetDark,
        strapX
      );
      thighSolid.box(strapX, -0.166, 0.084, 0.015, 0.012, 0.01, silverShade, 0.002);
    }
    // Snug dark charcoal thigh-high stocking top band
    thighSolid.loft(
      [
        [-0.194, 0.145, 0.155, 0.003, 0.014],
        [-0.166, 0.154, 0.164, 0.003, 0.015, corsetDark],
      ],
      corset
    );
    thighSolid.done();

    // Seamless diagonal diamond fishnet stocking on lower thigh
    const thighFishnet = sculptTextured(leg, fishnetMat);
    thighFishnet.loft(
      [
        [-0.312, 0.109, 0.12, -0.004, 0.011],
        [-0.275, 0.117, 0.124, 0, 0.013],
        [-0.19, 0.14, 0.149, 0.003, 0.015],
      ],
      6,
      14.0
    );
    thighFishnet.done();

    // --- KNEE, CALF & CHUNKY GOTH PLATFORM COMBAT BOOTS ---
    const knee = (parts[prefix + "Knee"] = pivot(leg, prefix + "Knee", 0, -0.297));
    const soleY = -(HIP - 0.032 - 0.297);

    // Fishnet stockings continuing cleanly across the knee & calf into the boot top
    const shinFishnet = sculptTextured(knee, fishnetMat);
    shinFishnet.loft(
      [
        [soleY + 0.195, 0.087, 0.096, -0.008, 0.009],
        [soleY + 0.245, 0.093, 0.101, -0.008, 0.01],
        [soleY + 0.296, 0.107, 0.113, -0.003, 0.011],
        [-0.052, 0.114, 0.128, 0.002, 0.013],
        [-0.034, 0.108, 0.119, 0.001, 0.011],
        [0.01, 0.113, 0.122, -0.003, 0.011],
      ],
      5,
      14.5
    );
    shinFishnet.done();

    const bootSculpt = sculpt(knee, material);
    // Chunky goth platform lugged outsole (heel + forefoot platform sitting cleanly at soleY)
    bootSculpt.loft(
      [
        [soleY, 0.138, 0.228, 0.043, 0.009],
        [soleY + 0.015, 0.148, 0.242, 0.044, 0.011],
        [soleY + 0.05, 0.147, 0.238, 0.041, 0.011],
      ],
      outsole
    );
    // Subtle platform welt/ridge trim in dark violet-charcoal
    bootSculpt.box(0, soleY + 0.046, 0.161, 0.128, 0.011, 0.008, bootLight, 0.001);
    bootSculpt.box(0, soleY + 0.022, 0.162, 0.132, 0.01, 0.007, shifted(boot, 0.03), 0.001);
    for (const s of [-1, 1]) {
      bootSculpt.box(s * 0.072, soleY + 0.044, 0.046, 0.006, 0.01, 0.194, bootLight, 0.001);
      // Subtle arch heel-block accent on outer/inner sole
      bootSculpt.box(s * 0.072, soleY + 0.014, 0.018, 0.006, 0.022, 0.032, corsetDark, 0.001);
    }

    // Main boot vamp / chunky chamfered toe box
    bootSculpt.loft(
      [
        [soleY + 0.046, 0.146, 0.236, 0.041, 0.01],
        [soleY + 0.09, 0.144, 0.229, 0.041, 0.011],
        [soleY + 0.104, 0.139, 0.223, 0.043, 0.012],
        [soleY + 0.136, 0.118, 0.168, 0.024, 0.014],
      ],
      boot
    );
    // Reinforced toe-cap highlight
    bootSculpt.box(0, soleY + 0.076, 0.156, 0.108, 0.016, 0.01, bootLight, 0.003);

    // Tall mid-calf goth lace-up shaft + purple-tinted collar rim
    bootSculpt.loft(
      [
        [soleY + 0.092, 0.115, 0.138, -0.001, 0.014],
        [soleY + 0.168, 0.109, 0.131, -0.008, 0.013],
        [soleY + 0.214, 0.116, 0.134, -0.009, 0.012],
        [soleY + 0.228, 0.114, 0.13, -0.009, 0.013, bootLight],
      ],
      boot
    );
    // Recessed dark front tongue & side eyelet strips
    bootSculpt.box(0, soleY + 0.162, 0.062, 0.078, 0.108, 0.01, outsole, 0.004);
    for (const s of [-1, 1]) {
      bootSculpt.box(s * 0.036, soleY + 0.162, 0.069, 0.011, 0.098, 0.007, bootLight, 0.002);
    }
    // Crisp goth purple-grey boot laces
    for (const dy of [0.116, 0.138, 0.16, 0.182, 0.204]) {
      bootSculpt.box(0, soleY + dy, 0.071, 0.054, 0.008, 0.007, bootLace, 0.001);
    }
    bootSculpt.done();
  }

  // =========================================================================
  // 4) RIG ANIMATION (Exact Style A neutral pose + walk / run / panic / downed)
  // =========================================================================
  const {
    leftArmPivot: la,
    rightArmPivot: ra,
    leftElbow: le,
    rightElbow: re,
    leftLegPivot: ll,
    rightLegPivot: rl,
    leftKnee: lk,
    rightKnee: rk,
  } = parts;
  for (const arm of [la, ra]) arm.rotation.order = "YXZ";

  function setPose(state = "idle", phase = 0) {
    parts.seatFrame.active = false;
    bodyPivot.position.set(0, HIP, 0);
    bodyPivot.rotation.set(0, 0, 0);
    headPivot.rotation.set(0, -0.026, -0.014);
    la.rotation.set(0.035, 0.016, 0.165);
    ra.rotation.set(-0.017, -0.019, -0.229);
    le.rotation.set(-0.074, 0, 0.018);
    re.rotation.set(-0.111, 0, 0.02);
    ll.rotation.set(0, 0.065, 0);
    rl.rotation.set(0, -0.112, 0);
    lk.rotation.set(0, 0, 0);
    rk.rotation.set(0, 0, 0);

    if (state === "downed") {
      bodyPivot.position.y = 0.185;
      bodyPivot.rotation.x = -Math.PI / 2;
    } else if (state === "walk" || state === "run" || state === "panic") {
      const run = state !== "walk";
      const t = phase * (run ? 1.5 : 1);
      const s = Math.sin(t);
      const step = run ? 0.64 : 0.37;
      bodyPivot.position.y += Math.abs(Math.cos(t)) * (run ? 0.045 : 0.022);
      bodyPivot.rotation.set(run ? 0.15 : 0.02, s * 0.046, 0);
      headPivot.rotation.x = -bodyPivot.rotation.x * 0.68;
      ll.rotation.x = s * step;
      rl.rotation.x = -s * step;
      lk.rotation.x = Math.max(0, -s) * step * 0.75;
      rk.rotation.x = Math.max(0, s) * step * 0.75;
      la.rotation.x = -s * (run ? 0.62 : 0.31);
      ra.rotation.x = s * (run ? 0.62 : 0.31);
      le.rotation.x = re.rotation.x = run ? -0.69 : -0.11;
      if (state === "panic") {
        la.rotation.z = 0.4;
        ra.rotation.z = -0.4;
      }
    } else if (phase) {
      const shift = Math.sin(phase * 0.44);
      headPivot.rotation.y += shift * 0.038;
      la.rotation.x += shift * 0.014;
      ra.rotation.x -= shift * 0.012;
    }
  }

  setPose();
  return {
    group,
    parts,
    config,
    setPose,
    meta: { id: config.id, name: config.name, body: config.body, height: HEIGHT * scale },
    setWalkPhase: (phase) => setPose("walk", phase),
    dispose() {
      group.traverse((obj) => {
        if (obj.isMesh) obj.geometry.dispose();
      });
      material.dispose();
      fishnetMat.dispose();
      fishnetTex.dispose();
      sleeveMat.dispose();
      sleeveTex.dispose();
    },
  };
}
