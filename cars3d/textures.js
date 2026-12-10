import * as THREE from "three";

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

export function finalizePixelTexture(canvas, repeat = false) {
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

export function createPixelMaterial(colorOrTexture, extra = {}) {
  const isTexture = colorOrTexture && colorOrTexture.isTexture;
  const params = {
    ...(isTexture ? { map: colorOrTexture, color: 0xffffff } : { color: colorOrTexture }),
    ...extra,
  };
  return new THREE.MeshLambertMaterial(params);
}

/**
 * Vertical bands in the 24x112 wrap texture (top-to-bottom in canvas coordinates).
 * UV mapping in geometry.js maps each tagged profile segment into its band with a half-texel inset.
 */
export const WRAP_TEX_W = 24;
export const WRAP_TEX_H = 112;

export const WRAP_BANDS = {
  underbody: { y0: 0, y1: 8 },
  front: { y0: 8, y1: 22 },
  hood: { y0: 22, y1: 38 },
  windshield: { y0: 38, y1: 52 },
  roof: { y0: 52, y1: 72 },
  rearWindow: { y0: 72, y1: 86 },
  trunk: { y0: 86, y1: 98 },
  rear: { y0: 98, y1: 112 },
};

/**
 * Generates the pixel-art wrap texture covering front, hood, windshield, roof,
 * rearWindow, trunk, rear, and underbody.
 */
export function createCarWrapTexture(spec) {
  const w = WRAP_TEX_W;
  const h = WRAP_TEX_H;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const { palette, features = {} } = spec;
  const body = palette.body;
  const bodyLight = palette.bodyLight || shadeHex(body, 0.08);
  const bodyDark = palette.bodyDark || shadeHex(body, -0.11, 0.35);
  const trim = palette.trim || "#252830";
  const bumper = palette.bumper || "#262932";
  const grille = palette.grille || "#1c1f26";
  const chrome = palette.chrome || null;
  const glass = palette.glass || "#273545";
  const glassHi = palette.glassHighlight || "#4f6780";
  const glassRim = "#181d25";

  // 1. Underbody
  ctx.fillStyle = "#181a20";
  ctx.fillRect(0, WRAP_BANDS.underbody.y0, w, WRAP_BANDS.underbody.y1 - WRAP_BANDS.underbody.y0);

  // 2. Front face (t=0 bumper at y1-1 -> t=1 nose lip at y0)
  {
    const { y0, y1 } = WRAP_BANDS.front;
    const bh = y1 - y0;
    ctx.fillStyle = body;
    ctx.fillRect(0, y0, w, bh);

    // Upper body nose strip & subtle shade
    ctx.fillStyle = bodyDark;
    ctx.fillRect(0, y0 + 2, w, 1);

    // Lower front bumper
    ctx.fillStyle = bumper;
    ctx.fillRect(0, y1 - 5, w, 5);
    if (chrome) {
      ctx.fillStyle = chrome;
      ctx.fillRect(1, y1 - 5, w - 2, 1);
    }
    ctx.fillStyle = "#14161b";
    ctx.fillRect(0, y1 - 2, w, 2);

    // Center grille
    const gx = features.narrowGrille ? 8 : 6;
    const gw = w - gx * 2;
    ctx.fillStyle = chrome || trim;
    ctx.fillRect(gx - 1, y0 + 3, gw + 2, 6);
    ctx.fillStyle = grille;
    ctx.fillRect(gx, y0 + 4, gw, 4);
    // Horizontal grille slats
    ctx.fillStyle = chrome ? "#6f7782" : "#343944";
    ctx.fillRect(gx + 1, y0 + 5, gw - 2, 1);
    if (features.luxuryGrille) {
      for (let sx = gx + 1; sx < gx + gw - 1; sx += 2) {
        ctx.fillRect(sx, y0 + 4, 1, 4);
      }
    }

    // Headlights
    const hlColor = "#f4eed2";
    const hlGlow = "#ffffff";
    const amber = "#e08b2c";
    ctx.fillStyle = hlColor;
    ctx.fillRect(1, y0 + 4, 4, 3);
    ctx.fillRect(w - 5, y0 + 4, 4, 3);
    ctx.fillStyle = hlGlow;
    ctx.fillRect(2, y0 + 4, 2, 2);
    ctx.fillRect(w - 4, y0 + 4, 2, 2);
    // Corner amber turn signals
    ctx.fillStyle = amber;
    ctx.fillRect(1, y0 + 6, 1, 1);
    ctx.fillRect(w - 2, y0 + 6, 1, 1);
  }

  // 3. Hood (t=0 nose at y1-1 -> t=1 windshield cowl at y0)
  {
    const { y0, y1 } = WRAP_BANDS.hood;
    const bh = y1 - y0;
    ctx.fillStyle = body;
    ctx.fillRect(0, y0, w, bh);

    // Subtle center panel highlight & side shutlines
    ctx.fillStyle = bodyLight;
    ctx.fillRect(5, y0 + 2, w - 10, bh - 4);
    ctx.fillStyle = bodyDark;
    ctx.fillRect(3, y0 + 1, 1, bh - 2);
    ctx.fillRect(w - 4, y0 + 1, 1, bh - 2);

    // Dark windshield wiper / cowl vents at base of windshield
    ctx.fillStyle = trim;
    ctx.fillRect(3, y0, w - 6, 2);
  }

  // 4. Windshield (t=0 cowl at y1-1 -> t=1 roof at y0)
  {
    const { y0, y1 } = WRAP_BANDS.windshield;
    const bh = y1 - y0;
    ctx.fillStyle = body;
    ctx.fillRect(0, y0, w, bh);

    // Glass inset inside A-pillars
    ctx.fillStyle = glassRim;
    ctx.fillRect(1, y0, w - 2, bh);
    ctx.fillStyle = glass;
    ctx.fillRect(2, y0 + 1, w - 4, bh - 2);

    // Crisp pixel sky reflection streak across glass
    ctx.fillStyle = glassHi;
    ctx.fillRect(4, y0 + 2, 7, 2);
    ctx.fillRect(6, y0 + 4, 5, 2);
    ctx.fillRect(14, y0 + 3, 4, 1);
  }

  // 5. Roof (t=0 front at y1-1 -> t=1 back at y0)
  {
    const { y0, y1 } = WRAP_BANDS.roof;
    const bh = y1 - y0;
    ctx.fillStyle = bodyLight;
    ctx.fillRect(0, y0, w, bh);

    // Subtle roof rail shading along left/right edges
    ctx.fillStyle = body;
    ctx.fillRect(0, y0, 2, bh);
    ctx.fillRect(w - 2, y0, 2, bh);
    ctx.fillRect(0, y0, w, 1);
    ctx.fillRect(0, y1 - 1, w, 1);

    // Sunroof for silver luxury sedan
    if (features.sunroof) {
      const sx = 5;
      const sw = w - 10;
      const sy = y0 + 4;
      const sh = bh - 8;
      ctx.fillStyle = "#5c6570";
      ctx.fillRect(sx - 1, sy - 1, sw + 2, sh + 2);
      ctx.fillStyle = glassRim;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = glass;
      ctx.fillRect(sx + 1, sy + 1, sw - 2, sh - 2);
      ctx.fillStyle = glassHi;
      ctx.fillRect(sx + 2, sy + 2, 5, 2);
      ctx.fillRect(sx + 4, sy + 4, 4, 1);
    }
  }

  // 6. Rear window (t=0 roof back at y1-1 -> t=1 trunk at y0)
  {
    const { y0, y1 } = WRAP_BANDS.rearWindow;
    const bh = y1 - y0;
    ctx.fillStyle = body;
    ctx.fillRect(0, y0, w, bh);

    ctx.fillStyle = glassRim;
    ctx.fillRect(2, y0, w - 4, bh);
    ctx.fillStyle = glass;
    ctx.fillRect(3, y0 + 1, w - 6, bh - 2);
    ctx.fillStyle = glassHi;
    ctx.fillRect(5, y0 + 3, 6, 1);
    ctx.fillRect(13, y0 + 5, 4, 1);
  }

  // 7. Trunk / hatch lip (t=0 rearWindow at y1-1 -> t=1 rear edge at y0)
  {
    const { y0, y1 } = WRAP_BANDS.trunk;
    const bh = y1 - y0;
    ctx.fillStyle = body;
    ctx.fillRect(0, y0, w, bh);
    ctx.fillStyle = bodyLight;
    ctx.fillRect(4, y0 + 2, w - 8, Math.max(1, bh - 4));
    ctx.fillStyle = bodyDark;
    ctx.fillRect(3, y0 + 1, 1, bh - 2);
    ctx.fillRect(w - 4, y0 + 1, 1, bh - 2);
  }

  // 8. Rear face (t=0 tail top at y1-1 -> t=1 rear bumper bottom at y0)
  {
    const { y0, y1 } = WRAP_BANDS.rear;
    const bh = y1 - y0;
    ctx.fillStyle = body;
    ctx.fillRect(0, y0, w, bh);

    // Lower rear bumper (near y0 because t=1 is bottom)
    ctx.fillStyle = bumper;
    ctx.fillRect(0, y0, w, 5);
    if (chrome) {
      ctx.fillStyle = chrome;
      ctx.fillRect(1, y0 + 4, w - 2, 1);
    }
    ctx.fillStyle = "#14161b";
    ctx.fillRect(0, y0, w, 2);

    // License plate recess
    ctx.fillStyle = "#e6e8eb";
    ctx.fillRect(9, y0 + 6, 6, 3);
    ctx.fillStyle = "#48505c";
    ctx.fillRect(10, y0 + 7, 4, 1);

    // Taillights (near upper tail y0+6..y0+9)
    ctx.fillStyle = "#d93426";
    ctx.fillRect(1, y0 + 6, 5, 3);
    ctx.fillRect(w - 6, y0 + 6, 5, 3);
    ctx.fillStyle = "#f08a28";
    ctx.fillRect(1, y0 + 6, 1, 2);
    ctx.fillRect(w - 2, y0 + 6, 1, 2);
    ctx.fillStyle = bodyDark;
    ctx.fillRect(0, y1 - 2, w, 2);
  }

  return finalizePixelTexture(canvas, false);
}

/**
 * Generates the side-profile pixel-art texture mapped directly onto the extruded
 * 2D side silhouette caps (xMin..xMax, yMin..yMax).
 */
export function createCarSideTexture(spec) {
  const { bounds, palette, sideWindows, wheels, features = {} } = spec;
  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;

  // ~18 texels per world unit for crisp windows, pillars, seams, and taxi checkers
  const texW = Math.max(48, Math.round(spanX * 18));
  const texH = Math.max(18, Math.round(spanY * 18));

  const canvas = document.createElement("canvas");
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext("2d");

  const toPxX = (x) => ((x - bounds.xMin) / spanX) * texW;
  const toPxY = (y) => (1 - (y - bounds.yMin) / spanY) * texH;

  const body = palette.body;
  const bodyLight = palette.bodyLight || shadeHex(body, 0.07);
  const bodyDark = palette.bodyDark || shadeHex(body, -0.12, 0.3);
  const trim = palette.trim || "#262932";
  const bumper = palette.bumper || "#252830";
  const chrome = palette.chrome || null;
  const glass = palette.glass || "#273545";
  const glassHi = palette.glassHighlight || "#4c637a";
  const glassRim = "#181d25";

  // Base body fill
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, texW, texH);

  // Subtle lower rocker shadow
  const rockerY = Math.round(toPxY(bounds.yMin + 0.12));
  ctx.fillStyle = bodyDark;
  ctx.fillRect(0, rockerY, texW, texH - rockerY);

  // Subtle upper body highlight along waist/beltline
  const beltY = Math.round(toPxY(spec.beltlineY ?? bounds.yMin + 0.48));
  ctx.fillStyle = bodyLight;
  ctx.fillRect(0, beltY - 1, texW, 1);

  // Side molding / chrome rub strip
  if (features.sideTrim !== false) {
    const stripY = Math.round(toPxY(spec.trimY ?? bounds.yMin + 0.25));
    const rearStop = Math.round(toPxX(wheels[0].x + wheels[0].archR + 0.04));
    const frontStart = Math.round(toPxX(wheels[1].x - wheels[1].archR - 0.04));
    ctx.fillStyle = chrome || trim;
    if (frontStart > rearStop) {
      ctx.fillRect(rearStop, stripY, frontStart - rearStop, 1);
    }
    // Front/rear bumper side wrap corners
    ctx.fillStyle = bumper;
    ctx.fillRect(0, stripY, 4, texH - stripY);
    ctx.fillRect(texW - 4, stripY, 4, texH - stripY);
  }

  // Taxi side checkered stripe (2-row crisp black/yellow checkerboard between wheel arches)
  if (features.taxiCheckers) {
    const xStart = Math.round(toPxX(wheels[0].x + wheels[0].archR + 0.02));
    const xEnd = Math.round(toPxX(wheels[1].x - wheels[1].archR - 0.02));
    const yCheck = Math.round(toPxY(spec.checkerY ?? bounds.yMin + 0.34));
    ctx.fillStyle = "#1a1c22";
    ctx.fillRect(xStart, yCheck - 1, xEnd - xStart, 4);
    for (let cx = xStart; cx < xEnd; cx += 2) {
      const idx = Math.floor((cx - xStart) / 2);
      ctx.fillStyle = idx % 2 === 0 ? "#f4c230" : "#1a1c22";
      ctx.fillRect(cx, yCheck, 2, 1);
      ctx.fillStyle = idx % 2 === 1 ? "#f4c230" : "#1a1c22";
      ctx.fillRect(cx, yCheck + 1, 2, 1);
    }
  }

  // Side windows (drawn as inset polygons with crisp dark window frames & pillars)
  if (sideWindows && sideWindows.length > 0) {
    for (const winPoly of sideWindows) {
      // Dark window border
      ctx.fillStyle = glassRim;
      ctx.beginPath();
      winPoly.forEach(([wx, wy], i) => {
        const px = Math.round(toPxX(wx));
        const py = Math.round(toPxY(wy));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();

      // Inner tinted glass (shrunk toward window centroid by ~1px)
      let cx = 0;
      let cy = 0;
      for (const [wx, wy] of winPoly) {
        cx += toPxX(wx);
        cy += toPxY(wy);
      }
      cx /= winPoly.length;
      cy /= winPoly.length;

      ctx.fillStyle = glass;
      ctx.beginPath();
      winPoly.forEach(([wx, wy], i) => {
        const px = toPxX(wx);
        const py = toPxY(wy);
        const sx = Math.round(px + Math.sign(cx - px) * 0.8);
        const sy = Math.round(py + Math.sign(cy - py) * 0.8);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();

      // Subtle upper highlight pixel inside window
      ctx.fillStyle = glassHi;
      ctx.fillRect(Math.round(cx - 2), Math.round(cy - 1), 3, 1);
    }
  }

  // Crisp B-pillars / door vertical shutlines & handles
  if (spec.pillarsX) {
    for (const pxWorld of spec.pillarsX) {
      const px = Math.round(toPxX(pxWorld));
      const topY = Math.round(toPxY(bounds.yMax - 0.05));
      ctx.fillStyle = trim;
      ctx.fillRect(px, topY, 1, beltY - topY);
      ctx.fillStyle = bodyDark;
      ctx.fillRect(px, beltY, 1, rockerY - beltY);
    }
  }

  // Door handles
  if (spec.doorHandlesX) {
    const hy = Math.round(toPxY((spec.beltlineY ?? 0.65) - 0.09));
    for (const hxWorld of spec.doorHandlesX) {
      const hx = Math.round(toPxX(hxWorld));
      ctx.fillStyle = trim;
      ctx.fillRect(hx, hy, 2, 1);
    }
  }

  // Side corner lights (front amber, rear red)
  const lightY = Math.round(toPxY(bounds.yMin + 0.34));
  ctx.fillStyle = "#e03a2c";
  ctx.fillRect(0, lightY, 2, 2);
  ctx.fillStyle = "#f2b844";
  ctx.fillRect(texW - 2, lightY, 2, 2);

  // Dark wheel arch lip shading around each wheel cutout
  for (const wInfo of wheels) {
    const wx = toPxX(wInfo.x);
    const wy = toPxY(wInfo.y);
    const r = (wInfo.archR / spanX) * texW;
    ctx.fillStyle = "#16181e";
    ctx.fillRect(Math.round(wx - r - 1), Math.round(wy - r - 1), Math.round(r * 2 + 2), Math.round(r + 2));
  }

  return finalizePixelTexture(canvas, false);
}

/**
 * Crisp 16x16 pixel-art tire & silver hubcap texture for wheel outer faces.
 */
export function createWheelTexture(rimColor = "#cfd5dc") {
  const size = 16;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#17191f";
  ctx.fillRect(0, 0, size, size);

  // Tire ring subtle contrast
  ctx.fillStyle = "#262932";
  ctx.fillRect(3, 3, 10, 10);
  ctx.fillStyle = "#14161b";
  ctx.fillRect(4, 4, 8, 8);

  // Bright hubcap / rim
  ctx.fillStyle = rimColor;
  ctx.fillRect(5, 5, 6, 6);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(6, 6, 4, 4);
  ctx.fillStyle = "#59606c";
  ctx.fillRect(7, 7, 2, 2);

  return finalizePixelTexture(canvas, false);
}

/**
 * Crisp pixel-art rooftop TAXI sign texture (front/back faces).
 */
export function createTaxiSignTexture() {
  const w = 16;
  const h = 8;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f4ee";
  ctx.fillRect(0, 0, w, h);

  // Border frame
  ctx.fillStyle = "#24262e";
  ctx.fillRect(0, 0, w, 1);
  ctx.fillRect(0, h - 1, w, 1);
  ctx.fillRect(0, 0, 1, h);
  ctx.fillRect(w - 1, 0, 1, h);

  // Pixelated "TAXI" glyphs (3px tall, centered)
  ctx.fillStyle = "#1f2229";
  // T
  ctx.fillRect(2, 2, 3, 1);
  ctx.fillRect(3, 3, 1, 3);
  // A
  ctx.fillRect(6, 2, 2, 1);
  ctx.fillRect(6, 3, 1, 3);
  ctx.fillRect(7, 3, 1, 3);
  ctx.fillRect(6, 4, 2, 1);
  // X
  ctx.fillRect(9, 2, 1, 1);
  ctx.fillRect(11, 2, 1, 1);
  ctx.fillRect(10, 3, 1, 2);
  ctx.fillRect(9, 5, 1, 1);
  ctx.fillRect(11, 5, 1, 1);
  // I
  ctx.fillRect(13, 2, 1, 4);

  return finalizePixelTexture(canvas, false);
}

/**
 * Checkered asphalt road / sidewalk pixel-art texture matching cars.png.
 */
export function createRoadCheckerTexture(colorA = "#747578", colorB = "#828386") {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const half = size / 2;
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = colorB;
  ctx.fillRect(0, 0, half, half);
  ctx.fillRect(half, half, half, half);

  return finalizePixelTexture(canvas, true);
}
