import * as THREE from "three";

export const TEXELS_PER_UNIT = 16;

function hexToRgb(hex) {
  const n = typeof hex === "number" ? hex : parseInt(String(hex).replace("#", ""), 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

function clamp(v, lo = 0, hi = 255) {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

export function shadeHex(hex, amount, coolShift = 0) {
  const { r, g, b } = hexToRgb(hex);
  const nr = clamp(r + amount * 255 - coolShift * 14);
  const ng = clamp(g + amount * 255 - coolShift * 6);
  const nb = clamp(b + amount * 255 + coolShift * 18);
  return `rgb(${nr},${ng},${nb})`;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(canvas, repeat = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Horizontal clapboard wood siding (3px planks with subtle shadow line & plank grain)
 * Canvas: 32x32 (represents 2x2 world units at 16 texels/unit)
 */
export function createSidingTexture(baseColor, seed = 101) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  const base = shadeHex(baseColor, 0);
  const light = shadeHex(baseColor, 0.06);
  const midDark = shadeHex(baseColor, -0.04, 0.15);
  const seam = shadeHex(baseColor, -0.11, 0.35);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const plankH = 4;
  for (let y = 0; y < size; y += plankH) {
    // Top highlight of each plank
    ctx.fillStyle = light;
    ctx.fillRect(0, y, size, 1);

    // Subtle horizontal variation per plank
    for (let x = 0; x < size; x += 4) {
      const r = rng();
      if (r < 0.28) {
        ctx.fillStyle = midDark;
        ctx.fillRect(x, y + 1, 4, 2);
      } else if (r > 0.8) {
        ctx.fillStyle = light;
        ctx.fillRect(x, y + 1, 3, 1);
      }
    }

    // Occasional vertical plank joint
    const jointX = Math.floor(rng() * size);
    ctx.fillStyle = seam;
    ctx.fillRect(jointX, y + 1, 1, plankH - 1);

    // Bottom shadow lip of clapboard
    ctx.fillStyle = seam;
    ctx.fillRect(0, y + plankH - 1, size, 1);
  }

  return finalizeTexture(canvas, true);
}

/**
 * Staggered roof shingles (matches the teal-green shingled roofs in reference #6)
 * Canvas: 32x32 (2x2 world units)
 */
export function createShingleTexture(baseColor, seed = 202) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  const rowH = 4;
  const tileW = 8;

  for (let row = 0; row < size / rowH; row++) {
    const y = row * rowH;
    const offset = (row % 2) * (tileW / 2);

    for (let col = -1; col <= size / tileW; col++) {
      const x = col * tileW + offset;
      const v = rng();
      let fill = shadeHex(baseColor, 0);
      if (v < 0.25) fill = shadeHex(baseColor, -0.06, 0.35);
      else if (v > 0.78) fill = shadeHex(baseColor, 0.07);

      ctx.fillStyle = fill;
      ctx.fillRect(x, y, tileW, rowH);

      // Top edge highlight
      ctx.fillStyle = shadeHex(baseColor, 0.04);
      ctx.fillRect(x + 1, y, tileW - 2, 1);

      // Left vertical notch
      ctx.fillStyle = shadeHex(baseColor, -0.14, 0.5);
      ctx.fillRect(x, y, 1, rowH);

      // Bottom overlapping shadow line
      ctx.fillStyle = shadeHex(baseColor, -0.18, 0.65);
      ctx.fillRect(x, y + rowH - 1, tileW, 1);
    }
  }

  return finalizeTexture(canvas, true);
}

/**
 * Corrugated metal roof (used on carports, awnings, coastal roofs)
 * Canvas: 32x32 (2x2 world units)
 */
export function createCorrugatedTexture(baseColor, seed = 303) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  const base = shadeHex(baseColor, 0);
  const hi = shadeHex(baseColor, 0.09);
  const lo = shadeHex(baseColor, -0.14, 0.45);
  const mid = shadeHex(baseColor, -0.05, 0.2);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Ribbed ridges running along V (y axis)
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = hi;
    ctx.fillRect(x, 0, 1, size);
    ctx.fillStyle = base;
    ctx.fillRect(x + 1, 0, 1, size);
    ctx.fillStyle = mid;
    ctx.fillRect(x + 2, 0, 1, size);
    ctx.fillStyle = lo;
    ctx.fillRect(x + 3, 0, 1, size);
  }

  // Subtle horizontal panel overlap seam
  ctx.fillStyle = lo;
  ctx.fillRect(0, 15, size, 1);
  for (let x = 0; x < size; x += 8) {
    if (rng() > 0.3) {
      ctx.fillStyle = hi;
      ctx.fillRect(x + 1, 14, 1, 1);
    }
  }

  return finalizeTexture(canvas, true);
}

/**
 * Vertical wooden slats / shutters texture
 */
export function createWoodPlankTexture(baseColor, seed = 404) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  const plankW = 4;
  for (let x = 0; x < size; x += plankW) {
    const tone = (rng() - 0.5) * 0.08;
    ctx.fillStyle = shadeHex(baseColor, tone);
    ctx.fillRect(x, 0, plankW, size);

    ctx.fillStyle = shadeHex(baseColor, tone + 0.05);
    ctx.fillRect(x + 1, 0, 1, size);

    ctx.fillStyle = shadeHex(baseColor, -0.18, 0.4);
    ctx.fillRect(x + plankW - 1, 0, 1, size);
  }

  return finalizeTexture(canvas, true);
}

