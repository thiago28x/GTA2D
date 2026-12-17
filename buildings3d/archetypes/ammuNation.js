import * as THREE from "three";
import {
  createBrickTexture,
  createCorrugatedTexture,
  createDrivewayTexture,
  createConcreteTexture,
  createPixelMaterial,
} from "../textures.js";
import { createWorldBox, createGroundPad, createLeanToRoof } from "../geometry.js";
import {
  createWindow,
  createFrontDoor,
  createRooftopSign,
  createRoofVent,
  createTVAntenna,
  createStreetlight,
  createTrashCan,
  createPottedShrub,
  createCrateStack,
  createBarrel,
  createNeonMaterial,
  createBulbMaterial,
  addNeonStrip,
  addBulbRow,
} from "../props.js";

/**
 * Archetype: Ammu-Nation gun shop with integrated medium parking lot.
 * Local origin: parcel center (0, 0, 0), front facing +Z (toward the road).
 * Shop sits at the back (-Z) of the parcel; the 5-stall lot fills the front
 * so cars park nose-in to the storefront and enter from the +Z aisle.
 * Door is centered, matching shared/interiors.js door derivation.
 */
export function buildAmmuNation(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.ammu || {};

  const lotW = cfg.lotWidth || 15.2;
  const lotD = cfg.lotDepth || 15.4;
  const w = cfg.width || 10.4;
  const d = cfg.depth || 5.6;
  const wallH = cfg.wallHeight || 3.3;
  const stalls = cfg.stalls || 5;
  const slabH = 0.16;
  const shopZ = -lotD * 0.5 + 0.3 + d * 0.5; // back wall near parcel edge
  const frontZ = shopZ + d * 0.5; // storefront face
  root.userData.supportSize = [w, d, 0, shopZ];
  root.userData.fitFoundation = true;

  const wallTex = createBrickTexture(pal.wall, recipe.seed + 11);
  const roofTex = createCorrugatedTexture(pal.roof, recipe.seed + 22);
  const asphaltTex = createDrivewayTexture("#454b54", recipe.seed + 33);
  const concreteTex = createConcreteTexture("#c9c2b2", recipe.seed + 44);
  textures.push(wallTex, roofTex, asphaltTex, concreteTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const trimMat = createPixelMaterial(pal.roofTrim || "#2b2326");
  const accentMat = createPixelMaterial(pal.awning || "#a51f2a");
  const foundationMat = createPixelMaterial(pal.foundation || "#8a857e");
  const asphaltMat = createPixelMaterial(asphaltTex);
  const concreteMat = createPixelMaterial(concreteTex);
  const lineMat = createPixelMaterial("#eef1f5");
  const yellowMat = createPixelMaterial("#f2c84b");
  const neonMat = createNeonMaterial("#ff3355");
  const bulbMat = createBulbMaterial("#ffd9a0");

  // --- Parcel: curb, asphalt lot, concrete sidewalk along the storefront ---
  const curb = createGroundPad(lotW + 0.5, 0.08, lotD + 0.5, createPixelMaterial("#b9b4a8"));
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

  // Red stripe band under the parapet, wrapping the building.
  const stripe = createWorldBox(w + 0.1, 0.34, d + 0.1, accentMat);
  stripe.position.set(0, slabH + wallH - 0.32, shopZ);
  root.add(stripe);

  // Flat parapet roof.
  const parapet = createWorldBox(w + 0.36, 0.42, d + 0.36, trimMat);
  parapet.position.set(0, slabH + wallH + 0.21, shopZ);
  root.add(parapet);
  const roofCap = createWorldBox(w + 0.08, 0.18, d + 0.08, roofMat);
  roofCap.position.set(0, slabH + wallH + 0.3, shopZ);
  root.add(roofCap);
  const roofY = slabH + wallH + 0.42;

  for (const hx of [-w * 0.26, w * 0.24]) {
    const hvac = createWorldBox(1.2, 0.62, 1.05, createPixelMaterial("#cfd6dc"));
    hvac.position.set(hx, roofY + 0.2, shopZ - d * 0.14);
    root.add(hvac);
  }
  const vent = createRoofVent();
  vent.position.set(w * 0.38, roofY - 0.05, shopZ + d * 0.2);
  root.add(vent);
  const antenna = createTVAntenna();
  antenna.position.set(-w * 0.42, roofY, shopZ - d * 0.3);
  root.add(antenna);

  // --- Big rooftop sign on the parapet front ---
  const sign = createRooftopSign({
    text: cfg.signText || "AMMU-NATION",
    width: 8.8,
    height: 1.45,
    bgColor: pal.signBg || "#f3ead8",
    textColor: pal.signText || "#b3202c",
    borderColor: pal.signBorder || "#40262a",
    neonColor: "#ff3355",
  });
  textures.push(sign.texture, sign.emissiveTexture);
  sign.group.position.set(0, roofY - 0.06, frontZ + 0.16);
  root.add(sign.group);

  // Target roundels flanking the sign.
  for (const tx of [-w * 0.5 + 0.42, w * 0.5 - 0.42]) {
    const rings = [
      [0.4, "#f3ead8"],
      [0.29, "#b3202c"],
      [0.18, "#f3ead8"],
      [0.09, "#b3202c"],
    ];
    rings.forEach(([r, color], i) => {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, 0.05, 20),
        createPixelMaterial(color)
      );
      disc.rotation.x = Math.PI / 2;
      disc.position.set(tx, roofY + 0.72, frontZ + 0.2 + i * 0.012);
      disc.castShadow = true;
      root.add(disc);
    });
  }

  // --- Storefront: centered double door, barred display windows, awning ---
  const door = createFrontDoor({
    width: 1.5,
    height: 2.05,
    doorColor: pal.door || "#7e1a24",
    hasAwning: false,
  });
  door.position.set(0, slabH, frontZ);
  root.add(door);

  const barMat = createPixelMaterial("#22262c");
  for (const wx of [-4.05, -2.35, 2.35, 4.05]) {
    const win = createWindow({
      width: 1.45,
      height: 1.25,
      frameColor: "#2b2326",
      glassColor: "#24343e",
      hasAC: false,
    });
    win.position.set(wx, slabH + 1.5, frontZ);
    root.add(win);
    // Security bars over the glass.
    for (let i = -1.5; i <= 1.5; i++) {
      const bar = createWorldBox(0.045, 1.18, 0.045, barMat);
      bar.position.set(wx + i * 0.34, slabH + 1.5, frontZ + 0.1);
      root.add(bar);
    }
  }

  const awning = createLeanToRoof({
    width: w - 0.4,
    depth: 1.2,
    slopeDrop: 0.34,
    thickness: 0.1,
    roofMaterial: accentMat,
    trimMaterial: trimMat,
  });
  awning.position.set(0, slabH + 2.62, frontZ + 0.62);
  root.add(awning);
  addNeonStrip(root, neonMat, w - 0.36, 0.06, 0.06, 0, slabH + 2.36, frontZ + 1.24);
  addBulbRow(
    root, bulbMat,
    [-(w - 0.4) / 2 + 0.1, slabH + 2.24, frontZ + 1.22],
    [(w - 0.4) / 2 - 0.1, slabH + 2.24, frontZ + 1.22],
    Math.round(w / 0.44), { r: 0.05 }
  );

  // Small high side windows + back door.
  for (const side of [-1, 1]) {
    for (const sz of [-d * 0.22, d * 0.22]) {
      const sw = createWindow({ width: 0.95, height: 0.8, frameColor: "#2b2326", hasAC: false });
      sw.position.set(side * w * 0.5, slabH + 2.15, shopZ + sz);
      sw.rotation.y = side * Math.PI / 2;
      root.add(sw);
    }
  }
  const backDoor = createFrontDoor({ width: 0.95, height: 1.9, doorColor: "#3a3f46", hasAwning: false });
  backDoor.position.set(-w * 0.3, slabH, shopZ - d * 0.5);
  backDoor.rotation.y = Math.PI;
  root.add(backDoor);

  // Bollards + planters + trash by the entrance.
  for (const bx of [-3.4, -1.15, 1.15, 3.4]) {
    const bollard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.62, 10),
      yellowMat
    );
    bollard.position.set(bx, 0.42, frontZ + 1.02);
    bollard.castShadow = true;
    root.add(bollard);
  }
  for (const px of [-1.35, 1.35]) {
    const shrub = createPottedShrub();
    shrub.position.set(px, 0.12, frontZ + 0.42);
    root.add(shrub);
  }
  const trash = createTrashCan();
  trash.position.set(w * 0.5 - 0.35, 0.1, frontZ + 0.5);
  root.add(trash);

  // Dumpster, crates and barrels down the -X side.
  const dumpster = createWorldBox(1.5, 1.0, 1.0, createPixelMaterial("#37424a"));
  dumpster.position.set(-w * 0.5 - 1.05, 0.6, shopZ - d * 0.18);
  root.add(dumpster);
  const dumpLid = createWorldBox(1.56, 0.09, 1.06, trimMat);
  dumpLid.position.set(-w * 0.5 - 1.05, 1.14, shopZ - d * 0.18);
  root.add(dumpLid);
  const crates = createCrateStack();
  crates.position.set(w * 0.5 + 0.85, 0.1, shopZ + d * 0.22);
  root.add(crates);
  const barrel = createBarrel({ color: "#6e2a30" });
  barrel.position.set(w * 0.5 + 0.8, 0.1, shopZ - d * 0.28);
  root.add(barrel);

  // --- Medium parking lot: one nose-in row facing the shop, open aisle ---
  const stallW = 2.6;
  const stallD = 4.4;
  const stallRowZ = frontZ + 1.15 + stallD * 0.5; // sidewalk, then stalls
  const startX = -(stalls * stallW) * 0.5;
  for (let i = 0; i <= stalls; i++) {
    const stripeLine = createGroundPad(0.11, 0.02, stallD, lineMat);
    stripeLine.position.set(startX + i * stallW, 0.105, stallRowZ);
    stripeLine.castShadow = false;
    root.add(stripeLine);
  }
  const stopMat = createPixelMaterial("#cfd4da");
  for (let i = 0; i < stalls; i++) {
    const stop = createGroundPad(1.55, 0.14, 0.22, stopMat);
    stop.position.set(startX + (i + 0.5) * stallW, 0.17, stallRowZ - stallD * 0.5 + 0.5);
    root.add(stop);
  }
  // Yellow no-park hatch strip along the sidewalk edge.
  for (let hx = startX + 0.65; hx < -startX; hx += 1.3) {
    const hatch = createGroundPad(0.7, 0.02, 0.11, yellowMat);
    hatch.position.set(hx, 0.105, frontZ + 1.28);
    hatch.rotation.y = 0.6;
    hatch.castShadow = false;
    root.add(hatch);
  }
  // Painted entry arrows in the aisle.
  for (const ax of [-3.9, 3.9]) {
    const shaft = createGroundPad(0.34, 0.02, 1.5, lineMat);
    shaft.position.set(ax, 0.105, lotD * 0.5 - 2.2);
    shaft.castShadow = false;
    root.add(shaft);
    for (const side of [-1, 1]) {
      const head = createGroundPad(0.3, 0.02, 0.95, lineMat);
      head.position.set(ax + side * 0.32, 0.105, lotD * 0.5 - 3.15);
      head.rotation.y = side * 0.7;
      head.castShadow = false;
      root.add(head);
    }
  }

  // Lot lamps at the stall-row ends.
  for (const [lx, rot] of [[-lotW * 0.5 + 0.55, 0], [lotW * 0.5 - 0.55, Math.PI]]) {
    const light = createStreetlight();
    light.position.set(lx, 0.1, stallRowZ - stallD * 0.5 + 0.3);
    light.rotation.y = rot;
    root.add(light);
  }

  // --- Tall pole sign at the street corner of the lot ---
  const poleX = lotW * 0.5 - 0.85;
  const poleZ = lotD * 0.5 - 0.95;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 4.7, 10),
    createPixelMaterial("#2b2326")
  );
  pole.position.set(poleX, 2.45, poleZ);
  pole.castShadow = true;
  root.add(pole);
  const poleBase = createWorldBox(0.55, 0.35, 0.55, concreteMat);
  poleBase.position.set(poleX, 0.27, poleZ);
  root.add(poleBase);
  const poleSign = createRooftopSign({
    text: cfg.signText || "AMMU-NATION",
    width: 3.7,
    height: 0.95,
    bgColor: pal.signBg || "#f3ead8",
    textColor: pal.signText || "#b3202c",
    borderColor: pal.signBorder || "#40262a",
    neonColor: "#ff3355",
  });
  textures.push(poleSign.texture, poleSign.emissiveTexture);
  poleSign.group.position.set(poleX - 0.55, 4.15, poleZ);
  root.add(poleSign.group);

  root.traverse((m) => { if (m.userData.groundPad) m.userData.parking = true; });
  return root;
}
