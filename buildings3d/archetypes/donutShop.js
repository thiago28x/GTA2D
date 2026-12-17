import * as THREE from "three";
import {
  createSidingTexture,
  createCorrugatedTexture,
  createDrivewayTexture,
  createConcreteTexture,
  createPixelMaterial,
} from "../textures.js";
import { createWorldBox, createGroundPad, createLeanToRoof } from "../geometry.js";
import {
  createWindow,
  createFrontDoor,
  createRoofVent,
  createStreetlight,
  createTrashCan,
  createPottedShrub,
  createPicnicTable,
  createNeonMaterial,
  createGlowMaterial,
  createBulbMaterial,
  addNeonStrip,
  addBulbRow,
} from "../props.js";

/**
 * Soft cozy sign face: lowercase rounded lettering on pink, cream inset
 * border, little heart dots. Canvas-drawn (no bundled font in the repo),
 * with a black/neon twin as emissive map so it glows after dusk.
 */
function createCozySignTextures(text, { bg, ink, border }) {
  const make = (faceBg, faceInk, faceBorder) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 228;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = faceBorder;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = faceBg;
    const r = 34;
    ctx.beginPath();
    ctx.roundRect(10, 10, canvas.width - 20, canvas.height - 20, r);
    ctx.fill();
    ctx.strokeStyle = faceInk;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(30, 30, canvas.width - 60, canvas.height - 60, r - 12);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const font = (size) =>
      `800 ${size}px "Baloo 2", "Fredoka", "Arial Rounded MT Bold", "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif`;
    let size = 150;
    ctx.font = font(size);
    while (ctx.measureText(text).width > canvas.width - 260 && size > 40) {
      size -= 6;
      ctx.font = font(size);
    }
    // Soft darker outline under the cream fill, like piped icing.
    // Slight italic skew keeps it friendly instead of corporate.
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2 + 6);
    ctx.transform(1, 0, -0.07, 1, 0, 0);
    ctx.lineJoin = "round";
    ctx.strokeStyle = faceBorder;
    ctx.lineWidth = 18;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = faceInk;
    ctx.fillText(text, 0, 0);
    ctx.restore();
    // Heart dots flanking the word.
    ctx.fillStyle = faceInk;
    for (const hx of [92, canvas.width - 92]) {
      ctx.beginPath();
      ctx.arc(hx - 13, canvas.height / 2 - 8, 15, 0, Math.PI * 2);
      ctx.arc(hx + 13, canvas.height / 2 - 8, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(hx - 26, canvas.height / 2);
      ctx.lineTo(hx + 26, canvas.height / 2);
      ctx.lineTo(hx, canvas.height / 2 + 34);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };
  return {
    map: make(bg, ink, border),
    emissiveMap: make("#000000", "#ff5fa8", "#ff5fa8"),
  };
}

/**
 * Archetype: Donut shop with integrated parking and a giant donut on a pole
 * (roadside-attraction style) at the street corner of the lot.
 * Local origin: parcel center (0, 0, 0), front facing +Z (toward the road).
 * Shop sits at the back (-Z); 5-stall lot fills the front, nose-in parking.
 */