/**
 * Crisp cozy lawn grass texture with sparse subtle blade clusters
 */
export function createGrassTexture(baseColor = "#7dc243", seed = 505) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  ctx.fillStyle = shadeHex(baseColor, 0);
  ctx.fillRect(0, 0, size, size);

  const light = shadeHex(baseColor, 0.07);
  const warmLight = shadeHex(baseColor, 0.04, -0.3);
  const dark = shadeHex(baseColor, -0.06, 0.18);

  for (let i = 0; i < 95; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    const r = rng();
    ctx.fillStyle = r > 0.62 ? light : r > 0.32 ? warmLight : dark;
    ctx.fillRect(x, y, 2, 1);
    if (rng() > 0.55) ctx.fillRect(x + 1, y - 1, 1, 1);
  }

  return finalizeTexture(canvas, true);
}

const DRIVEWAY_COLORS = [
  "#c8be9f", // sandy tan
  "#b8b5ad", // concrete gray
  "#464d56", // dark asphalt
  "#6e737b", // slate gray
  "#a87b68", // terracotta paver
];

export function pickDrivewayColor(seed = 0) {
  const idx = Math.abs(Math.floor(Number(seed) || 0)) % DRIVEWAY_COLORS.length;
  return DRIVEWAY_COLORS[idx];
}

/**
 * Sandy beige driveway texture
 */
export function createDrivewayTexture(baseColor = "#dfd4b6", seed = 606) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  ctx.fillStyle = shadeHex(baseColor, 0);
  ctx.fillRect(0, 0, size, size);

  const light = shadeHex(baseColor, 0.05);
  const dark = shadeHex(baseColor, -0.05, 0.15);

  for (let i = 0; i < 42; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? light : dark;
    ctx.fillRect(x, y, 1, 1);
  }

  return finalizeTexture(canvas, true);
}

/**
 * Warm concrete slab texture with subtle expansion joints for pads, driveways & parking lots
 */
export function createConcreteTexture(baseColor = "#ddd3b8", seed = 616) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  ctx.fillStyle = shadeHex(baseColor, 0);
  ctx.fillRect(0, 0, size, size);

  const light = shadeHex(baseColor, 0.04);
  const dark = shadeHex(baseColor, -0.04, 0.12);
  const seam = shadeHex(baseColor, -0.09, 0.22);

  for (let i = 0; i < 32; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? light : dark;
    ctx.fillRect(x, y, 1, 1);
  }

  // Subtle concrete slab seam grid
  ctx.fillStyle = seam;
  ctx.fillRect(0, 15, size, 1);
  ctx.fillRect(15, 0, 1, size);

  return finalizeTexture(canvas, true);
}

/**
 * Corrugated metal roof with rusty patch panels (Ref #3 Bayou Stilt Cabin)
 */
