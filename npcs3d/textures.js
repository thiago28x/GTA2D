import * as THREE from "three";
import { PLACEHOLDER_COLORS } from "./archetypes.js";
import { fashionFabricColor, fashionTorsoColor } from "./fashion-patterns.js";
import { hasContouredBodice, bodiceChestFraction } from "./fashion-fit.js";

/**
 * Pixel-art slot-repainted texture generator for modular 3D NPCs.
 * Every texture is drawn on a tiny offscreen canvas with NearestFilter so
 * texels stay razor-sharp under PixelNpcRenderer and PixelGameRenderer.
 */

export const TURNOUT_TAPE_CORE = "#dce1d8";

const _materialCache = new Map();
// Cached NPC paints are authored immutable source pixels, unlike materials
// assigned by a viewer, named/custom actor or a runtime effect. Remember the
// exact source identity/version so even a later replacement misses sharing.
const _immutableNpcPaints = new WeakMap();
function storeNpcPaint(key,value) {
  _materialCache.set(key,value);
  for (const mat of Array.isArray(value)?value:[value]) {
    const map=mat.map,image=map?.image;
    _immutableNpcPaints.set(mat,{map,image,version:map?.version,width:image?.width,height:image?.height,
      r:mat.color.r,g:mat.color.g,b:mat.color.b});
  }
}
export function isImmutableNpcPaintMaterial(mat) {
  const source=_immutableNpcPaints.get(mat);
  if(!source)return false;
  const map=mat.map,image=map?.image;
  return source.map===map && source.image===image && source.version===map?.version &&
    source.width===image?.width && source.height===image?.height &&
    Object.is(source.r,mat.color.r) && Object.is(source.g,mat.color.g) && Object.is(source.b,mat.color.b);
}


