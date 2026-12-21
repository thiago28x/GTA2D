import * as THREE from "three";
import { afterhoursDecalCanvas, paintAfterhoursDecal } from "./afterhours-decal-painter.js";
import { paintCherryPoppersSide, paintCherryPoppersWindshield } from "./cherry-poppers-truck.js";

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

// Tiny 3x5 pixel bitmap font for "POLICE", "SWAT", "EMS", etc.
const TINY_FONT = {
  P: ["111", "101", "111", "100", "100"],
  O: ["111", "101", "101", "101", "111"],
  L: ["100", "100", "100", "100", "111"],
  I: ["111", "010", "010", "010", "111"],
  C: ["111", "100", "100", "100", "111"],
  E: ["111", "100", "110", "100", "111"],
  S: ["111", "100", "111", "001", "111"],
  W: ["101", "101", "111", "111", "101"],
  A: ["010", "101", "111", "101", "101"],
  T: ["111", "010", "010", "010", "010"],
  F: ["111", "100", "110", "100", "100"],
  D: ["110", "101", "101", "101", "110"],
  R: ["110", "101", "110", "101", "101"],
};

function drawTinyPixelText(ctx, text, startX, startY, color, scale = 1) {
  ctx.fillStyle = color;
  let cx = startX;
  for (const ch of String(text).toUpperCase()) {
    const glyph = TINY_FONT[ch];
    if (!glyph) {
      cx += 2 * scale;
      continue;
    }
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] === "1") {
          ctx.fillRect(cx + col * scale, startY + row * scale, scale, scale);
        }
      }
    }
    cx += 4 * scale;
  }
}

/**
 * Generates the pixel-art wrap texture covering front, hood, windshield, roof,
 * rearWindow, trunk, rear, and underbody.
 */
function fillLensOval(ctx, color, x, y, rx, ry, angle = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fill();
}

