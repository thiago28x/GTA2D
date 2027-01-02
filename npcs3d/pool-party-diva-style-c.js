import * as THREE from "three";
import { NPC_WORLD_SCALE } from "./builders.js";
import { createCachedSolidMaterial, shadeHex } from "./textures.js";

/**
 * Unwired prototype duplicate of "pool_party_diva" restyled to match
 * Style C ("Modular Curves & Layers - Summer Party").
 *
 * Keeps the same coordinate convention (feet at y = 0, facing +Z) and
 * compatible pivot hierarchy (bodyPivot, headPivot, arm/leg pivots) as buildNpc.
 */

const PALETTE = {
  skin: "#cc8d5e",
  skinWarm: "#d89a6a",
  skinShadow: "#a96d44",
  hair: "#432533",
  hairLight: "#5b3546",
  hairDark: "#2a1620",
  top: "#e95284",
  topLight: "#f678a3",
  topDark: "#bf3363",
  sarongBase: "#3abbb3",
  sarongLight: "#69dfd6",
  sarongDark: "#248f88",
  sarongGold: "#f0cc5b",
  sarongGoldDark: "#cfa538",
  bag: "#40c9bf",
  bagDark: "#268f88",
  gold: "#f5c842",
  goldDark: "#c79420",
  sandal: "#cfa165",
  sandalDark: "#9c7340",
  lip: "#ea4e82",
  blush: "#e27882",
};