export function createPatchedCorrugatedTexture(baseColor, patchColor = "#a85a32", seed = 313) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  const drawRibs = (x0, y0, w, h, col) => {
    const base = shadeHex(col, 0);
    const hi = shadeHex(col, 0.09);
    const mid = shadeHex(col, -0.05, 0.2);
    const lo = shadeHex(col, -0.14, 0.45);
    for (let x = x0; x < x0 + w; x++) {
      const mod = ((x % 4) + 4) % 4;
      ctx.fillStyle = mod === 0 ? hi : mod === 1 ? base : mod === 2 ? mid : lo;
      ctx.fillRect(x, y0, 1, h);
    }
  };

  drawRibs(0, 0, size, size, baseColor);

  // Add 1-2 rusty sheet metal patches aligned to ribs
  const patchX = Math.floor(rng() * 5) * 4;
  const patchY = Math.floor(rng() * 14);
  drawRibs(patchX, patchY, 8, 12, patchColor);

  if (rng() > 0.35) {
    const px2 = ((patchX + 16) % 24);
    drawRibs(px2, (patchY + 14) % 20, 4, 10, patchColor);
  }

  ctx.fillStyle = shadeHex(baseColor, -0.16, 0.4);
  ctx.fillRect(0, 15, size, 1);

  return finalizeTexture(canvas, true);
}

/**
 * Crisp pixel-art brick texture (for Ref #4 Farmhouse chimney)
 */
export function createBrickTexture(baseColor = "#a84b39", seed = 414) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  const mortar = shadeHex(baseColor, -0.22, 0.35);
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, size, size);

  const rowH = 4;
  const brickW = 8;
  for (let row = 0; row < size / rowH; row++) {
    const y = row * rowH;
    const off = (row % 2) * 4;
    for (let col = -1; col <= size / brickW; col++) {
      const x = col * brickW + off;
      const tone = (rng() - 0.5) * 0.12;
      ctx.fillStyle = shadeHex(baseColor, tone);
      ctx.fillRect(x + 1, y + 1, brickW - 1, rowH - 1);
      ctx.fillStyle = shadeHex(baseColor, tone + 0.06);
      ctx.fillRect(x + 1, y + 1, brickW - 2, 1);
    }
  }

  return finalizeTexture(canvas, true);
}

/**
 * Compact 5x7 pixel-art bitmap font for crisp rooftop billboard signs (HONEY, FRUIT, etc.)
 */
const PIXEL_FONT_5X7 = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  0: ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  4: ["10010", "10010", "10010", "11111", "00010", "00010", "00010"],
  5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  6: ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

export function createSignTexture(
  rawText = "HONEY",
  { bgColor = "#f2c144", textColor = "#241d29", borderColor = "#241d29" } = {}
) {
  const text = String(rawText || "SHOP").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[‘’]/g, "'").replace(/[–—]/g, "-").trim().slice(0, 24) || "SHOP";
  const scale = 4;
  const charW = 5 * scale;
  const charH = 7 * scale;
  const gap = 2 * scale;
  const padX = 4 * scale;
  const padY = 3 * scale;

  const w = Math.max(128, text.length * (charW + gap) - gap + padX * 2);
  const h = charH + padY * 2;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = borderColor;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = bgColor;
  ctx.fillRect(6, 6, w - 12, h - 12);

  const totalTextW = text.length * (charW + gap) - gap;
  let cursorX = Math.floor((w - totalTextW) * 0.5);
  const startY = Math.floor((h - charH) * 0.5);

  // Slightly bolder strokes (+1px overlap) + mipmapped linear sampling into the low-res pixel buffer
  // prevents thin strokes from dropping out on 45° isometric foreshortened signboards
  function luminance(color) {
    const { r, g, b } = new THREE.Color(color);
    return .2126 * r + .7152 * g + .0722 * b;
  }
  const background = luminance(bgColor);
  const ink = luminance(textColor);
  const contrast = (fg) => (Math.max(background, fg) + .05) / (Math.min(background, fg) + .05);
  const fallbacks = ["#110e13", "#fff9ed", "#000000", "#ffffff"];
  // Retain the authored palette whenever it meets a strong text contrast.
  // Otherwise the painted lettering, not the building, shifts to readable ink.
  ctx.fillStyle = contrast(ink) >= 4.5 ? textColor
    : fallbacks.find(color => contrast(luminance(color)) >= 4.5);
  for (const ch of text) {
    const glyph = PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[" "];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (glyph[r][c] === "1") {
          ctx.fillRect(cursorX + c * scale, startY + r * scale, scale + 2, scale + 2);
        }
      }
    }
    cursorX += charW + gap;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Helper to create a crisp matte pixel-art MeshLambertMaterial
 */
export function createPixelMaterial(colorOrTexture, extra = {}) {
  const isTexture = colorOrTexture && colorOrTexture.isTexture;
  const params = {
    ...(isTexture ? { map: colorOrTexture, color: 0xffffff } : { color: colorOrTexture }),
    ...extra,
  };
  return new THREE.MeshLambertMaterial(params);
}