export function createCarWrapTexture(spec) {
  const w = WRAP_TEX_W;
  const h = WRAP_TEX_H;
  const { palette, features = {} } = spec;
  // Only the Corsa fascia needs half-pixel curves. Keep the same UV layout.
  const scale = features.livery === "corsa" || features.iceCreamLivery ? 2 : 1;
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const body = palette.body;
  const bodyLight = palette.bodyLight || shadeHex(body, 0.08);
  const bodyDark = palette.bodyDark || shadeHex(body, -0.11, 0.35);
  const accent = palette.accent || bodyLight;
  const roofColor = palette.roof || bodyLight;
  const roofDark = palette.roofDark || shadeHex(roofColor, -0.07);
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
    const frontColor = features.bugattiTwoTone
      ? accent
      : features.busLivery
        ? palette.lowerBand || "#1c8f96"
        : body;
    ctx.fillStyle = frontColor;
    ctx.fillRect(0, y0, w, bh);

    // Upper body nose strip & subtle shade
    ctx.fillStyle = features.fireTruckLivery ? "#f2f1eb" : bodyDark;
    ctx.fillRect(0, y0 + 1, w, features.fireTruckLivery ? 3 : 1);

    // Lower front bumper
    ctx.fillStyle = bumper;
    ctx.fillRect(0, y1 - 5, w, 5);
    if (chrome) {
      ctx.fillStyle = chrome;
      ctx.fillRect(1, y1 - 5, w - 2, 1);
      if (features.heavyChromeBumper) {
        ctx.fillRect(1, y1 - 4, w - 2, 2);
      }
    }
    ctx.fillStyle = "#14161b";
    ctx.fillRect(0, y1 - 2, w, 2);

    // Center grille
    if (features.horseshoeGrille) {
      // Bugatti signature horseshoe grille
      ctx.fillStyle = "#cfd6df";
      ctx.fillRect(8, y0 + 3, 8, 7);
      ctx.fillStyle = "#12151c";
      ctx.fillRect(9, y0 + 4, 6, 5);
      // Lower side intakes
      ctx.fillRect(2, y0 + 6, 5, 3);
      ctx.fillRect(w - 7, y0 + 6, 5, 3);
    } else if (features.wideSportGrille) {
      ctx.fillStyle = "#14171f";
      ctx.fillRect(3, y0 + 5, w - 6, 4);
      ctx.fillStyle = "#2d3340";
      ctx.fillRect(4, y0 + 6, w - 8, 1);
    } else if (features.twinGrille) {
      // Split twin grille panels with a body-color center divider (Sabre-style)
      for (const gx of [5, w - 11]) {
        ctx.fillStyle = chrome || trim;
        ctx.fillRect(gx - 1, y0 + 3, 8, 6);
        ctx.fillStyle = grille;
        ctx.fillRect(gx, y0 + 4, 6, 4);
        ctx.fillStyle = "#59626e";
        for (let sx = gx; sx < gx + 6; sx += 2) {
          ctx.fillRect(sx, y0 + 4, 1, 4);
        }
        ctx.fillStyle = "#39414c";
        ctx.fillRect(gx, y0 + 6, 6, 1);
      }
      // Chrome center divider + nose badge
      ctx.fillStyle = chrome || trim;
      ctx.fillRect(11, y0 + 3, 2, 6);
      ctx.fillStyle = "#c22a1c";
      ctx.fillRect(11, y0 + 5, 2, 2);
    } else if (!features.noFrontGrille) {
      const gx = features.narrowGrille ? 8 : 6;
      const gw = w - gx * 2;
      ctx.fillStyle = chrome || trim;
      ctx.fillRect(gx - 1, y0 + 3, gw + 2, 6);
      ctx.fillStyle = grille;
      ctx.fillRect(gx, y0 + 4, gw, 4);
      ctx.fillStyle = chrome ? "#6f7782" : "#343944";
      ctx.fillRect(gx + 1, y0 + 5, gw - 2, 1);
      if (features.luxuryGrille || features.jeepGrille) {
        for (let sx = gx + 1; sx < gx + gw - 1; sx += 2) {
          ctx.fillRect(sx, y0 + 4, 1, 4);
        }
      }
    }

    // Racing stripes on nose
    if (features.racingStripes) {
      ctx.fillStyle = accent;
      ctx.fillRect(8, y0, 3, 4);
      ctx.fillRect(w - 11, y0, 3, 4);
    }

    // Headlights
    const hlColor = palette.headlight || "#f4eed2";
    const hlGlow = "#ffffff";
    const amber = "#e08b2c";
    if (features.twinGrille) {
      ctx.fillStyle = hlColor;
      ctx.fillRect(1, y0 + 4, 3, 3);
      ctx.fillRect(w - 4, y0 + 4, 3, 3);
      ctx.fillStyle = hlGlow;
      ctx.fillRect(2, y0 + 5, 1, 1);
      ctx.fillRect(w - 3, y0 + 5, 1, 1);
      ctx.fillStyle = amber;
      ctx.fillRect(1, y0 + 7, 3, 1);
      ctx.fillRect(w - 4, y0 + 7, 3, 1);
    } else if (features.roundHeadlights) {
      ctx.fillStyle = hlColor;
      ctx.fillRect(2, y0 + 4, 3, 3);
      ctx.fillRect(w - 5, y0 + 4, 3, 3);
      ctx.fillStyle = hlGlow;
      ctx.fillRect(3, y0 + 5, 1, 1);
      ctx.fillRect(w - 4, y0 + 5, 1, 1);
    } else {
      ctx.fillStyle = hlColor;
      ctx.fillRect(1, y0 + 4, 4, 3);
      ctx.fillRect(w - 5, y0 + 4, 4, 3);
      ctx.fillStyle = hlGlow;
      ctx.fillRect(2, y0 + 4, 2, 2);
      ctx.fillRect(w - 4, y0 + 4, 2, 2);
      ctx.fillStyle = amber;
      ctx.fillRect(1, y0 + 6, 1, 1);
      ctx.fillRect(w - 2, y0 + 6, 1, 1);
    }
  }

  if (features.livery === "corsa") {
    const { y0, y1 } = WRAP_BANDS.front;
    const rect = (color, x, y, width, height) => {
      ctx.fillStyle = color; ctx.fillRect(x, y0 + y, width, height);
    };
    // Thin upper grille with center emblem, sloping teardrop lamps, and a
    // separate low inlet in the wraparound black plastic bumper.
    rect(body, 0, 0, w, y1 - y0);
    rect(bumper, 0, 6, w, 8);
    rect("#101417", 7, 4, 10, 3);
    rect("#596065", 8, 5, 8, 1);
    rect("#b6a78d", 11, 4, 2, 2);
    for (const flip of [false, true]) {
      ctx.save();
      ctx.translate(flip ? w : 0, y0);
      if (flip) ctx.scale(-1, 1);
      // Broad, low elliptical lens, rising gently into the outer fender.
      fillLensOval(ctx, "#252d31", 3.45, 4.15, 3.4, 2.85, 0.14);
      fillLensOval(ctx, "#aeb6b5", 3.45, 4.12, 3.05, 2.45, 0.14);
      fillLensOval(ctx, "#eeeee4", 3.16, 3.82, 2.52, 1.83, 0.14);
      fillLensOval(ctx, "#fffdf1", 2.86, 3.26, 1.55, 0.62, 0.12);
      ctx.restore();
    }
    rect("#40464a", 2, 8, 20, 1);
    rect("#15191d", 6, 11, 12, 2);
    rect("#c2c5b7", 9, 8, 6, 2);
    rect("#44494a", 10, 9, 4, 1);
    rect("#161a1e", 2, 13, 20, 1);
  }

  // 3. Hood (t=0 nose at y1-1 -> t=1 windshield cowl at y0)
  {
    const { y0, y1 } = WRAP_BANDS.hood;
    const bh = y1 - y0;
    const hoodBase = features.livery === "bean" ? "#14161c" : features.bugattiTwoTone ? accent : body;
    const hoodLight = features.livery === "bean" ? "#23262e" : features.flameLivery ? body : features.bugattiTwoTone ? shadeHex(accent, 0.08) : bodyLight;
    ctx.fillStyle = hoodBase;
    ctx.fillRect(0, y0, w, bh);

    ctx.fillStyle = hoodLight;
    ctx.fillRect(5, y0 + 2, w - 10, bh - 4);
    ctx.fillStyle = bodyDark;
    ctx.fillRect(3, y0 + 1, 1, bh - 2);
    ctx.fillRect(w - 4, y0 + 1, 1, bh - 2);

    if (features.racingStripes) {
      ctx.fillStyle = accent;
      ctx.fillRect(8, y0, 3, bh);
      ctx.fillRect(w - 11, y0, 3, bh);
    }
    if (features.elCaminoLivery) {
      // Wide central burnt-red hood stripe flanked by a thin yellow gap and 1px red pinstripes
      ctx.fillStyle = accent;
      ctx.fillRect(7, y0, w - 14, bh);
      ctx.fillRect(5, y0, 1, bh);
      ctx.fillRect(w - 6, y0, 1, bh);
      // Subtle center hood crease / scoop detail
      ctx.fillStyle = "#7a1f0e";
      ctx.fillRect(10, y0 + Math.round(bh * 0.45), w - 20, 1);
    }
    if (features.hoodScoop) {
      ctx.fillStyle = trim;
      ctx.fillRect(9, y0 + 5, 6, 5);
      ctx.fillStyle = "#14161b";
      ctx.fillRect(10, y0 + 6, 4, 2);
    }

    if (features.livery === "corsa") {
      ctx.fillStyle = body;
      ctx.fillRect(0, y0, w, bh);
      ctx.fillStyle = shadeHex(body, 0.045);
      ctx.fillRect(5, y0 + 2, w - 10, bh - 4);
      ctx.fillStyle = bodyDark;
      ctx.fillRect(4, y0 + 2, 1, bh - 4);
      ctx.fillRect(w - 5, y0 + 2, 1, bh - 4);
    }
    // Dark windshield wiper / cowl vents at base of windshield
    ctx.fillStyle = trim;
    ctx.fillRect(3, y0, w - 6, 2);
  }

  // 4. Windshield (t=0 cowl at y1-1 -> t=1 roof at y0)
  {
    const { y0, y1 } = WRAP_BANDS.windshield;
    const bh = y1 - y0;
    ctx.fillStyle = features.blackCanopy ? "#1d2028" : features.fireTruckLivery ? "#f2f1eb" : body;
    ctx.fillRect(0, y0, w, bh);

    ctx.fillStyle = glassRim;
    ctx.fillRect(1, y0, w - 2, bh);
    ctx.fillStyle = glass;
    ctx.fillRect(2, y0 + 1, w - 4, bh - 2);

    // Bus destination LED header at top of windshield
    if (features.busLivery) {
      ctx.fillStyle = "#161a20";
      ctx.fillRect(2, y0 + 1, w - 4, 3);
      ctx.fillStyle = "#f4b942";
      ctx.fillRect(5, y0 + 2, 4, 1);
      ctx.fillRect(10, y0 + 2, 5, 1);
      ctx.fillRect(16, y0 + 2, 3, 1);
    }

    // Crisp pixel sky reflection streak across glass
    ctx.fillStyle = glassHi;
    ctx.fillRect(4, y0 + (features.busLivery ? 5 : 2), 7, 2);
    ctx.fillRect(6, y0 + (features.busLivery ? 7 : 4), 5, 2);
    ctx.fillRect(14, y0 + (features.busLivery ? 6 : 3), 4, 1);
  }

  if (features.iceCreamLivery) {
    const {y0,y1}=WRAP_BANDS.windshield;
    paintCherryPoppersWindshield(ctx,w,y0,y1,palette);
  }

  // 5. Roof (t=0 front at y1-1 -> t=1 back at y0)
  {
    const { y0, y1 } = WRAP_BANDS.roof;
    const bh = y1 - y0;
    const topFill = features.blackCanopy
      ? "#1f232c"
      : features.openTop
        ? palette.interior || "#342b24"
        : roofColor;
    ctx.fillStyle = topFill;
    ctx.fillRect(0, y0, w, bh);

    // Subtle roof rail shading along left/right edges
    ctx.fillStyle = features.blackCanopy ? "#151820" : roofDark;
    ctx.fillRect(0, y0, 2, bh);
    ctx.fillRect(w - 2, y0, 2, bh);
    ctx.fillRect(0, y0, w, 1);
    ctx.fillRect(0, y1 - 1, w, 1);

    if (features.racingStripes) {
      ctx.fillStyle = accent;
      ctx.fillRect(8, y0, 3, bh);
      ctx.fillRect(w - 11, y0, 3, bh);
    }
    if (features.elCaminoLivery) {
      // Wide central burnt-red hood stripe flanked by a thin yellow gap and 1px red pinstripes
      ctx.fillStyle = accent;
      ctx.fillRect(7, y0, w - 14, bh);
      ctx.fillRect(5, y0, 1, bh);
      ctx.fillRect(w - 6, y0, 1, bh);
      // Subtle center hood crease / scoop detail
      ctx.fillStyle = "#7a1f0e";
      ctx.fillRect(10, y0 + Math.round(bh * 0.45), w - 20, 1);
    }

    if (features.bugattiTwoTone) {
      // Dark navy roof with crisp sky-blue/white center spine
      ctx.fillStyle = body;
      ctx.fillRect(2, y0, w - 4, bh);
      ctx.fillStyle = "#dbe4ee";
      ctx.fillRect(11, y0 + 1, 2, bh - 2);
    }

    if (features.swatLivery) {
      // White tactical rear roof panel
      ctx.fillStyle = "#e8e8e2";
      ctx.fillRect(3, y0 + 2, w - 6, 7);
    }

    if (features.ambulanceLivery) {
      // Red corner strobes & dark roof vent
      ctx.fillStyle = "#d93026";
      ctx.fillRect(1, y0 + 1, 3, 2);
      ctx.fillRect(w - 4, y0 + 1, 3, 2);
      ctx.fillRect(1, y1 - 3, 3, 2);
      ctx.fillRect(w - 4, y1 - 3, 3, 2);
      ctx.fillStyle = "#2b323d";
      ctx.fillRect(9, y0 + 6, 6, 5);
      ctx.fillStyle = "#677282";
      ctx.fillRect(10, y0 + 7, 4, 3);
    }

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
    ctx.fillStyle = features.blackCanopy ? "#1f232c" : features.rearGlassRoofFrame ? roofColor : body;
    ctx.fillRect(0, y0, w, bh);

    if (features.engineLouvers) {
      // Classic Testarossa / supercar louvered rear engine deck
      ctx.fillStyle = "#191c22";
      ctx.fillRect(3, y0 + 1, w - 6, bh - 2);
      ctx.fillStyle = "#313642";
      for (let ly = y0 + 2; ly < y1 - 2; ly += 2) {
        ctx.fillRect(4, ly, w - 8, 1);
      }
    } else if (features.panelVanRear) {
      // Solid rear van / box panel
      ctx.fillStyle = body;
      ctx.fillRect(0, y0, w, bh);
      ctx.fillStyle = bodyDark;
      ctx.fillRect(11, y0 + 1, 2, bh - 2);
    } else {
      ctx.fillStyle = glassRim;
      ctx.fillRect(2, y0, w - 4, bh);
      ctx.fillStyle = glass;
      ctx.fillRect(3, y0 + 1, w - 6, bh - 2);
      ctx.fillStyle = glassHi;
      ctx.fillRect(5, y0 + 3, 6, 1);
      ctx.fillRect(13, y0 + 5, 4, 1);
      if (features.splitRearGlass) {
        ctx.fillStyle = glassRim;
        ctx.fillRect(w / 2 - 1, y0 + 1, 2, bh - 2);
      }
    }
  }

  // 7. Trunk / deck / truck bed top (t=0 rearWindow at y1-1 -> t=1 rear edge at y0)
  {
    const { y0, y1 } = WRAP_BANDS.trunk;
    const bh = y1 - y0;
    if (features.pickupBed) {
      ctx.fillStyle = body;
      ctx.fillRect(0, y0, w, bh);
      ctx.fillStyle = palette.bedFloor || "#20232b";
      ctx.fillRect(2, y0 + 1, w - 4, bh - 2);
      ctx.fillStyle = palette.bedDark || "#2d313c";
      for (let rx = 4; rx < w - 4; rx += 3) {
        ctx.fillRect(rx, y0 + 2, 1, bh - 4);
      }
    } else if (features.exoticBlade || features.engineLouvers) {
      ctx.fillStyle = body;
      ctx.fillRect(0, y0, w, bh);
      ctx.fillStyle = "#1a1e26";
      ctx.fillRect(4, y0 + 2, w - 8, Math.max(2, bh - 4));
      ctx.fillStyle = "#384152";
      for (let ly = y0 + 3; ly < y1 - 2; ly += 2) {
        ctx.fillRect(5, ly, w - 10, 1);
      }
    } else {
      ctx.fillStyle = body;
      ctx.fillRect(0, y0, w, bh);
      ctx.fillStyle = bodyLight;
      ctx.fillRect(4, y0 + 2, w - 8, Math.max(1, bh - 4));
      ctx.fillStyle = bodyDark;
      ctx.fillRect(3, y0 + 1, 1, bh - 2);
      ctx.fillRect(w - 4, y0 + 1, 1, bh - 2);
      if (features.racingStripes) {
        ctx.fillStyle = accent;
        ctx.fillRect(8, y0, 3, bh);
        ctx.fillRect(w - 11, y0, 3, bh);
      }
    }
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

    // Taillights
    if (features.wideTaillightBar) {
      ctx.fillStyle = "#d92d26";
      ctx.fillRect(1, y0 + 6, w - 2, 2);
      ctx.fillStyle = "#ff6859";
      ctx.fillRect(2, y0 + 6, 4, 1);
      ctx.fillRect(w - 6, y0 + 6, 4, 1);
    } else {
      ctx.fillStyle = "#d93426";
      ctx.fillRect(1, y0 + 6, 5, 3);
      ctx.fillRect(w - 6, y0 + 6, 5, 3);
      ctx.fillStyle = "#f08a28";
      ctx.fillRect(1, y0 + 6, 1, 2);
      ctx.fillRect(w - 2, y0 + 6, 1, 2);
    }
    ctx.fillStyle = bodyDark;
    ctx.fillRect(0, y1 - 2, w, 2);
  }

  if (features.livery === "corsa") {
    const { y0 } = WRAP_BANDS.rear;
    const rect = (color, x, y, width, height) => {
      ctx.fillStyle = color; ctx.fillRect(x, y0 + y, width, height);
    };
    rect(body, 0, 0, w, 14);
    rect(bumper, 0, 0, w, 5);
    rect("#151a1e", 0, 0, w, 2);
    rect("#3a4046", 2, 3, 20, 1);
    rect(bodyDark, 8, 5, 8, 4);
    rect("#d3d0bd", 9, 6, 6, 2);
    rect("#343c42", 11, 10, 2, 2);
    for (const flip of [false, true]) {
      ctx.save();
      ctx.translate(flip ? w : 0, y0);
      if (flip) ctx.scale(-1, 1);
      // The rear band is upside down in the atlas: its low Y edge is the
      // bumper. The tall red pod has a domed top and a nearly flat foot.
      ctx.fillStyle = "#671421";
      ctx.beginPath();
      ctx.moveTo(0.35, 6.25);
      ctx.quadraticCurveTo(0.35, 5, 1.25, 5);
      ctx.lineTo(3.5, 5);
      ctx.quadraticCurveTo(4.5, 5.1, 4.45, 6.6);
      ctx.lineTo(4.27, 10.15);
      ctx.quadraticCurveTo(4.12, 12.65, 2.35, 12.7);
      ctx.quadraticCurveTo(0.55, 12.45, 0.35, 9.65);
      ctx.closePath();
      ctx.fill();
      fillLensOval(ctx, "#be2230", 2.36, 8.86, 1.58, 3.04, -0.04);
      fillLensOval(ctx, "#e9484e", 2.35, 10.79, 1.02, 0.66);
      fillLensOval(ctx, "#aeb1a7", 3.12, 7.13, 0.77, 0.66);
      ctx.restore();
    }
  }

  if (features.livery === "cyber") {
    const paintBand = (band, color, left, top, width, height) => {
      const { y0 } = WRAP_BANDS[band];
      ctx.fillStyle = color;
      ctx.fillRect(left, y0 + top, width, height);
    };
    const fillBand = (band, color) => paintBand(band, color, 0, 0, w,
      WRAP_BANDS[band].y1 - WRAP_BANDS[band].y0);
    fillBand("front", body);
    paintBand("front", bodyDark, 0, 0, w, 2);
    paintBand("front", bodyLight, 2, 3, w - 4, 5);
    paintBand("front", bumper, 0, 10, w, 4);
    paintBand("front", "#13171c", 3, 12, w - 6, 2);
    fillBand("hood", bodyLight);
    paintBand("hood", body, 0, 0, 2, 16);
    paintBand("hood", body, w - 2, 0, 2, 16);
    fillBand("windshield", body);
    paintBand("windshield", glassRim, 1, 0, w - 2, 14);
    paintBand("windshield", glass, 2, 1, w - 4, 12);
    paintBand("windshield", glassHi, 3, 2, w - 6, 2);
    paintBand("windshield", "#283f52", 3, 4, w - 9, 4);
    // Real rear window sits behind the cabin beneath the solid bed cover.
    fillBand("trunk", bodyLight);
    paintBand("trunk", body, 3, 0, w - 6, 7);
    paintBand("trunk", bodyDark, 3, 6, w - 6, 1);
    for (const y of [1, 3, 5]) paintBand("trunk", shadeHex(body, -0.035), 3, y, w - 6, 1);
    fillBand("rear", body);
    paintBand("rear", bumper, 0, 0, w, 4);
    paintBand("rear", "#171b21", 1, 0, w - 2, 2);
    paintBand("rear", "#394149", 9, 6, 6, 2);
  }

  return finalizePixelTexture(canvas, false);
}