function finalizePixelTex(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a tapered low-poly box (4-sided frustum with optional mid-bulge and
 * front contour) while preserving BoxGeometry's 6 material groups and UVs.
 */
function createTaperedBoxGeometry(
  topW,
  topD,
  botW,
  botD,
  h,
  {
    segY = 1,
    midW = null,
    midD = null,
    midT = 0.5,
    frontCurve = null,
    backCurve = null,
    skewZ = 0,
    topOffsetZ = 0,
    botSlopeY = 0,
  } = {}
) {
  const segX = frontCurve ? 4 : 1;
  const geo = new THREE.BoxGeometry(1, 1, 1, segX, segY, 1);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i); // -0.5 .. 0.5
    const uy = pos.getY(i); // -0.5 .. 0.5
    const uz = pos.getZ(i); // -0.5 .. 0.5
    const t = uy + 0.5; // 0 = bottom, 1 = top

    let w;
    let d;
    if (midW != null) {
      if (t <= midT) {
        const k = midT > 0 ? t / midT : 0;
        w = THREE.MathUtils.lerp(botW, midW, k);
      } else {
        const k = midT < 1 ? (t - midT) / (1 - midT) : 1;
        w = THREE.MathUtils.lerp(midW, topW, k);
      }
    } else {
      w = THREE.MathUtils.lerp(botW, topW, t);
    }

    if (midD != null) {
      if (t <= midT) {
        const k = midT > 0 ? t / midT : 0;
        d = THREE.MathUtils.lerp(botD, midD, k);
      } else {
        const k = midT < 1 ? (t - midT) / (1 - midT) : 1;
        d = THREE.MathUtils.lerp(midD, topD, k);
      }
    } else {
      d = THREE.MathUtils.lerp(botD, topD, t);
    }

    let x = ux * w;
    let y = uy * h;
    let z = uz * d + THREE.MathUtils.lerp(0, topOffsetZ, t) + skewZ * ux;

    // Asymmetric diagonal hem at the bottom if requested
    if (botSlopeY !== 0 && t < 0.99) {
      y += botSlopeY * (1 - t) * (ux * 2);
    }

    if (frontCurve && uz > 0.25) {
      z += frontCurve(ux, t);
    }
    if (backCurve && uz < -0.25) {
      z -= backCurve(ux, t);
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

function makeMesh(geo, mat, part = "body") {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.part = part;
  return mesh;
}

function makeBox(w, h, d, mat, part = "body") {
  return makeMesh(new THREE.BoxGeometry(w, h, d), mat, part);
}

/**
 * Crisp 16x16 stylized face matching Style C:
 * arched dark brows, expressive eyes with white sclera & catchlight,
 * rosy blush with cute cheek dots, coral-pink lips.
 */
function createStyleCFaceMaterials() {
  const size = 16;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  ctx.fillStyle = PALETTE.skin;
  ctx.fillRect(0, 0, size, size);

  // Subtle forehead light & jawline shadow
  ctx.fillStyle = PALETTE.skinWarm;
  ctx.fillRect(2, 1, 12, 3);
  ctx.fillStyle = PALETTE.skinShadow;
  ctx.fillRect(0, 14, 16, 2);
  ctx.fillRect(0, 0, 1, 16);
  ctx.fillRect(15, 0, 1, 16);

  // Hairline peek at very top
  ctx.fillStyle = PALETTE.hair;
  ctx.fillRect(0, 0, 16, 1);

  // Arched dark brows
  ctx.fillStyle = PALETTE.hairDark;
  ctx.fillRect(3, 5, 3, 1);
  ctx.fillRect(2, 6, 1, 1);
  ctx.fillRect(10, 5, 3, 1);
  ctx.fillRect(13, 6, 1, 1);

  // Eyes: dark lash line + iris + white sclera corner + catchlight
  // Left eye (viewer's left)
  ctx.fillStyle = "#1b141e";
  ctx.fillRect(3, 7, 3, 1); // upper lash
  ctx.fillRect(2, 7, 1, 1); // outer wing
  ctx.fillRect(4, 8, 2, 2); // iris
  ctx.fillStyle = "#f7f5f2";
  ctx.fillRect(3, 8, 1, 2); // sclera
  ctx.fillRect(5, 8, 1, 1); // sparkle

  // Right eye (viewer's right)
  ctx.fillStyle = "#1b141e";
  ctx.fillRect(10, 7, 3, 1); // upper lash
  ctx.fillRect(13, 7, 1, 1); // outer wing
  ctx.fillRect(10, 8, 2, 2); // iris
  ctx.fillStyle = "#f7f5f2";
  ctx.fillRect(12, 8, 1, 2); // sclera
  ctx.fillRect(11, 8, 1, 1); // sparkle

  // Subtle nose bridge hint
  ctx.fillStyle = PALETTE.skinShadow;
  ctx.fillRect(7, 10, 2, 1);

  // Soft blush + Style C cheek freckle/glitter dots
  ctx.fillStyle = PALETTE.blush;
  ctx.fillRect(2, 11, 2, 1);
  ctx.fillRect(12, 11, 2, 1);
  ctx.fillStyle = "#4c2c38";
  ctx.fillRect(1, 10, 1, 1);
  ctx.fillRect(3, 12, 1, 1);
  ctx.fillRect(14, 10, 1, 1);
  ctx.fillRect(12, 12, 1, 1);

  // Coral-pink lips with subtle highlight
  ctx.fillStyle = PALETTE.lip;
  ctx.fillRect(6, 12, 4, 2);
  ctx.fillStyle = "#ff85ad";
  ctx.fillRect(7, 12, 2, 1);

  const faceMat = new THREE.MeshLambertMaterial({ map: finalizePixelTex(c) });
  const skinMat = createCachedSolidMaterial(PALETTE.skin);
  const skinSideMat = createCachedSolidMaterial(shadeHex(PALETTE.skin, -0.04, 0.1));
  return [skinSideMat, skinSideMat, skinMat, skinSideMat, faceMat, skinSideMat];
}

/**
 * 16x16 pink crop-top bodice texture with clean neckline cutout,
 * soft highlight across bust, and crisp darker bottom band.
 */
function createCropTopMaterials() {
  const w = 16;
  const h = 16;

  function makeSide(kind) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");

    ctx.fillStyle = PALETTE.top;
    ctx.fillRect(0, 0, w, h);

    if (kind === "front") {
      // Bare skin collarbone / scoop neckline at top
      ctx.fillStyle = PALETTE.skin;
      ctx.fillRect(0, 0, w, 4);
      ctx.fillRect(4, 4, 8, 2);
      // Pink straps on sides of neckline
      ctx.fillStyle = PALETTE.top;
      ctx.fillRect(2, 0, 2, 5);
      ctx.fillRect(12, 0, 2, 5);
      // Bust highlight
      ctx.fillStyle = PALETTE.topLight;
      ctx.fillRect(2, 6, 12, 3);
      // Under-bust shade + crisp bottom hem
      ctx.fillStyle = PALETTE.topDark;
      ctx.fillRect(0, 12, w, 4);
      ctx.fillStyle = PALETTE.top;
      ctx.fillRect(1, 13, w - 2, 1);
    } else if (kind === "back") {
      ctx.fillStyle = PALETTE.skin;
      ctx.fillRect(0, 0, w, 5);
      ctx.fillStyle = PALETTE.top;
      ctx.fillRect(2, 0, 2, 6);
      ctx.fillRect(12, 0, 2, 6);
      ctx.fillStyle = PALETTE.topDark;
      ctx.fillRect(0, 13, w, 3);
    } else {
      ctx.fillStyle = PALETTE.skin;
      ctx.fillRect(0, 0, w, 5);
      ctx.fillStyle = PALETTE.topDark;
      ctx.fillRect(0, 13, w, 3);
    }
    return new THREE.MeshLambertMaterial({ map: finalizePixelTex(c) });
  }

  const front = makeSide("front");
  const back = makeSide("back");
  const side = makeSide("side");
  const top = createCachedSolidMaterial(PALETTE.skin);
  const bot = createCachedSolidMaterial(PALETTE.topDark);
  return [side, side, top, bot, front, back];
}

/**
 * 16x16 turquoise sarong fabric with diagonal golden-yellow & mint stripes,
 * matching Style C's exact summer wrap look.
 */
function createSarongMaterial() {
  const size = 16;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const diag = (x + y * 2) % 10;
      let col = PALETTE.sarongBase;
      if (diag === 0 || diag === 1) {
        col = PALETTE.sarongGold;
      } else if (diag === 2) {
        col = PALETTE.sarongGoldDark;
      } else if (diag === 5 || diag === 6) {
        col = PALETTE.sarongLight;
      } else if (diag === 8) {
        col = PALETTE.sarongDark;
      }
      // Subtle woven pixel texture & bottom hem shadow
      if (y === 0) col = PALETTE.sarongDark;
      if (y === size - 1) col = PALETTE.sarongDark;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return new THREE.MeshLambertMaterial({ map: finalizePixelTex(c) });
}

/**
 * Subtle vertical shaded skin material for limbs and waist.
 */
function createSkinLimbMaterial() {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 12;
  const ctx = c.getContext("2d");
  ctx.fillStyle = PALETTE.skin;
  ctx.fillRect(0, 0, 8, 12);
  ctx.fillStyle = PALETTE.skinWarm;
  ctx.fillRect(2, 0, 4, 2);
  ctx.fillStyle = PALETTE.skinShadow;
  ctx.fillRect(0, 0, 1, 12);
  ctx.fillRect(0, 11, 8, 1);
  return new THREE.MeshLambertMaterial({ map: finalizePixelTex(c) });
}

/**
 * Sculpted top-bun hairstyle matching Style C:
 * neat forehead cap, tapered sides clearing the ears, layered back,
 * and prominent high top bun with hair-tie band.
 */
function buildStyleCHair(headW, headH, headD) {
  const group = new THREE.Group();
  group.name = "StyleC_Hair";
  const hairMat = createCachedSolidMaterial(PALETTE.hair);
  const lightMat = createCachedSolidMaterial(PALETTE.hairLight);
  const darkMat = createCachedSolidMaterial(PALETTE.hairDark);

  const topY = headH * 0.5;

  // Main crown cap (slightly tapered at top for clean faceted silhouette)
  const cap = makeMesh(
    createTaperedBoxGeometry(headW + 0.02, headD + 0.02, headW + 0.055, headD + 0.055, 0.115),
    hairMat,
    "hair"
  );
  cap.position.set(0, topY + 0.032, -0.008);
  group.add(cap);

  // Subtle top highlight ridge
  const crownHighlight = makeBox(headW * 0.72, 0.022, headD * 0.72, lightMat, "hair");
  crownHighlight.position.set(0, topY + 0.092, -0.005);
  group.add(crownHighlight);

  // Sleek tapered back hair
  const backHair = makeMesh(
    createTaperedBoxGeometry(headW + 0.05, 0.085, headW + 0.01, 0.065, headH * 0.78),
    darkMat,
    "hair"
  );
  backHair.position.set(0, 0.035, -(headD * 0.5 + 0.018));
  group.add(backHair);

  // Tapered side temples (short enough to leave ears & gold hoops clearly visible)
  for (const side of [-1, 1]) {
    const temple = makeMesh(
      createTaperedBoxGeometry(0.05, headD * 0.62, 0.035, headD * 0.42, headH * 0.46),
      darkMat,
      "hair"
    );
    temple.position.set(side * (headW * 0.5 + 0.008), 0.075, -0.045);
    group.add(temple);
  }

  // Hair-tie base ring
  const tie = makeMesh(
    createTaperedBoxGeometry(0.15, 0.15, 0.17, 0.17, 0.032),
    darkMat,
    "hair"
  );
  tie.position.set(0, topY + 0.10, -0.035);
  group.add(tie);

  // Sculpted high top bun (chunky tapered low-poly silhouette)
  const bun = makeMesh(
    createTaperedBoxGeometry(0.155, 0.15, 0.185, 0.175, 0.135, {
      segY: 2,
      midW: 0.195,
      midD: 0.185,
      midT: 0.55,
    }),
    hairMat,
    "hair"
  );
  bun.position.set(0, topY + 0.165, -0.035);
  group.add(bun);

  return group;
}

/**
 * Chunky open gold hoop earrings (4-bar hollow frame so light passes through).
 */
function buildGoldHoops(headW) {
  const group = new THREE.Group();
  group.name = "GoldHoops";
  const gold = createCachedSolidMaterial(PALETTE.gold);
  const goldDark = createCachedSolidMaterial(PALETTE.goldDark);

  for (const side of [-1, 1]) {
    const hoop = new THREE.Group();
    hoop.position.set(side * (headW * 0.5 + 0.028), -0.085, 0.015);
    const t = 0.024;
    const size = 0.095;
    // Top, bottom, front, back bars forming an unmistakable hollow hoop
    const top = makeBox(t, t, size, gold, "hair");
    top.position.set(0, size * 0.5 - t * 0.5, 0);
    const bot = makeBox(t, t, size, goldDark, "hair");
    bot.position.set(0, -(size * 0.5 - t * 0.5), 0);
    const front = makeBox(t, size, t, gold, "hair");
    front.position.set(0, 0, size * 0.5 - t * 0.5);
    const back = makeBox(t, size, t, goldDark, "hair");
    back.position.set(0, 0, -(size * 0.5 - t * 0.5));
    hoop.add(top, bot, front, back);
    // Slight outward flare
    hoop.rotation.z = side * 0.12;
    group.add(hoop);
  }
  return group;
}

/**
 * Structured teal tote handbag matching Style C.
 */
function buildStyleCHandbag() {
  const group = new THREE.Group();
  group.name = "StyleC_Handbag";
  const bodyMat = createCachedSolidMaterial(PALETTE.bag);
  const trimMat = createCachedSolidMaterial(PALETTE.bagDark);
  const goldMat = createCachedSolidMaterial(PALETTE.gold);

  // Slightly tapered tote body
  const body = makeMesh(
    createTaperedBoxGeometry(0.21, 0.10, 0.25, 0.12, 0.23),
    bodyMat,
    "accessory"
  );
  body.position.set(0, -0.255, 0.01);
  group.add(body);

  // Top trim band
  const trim = makeBox(0.225, 0.042, 0.115, trimMat, "accessory");
  trim.position.set(0, -0.155, 0.01);
  group.add(trim);

  // Gold clasp accent
  const clasp = makeBox(0.042, 0.042, 0.025, goldMat, "accessory");
  clasp.position.set(0, -0.175, 0.068);
  group.add(clasp);

  // Clean U-shaped handle
  const postL = makeBox(0.028, 0.145, 0.028, trimMat, "accessory");
  postL.position.set(-0.072, -0.07, 0.01);
  const postR = makeBox(0.028, 0.145, 0.028, trimMat, "accessory");
  postR.position.set(0.072, -0.07, 0.01);
  const bar = makeBox(0.172, 0.028, 0.028, bodyMat, "accessory");
  bar.position.set(0, 0.0, 0.01);
  group.add(postL, postR, bar);

  return group;
}

/**
 * Builds the Style C prototype of Pool Party Diva.
 */
export function buildPoolPartyDivaStyleC(options = {}) {
  const scale = Number.isFinite(options.scale) ? options.scale : NPC_WORLD_SCALE;
  const pose = options.pose ?? "stride"; // "stride" | "idle"

  const root = new THREE.Group();
  root.name = "NPC_pool_party_diva_style_c";
  root.scale.setScalar(scale);

  // Sleeker Style C proportions (longer legs, narrower waist, balanced head)
  const dims = {
    head: { w: 0.35, h: 0.38, d: 0.33 },
    neckH: 0.065,
    chestH: 0.28,
    waistH: 0.21,
    pelvisH: 0.14,
    arm: { upperH: 0.28, lowerH: 0.26, handH: 0.085 },
    leg: { upperH: 0.36, lowerH: 0.34, shoeH: 0.085, offsetX: 0.095 },
  };

  const legTotalH = dims.leg.upperH + dims.leg.lowerH + dims.leg.shoeH;
  const hipY = legTotalH;

  const bodyPivot = new THREE.Group();
  bodyPivot.name = "BodyPivot";
  bodyPivot.position.set(0, hipY, 0);
  root.add(bodyPivot);

  const skinMat = createCachedSolidMaterial(PALETTE.skin);
  const skinLimbMat = createSkinLimbMaterial();
  const topMats = createCropTopMaterials();
  const topSolidMat = createCachedSolidMaterial(PALETTE.top);
  const topDarkMat = createCachedSolidMaterial(PALETTE.topDark);
  const sarongMat = createSarongMaterial();
  const sarongDarkMat = createCachedSolidMaterial(PALETTE.sarongDark);
  const sandalMat = createCachedSolidMaterial(PALETTE.sandal);
  const sandalDarkMat = createCachedSolidMaterial(PALETTE.sandalDark);
  const headMats = createStyleCFaceMaterials();

  // -------------------------------------------------------------------------
  // 1) Flared Hips & Layered Asymmetric Sarong Skirt
  // -------------------------------------------------------------------------
  const pelvisGeo = createTaperedBoxGeometry(0.30, 0.21, 0.40, 0.25, dims.pelvisH, {
    segY: 2,
    midW: 0.37,
    midD: 0.24,
    midT: 0.45,
  });
  const pelvisMesh = makeMesh(pelvisGeo, sarongMat, "bottom");
  pelvisMesh.position.set(0, dims.pelvisH * 0.5, 0);
  bodyPivot.add(pelvisMesh);

  // Main asymmetric sarong wrap (slanted hem: slightly shorter on right thigh, longer on left)
  const skirtH = 0.36;
  const skirtGeo = createTaperedBoxGeometry(0.40, 0.26, 0.43, 0.28, skirtH, {
    segY: 2,
    midW: 0.43,
    midD: 0.28,
    midT: 0.55,
    botSlopeY: -0.055,
  });
  const skirtMesh = makeMesh(skirtGeo, sarongMat, "bottom");
  skirtMesh.position.set(0, dims.pelvisH - skirtH * 0.5 + 0.015, 0);
  bodyPivot.add(skirtMesh);

  // Overlapping front diagonal wrap layer (gives crisp modular layered depth!)
  const wrapFlapGeo = createTaperedBoxGeometry(0.34, 0.032, 0.29, 0.028, skirtH * 0.86, {
    botSlopeY: -0.075,
  });
  const wrapFlap = makeMesh(wrapFlapGeo, sarongMat, "bottom");
  wrapFlap.position.set(0.03, dims.pelvisH - skirtH * 0.42 + 0.01, 0.135);
  wrapFlap.rotation.y = 0.08;
  bodyPivot.add(wrapFlap);

  // Subtle waist band roll at top of sarong
  const waistBand = makeMesh(
    createTaperedBoxGeometry(0.32, 0.23, 0.35, 0.245, 0.045),
    sarongMat,
    "bottom"
  );
  waistBand.position.set(0, dims.pelvisH + 0.005, 0.002);
  bodyPivot.add(waistBand);

  // Left-hip sarong knot + pleated sash tail hanging near the left hand/bag
  const knot = makeMesh(
    createTaperedBoxGeometry(0.075, 0.065, 0.09, 0.075, 0.075),
    sarongMat,
    "bottom"
  );
  knot.position.set(0.20, dims.pelvisH - 0.02, 0.095);
  knot.rotation.z = -0.32;
  bodyPivot.add(knot);

  const sashTail = makeMesh(
    createTaperedBoxGeometry(0.075, 0.034, 0.105, 0.028, 0.34),
    sarongMat,
    "bottom"
  );
  sashTail.position.set(0.215, dims.pelvisH - 0.21, 0.092);
  sashTail.rotation.z = 0.12;
  sashTail.rotation.y = 0.22;
  bodyPivot.add(sashTail);

  const sashUnder = makeMesh(
    createTaperedBoxGeometry(0.055, 0.024, 0.075, 0.022, 0.28),
    sarongDarkMat,
    "bottom"
  );
  sashUnder.position.set(0.185, dims.pelvisH - 0.19, 0.115);
  sashUnder.rotation.z = -0.06;
  bodyPivot.add(sashUnder);

  // -------------------------------------------------------------------------
  // 2) Hourglass Bare Midriff + Sculpted Pink Crop Top
  // -------------------------------------------------------------------------
  const waistGeo = createTaperedBoxGeometry(0.26, 0.19, 0.31, 0.215, dims.waistH, {
    segY: 2,
    midW: 0.245,
    midD: 0.185,
    midT: 0.58,
  });
  const waistMesh = makeMesh(waistGeo, skinLimbMat, "skin");
  waistMesh.position.set(0, dims.pelvisH + dims.waistH * 0.5 - 0.005, 0);
  bodyPivot.add(waistMesh);

  // Sculpted chest / pink crop top with clean faceted feminine bust contour
  const chestGeo = createTaperedBoxGeometry(0.35, 0.20, 0.265, 0.195, dims.chestH, {
    segY: 4,
    midW: 0.365,
    midD: 0.225,
    midT: 0.48,
    frontCurve: (ux, t) => {
      // Smooth faceted bust bulge centered around t = 0.44, tapering cleanly at edges
      if (t < 0.06 || t > 0.84) return 0;
      const vt = (t - 0.42) / (t < 0.42 ? 0.36 : 0.42);
      const vArc = Math.max(0, 1 - vt * vt);
      const hArc = Math.max(0, 1 - Math.pow(Math.abs(ux) * 1.9, 2.2));
      return 0.068 * vArc * (0.45 + 0.55 * hArc);
    },
  });
  const chestY = dims.pelvisH + dims.waistH + dims.chestH * 0.5 - 0.015;
  const chestMesh = makeMesh(chestGeo, topMats, "top");
  chestMesh.position.set(0, chestY, 0);
  bodyPivot.add(chestMesh);

  // Crisp layered crop-top bottom band
  const hemBand = makeMesh(
    createTaperedBoxGeometry(0.295, 0.215, 0.278, 0.205, 0.038),
    topDarkMat,
    "top"
  );
  hemBand.position.set(0, dims.pelvisH + dims.waistH + 0.005, 0.008);
  bodyPivot.add(hemBand);

  // Subtle 3D pink shoulder straps sitting cleanly atop shoulders
  const shoulderTopY = dims.pelvisH + dims.waistH + dims.chestH - 0.015;
  for (const side of [-1, 1]) {
    const strap = makeBox(0.042, 0.022, 0.19, topSolidMat, "top");
    strap.position.set(side * 0.115, shoulderTopY + 0.006, 0);
    bodyPivot.add(strap);
  }

  // -------------------------------------------------------------------------
  // 3) Slim Neck + Refined Head + Top Bun + Gold Hoops
  // -------------------------------------------------------------------------
  const neckGeo = createTaperedBoxGeometry(0.125, 0.125, 0.145, 0.14, dims.neckH + 0.04);
  const neckMesh = makeMesh(neckGeo, skinMat, "skin");
  neckMesh.position.set(0, shoulderTopY + dims.neckH * 0.5, 0);
  bodyPivot.add(neckMesh);

  const headPivot = new THREE.Group();
  headPivot.name = "HeadPivot";
  headPivot.position.set(0, shoulderTopY + dims.neckH + dims.head.h * 0.5 - 0.005, 0.005);
  bodyPivot.add(headPivot);

  // Subtly tapered stylized head (slightly narrower at chin)
  const headGeo = createTaperedBoxGeometry(
    dims.head.w,
    dims.head.d,
    dims.head.w * 0.92,
    dims.head.d * 0.92,
    dims.head.h
  );
  const headMesh = makeMesh(headGeo, headMats, "skin");
  headPivot.add(headMesh);

  headPivot.add(buildStyleCHair(dims.head.w, dims.head.h, dims.head.d));
  headPivot.add(buildGoldHoops(dims.head.w));

  // -------------------------------------------------------------------------
  // 4) Sleek Tapered Arms + Structured Teal Handbag
  // -------------------------------------------------------------------------
  const armPivotY = shoulderTopY - 0.045;
  const armOffsetX = 0.235;

  function buildArm(sideSign) {
    const pivot = new THREE.Group();
    pivot.name = sideSign > 0 ? "LeftArmPivot" : "RightArmPivot";
    pivot.position.set(sideSign * armOffsetX, armPivotY, 0);
    pivot.rotation.order = "YXZ";

    // Slight natural outward hang so arms don't clip the waist
    pivot.rotation.z = sideSign * 0.085;

    // Tapered upper arm
    const upper = makeMesh(
      createTaperedBoxGeometry(0.105, 0.105, 0.09, 0.09, dims.arm.upperH),
      skinLimbMat,
      "skin"
    );
    upper.position.set(0, -dims.arm.upperH * 0.5 + 0.03, 0);
    pivot.add(upper);

    // Tapered forearm
    const lower = makeMesh(
      createTaperedBoxGeometry(0.088, 0.088, 0.072, 0.074, dims.arm.lowerH),
      skinLimbMat,
      "skin"
    );
    lower.position.set(0, -(dims.arm.upperH + dims.arm.lowerH * 0.5) + 0.038, 0.008);
    lower.rotation.x = -0.08;
    pivot.add(lower);

    // Tapered hand block
    const handY = -(dims.arm.upperH + dims.arm.lowerH + dims.arm.handH * 0.4) + 0.042;
    const hand = makeMesh(
      createTaperedBoxGeometry(0.074, 0.072, 0.056, 0.064, dims.arm.handH),
      skinMat,
      "skin"
    );
    hand.position.set(0, handY, 0.02);
    pivot.add(hand);

    bodyPivot.add(pivot);
    return { pivot, handY };
  }

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // Attach teal structured handbag to left hand
  const bag = buildStyleCHandbag();
  bag.position.set(0.025, leftArm.handY + 0.015, 0.035);
  bag.rotation.y = -0.18;
  leftArm.pivot.add(bag);

  // -------------------------------------------------------------------------
  // 5) Longer Tapered Legs + Strappy Tan Sandals
  // -------------------------------------------------------------------------
  function buildLeg(sideSign) {
    const pivot = new THREE.Group();
    pivot.name = sideSign > 0 ? "LeftLegPivot" : "RightLegPivot";
    pivot.position.set(sideSign * dims.leg.offsetX, 0.01, 0);

    // Tapered thigh
    const thigh = makeMesh(
      createTaperedBoxGeometry(0.155, 0.165, 0.122, 0.128, dims.leg.upperH),
      skinLimbMat,
      "skin"
    );
    thigh.position.set(0, -dims.leg.upperH * 0.5, 0);
    pivot.add(thigh);

    // Tapered calf -> slim ankle
    const calf = makeMesh(
      createTaperedBoxGeometry(0.12, 0.124, 0.088, 0.095, dims.leg.lowerH, {
        segY: 2,
        midW: 0.122,
        midD: 0.128,
        midT: 0.65,
      }),
      skinLimbMat,
      "skin"
    );
    calf.position.set(0, -(dims.leg.upperH + dims.leg.lowerH * 0.5) + 0.008, 0);
    pivot.add(calf);

    // Strappy flat/low-wedge tan sandal
    const shoeBaseY = -(dims.leg.upperH + dims.leg.lowerH + dims.leg.shoeH) + 0.012;
    const soleD = 0.21;
    const toeZ = 0.042;

    const outsole = makeBox(0.102, 0.026, soleD, sandalDarkMat, "shoes");
    outsole.position.set(0, shoeBaseY + 0.013, toeZ);
    pivot.add(outsole);

    const insole = makeBox(0.098, 0.022, soleD * 0.96, sandalMat, "shoes");
    insole.position.set(0, shoeBaseY + 0.036, toeZ);
    pivot.add(insole);

    // Bare foot resting on sandal
    const foot = makeMesh(
      createTaperedBoxGeometry(0.084, 0.11, 0.09, 0.185, 0.042),
      skinMat,
      "skin"
    );
    foot.position.set(0, shoeBaseY + 0.064, toeZ - 0.006);
    pivot.add(foot);

    // Forefoot strap
    const toeStrap = makeBox(0.104, 0.024, 0.046, sandalMat, "shoes");
    toeStrap.position.set(0, shoeBaseY + 0.068, toeZ + 0.045);
    pivot.add(toeStrap);

    // Ankle strap
    const ankleStrap = makeBox(0.096, 0.024, 0.104, sandalMat, "shoes");
    ankleStrap.position.set(0, shoeBaseY + 0.096, -0.002);
    pivot.add(ankleStrap);

    bodyPivot.add(pivot);
    return pivot;
  }

  const leftLegPivot = buildLeg(1);
  const rightLegPivot = buildLeg(-1);

  const parts = {
    bodyPivot,
    headPivot,
    leftArmPivot: leftArm.pivot,
    rightArmPivot: rightArm.pivot,
    leftLegPivot,
    rightLegPivot,
  };

  function setPose(state = "walk", phase = 0) {
    bodyPivot.position.set(0, hipY, 0);
    bodyPivot.rotation.set(0, 0, 0);
    headPivot.rotation.set(0, 0, 0);
    leftArm.pivot.rotation.set(0, 0, 0.085);
    rightArm.pivot.rotation.set(0, 0, -0.085);
    leftLegPivot.rotation.set(0, 0, 0);
    rightLegPivot.rotation.set(0, 0, 0);

    if (state === "idle") {
      const breath = Math.sin(phase * 1.8);
      bodyPivot.position.y = hipY + breath * 0.012;
      headPivot.rotation.y = Math.sin(phase * 0.7) * 0.14;
      leftLegPivot.rotation.x = 0.08;
      rightLegPivot.rotation.x = -0.08;
      leftArm.pivot.rotation.x = -0.05 + breath * 0.02;
      rightArm.pivot.rotation.x = 0.05 - breath * 0.02;
    } else if (state === "run") {
      const s = Math.sin(phase * 1.75);
      const bob = Math.abs(Math.cos(phase * 1.75));
      bodyPivot.position.y = hipY + bob * 0.065;
      bodyPivot.rotation.x = 0.16;
      bodyPivot.rotation.y = s * 0.09;
      leftLegPivot.rotation.x = s * 0.78;
      rightLegPivot.rotation.x = -s * 0.78;
      leftArm.pivot.rotation.x = -s * 0.72;
      rightArm.pivot.rotation.x = s * 0.72;
    } else if (state === "wave") {
      const w = Math.sin(phase * 4.5);
      rightArm.pivot.rotation.set(-2.35, 0, -0.35 + w * 0.25);
      headPivot.rotation.y = 0.12 + w * 0.06;
    } else if (state === "downed") {
      bodyPivot.position.set(0, 0.22, 0);
      bodyPivot.rotation.x = -Math.PI * 0.5;
    } else {
      // walk (default)
      const s = Math.sin(phase);
      const bob = Math.abs(Math.cos(phase));
      bodyPivot.position.y = hipY + bob * 0.032;
      bodyPivot.rotation.y = s * 0.05;
      leftLegPivot.rotation.x = s * 0.44;
      rightLegPivot.rotation.x = -s * 0.44;
      leftArm.pivot.rotation.x = -s * 0.34;
      rightArm.pivot.rotation.x = s * 0.38;
      headPivot.rotation.y = Math.sin(phase * 0.5) * 0.06;
    }
  }

  function setWalkPhase(t) {
    setPose("walk", t);
  }

  function dispose() {
    root.traverse((obj) => {
      if (obj.isMesh && obj.geometry) {
        obj.geometry.dispose();
      }
    });
  }

  // Initial pose
  if (pose === "stride") {
    leftLegPivot.rotation.x = 0.22;
    rightLegPivot.rotation.x = -0.22;
    leftArm.pivot.rotation.x = -0.14;
    rightArm.pivot.rotation.x = 0.16;
    headPivot.rotation.y = 0.06;
  }

  return {
    group: root,
    meta: {
      id: "pool_party_diva_style_c",
      name: "Pool Party Diva (Style C)",
      body: "glam",
      height: 1.76 * scale,
    },
    config: options.config || {
      id: "pool_party_diva_style_c",
      name: "Pool Party Diva (Style C)",
      body: "glam",
      topStyle: "bikiniTop",
      bottomStyle: "sarong",
    },
    parts,
    setPose,
    setWalkPhase,
    dispose,
  };
}
