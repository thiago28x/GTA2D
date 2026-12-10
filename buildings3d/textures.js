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
  const midDark = shadeHex(baseColor, -0.05, 0.2);
  const seam = shadeHex(baseColor, -0.16, 0.5);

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
export function createGrassTexture(baseColor = "#6aa83f", seed = 505) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  ctx.fillStyle = shadeHex(baseColor, 0);
  ctx.fillRect(0, 0, size, size);

  const light = shadeHex(baseColor, 0.06);
  const dark = shadeHex(baseColor, -0.06, 0.25);

  for (let i = 0; i < 65; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? light : dark;
    ctx.fillRect(x, y, 2, 1);
    if (rng() > 0.6) ctx.fillRect(x + 1, y - 1, 1, 1);
  }

  return finalizeTexture(canvas, true);
}

/**
 * Sandy beige driveway texture
 */
export function createDrivewayTexture(baseColor = "#c7bc9e", seed = 606) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(seed);

  ctx.fillStyle = shadeHex(baseColor, 0);
  ctx.fillRect(0, 0, size, size);

  const light = shadeHex(baseColor, 0.05);
  const dark = shadeHex(baseColor, -0.06, 0.2);

  for (let i = 0; i < 40; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? light : dark;
    ctx.fillRect(x, y, 1, 1);
  }

  return finalizeTexture(canvas, true);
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