/**
 * Generates the side-profile pixel-art texture mapped directly onto the extruded
 * 2D side silhouette caps (xMin..xMax, yMin..yMax).
 */
export function createCarSideTexture(spec, decalId = null) {
  const { bounds, palette, sideWindows, wheels, features = {} } = spec;
  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;

  // ~18 texels per world unit for crisp windows, pillars, seams, and liveries
  const density = features.iceCreamLivery ? 36 : 18;
  const texW = Math.max(48, Math.round(spanX * density));
  const texH = Math.max(18, Math.round(spanY * density));

  const canvas = document.createElement("canvas");
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext("2d");

  const toPxX = (x) => ((x - bounds.xMin) / spanX) * texW;
  const toPxY = (y) => (1 - (y - bounds.yMin) / spanY) * texH;

  const body = palette.body;
  const bodyLight = palette.bodyLight || shadeHex(body, 0.07);
  const bodyDark = palette.bodyDark || shadeHex(body, -0.12, 0.3);
  const accent = palette.accent || bodyLight;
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

  // --- Special side liveries ---
  if (features.bugattiTwoTone) {
    // Front half sky-blue, rear half deep navy, iconic silver C-curve around cabin
    const splitX = Math.round(toPxX(0.08));
    ctx.fillStyle = accent;
    ctx.fillRect(splitX, 0, texW - splitX, rockerY);
    // Silver C-curve highlight loop
    ctx.fillStyle = "#d9e1ea";
    ctx.fillRect(splitX - 2, beltY - 5, 2, rockerY - beltY + 3);
    ctx.fillRect(splitX - 6, beltY - 5, 5, 2);
    ctx.fillRect(splitX - 6, rockerY - 2, 6, 2);
    // Dark lower aero skirt
    ctx.fillStyle = "#181c24";
    ctx.fillRect(0, rockerY - 1, texW, texH - rockerY + 1);
  }

  if (features.exoticBlade) {
    // Lime green exotic black side air-intake blade
    const bx = Math.round(toPxX(-0.42));
    const bw = Math.max(4, Math.round((0.55 / spanX) * texW));
    ctx.fillStyle = "#1a1e26";
    ctx.fillRect(bx, beltY - 1, bw, rockerY - beltY);
    ctx.fillStyle = "#2d3340";
    ctx.fillRect(bx + 1, beltY + 1, bw - 2, 2);
  }

  if (features.engineLouvers) {
    // Red wedge supercar Ferrari-style side intake strakes
    const sx = Math.round(toPxX(-0.68));
    const sw = Math.max(8, Math.round((0.78 / spanX) * texW));
    ctx.fillStyle = "#1c1e24";
    ctx.fillRect(sx, beltY + 1, sw, Math.max(4, rockerY - beltY - 2));
    ctx.fillStyle = body;
    for (let y = beltY + 2; y < rockerY - 1; y += 2) {
      ctx.fillRect(sx + 1, y, sw - 2, 1);
    }
  }

  if (features.policeLivery) {
    // White center doors & white roof between wheel arches
    const xStart = Math.round(toPxX(wheels[0].x + wheels[0].archR - 0.04));
    const xEnd = Math.round(toPxX(wheels[1].x - wheels[1].archR + 0.06));
    ctx.fillStyle = "#f2f3f0";
    ctx.fillRect(xStart, 0, Math.max(6, xEnd - xStart), rockerY);
    drawTinyPixelText(ctx, "POLICE", xStart + 2, beltY + 2, "#171a22", 1);
  }

  if (features.swatLivery) {
    // White tactical mid-body stripe + "SWAT" text
    const sy = Math.round(toPxY(bounds.yMin + 0.56));
    ctx.fillStyle = "#efefe9";
    ctx.fillRect(2, sy, texW - 4, 4);
    drawTinyPixelText(ctx, "SWAT", Math.round(texW * 0.28), sy - 1, "#14161b", 1);
    // Small armored gun-port slits
    ctx.fillStyle = "#2c3848";
    const portY = Math.round(toPxY(bounds.yMax - 0.34));
    for (const pxW of [-0.95, -0.45, 0.05]) {
      ctx.fillRect(Math.round(toPxX(pxW)), portY, 4, 3);
    }
  }

  if (features.ambulanceLivery) {
    // Bold bright-orange horizontal EMS stripe + red cross
    const sy = Math.round(toPxY(bounds.yMin + 0.52));
    ctx.fillStyle = "#e86a1f";
    ctx.fillRect(0, sy, texW, 4);
    ctx.fillStyle = "#f7a240";
    ctx.fillRect(0, sy, texW, 1);
    // Red cross on rear side box
    const cx = Math.round(toPxX(-0.68));
    const cy = Math.round(toPxY(bounds.yMax - 0.55));
    ctx.fillStyle = "#d92e26";
    ctx.fillRect(cx + 2, cy, 2, 6);
    ctx.fillRect(cx, cy + 2, 6, 2);
  }

  if (features.fireTruckLivery) {
    // White upper cab brow + red body + silver equipment bay shutters + gold stripe
    const cabSplit = Math.round(toPxX(0.68));
    const upperY = Math.round(toPxY(bounds.yMax - 0.45));
    ctx.fillStyle = "#f2f1ea";
    ctx.fillRect(cabSplit, 0, texW - cabSplit, upperY + 5);
    // Silver roll-up equipment bay panel
    const bayX = Math.round(toPxX(0.05));
    const bayW = Math.max(8, Math.round((0.55 / spanX) * texW));
    const bayY = Math.round(toPxY(bounds.yMax - 0.35));
    ctx.fillStyle = "#d2d7de";
    ctx.fillRect(bayX, bayY, bayW, rockerY - bayY);
    ctx.fillStyle = "#8a94a0";
    for (let y = bayY + 2; y < rockerY; y += 2) {
      ctx.fillRect(bayX + 1, y, bayW - 2, 1);
    }
    // Gold/white reflective safety stripe
    const stripeY = Math.round(toPxY(bounds.yMin + 0.48));
    ctx.fillStyle = "#f0c84b";
    ctx.fillRect(0, stripeY, texW, 2);
  }

  if (features.iceCreamLivery) paintCherryPoppersSide(ctx,texW,texH,toPxX,toPxY,palette);

  if (features.busLivery) {
    // Teal lower transit stripe & top trim stripe
    const teal = palette.lowerBand || "#1c949c";
    const bandY = Math.round(toPxY(bounds.yMin + 0.62));
    ctx.fillStyle = teal;
    ctx.fillRect(0, bandY, texW, rockerY - bandY);
    ctx.fillRect(0, 2, texW, 2);
  }

  if (features.towStripe) {
    const sy = Math.round(toPxY(bounds.yMin + 0.42));
    ctx.fillStyle = "#1c1f26";
    ctx.fillRect(Math.round(texW * 0.48), sy, Math.round(texW * 0.32), 2);
  }

  if (features.elCaminoLivery) {
    // Burnt-red hockey-stick side stripe: drops diagonally from windshield cowl / fender
    // behind the front wheel arch, then runs horizontally along the lower body to the rear bumper.
    const yBelt = toPxY(spec.beltlineY ?? 0.64);
    const yStripeTop = Math.round(toPxY(0.39));
    const yStripeBot = Math.round(toPxY(0.25));
    const xDiagTopFront = toPxX(0.76);
    const xDiagTopRear = toPxX(0.58);
    const xDiagBotFront = toPxX(0.64);
    const xDiagBotRear = toPxX(0.46);

    ctx.fillStyle = accent;
    // Lower horizontal stripe from rear bumper forward to diagonal junction
    ctx.fillRect(0, yStripeTop, Math.ceil(xDiagBotFront), Math.max(2, yStripeBot - yStripeTop));
    // Diagonal slash from cowl/beltline down to lower stripe
    ctx.beginPath();
    ctx.moveTo(xDiagTopRear, yBelt);
    ctx.lineTo(xDiagTopFront, yBelt);
    ctx.lineTo(xDiagBotFront, yStripeBot);
    ctx.lineTo(xDiagBotRear, yStripeBot);
    ctx.closePath();
    ctx.fill();

    // Crisp chrome bumper side wrap corners
    const bumpY = Math.round(toPxY(0.34));
    ctx.fillStyle = bumper;
    ctx.fillRect(0, bumpY, 3, texH - bumpY);
    ctx.fillRect(texW - 3, bumpY, 3, texH - bumpY);
  }

  if (features.flameLivery) {
    // Layered pixel flames along the rockers: red tips on top, orange body,
    // yellow-white hot core at the bottom edge. Low at the nose, licking
    // higher up the rear quarter, tongues pointing rearward.
    const layers = [
      { color: "#c81e12", scale: 1.0 },
      { color: "#f06414", scale: 0.72 },
      { color: "#f8b71c", scale: 0.38 },
      { color: "#ffe98a", scale: 0.18 },
    ];
    // Distinct licks: [peakX, peakY, rearTaperLen, frontDropLen]. Each tongue
    // peaks near its front edge and tapers to a point toward the rear.
    const licks = [
      [-1.56, 0.63, 0.36, 0.15],
      [-0.7, 0.56, 0.42, 0.18],
      [-0.3, 0.52, 0.44, 0.17],
      [0.18, 0.5, 0.42, 0.16],
      [0.64, 0.47, 0.4, 0.15],
      [1.08, 0.44, 0.36, 0.14],
      [1.48, 0.4, 0.3, 0.12],
    ];
    const flameTopY = (x) => {
      const noseTaper = x > 1.62 ? Math.max(0.3, 1 - (x - 1.62) * 2.2) : 1;
      let top = 0.31 + Math.max(0, (-x - 0.6) / 1.26) * 0.07;
      for (const [peakX, peakY, rearLen, frontLen] of licks) {
        const dx = x - peakX;
        const t = dx < 0 ? 1 + dx / rearLen : 1 - dx / frontLen;
        if (t > 0) top = Math.max(top, 0.3 + (peakY - 0.3) * Math.pow(t, 0.72));
      }
      return top * noseTaper;
    };
    for (const layer of layers) {
      ctx.fillStyle = layer.color;
      for (let px = 0; px < texW; px++) {
        const x = bounds.xMin + ((px + 0.5) / texW) * spanX;
        const topWorld = 0.14 + (flameTopY(x) - 0.14) * layer.scale;
        const topPx = Math.round(toPxY(topWorld));
        ctx.fillRect(px, topPx, 1, texH - topPx);
      }
    }
    // Chrome bumper side-wrap corners over the flame ends
    const bumpY = Math.round(toPxY(0.33));
    ctx.fillStyle = bumper;
    ctx.fillRect(0, bumpY, 3, texH - bumpY);
    ctx.fillRect(texW - 3, bumpY, 3, texH - bumpY);
  }

  // Famous-car liveries (#62-82): one paint job per icon, keyed by
  // features.livery so each spec stays a one-liner.
  if (features.livery) {
    const L = features.livery;
    const band = (color, yWorld, hPx) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, Math.round(toPxY(yWorld)), texW, hPx);
    };
    const lower = (color, yWorld) => {
      ctx.fillStyle = color;
      const y = Math.round(toPxY(yWorld));
      ctx.fillRect(0, y, texW, texH - y);
    };
    const upper = (color, yWorld) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, texW, Math.round(toPxY(yWorld)));
    };
    if (L === "delorean") {
      lower("#7d8794", 0.42);
      band("#2ee6e0", 0.5, 1);
      // Rear engine vents
      ctx.fillStyle = "#2b2e35";
      for (let i = 0; i < 4; i++) ctx.fillRect(2 + i * 3, Math.round(toPxY(0.76)), 2, 6);
    } else if (L === "mystery") {
      upper("#8fd14a", 1.02);
      band("#f06414", 0.62, 3);
      // Orange flowers with yellow centers
      for (const fx of [-1.45, -0.55, 0.35, 1.25]) {
        const px = Math.round(toPxX(fx));
        const py = Math.round(toPxY(0.86));
        ctx.fillStyle = "#f06414";
        ctx.fillRect(px - 2, py - 1, 5, 3);
        ctx.fillRect(px - 1, py - 2, 3, 5);
        ctx.fillStyle = "#f8e04a";
        ctx.fillRect(px, py, 1, 1);
      }
      drawTinyPixelText(ctx, "MYSTERY", Math.round(toPxX(-0.62)), Math.round(toPxY(0.56)), "#e8f6d8", 1);
    } else if (L === "ecto") {
      band("#d92b20", 0.52, 3);
      // Ghost logo disc on the door
      const px = Math.round(toPxX(0.05));
      const py = Math.round(toPxY(0.68));
      ctx.fillStyle = "#d92b20";
      ctx.fillRect(px - 3, py - 3, 7, 7);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(px - 1, py - 2, 3, 4);
    } else if (L === "batmobile") {
      band("#e03428", 0.46, 1);
      band("#e03428", 0.34, 1);
    } else if (L === "kitt") {
      band("#2c313c", 0.4, 2);
    } else if (L === "jurassic") {
      band("#c22a1c", 0.56, 4);
      drawTinyPixelText(ctx, "JP", Math.round(toPxX(-0.15)), Math.round(toPxY(0.66)), "#c22a1c", 1);
    } else if (L === "ateam") {
      upper("#5a626e", 1.04);
      band("#e03428", 0.78, 3);
      lower("#14161c", 0.42);
    } else if (L === "mach5") {
      band("#d92b20", 0.44, 2);
      drawTinyPixelText(ctx, "5", Math.round(toPxX(-0.05)), Math.round(toPxY(0.58)), "#d92b20", 2);
    } else if (L === "flintstone") {
      band("#65401f", 0.52, 2);
      band("#a5713f", 0.4, 2);
    } else if (L === "testarossa") {
      lower("#e8e4da", 0.4);
    } else if (L === "hippie") {
      upper("#f6f2e4", 1.06);
      band("#f2c230", 0.6, 2);
      for (const fx of [-1.3, -0.3, 0.7]) {
        const px = Math.round(toPxX(fx));
        const py = Math.round(toPxY(0.84));
        ctx.fillStyle = "#f064a8";
        ctx.fillRect(px - 2, py - 1, 5, 3);
        ctx.fillRect(px - 1, py - 2, 3, 5);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(px, py, 1, 1);
      }
    } else if (L === "donk") {
      band("#f2c230", 0.62, 2);
      upper("#2c1a3a", 0.94);
    } else if (L === "conch") {
      band("#f2c230", 0.58, 2);
      upper("#f6e8c8", 1.06);
    } else if (L === "cyber") {
      lower(bumper, 0.4);
      const facet = (color, points) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        points.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](toPxX(x), toPxY(y)));
        ctx.closePath();
        ctx.fill();
      };
      facet(bodyLight, [[-1.94, 0.82], [-0.02, 0.87], [1.94, 0.725],
        [1.94, 0.70], [-0.02, 0.81], [-1.94, 0.78]]);
      facet(bodyDark, [[-1.94, 0.82], [-1.01, 0.87], [-1.01, 0.84], [-1.94, 0.78]]);
      for (const [x, top] of [[-1.01, 0.93], [-0.032, 0.9], [0.865, 0.86]]) {
        ctx.fillStyle = shadeHex(body, -0.13);
        ctx.fillRect(Math.round(toPxX(x)), toPxY(top), 1, toPxY(0.4) - toPxY(top));
      }
    } else if (L === "countach") {
      lower("#14161c", 0.4);
    } else if (L === "gulf") {
      band("#f06414", 0.48, 3);
      const px = Math.round(toPxX(0.0));
      const py = Math.round(toPxY(0.66));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(px - 4, py - 4, 9, 9);
      drawTinyPixelText(ctx, "9", px - 2, py - 3, "#14161c", 1);
    } else if (L === "ae86") {
      lower("#14161c", 0.46);
      drawTinyPixelText(ctx, "TOFU", Math.round(toPxX(-0.45)), Math.round(toPxY(0.62)), "#14161c", 1);
    } else if (L === "corsa") {
      // Body-colored doors, with small bumper returns and corner lamp wraps.
      const rect = (color, x1, y1, x2, y2) => {
        const px = Math.round(toPxX(x1)), py = Math.round(toPxY(y2));
        ctx.fillStyle = color;
        ctx.fillRect(px, py, Math.max(1, Math.round(toPxX(x2)) - px),
          Math.max(1, Math.round(toPxY(y1)) - py));
      };
      rect(bumper, -1.56, 0.19, -1.24, 0.43);
      rect(bumper, 1.24, 0.19, 1.58, 0.44);
      fillLensOval(ctx, "#801824", toPxX(-1.5), toPxY(0.551), 1.58, 2.05, -0.16);
      fillLensOval(ctx, "#bb2835", toPxX(-1.485), toPxY(0.573), 0.94, 1.23, -0.16);
      fillLensOval(ctx, "#2e383b", toPxX(1.5), toPxY(0.489), 2.07, 1.27, 0.24);
      fillLensOval(ctx, "#e6e7dc", toPxX(1.5), toPxY(0.50), 1.68, 0.88, 0.24);
      rect(bodyDark, -1.21, 0.61, -1.11, 0.69);
      rect(bodyDark, -0.53, 0.28, -0.50, 0.72);
    } else if (L === "uno" || L === "fiorino2" || L === "chevette" || L === "monza" || L === "palio") {
      band("#1c1e24", L === "uno" || L === "fiorino2" ? 0.44 : 0.5, 2);
    } else if (L === "gol") {
      band("#5a626e", 0.42, 2);
      ctx.fillStyle = "#1c1e24";
      ctx.fillRect(Math.round(toPxX(-1.52)), Math.round(toPxY(0.58)), 2, 2);
    } else if (L === "brasilia") {
      band("#4a2c14", 0.62, 3);
      band("#f2c230", 0.665, 1);
      band("#e03428", 0.69, 1);
      ctx.fillStyle = "#2c1a0c";
      for (let i = 0; i < 7; i++) {
        ctx.fillRect(Math.round(toPxX(-1.52 + i * 0.09)), Math.round(toPxY(0.78)), 1, 4);
      }
    } else if (L === "opala") {
      lower("#14161c", 0.44);
      band("#8a939e", 0.47, 1);
    } else if (L === "kombi2") {
      ctx.fillStyle = "#3a404c";
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(Math.round(toPxX(-1.68)), Math.round(toPxY(1.28 - i * 0.09)), 3, 1);
      }
    } else if (L === "kombiT1") {
      upper("#f2f2ee", 0.95);
      band("#c22a3a", 0.97, 1);
      ctx.fillStyle = "#e8f6fa";
      for (const wx of [0.4, -0.38, -1.16]) {
        ctx.fillRect(Math.round(toPxX(wx)), Math.round(toPxY(1.34)), 2, 5);
      }
    } else if (L === "kombi") {
      lower("#2c6ea8", 0.62);
      band("#f2f2ee", 0.66, 2);
    } else if (L === "fiorino") {
      band("#c22a1c", 0.58, 3);
      drawTinyPixelText(ctx, "ENTREGA", Math.round(toPxX(-1.15)), Math.round(toPxY(0.92)), "#c22a1c", 1);
    } else if (L === "bean") {
      // Black hood panel
      ctx.fillStyle = "#14161c";
      const hx = Math.round(toPxX(0.72));
      ctx.fillRect(hx, Math.round(toPxY(0.68)), texW - hx, Math.round(toPxY(0.5)) - Math.round(toPxY(0.68)));
    }
  }

  // Side molding / chrome rub strip
  if (features.sideTrim !== false && wheels.length >= 2) {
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

  // Taxi side checkered stripe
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

      ctx.fillStyle = glassHi;
      ctx.fillRect(Math.round(cx - 2), Math.round(cy - 1), 3, 1);
    }
  }

  if (features.livery === "cyber") {
    // The narrow dark divider lives inside the continuous side glazing.
    ctx.fillStyle = glassRim;
    ctx.fillRect(Math.round(toPxX(-0.032)), toPxY(1.255), 1.25, toPxY(0.913) - toPxY(1.255));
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
  if (features.livery !== "corsa" && features.livery !== "cyber") {
    const lightY = Math.round(toPxY(bounds.yMin + 0.34));
    ctx.fillStyle = "#e03a2c";
    ctx.fillRect(0, lightY, 2, 2);
    ctx.fillStyle = "#f2b844";
    ctx.fillRect(texW - 2, lightY, 2, 2);
  }

  // Dark wheel arch lip shading around each wheel cutout
  for (const wInfo of wheels) {
    if (wInfo.flatArch) continue; // These arches have real external cladding.
    const wx = toPxX(wInfo.x);
    const wy = toPxY(wInfo.y);
    const r = (wInfo.archR / spanX) * texW;
    if (features.livery === "corsa") {
      const bottom = toPxY(spec.yBottom);
      const shoulder = toPxY(wInfo.y + wInfo.archR * 0.72);
      const top = toPxY(wInfo.y + wInfo.archR);
      ctx.beginPath();
      ctx.moveTo(wx - r, bottom); ctx.lineTo(wx - r * 0.74, shoulder);
      ctx.lineTo(wx, top); ctx.lineTo(wx + r * 0.74, shoulder); ctx.lineTo(wx + r, bottom);
      ctx.strokeStyle = bumper;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = "round";
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = "#16181e";
    ctx.fillRect(Math.round(wx - r - 1), Math.round(wy - r - 1), Math.round(r * 2 + 2), Math.round(r + 2));
  }

  const decal=afterhoursDecalCanvas(decalId);
  if(decal){
    // Preserve the factory paint pixels and add the smaller sprite pixels at
    // higher resolution, without rescaling any of the stock drawing rules.
    const up=3, decorated=document.createElement("canvas");
    decorated.width=texW*up; decorated.height=texH*up;
    const ink=decorated.getContext("2d");
    ink.imageSmoothingEnabled=false;
    ink.drawImage(canvas,0,0,decorated.width,decorated.height);
    const low=spec.yBottom+.105, high=(spec.beltlineY ?? .66)-.055;
    const height=Math.min(.34,high-low);
    const width=Math.min(.74,height*decal.width/decal.height);
    const center = wheels.length >= 2 ? (wheels[0].x + wheels[1].x) / 2 : (bounds.xMin + bounds.xMax) / 2;
    paintAfterhoursDecal(ink,decalId,toPxX(center)*up,toPxY((low+high)/2)*up,
      width*up*texW/spanX,height*up*texH/spanY);
    const map=finalizePixelTexture(decorated,false);
    map.name="Afterhours decal: "+decalId;
    return map;
  }
  return finalizePixelTexture(canvas, false);
}

/**
 * Crisp 16x16 pixel-art tire & silver hubcap texture for wheel outer faces.
 */
export function createWheelTexture(rimColor = "#cfd5dc", stampedSteel = false) {
  const size = 16;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#17191f";
  ctx.fillRect(0, 0, size, size);
  if (stampedSteel) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const radius = Math.hypot(x - 7.5, y - 7.5);
      if (radius > 5.8) continue;
      ctx.fillStyle = radius > 5.1 ? "#858e96" : radius > 2.1 ? rimColor : "#b5bdc1";
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = "#393f46";
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      ctx.fillRect(Math.round(7.5 + 4 * Math.cos(angle)), Math.round(7.5 + 4 * Math.sin(angle)), 1, 1);
    }
    ctx.fillStyle = "#e0e2df";
    ctx.fillRect(7, 7, 2, 1);
    return finalizePixelTexture(canvas, false);
  }

  ctx.fillStyle = "#262932";
  ctx.fillRect(3, 3, 10, 10);
  ctx.fillStyle = "#14161b";
  ctx.fillRect(4, 4, 8, 8);

  ctx.fillStyle = rimColor;
  ctx.fillRect(5, 5, 6, 6);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(6, 6, 4, 4);
  ctx.fillStyle = "#59606c";
  ctx.fillRect(7, 7, 2, 2);

  return finalizePixelTexture(canvas, false);
}