export function buildDonutShop(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.donut || {};

  const lotW = cfg.lotWidth || 14.6;
  const lotD = cfg.lotDepth || 14.8;
  const w = cfg.width || 9.6;
  const d = cfg.depth || 5.4;
  const wallH = cfg.wallHeight || 3.1;
  const stalls = cfg.stalls || 5;
  const slabH = 0.16;
  const shopZ = -lotD * 0.5 + 0.3 + d * 0.5;
  const frontZ = shopZ + d * 0.5;
  root.userData.supportSize = [w, d, 0, shopZ];
  root.userData.fitFoundation = true;

  const wallTex = createSidingTexture(pal.wall, recipe.seed + 11);
  const roofTex = createCorrugatedTexture(pal.roof, recipe.seed + 22);
  const asphaltTex = createDrivewayTexture("#4a5058", recipe.seed + 33);
  const concreteTex = createConcreteTexture("#d8cfc0", recipe.seed + 44);
  textures.push(wallTex, roofTex, asphaltTex, concreteTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const trimMat = createPixelMaterial(pal.roofTrim || "#1f6a72");
  const accentMat = createPixelMaterial(pal.awning || "#e86a9a");
  const creamMat = createPixelMaterial("#fff3e2");
  const foundationMat = createPixelMaterial(pal.foundation || "#a89a8c");
  const asphaltMat = createPixelMaterial(asphaltTex);
  const concreteMat = createPixelMaterial(concreteTex);
  const lineMat = createPixelMaterial("#eef1f5");
  const neonMat = createNeonMaterial("#ff5fa8");
  const bulbMat = createBulbMaterial("#ffe3b0");

  // --- Parcel: curb, asphalt, sidewalk ---
  const curb = createGroundPad(lotW + 0.5, 0.08, lotD + 0.5, createPixelMaterial("#c4bcb0"));
  curb.position.y = 0.04;
  curb.castShadow = false;
  root.add(curb);

  const lot = createGroundPad(lotW, 0.1, lotD, asphaltMat, Math.max(lotW, lotD) / 4);
  lot.position.y = 0.05;
  lot.castShadow = false;
  lot.userData.parking = true;
  root.add(lot);

  const sidewalk = createGroundPad(w + 1.6, 0.14, 1.15, concreteMat);
  sidewalk.position.set(0, 0.07, frontZ + 0.58);
  sidewalk.castShadow = false;
  root.add(sidewalk);

  // --- Shop volume ---
  const slab = createWorldBox(w + 0.24, slabH, d + 0.24, foundationMat);
  slab.position.set(0, slabH * 0.5, shopZ);
  slab.userData.footing = "slab";
  root.add(slab);

  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.set(0, slabH + wallH * 0.5, shopZ);
  root.add(walls);

  // Pink stripe band under the parapet.
  const stripe = createWorldBox(w + 0.1, 0.32, d + 0.1, accentMat);
  stripe.position.set(0, slabH + wallH - 0.3, shopZ);
  root.add(stripe);

  const parapet = createWorldBox(w + 0.36, 0.4, d + 0.36, trimMat);
  parapet.position.set(0, slabH + wallH + 0.2, shopZ);
  root.add(parapet);
  const roofCap = createWorldBox(w + 0.08, 0.18, d + 0.08, roofMat);
  roofCap.position.set(0, slabH + wallH + 0.28, shopZ);
  root.add(roofCap);
  const roofY = slabH + wallH + 0.4;

  const hvac = createWorldBox(1.15, 0.6, 1.0, createPixelMaterial("#cfd6dc"));
  hvac.position.set(-w * 0.24, roofY + 0.18, shopZ - d * 0.12);
  root.add(hvac);
  const vent = createRoofVent();
  vent.position.set(w * 0.3, roofY - 0.05, shopZ + d * 0.18);
  root.add(vent);

  // Rooftop board sign (the pole donut is the real landmark).
  const signW = 5.4;
  const signH = 1.2;
  const signTex = createCozySignTextures(cfg.signText || "glazed", {
    bg: pal.signBg || "#e86a9a",
    ink: pal.signText || "#fff7ee",
    border: pal.signBorder || "#7a2e4a",
  });
  textures.push(signTex.map, signTex.emissiveMap);
  const signFaceMat = createGlowMaterial("#ffffff", {
    map: signTex.map,
    emissiveMap: signTex.emissiveMap,
    emissive: "#ffffff",
    intensity: 1.4,
  });
  const signFrameMat = createPixelMaterial(pal.signBorder || "#7a2e4a");
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(signW, signH, 0.16),
    [signFrameMat, signFrameMat, signFrameMat, signFrameMat, signFaceMat, signFaceMat]
  );
  signBoard.position.set(0, roofY + signH * 0.5 + 0.14, frontZ + 0.14);
  signBoard.castShadow = true;
  root.add(signBoard);
  for (const sx of [-signW * 0.34, signW * 0.34]) {
    const strut = createWorldBox(0.1, 0.34, 0.1, signFrameMat);
    strut.position.set(sx, roofY + 0.08, frontZ + 0.14);
    root.add(strut);
  }
  addBulbRow(
    root, bulbMat,
    [-signW / 2 + 0.14, roofY + 0.2, frontZ + 0.27],
    [signW / 2 - 0.14, roofY + 0.2, frontZ + 0.27],
    Math.round(signW / 0.34), { r: 0.045 }
  );

  // --- Storefront: centered door, big display windows, striped awning ---
  const door = createFrontDoor({
    width: 1.35,
    height: 2.0,
    doorColor: pal.door || "#1f6a72",
    hasAwning: false,
  });
  door.position.set(0, slabH, frontZ);
  root.add(door);

  for (const wx of [-3.55, -1.95, 1.95, 3.55]) {
    const win = createWindow({
      width: 1.35,
      height: 1.3,
      frameColor: "#1f6a72",
      glassColor: "#7fc4c9",
      hasAC: false,
    });
    win.position.set(wx, slabH + 1.45, frontZ);
    root.add(win);
  }

  const awning = createLeanToRoof({
    width: w - 0.3,
    depth: 1.25,
    slopeDrop: 0.36,
    thickness: 0.1,
    roofMaterial: accentMat,
    trimMaterial: creamMat,
  });
  awning.position.set(0, slabH + 2.5, frontZ + 0.64);
  root.add(awning);
  // Cream stripes laid over the awning slope.
  const awnAngle = Math.atan2(0.36, 1.25);
  for (let sx = -(w - 0.3) / 2 + 0.45; sx < (w - 0.3) / 2 - 0.2; sx += 0.9) {
    const stripeBox = createWorldBox(0.42, 0.045, 1.32, creamMat);
    stripeBox.rotation.x = awnAngle;
    stripeBox.position.set(sx, slabH + 2.5 + 0.31, frontZ + 0.64);
    root.add(stripeBox);
  }
  addNeonStrip(root, neonMat, w - 0.26, 0.06, 0.06, 0, slabH + 2.24, frontZ + 1.28);
  addBulbRow(
    root, bulbMat,
    [-(w - 0.3) / 2 + 0.1, slabH + 2.12, frontZ + 1.26],
    [(w - 0.3) / 2 - 0.1, slabH + 2.12, frontZ + 1.26],
    Math.round(w / 0.44), { r: 0.05 }
  );

  // Side windows.
  for (const side of [-1, 1]) {
    for (const sz of [-d * 0.22, d * 0.22]) {
      const sw = createWindow({ width: 0.95, height: 0.85, frameColor: "#1f6a72", glassColor: "#7fc4c9", hasAC: false });
      sw.position.set(side * w * 0.5, slabH + 1.7, shopZ + sz);
      sw.rotation.y = side * Math.PI / 2;
      root.add(sw);
    }
  }

  for (const px of [-1.25, 1.25]) {
    const shrub = createPottedShrub({ foliageColor: "#5da24a" });
    shrub.position.set(px, 0.12, frontZ + 0.42);
    root.add(shrub);
  }
  const trash = createTrashCan("#c95b8a");
  trash.position.set(w * 0.5 - 0.3, 0.1, frontZ + 0.5);
  root.add(trash);

  // Patio tables down the +X side.
  for (const tz of [shopZ + 0.9, shopZ - 1.1]) {
    const table = createPicnicTable();
    table.position.set(w * 0.5 + 1.25, 0.1, tz);
    table.rotation.y = Math.PI / 2;
    root.add(table);
  }

  // --- Parking: nose-in row facing the shop, open aisle ---
  const stallW = 2.6;
  const stallD = 4.4;
  const stallRowZ = frontZ + 1.15 + stallD * 0.5;
  const startX = -(stalls * stallW) * 0.5;
  for (let i = 0; i <= stalls; i++) {
    const line = createGroundPad(0.11, 0.02, stallD, lineMat);
    line.position.set(startX + i * stallW, 0.105, stallRowZ);
    line.castShadow = false;
    root.add(line);
  }
  const stopMat = createPixelMaterial("#cfd4da");
  for (let i = 0; i < stalls; i++) {
    const stop = createGroundPad(1.55, 0.14, 0.22, stopMat);
    stop.position.set(startX + (i + 0.5) * stallW, 0.17, stallRowZ - stallD * 0.5 + 0.5);
    root.add(stop);
  }
  for (const ax of [-3.9, 3.9]) {
    const shaft = createGroundPad(0.34, 0.02, 1.5, lineMat);
    shaft.position.set(ax, 0.105, lotD * 0.5 - 2.1);
    shaft.castShadow = false;
    root.add(shaft);
    for (const side of [-1, 1]) {
      const head = createGroundPad(0.3, 0.02, 0.95, lineMat);
      head.position.set(ax + side * 0.32, 0.105, lotD * 0.5 - 3.05);
      head.rotation.y = side * 0.7;
      head.castShadow = false;
      root.add(head);
    }
  }
  for (const [lx, rot] of [[-lotW * 0.5 + 0.55, 0], [lotW * 0.5 - 0.55, Math.PI]]) {
    const light = createStreetlight();
    light.position.set(lx, 0.1, stallRowZ - stallD * 0.5 + 0.3);
    light.rotation.y = rot;
    root.add(light);
  }

  // --- Giant donut on a pole, street corner of the lot ---
  const poleX = -lotW * 0.5 + 1.15;
  const poleZ = lotD * 0.5 - 1.15;
  const donutY = 5.3;
  const poleMat = createPixelMaterial("#7a2e4a");
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, donutY, 12), poleMat);
  pole.position.set(poleX, donutY * 0.5 + 0.1, poleZ);
  pole.castShadow = true;
  root.add(pole);
  const poleBase = createWorldBox(0.7, 0.4, 0.7, concreteMat);
  poleBase.position.set(poleX, 0.3, poleZ);
  root.add(poleBase);
  // Cross braces from pole to donut back.
  for (const side of [-1, 1]) {
    const brace = createWorldBox(0.09, 1.7, 0.09, poleMat);
    brace.position.set(poleX + side * 0.55, donutY - 0.85, poleZ - 0.18);
    brace.rotation.z = side * 0.62;
    root.add(brace);
  }

  const donut = new THREE.Group();
  const ringR = 1.5;
  const dough = new THREE.Mesh(
    new THREE.TorusGeometry(ringR, 0.6, 14, 36),
    createPixelMaterial("#d9a05f")
  );
  dough.castShadow = true;
  donut.add(dough);
  // Frosting caps: slightly fatter tori pushed out both faces, so a dough
  // rim peeks out around the middle edge.
  for (const side of [1, -1]) {
    const frosting = new THREE.Mesh(
      new THREE.TorusGeometry(ringR, 0.64, 14, 36),
      createPixelMaterial("#ef7fae")
    );
    frosting.position.z = side * 0.16;
    frosting.castShadow = true;
    donut.add(frosting);
  }

  // Sprinkles scattered over the frosting front (seeded, stable per recipe).
  let rngState = (recipe.seed || 1) * 2654435761 % 4294967296;
  const rand = () => {
    rngState = (rngState * 1664525 + 1013904223) % 4294967296;
    return rngState / 4294967296;
  };
  const sprinkleColors = ["#ffffff", "#ffd34d", "#2ec4b6", "#4361ee", "#ff3355", "#7b2ff7"];
  const sprinkleMats = sprinkleColors.map((c) => createPixelMaterial(c));
  const sprinkleGeo = new THREE.BoxGeometry(0.16, 0.05, 0.05);
  for (let i = 0; i < 220; i++) {
    const side = i < 110 ? 1 : -1; // sprinkles on both frosting faces
    const theta = rand() * Math.PI * 2;
    const phi = 0.25 + rand() * 1.15; // around the tube, outward hemisphere
    const tubeR = 0.65;
    const nx = Math.cos(phi) * Math.cos(theta);
    const ny = Math.cos(phi) * Math.sin(theta);
    const nz = Math.sin(phi);
    const s = new THREE.Mesh(sprinkleGeo, sprinkleMats[i % sprinkleMats.length]);
    s.position.set(
      ringR * Math.cos(theta) + tubeR * nx,
      ringR * Math.sin(theta) + tubeR * ny,
      side * (0.16 + tubeR * nz)
    );
    s.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    donut.add(s);
  }
  donut.position.set(poleX, donutY, poleZ);
  root.add(donut);

  root.traverse((m) => { if (m.userData.groundPad) m.userData.parking = true; });
  return root;
}