function hexToRgb(hex) {
  const clean = String(hex || "#ffffff").replace("#", "");
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean;
  const n = parseInt(full, 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export function shadeHex(hex, amount = 0, coolShift = 0) {
  const { r, g, b } = hexToRgb(hex);
  const nr = clampByte(r + amount * 255 - coolShift * 14);
  const ng = clampByte(g + amount * 255 - coolShift * 6);
  const nb = clampByte(b + amount * 255 + coolShift * 18);
  return `rgb(${nr},${ng},${nb})`;
}

function finalizePixelTexture(canvas, repeat = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createCachedSolidMaterial(hex) {
  const key = `solid:${hex}`;
  if (_materialCache.has(key)) return _materialCache.get(key);
  const mat = new THREE.MeshLambertMaterial({ color: hex });
  storeNpcPaint(key, mat);
  return mat;
}

/**
 * Slot-painted 12x12 torso front/back/side textures.
 *
 * Slot template codes:
 *   B = base shirt color
 *   H = highlight shade of base
 *   D = shadow / seam shade of base
 *   C = vertical center strip (open shirt / undershirt / tie / placket)
 *   P = scattered pattern pixels (Hawaiian floral / stripes / badge)
 *   K = neck skin cutout
 *   W = belt / hem accent
 */
const TORSO_FRONT_TEMPLATE = [
  "BBKKKKKKBBBB",
  "BHBKKKKBHHBB",
  "BBPBCCBBBPBB",
  "BBBBCCBBBBBB",
  "BPPBCCBBPPBB",
  "BBBBCCBBBBBB",
  "BBPBCCBBPBDB",
  "BBBBCCBBBBDB",
  "BPPBCCBBPPDB",
  "BBBBCCBBBBDB",
  "DDDBCCDDDDDD",
  "WWWWWWWWWWWW",
];

const TORSO_BACK_TEMPLATE = [
  "BBBBBBBBBBBB",
  "BHHHHHHHHHBB",
  "BBPBBBBBBPBB",
  "BBBBBPBBBBBB",
  "BPPBBBBBBPBB",
  "BBBBBBBBBBBB",
  "BBPBBBBPBBDB",
  "BBBBPBBBBBDB",
  "BPPBBBBPPBDB",
  "BBBBBBBBBBDB",
  "DDDDDDDDDDDD",
  "WWWWWWWWWWWW",
];

const TORSO_SIDE_TEMPLATE = [
  "BBBBBBBB",
  "BHHHHHBB",
  "BBPBBPBB",
  "BBBBBBBB",
  "BPBBBBPB",
  "BBBBBBBB",
  "BBPBBBDB",
  "BBBBBBDB",
  "BPBBPPDB",
  "BBBBBBDB",
  "DDDDDDDD",
  "WWWWWWWW",
];

function drawTorsoCanvas(template, config, debugPlaceholder, isFront) {
  const h = template.length;
  const w = template[0].length;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const style = config.topStyle;
  const isShirtless = style === "shirtless";
  const isTurnoutCoat = style === "turnoutCoat";
  const contoured = !debugPlaceholder && hasContouredBodice(config);
  const fraction = bodiceChestFraction(config);
  const bodiceStart = Math.floor(fraction);
  const bodiceEnd = Math.ceil(11*fraction)-1;

  const skinBase = debugPlaceholder ? PLACEHOLDER_COLORS.skin : config.skin;
  const baseHex = debugPlaceholder
    ? PLACEHOLDER_COLORS.torsoBase
    : (isShirtless ? config.skin : config.topColor);

  const hasCenterStrip =
    debugPlaceholder ||
    style === "openShirt" ||
    style === "jacket" ||
    style === "hawaiian" ||
    style === "police";

  const hasPattern =
    debugPlaceholder ||
    style === "hawaiian" ||
    style === "striped" ||
    style === "police" ||
    style === "sundress";

  const centerHex = debugPlaceholder
    ? PLACEHOLDER_COLORS.torsoStrip
    : (style === "police" ? "#1d2738" : config.undershirtColor);

  const patternHex = debugPlaceholder
    ? PLACEHOLDER_COLORS.torsoPattern
    : (style === "police" ? "#f2c84b" : config.patternColor);

  const hemHex = debugPlaceholder
    ? shadeHex(PLACEHOLDER_COLORS.torsoBase, -0.14)
    : (style === "police" || style === "jacket"
      ? "#23252d"
      : (isShirtless || style === "cropTop" || style === "bikiniTop"
        ? shadeHex(config.skin, -0.05)
        : shadeHex(baseHex, -0.12, 0.25)));

  for (let y = 0; y < h; y++) {
    const row = template[y];
    for (let x = 0; x < w; x++) {
      let code = row[x];

      const covered = contoured && isFront && y>=bodiceStart && y<=bodiceEnd;
      // Custom pattern overrides per top style (when not in debug mode)
      if (!debugPlaceholder) {
        const fashionColor = fashionTorsoColor(style,x,y,w,h,isFront,skinBase,baseHex,patternHex,config.undershirtColor,shadeHex);
        if (fashionColor !== null) {
          ctx.fillStyle = covered && fashionColor === skinBase ? baseHex : fashionColor;
          ctx.fillRect(x,y,1,1);
          continue;
        }
        if (style === "jacket" && config.formalTie) {
          // Venue tailoring is painted into the shared torso atlas.
          const center=Math.abs(x-(w-1)/2), lapel=Math.max(.5,2.75-y*.4);
          const ivory=baseHex==="#ded0b2";
          const tie=isFront && (config.formalTie==="bow"
            ? (y===2&&center<=1.5)||(y===3&&center<=.5)
            : (y>=2&&y<=7&&center<=.5)||(y===7&&center<=1.5));
          ctx.fillStyle = tie ? patternHex
            : isFront && y<=6 && center<lapel ? centerHex
            : isFront && y<=7 && center<lapel+1.25 ? (ivory?"#352d38":shadeHex(baseHex,.16))
            : isFront && y===4 && x>=w-4 && x<=w-3 ? "#f7ebd4"
            : isFront && (y===8||y===10) && x===w/2 ? "#bb976b"
            : isFront && config.formalTie==="long" && y>1 && y<h-1 && (x===2||x===w-3) ? shadeHex(baseHex,.065)
            : y===h-1 ? shadeHex(baseHex,-.14) : baseHex;
          ctx.fillRect(x,y,1,1);
          continue;
        }
        if (isTurnoutCoat) {
          // Lime-silver reflective tape wraps the chest and waist.
          const center = isFront && x === Math.floor(w / 2);
          const pocket = isFront && y >= 5 && y <= 7 && (x === 2 || x === 3 || x === w - 4 || x === w - 3);
          ctx.fillStyle = y === 3 || y === 9 ? TURNOUT_TAPE_CORE
            : y === 4 || y === 10 ? config.patternColor
            : center ? config.undershirtColor
            : pocket || y === h - 1 ? shadeHex(baseHex, -0.15)
            : y === 1 ? shadeHex(baseHex, 0.07)
            : baseHex;
          ctx.fillRect(x, y, 1, 1);
          continue;
        } else if (style === "clubCorset") {
          const strap = x === 1 || x === w - 2;
          const neckline = isFront && y === 3 && x >= 2 && x < w - 2;
          const seam = isFront && y > 3 && (x === 2 || x === w - 3);
          ctx.fillStyle = y < 3 && !strap && !covered ? skinBase
            : neckline || (isFront && y === 6 && x === Math.floor(w / 2)) ? patternHex
            : seam ? shadeHex(baseHex, 0.11)
            : y === h - 1 ? shadeHex(baseHex, -0.06)
            : baseHex;
          ctx.fillRect(x, y, 1, 1);
          continue;
        } else if (style === "striped" && y >= 2 && y <= 9 && y % 2 === 1) {
          code = "P";
        } else if (style === "police") {
          // Police uniform: tie down middle (x=5..6 on front), gold badge on left chest (x=8,y=3..4)
          if (isFront && y >= 2 && y <= 10 && (x === 5 || x === 6)) {
            code = "C";
          } else if (isFront && y >= 3 && y <= 4 && x === 8) {
            code = "P";
          } else if (code === "C" || code === "P") {
            code = "B";
          }
        } else if (style === "cropTop") {
          // Cropped tee: bare midriff below row 7, scoop neckline up top
          if (y >= 8) code = "K";
          else if (isFront && y <= 1 && x >= 3 && x <= 8) code = "K";
          else if (code === "C" || code === "P") code = "B";
        } else if (style === "bikiniTop") {
          if (contoured) {
            // The deeper cup fabric completely covers the contoured front surface;
            // a continuous side/back band avoids the previous abrupt shelf edge.
            const inCup = isFront ? covered : w === 8 ? y >= Math.floor(2*fraction) && y <= bodiceEnd : y >= Math.floor(4*fraction) && y <= Math.ceil(9*fraction)-1;
            const inStrap = isFront && y === 0 && (x === 2 || x === 3 || x === 8 || x === 9);
            ctx.fillStyle = inCup || inStrap ? (y === bodiceEnd ? shadeHex(baseHex,-0.06) : baseHex) : skinBase;
            ctx.fillRect(x,y,1,1);
            continue;
          }
          // Skin everywhere except two cups + straps (front) / back band
          if (isFront) {
            const inCup = y >= 3 && y <= 6 && ((x >= 0 && x <= 5) || (x >= 6 && x <= 11));
            const inStrap = y <= 2 && (x === 2 || x === 3 || x === 8 || x === 9);
            code = inCup || inStrap ? (y === 6 ? "P" : "B") : "K";
          } else {
            code = y === 4 ? "B" : "K";
          }
        } else if (style === "sundress") {
          // Thin straps + sweetheart neckline, floral pattern pixels below
          if (y <= 1 && !(x === 1 || x === w - 2)) code = "K";
          else if (isFront && y === 2 && x >= 4 && x <= 7) code = "K";
          else if (code === "C") code = "B";
        } else if (style === "tank" && isFront && y <= 2 && (x <= 1 || x >= w - 2)) {
          // Tank top shoulder cutouts show skin
          code = "K";
        } else if (isShirtless) {
          if (isFront && y === 4 && (x === 3 || x === 8)) {
            code = "D";
          } else if (code !== "W") {
            code = "B";
          }
        }
      }

      if (covered && code === "K") code = "B";
      let color;
      switch (code) {
        case "K":
          color = isFront || style === "cropTop" || style === "bikiniTop" || style === "sundress"
            ? skinBase
            : baseHex;
          break;
        case "C":
          color = hasCenterStrip ? centerHex : baseHex;
          break;
        case "P":
          color = hasPattern ? patternHex : baseHex;
          break;
        case "H":
          color = shadeHex(baseHex, 0.08);
          break;
        case "D":
          color = shadeHex(baseHex, -0.09, 0.22);
          break;
        case "W":
          color = hemHex;
          break;
        default:
          color = baseHex;
          break;
      }

      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  return finalizePixelTexture(canvas, false);
}

/**
 * Returns the 6-face material array for BoxGeometry (+X, -X, +Y, -Y, +Z front, -Z back).
 */
export function getTorsoMaterials(config, debugPlaceholder = false) {
  const key = [
    "torso",
    debugPlaceholder ? "dbg" : "real",
    config.topStyle,
    config.formalTie,
    hasContouredBodice(config) ? "contoured-" + config.body : "none",
    config.skin,
    config.topColor,
    config.patternColor,
    config.undershirtColor,
  ].join("|");

  if (_materialCache.has(key)) return _materialCache.get(key);

  const frontTex = drawTorsoCanvas(TORSO_FRONT_TEMPLATE, config, debugPlaceholder, true);
  const backTex = drawTorsoCanvas(TORSO_BACK_TEMPLATE, config, debugPlaceholder, false);
  const sideTex = drawTorsoCanvas(TORSO_SIDE_TEMPLATE, config, debugPlaceholder, false);

  const topHex = debugPlaceholder
    ? PLACEHOLDER_COLORS.torsoBase
    : (config.topStyle === "shirtless" ? config.skin : shadeHex(config.topColor, 0.06));
  const botHex = debugPlaceholder
    ? shadeHex(PLACEHOLDER_COLORS.torsoBase, -0.14)
    : shadeHex(config.topStyle === "shirtless" ? config.skin : config.topColor, -0.12, 0.2);

  const sideMat = new THREE.MeshLambertMaterial({ map: sideTex });
  const frontMat = new THREE.MeshLambertMaterial({ map: frontTex });
  const backMat = new THREE.MeshLambertMaterial({ map: backTex });
  const topMat = new THREE.MeshLambertMaterial({ color: topHex });
  const botMat = new THREE.MeshLambertMaterial({ color: botHex });

  // BoxGeometry face order: +X, -X, +Y, -Y, +Z (front), -Z (back)
  const mats = [sideMat, sideMat, topMat, botMat, frontMat, backMat];
  storeNpcPaint(key, mats);
  return mats;
}

/**
 * 10x10 pixel face texture with crisp 2px eyes + optional facial hair.
 */
export function getHeadMaterials(config, debugPlaceholder = false) {
  const key = [
    "head",
    debugPlaceholder ? "dbg" : "real",
    config.skin,
    config.hairColor,
    config.beard,
    config.body,
    config.makeup || "none",
    config.lipColor || "",
  ].join("|");

  if (_materialCache.has(key)) return _materialCache.get(key);

  const skinHex = debugPlaceholder ? PLACEHOLDER_COLORS.skin : config.skin;
  const hairHex = debugPlaceholder ? PLACEHOLDER_COLORS.hair : config.hairColor;

  const size = 10;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle top highlight & chin shadow
  ctx.fillStyle = shadeHex(skinHex, 0.06);
  ctx.fillRect(1, 0, size - 2, 2);
  ctx.fillStyle = shadeHex(skinHex, -0.07, 0.2);
  ctx.fillRect(0, size - 1, size, 1);

  // Crisp 2-pixel dark eyes (same iconic readability as Grenzo's sprite)
  const eyeColor = "#1f1d28";
  ctx.fillStyle = eyeColor;
  ctx.fillRect(2, 4, 2, 2);
  ctx.fillRect(6, 4, 2, 2);

  // Subtle nose/mouth shadow pixel
  ctx.fillStyle = shadeHex(skinHex, -0.14, 0.25);
  ctx.fillRect(4, 7, 2, 1);

  // Makeup pass ("soft" = blush + tinted lips, "glam" = + brows & lashes)
  if (!debugPlaceholder && (config.makeup === "soft" || config.makeup === "glam")) {
    const glam = config.makeup === "glam";
    if (glam) {
      // Brows in hair color + winged lashes framing the eyes
      ctx.fillStyle = hairHex;
      ctx.fillRect(2, 3, 2, 1);
      ctx.fillRect(6, 3, 2, 1);
      ctx.fillStyle = "#1f1d28";
      ctx.fillRect(1, 4, 1, 1);
      ctx.fillRect(8, 4, 1, 1);
      ctx.fillRect(2, 3, 1, 1);
      ctx.fillRect(7, 3, 1, 1);
      // Eye sparkle
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(3, 4, 1, 1);
      ctx.fillRect(7, 4, 1, 1);
    }
    // Blush on both cheeks
    ctx.fillStyle = glam ? "#f28ba0" : "#f2a8a4";
    ctx.fillRect(1, 6, 2, 1);
    ctx.fillRect(7, 6, 2, 1);
    // Lips
    ctx.fillStyle = config.lipColor || (glam ? "#d94a5e" : "#e88a96");
    ctx.fillRect(4, 7, 2, 1);
  }

  // Optional facial hair on lower face
  if (!debugPlaceholder && config.beard && config.beard !== "none") {
    if (config.beard === "mustache") {
      ctx.fillStyle = hairHex;
      ctx.fillRect(3, 6, 4, 1);
    } else if (config.beard === "stubble") {
      ctx.fillStyle = shadeHex(skinHex, -0.18, 0.2);
      ctx.fillRect(1, 7, 8, 3);
      ctx.fillStyle = skinHex;
      ctx.fillRect(4, 7, 2, 1);
    } else if (config.beard === "full") {
      ctx.fillStyle = hairHex;
      ctx.fillRect(1, 7, 8, 3);
      ctx.fillRect(2, 6, 6, 1);
      ctx.fillStyle = shadeHex(hairHex, -0.08, 0.2);
      ctx.fillRect(2, 9, 6, 1);
    }
  }

  const faceTex = finalizePixelTexture(canvas, false);
  const faceMat = new THREE.MeshLambertMaterial({ map: faceTex });
  const skinMat = new THREE.MeshLambertMaterial({ color: skinHex });
  const skinSideMat = new THREE.MeshLambertMaterial({ color: shadeHex(skinHex, -0.03, 0.1) });

  // +X, -X, +Y, -Y, +Z (front face), -Z (back)
  const mats = [skinSideMat, skinSideMat, skinMat, skinSideMat, faceMat, skinSideMat];
  storeNpcPaint(key, mats);
  return mats;
}

/**
 * Subtle pixel-textured limb material (adds sock stripe near ankle or cuff near wrist).
 */
export function getLimbMaterial(baseHex, { bandHex = null, bandCoreHex = null, bandAtBottom = true, dither = true } = {}) {
  const key = `limb|${baseHex}|${bandHex || "none"}|${bandHex ? bandCoreHex || "none" : "none"}|${bandAtBottom ? "b" : "t"}|${dither ? 1 : 0}`;
  if (_materialCache.has(key)) return _materialCache.get(key);

  const canvas = document.createElement("canvas");
  canvas.width = 6;
  canvas.height = 8;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 6, 8);

  if (dither) {
    ctx.fillStyle = shadeHex(baseHex, 0.05);
    ctx.fillRect(1, 0, 4, 1);
    ctx.fillStyle = shadeHex(baseHex, -0.06, 0.2);
    ctx.fillRect(0, 7, 6, 1);
    ctx.fillRect(0, 2, 1, 4);
  }

  if (bandHex) {
    ctx.fillStyle = bandHex;
    const row = bandAtBottom ? 6 : 0;
    ctx.fillRect(0, row, 6, 2);
    if (bandCoreHex) {
      ctx.fillStyle = bandCoreHex;
      ctx.fillRect(0, row, 6, 1);
    }
  }

  const tex = finalizePixelTexture(canvas, false);
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  storeNpcPaint(key, mat);
  return mat;
}

export function getFashionFabricMaterial(style, base, accent) {
  const key = "fashion-fabric|" + [style,base,accent].join("|");
  if (_materialCache.has(key)) return _materialCache.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = 12; canvas.height = 12;
  const ctx = canvas.getContext("2d");
  for (let y=0;y<12;y++) for (let x=0;x<12;x++) {
    ctx.fillStyle = fashionFabricColor(style,x,y,base,accent,shadeHex);
    ctx.fillRect(x,y,1,1);
  }
  const mat = new THREE.MeshLambertMaterial({ map: finalizePixelTexture(canvas) });
  storeNpcPaint(key,mat);
  return mat;
}

/** Coarse diamond knit on every leg face, shared across both legs and joints. */
export function getFishnetMaterial(skinHex) {
  const key = "fishnet|" + skinHex;
  if (_materialCache.has(key)) return _materialCache.get(key);

  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 12;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = shadeHex(skinHex, -0.12, 0.32);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#382d45";
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if ((x + y) % 4 === 0 || (x - y + 2) % 4 === 0) ctx.fillRect(x, y, 1, 1);
    }
  }
  const mat = new THREE.MeshLambertMaterial({ map: finalizePixelTexture(canvas) });
  storeNpcPaint(key, mat);
  return mat;
}

/**
 * Coastal asphalt & beige sidewalk textures matching the main island screenshot.
 */
export function createCoastalGroundTexture(baseHex, altHex, tilePx = 16) {
  const size = tilePx * 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = altHex;
  ctx.fillRect(0, 0, tilePx, tilePx);
  ctx.fillRect(tilePx, tilePx, tilePx, tilePx);

  // Subtle pixel grain
  ctx.fillStyle = shadeHex(baseHex, -0.04, 0.15);
  ctx.fillRect(3, 5, 2, 1);
  ctx.fillRect(tilePx + 9, 11, 2, 1);
  ctx.fillRect(7, tilePx + 4, 1, 2);
  ctx.fillRect(tilePx + 4, tilePx + 12, 2, 1);

  return finalizePixelTexture(canvas, true);
}