/** Faceted aero wheel cover over a rugged dark sidewall. */
export function createCyberWheelTexture(rimColor) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 24;
  const ctx = canvas.getContext("2d");
  const size = canvas.width;
  const center = size / 2;
  const polygon = (color, points) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y));
    ctx.closePath();
    ctx.fill();
  };
  const point = (r, i) => {
    const angle = Math.PI * i / 3 + Math.PI / 6;
    return [center + Math.cos(angle) * r, center + Math.sin(angle) * r];
  };
  ctx.fillStyle = "#17191f";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 12; i++) {
    const [x, y] = point(10.1, i / 2);
    ctx.fillStyle = "#343941";
    ctx.fillRect(Math.round(x - 0.5), Math.round(y - 0.5), 1, 1);
  }
  polygon("#353a40", Array.from({ length: 6 }, (_, i) => point(8.7, i)));
  for (let i = 0; i < 6; i++) {
    polygon(shadeHex(rimColor, [0.15, 0.03, -0.16][i % 3]),
      [point(8.05, i), point(8.05, i + 1), point(3.1, i + 1), point(3.1, i)]);
  }
  polygon("#242a30", Array.from({ length: 6 }, (_, i) => point(3.1, i)));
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

  ctx.fillStyle = "#24262e";
  ctx.fillRect(0, 0, w, 1);
  ctx.fillRect(0, h - 1, w, 1);
  ctx.fillRect(0, 0, 1, h);
  ctx.fillRect(w - 1, 0, 1, h);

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

/**
 * Stylized 24x24 pixel-art cabin interior silhouette (seat, headrest, dash,
 * steering wheel, footwell shadow, and subtle upper light streaks matching
 * the windshield's 3-tone pixel recipe).
 * U = 0..1 runs rear -> front; V = 0..1 runs floor -> roof.
 */
export function createDoorwayInteriorTexture() {
  const size = 24;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  // 1. Deep slate cabin shadow base (matches cool-slate ambient fill)
  ctx.fillStyle = "#1d212b";
  ctx.fillRect(0, 0, size, size);

  // 2. Subtle upper diagonal light streaks echoing the windshield highlights
  ctx.fillStyle = "#272e3c";
  ctx.fillRect(7, 3, 6, 2);
  ctx.fillRect(9, 5, 5, 2);
  ctx.fillRect(14, 4, 3, 1);

  // 3. Lower footwell shadow + crisp door sill step
  ctx.fillStyle = "#14171f";
  ctx.fillRect(1, 18, size - 2, 5);
  ctx.fillStyle = "#2b303c";
  ctx.fillRect(2, 21, size - 4, 2);
  ctx.fillStyle = "#3e4656";
  ctx.fillRect(2, 21, size - 4, 1);

  // 4. Driver/passenger seat silhouette (rear half)
  // Headrest
  ctx.fillStyle = "#3b3632";
  ctx.fillRect(3, 5, 4, 4);
  ctx.fillStyle = "#5e554c";
  ctx.fillRect(4, 5, 3, 1);

  // Backrest + front bolster edge
  ctx.fillStyle = "#35302c";
  ctx.fillRect(2, 9, 7, 9);
  ctx.fillStyle = "#4b443d";
  ctx.fillRect(7, 9, 2, 8);
  ctx.fillStyle = "#5e554c";
  ctx.fillRect(4, 9, 4, 1);

  // Seat cushion
  ctx.fillStyle = "#3d3732";
  ctx.fillRect(2, 15, 10, 4);
  ctx.fillStyle = "#5b5249";
  ctx.fillRect(4, 15, 7, 1);

  // 5. Dashboard cowl + steering wheel silhouette (front half)
  ctx.fillStyle = "#2a303c";
  ctx.fillRect(17, 11, 6, 6);
  ctx.fillStyle = "#495366";
  ctx.fillRect(17, 11, 5, 1);
  // Steering wheel rim + top highlight glint
  ctx.fillStyle = "#373f4f";
  ctx.fillRect(14, 10, 3, 4);
  ctx.fillStyle = "#5a677e";
  ctx.fillRect(15, 10, 2, 1);
  // Lower dash / knee area
  ctx.fillStyle = "#1b1f29";
  ctx.fillRect(18, 17, 5, 3);

  // 6. 1px dark door-jamb frame (like glassRim on windshields)
  ctx.fillStyle = "#111319";
  ctx.fillRect(0, 0, size, 1);
  ctx.fillRect(0, size - 1, size, 1);
  ctx.fillRect(0, 0, 1, size);
  ctx.fillRect(size - 1, 0, 1, size);

  return finalizePixelTexture(canvas, false);
}

let _sharedDoorwayMat = null;

/**
 * Single shared material for all open doorways across every car in the scene
 * (1 tiny 24x24 GPU texture total, zero per-car texture allocation).
 */
export function getSharedDoorwayMaterial() {
  if (!_sharedDoorwayMat) {
    _sharedDoorwayMat = createPixelMaterial(createDoorwayInteriorTexture(), {
      side: THREE.DoubleSide,
    });
    _sharedDoorwayMat.userData.shared = true;
  }
  return _sharedDoorwayMat;
}
