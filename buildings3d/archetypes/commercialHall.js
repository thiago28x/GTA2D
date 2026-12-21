import * as THREE from "three";
import {
  createSidingTexture,
  createCorrugatedTexture,
  createShingleTexture,
  createWoodPlankTexture,
  createPixelMaterial,
} from "../textures.js";
import { createWorldBox, createGableRoof, createLeanToRoof } from "../geometry.js";
import { buildShopParking } from "../shop-exterior.js";
import { hasEnterableSign, GROCERY_SIGN_NAMES, DINER_SIGN_NAMES, BARBER_SIGN_NAMES, SURF_SIGN_NAMES } from "../../shared/interiors.js";
import { createVariationRng } from "../variations.js";
import { createBoatHull } from "./redbanMarina.js";
import {
  createWindow,
  createFrontDoor,
  createRooftopSign,
  createRoofVent,
  createCrateStack,
  createBarrel,
  createTrashCan,
  createGlowMaterial,
  createNeonMaterial,
  createBulbMaterial,
  addNeonStrip,
  addBulbRow,
} from "../props.js";

// Neon color per shop sign; diners/shops glow after dusk.
const SHOP_NEON = {
  DINER: "#ff2e88", SURF: "#22d3ee", GROCERY: "#2ee66b", BARBER: "#ff3355",
  HARDWARE: "#ff9e2e", MARINA: "#2dd4bf", BAIT: "#2dd4bf", MARKET: "#ffd34d",
};

/** Big rooftop pretzel sign: golden loop, crossed arms, salt flecks. */
function createRoofPretzel() {
  const group = new THREE.Group();
  const dough = createPixelMaterial("#b96a2e");
  const doughLight = createPixelMaterial("#d18a42");
  const saltMat = createPixelMaterial("#fff6e8");
  const postMat = createPixelMaterial("#3c5e64");

  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.19, 10, 36), dough);
  loop.scale.set(1, 1.08, 1);
  group.add(loop);

  // Crossed arms inside the loop.
  for (const side of [-1, 1]) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.62, -0.78, 0.02),
      new THREE.Vector3(side * 0.1, -0.05, 0.1),
      new THREE.Vector3(-side * 0.5, 0.52, 0.02),
    );
    const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.16, 9), doughLight);
    group.add(arm);
  }

  // Salt flecks on the front face of the loop and arms.
  const rng = createVariationRng(6515);
  for (let i = 0; i < 30; i++) {
    const a = rng() * Math.PI * 2;
    const salt = createWorldBox(0.09, 0.05, 0.05, saltMat);
    salt.position.set(Math.cos(a) * 0.88, Math.sin(a) * 0.95, 0.17);
    salt.rotation.z = rng() * Math.PI;
    group.add(salt);
  }
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1;
    const t = rng();
    const salt = createWorldBox(0.08, 0.05, 0.05, saltMat);
    salt.position.set(side * (0.62 - t * 1.12), -0.78 + t * 1.3, 0.16);
    salt.rotation.z = rng() * Math.PI;
    group.add(salt);
  }

  // Support posts down to the roof.
  for (const px of [-0.45, 0.45]) {
    const post = createWorldBox(0.12, 0.85, 0.12, postMat);
    post.position.set(px, -1.25, -0.05);
    group.add(post);
  }
  group.userData.buildingProp = "roofPretzel";
  return group;
}

/**
 * Archetype: Larger Commercial Store / Warehouse / Waterfront Boat-Shed
 * - variant "boatShed": Wide coastal marina / boat-shed with large bay doors,
 *   side office wing, bold rooftop sign, wooden boat-rack / pier crates & barrels.
 * - variant "commercial": Wide storefront / diner / surf shop / market along Main Ave
 *   with front canopy awning, storefront windows, rooftop AC units, and signage.
 */
export function buildCommercialHall(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.commercial || {};
  const isBoatShed = cfg.variant === "boatShed";
  const isSevenEleven = cfg.variant === "sevenEleven";

  const w = cfg.width || (isBoatShed ? 8.6 : 8.2);
  const d = cfg.depth || (isBoatShed ? 6.2 : 5.6);
  root.userData.supportSize = [w, d];
  const wallH = cfg.wallHeight || (isBoatShed ? 3.2 : 2.95);
  const roofH = cfg.roofHeight || (isBoatShed ? 1.75 : 1.35);
  const slabH = 0.16;

  if (isSevenEleven) {
    const wallMat = createPixelMaterial(pal.wall || "#e8edf0");
    const roofMat = createPixelMaterial(pal.roof || "#8f98a2");
    const trimMat = createPixelMaterial(pal.roofTrim || "#5b6470");
    const slabMat = createPixelMaterial(pal.foundation || "#b8bdc2");
    const frameMat = createPixelMaterial("#9aa3ad");
    const glassMat = createGlowMaterial("#d8e6f0", { emissive: "#ffe4b5", intensity: 0.95 });

    // Base plinth + main convenience store shell
    const slab = createWorldBox(w + 0.3, slabH, d + 0.3, slabMat);
    slab.position.y = slabH * 0.5;
    root.userData.fitFoundation = true;
    slab.userData.footing = "slab";
    root.add(slab);

    const body = createWorldBox(w, wallH, d, wallMat);
    body.position.y = slabH + wallH * 0.5;
    root.add(body);

    const roofCap = createWorldBox(w + 0.16, 0.22, d + 0.16, roofMat);
    roofCap.position.y = slabH + wallH + 0.11;
    root.add(roofCap);

    // Rooftop HVAC units
    for (const hx of [-w * 0.28, w * 0.28]) {
      const hvac = createWorldBox(1.1, 0.55, 0.95, createPixelMaterial("#cfd6dc"));
      hvac.position.set(hx, slabH + wallH + 0.49, -d * 0.16);
      root.add(hvac);
    }

    // Overhanging modern canopy fascia with signature horizontal tri-stripes
    const canopyD = 1.45;
    const canopyY = slabH + wallH - 0.1;
    const canopyZ = d * 0.5 + canopyD * 0.5 - 0.08;
    const canopy = createWorldBox(w + 0.6, 0.96, canopyD, trimMat);
    canopy.position.set(0, canopyY, canopyZ);
    root.add(canopy);

    const fasciaZ = d * 0.5 + canopyD - 0.06;
    const stripeW = w + 0.56;
    const stripes = [
      { dy: 0.34, h: 0.14, color: "#1c5da6" }, // top blue border
      { dy: 0.14, h: 0.22, color: "#0b8a47" }, // signature green
      { dy: -0.07, h: 0.18, color: "#f5f7f9" }, // crisp white separator
      { dy: -0.22, h: 0.16, color: "#ec6d18" }, // signature orange
      { dy: -0.37, h: 0.12, color: "#cf2d24" }, // bottom red
    ];
    for (const s of stripes) {
      const band = createWorldBox(stripeW, s.h, 0.06, createPixelMaterial(s.color));
      band.position.set(0, canopyY + s.dy, fasciaZ);
      root.add(band);
    }
    // Vertical silver panel dividers along the fascia
    for (const dx of [-w * 0.36, -w * 0.18, w * 0.18, w * 0.36]) {
      const rib = createWorldBox(0.06, 0.98, 0.08, frameMat);
      rib.position.set(dx, canopyY, fasciaZ + 0.01);
      root.add(rib);
    }

    // Glowing centered white lightbox sign reading "7 ELEVEN"
    const lightbox = createWorldBox(2.9, 1.38, 0.36, trimMat);
    lightbox.position.set(0, canopyY + 0.38, fasciaZ - 0.08);
    root.add(lightbox);
    const sign = createRooftopSign({
      text: "7 ELEVEN",
      width: 2.6,
      height: 1.05,
      bgColor: "#f7f9fb",
      textColor: "#0b7a3f",
      borderColor: "#c8d0d8",
      neonColor: "#3ee88b",
      mounted: true,
    });
    sign.group.position.set(0, canopyY + 0.38, fasciaZ + 0.12);
    root.add(sign.group);

    // Wide warm-lit glass storefront with double aluminum sliding doors
    const winH = wallH * 0.72;
    const winY = slabH + winH * 0.5 + 0.04;
    const glass = createWorldBox(w - 0.9, winH, 0.08, glassMat);
    glass.position.set(0, winY, d * 0.5 + 0.03);
    root.add(glass);

    // Vertical aluminum mullions + center double sliding doors
    for (const mx of [-w * 0.46, -w * 0.16, 0, w * 0.16, w * 0.46]) {
      const mullion = createWorldBox(0.08, winH + 0.06, 0.12, frameMat);
      mullion.position.set(mx, winY, d * 0.5 + 0.05);
      root.add(mullion);
    }
    const header = createWorldBox(w - 0.8, 0.12, 0.12, frameMat);
    header.position.set(0, slabH + winH + 0.05, d * 0.5 + 0.05);
    root.add(header);

    // Sidewalk strip under the canopy + vending machines / display racks flanking entry
    const vendingColors = ["#e07a2e", "#d94f3d", "#2c6ea8"];
    for (let i = 0; i < 2; i++) {
      const vm = createWorldBox(0.68, 1.32, 0.52, createPixelMaterial(vendingColors[i]));
      vm.position.set(w * 0.3 + i * 0.76, slabH + 0.66, d * 0.5 + 0.45);
      root.add(vm);
    }
    const rack = createWorldBox(0.75, 0.95, 0.45, createPixelMaterial("#e29c3a"));
    rack.position.set(-w * 0.35, slabH + 0.48, d * 0.5 + 0.42);
    root.add(rack);

    if (cfg.parking) {
      const lotDepth = cfg.parking.depth || 10.4;
      const lotW = cfg.parking.lotWidth || Math.max(w + 4, (cfg.parking.stalls || 6) * 2.6 + 1.6);
      const shopGroup = new THREE.Group();
      shopGroup.position.z = -lotDepth / 2;
      for (const child of [...root.children]) shopGroup.add(child);
      root.add(shopGroup);
      const parking = buildShopParking({
        lotW,
        lotDepth,
        stalls: cfg.parking.stalls || 6,
        doubleRow: cfg.parking.doubleRow || false,
        theme: "grocery",
        seed: recipe.seed || 1,
        textures,
      });
      parking.position.z = d / 2 - lotDepth / 2;
      root.add(parking);
      root.userData.supportSize = [w, d, 0, -lotDepth / 2];
    }

    return root;
  }

  const wallTex = isBoatShed
    ? createCorrugatedTexture(pal.wall, recipe.seed + 11)
    : createSidingTexture(pal.wall, recipe.seed + 11);
  const roofTex =
    recipe.roofStyle === "shingles" && !isBoatShed
      ? createShingleTexture(pal.roof, recipe.seed + 22)
      : createCorrugatedTexture(pal.roof, recipe.seed + 22);
  textures.push(wallTex, roofTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const trimMat = createPixelMaterial(pal.roofTrim || "#2c3240");
  const foundationMat = createPixelMaterial(pal.foundation || "#8a857e");
  const bayDoorMat = createPixelMaterial(pal.bayDoor || "#485468");
  const signPools = {
    grocery: { base: "GROCERY", names: GROCERY_SIGN_NAMES, neon: "#2ee66b", salt: 313 },
    diner: { base: "DINER", names: DINER_SIGN_NAMES, neon: "#ff2e88", salt: 419 },
    barber: { base: "BARBER", names: BARBER_SIGN_NAMES, neon: "#ff3355", salt: 521 },
    surf: { base: "SURF", names: SURF_SIGN_NAMES, neon: "#22d3ee", salt: 617 },
  };
  let signWord = cfg.signText || (isBoatShed ? "MARINA" : "MARKET");
  const pool = signPools[cfg.theme];
  if (pool && signWord === pool.base && (recipe.seed || 1) > 1) {
    const nameRng = createVariationRng((recipe.seed || 1) + pool.salt);
    signWord = pool.names[Math.floor(nameRng() * pool.names.length)];
  }
  const neonColor = cfg.neon || SHOP_NEON[signWord] || pool?.neon || "#ffd34d";
  const neonMat = createNeonMaterial(neonColor);
  const bulbMat = createBulbMaterial("#ffd9a0");

  // Main concrete plinth
  const slab = createWorldBox(w + 0.24, slabH, d + 0.24, foundationMat);
  slab.position.y = slabH * 0.5;
  root.userData.fitFoundation = true;
  slab.userData.footing = "slab";
  root.add(slab);

  // Main hall volume
  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.y = slabH + wallH * 0.5;
  root.add(walls);

  if (isBoatShed) {
    // Wide pitched corrugated gable roof
    const mainRoof = createGableRoof({
      width: w,
      depth: d,
      ridgeHeight: roofH,
      overhangX: 0.36,
      overhangZ: 0.42,
      thickness: 0.16,
      roofMaterial: roofMat,
      trimMaterial: trimMat,
      gableWallMaterial: wallMat,
      ridgeAxis: "x",
    });
    mainRoof.position.y = slabH + wallH;
    root.add(mainRoof);

    // Large boat-bay roll-up door on front (+Z) face (and rear water-side -Z face!)
    const bayW = w * 0.46;
    const bayH = wallH * 0.78;
    for (const faceDir of [1, -1]) {
      const frame = createWorldBox(bayW + 0.24, bayH + 0.14, 0.14, trimMat);
      frame.position.set(-w * 0.12, slabH + bayH * 0.5, faceDir * (d * 0.5 + 0.02));
      root.add(frame);

      const shutter = createWorldBox(bayW, bayH, 0.1, bayDoorMat);
      shutter.position.set(-w * 0.12, slabH + bayH * 0.5, faceDir * (d * 0.5 + 0.05));
      root.add(shutter);

      // Horizontal shutter ribs
      for (let ry = 0.45; ry < bayH - 0.2; ry += 0.45) {
        const rib = createWorldBox(bayW - 0.1, 0.05, 0.13, trimMat);
        rib.position.set(-w * 0.12, slabH + ry, faceDir * (d * 0.5 + 0.06));
        root.add(rib);
      }
      // Neon strip + bulb row over the bay door.
      addNeonStrip(root, neonMat, bayW + 0.3, 0.06, 0.06, -w * 0.12, slabH + bayH + 0.16, faceDir * (d * 0.5 + 0.1));
      addBulbRow(
        root, bulbMat,
        [-w * 0.12 - bayW / 2, slabH + bayH + 0.02, faceDir * (d * 0.5 + 0.12)],
        [-w * 0.12 + bayW / 2, slabH + bayH + 0.02, faceDir * (d * 0.5 + 0.12)],
        Math.round(bayW / 0.42), { r: 0.05 }
      );
    }

    // Small attached side office / bait counter on +X front corner
    const officeW = 2.4;
    const officeD = 2.6;
    const officeH = 2.25;
    const offWalls = createWorldBox(officeW, officeH, officeD, wallMat);
    offWalls.position.set(w * 0.5 + officeW * 0.5 - 0.2, slabH + officeH * 0.5, d * 0.5 - officeD * 0.45);
    root.add(offWalls);

    const offRoof = createLeanToRoof({
      width: officeW + 0.4,
      depth: officeD + 0.4,
      slopeDrop: 0.32,
      thickness: 0.1,
      roofMaterial: createPixelMaterial(pal.awning || "#c95b42"),
      trimMaterial: trimMat,
    });
    offRoof.position.set(w * 0.5 + officeW * 0.5 - 0.2, slabH + officeH, d * 0.5 - officeD * 0.45);
    root.add(offRoof);

    const officeDoor = createFrontDoor({
      doorColor: pal.door || "#e06d26",
      hasAwning: false,
    });
    officeDoor.position.set(w * 0.5 + officeW * 0.42 - 0.2, slabH, d * 0.5 + officeD * 0.05);
    root.add(officeDoor);

    // Side boat storage rack frame on -X side
    const rackWoodTex = createWoodPlankTexture("#7d5233", recipe.seed + 44);
    textures.push(rackWoodTex);
    const rackMat = createPixelMaterial(rackWoodTex);
    for (const rz of [-d * 0.25, d * 0.22]) {
      const post = createWorldBox(0.16, 2.5, 0.16, trimMat);
      post.position.set(-w * 0.5 - 1.15, 1.25, rz);
      root.add(post);
      const beam = createWorldBox(1.3, 0.14, 0.14, rackMat);
      beam.position.set(-w * 0.5 - 0.62, 1.85, rz);
      root.add(beam);
    }

    // Stacked crates, marine barrels & stylized moored skiff beside rack
    const crates = createCrateStack();
    crates.position.set(w * 0.34, 0, d * 0.5 + 0.55);
    root.add(crates);

    const barrel = createBarrel({ color: "#2c7a73" });
    barrel.position.set(-w * 0.5 - 0.65, 0, d * 0.35);
    root.add(barrel);

    // Proper lofted V-hull boat on blocks outside the boat-shed
    const mooredBoat = createBoatHull({
      length: 3.1,
      beam: 1.25,
      hullColor: "#eef0f2",
      trimColor: pal.awning || "#d9503b",
      withCradle: true,
    });
    mooredBoat.rotation.y = Math.PI * 0.5;
    mooredBoat.position.set(-w * 0.5 - 0.68, 0.05, -0.1);
    root.add(mooredBoat);
  } else {
    // Wide commercial store / diner / market
    const roofType = cfg.flatRoof ? "flat" : "gable";
    if (roofType === "flat") {
      // Parapet commercial roof with rooftop HVAC units
      const parapet = createWorldBox(w + 0.36, 0.38, d + 0.36, trimMat);
      parapet.position.y = slabH + wallH + 0.19;
      root.add(parapet);

      const roofCap = createWorldBox(w + 0.08, 0.18, d + 0.08, roofMat);
      roofCap.position.y = slabH + wallH + 0.26;
      root.add(roofCap);

      for (const hx of [-w * 0.24, w * 0.22]) {
        const hvac = createWorldBox(1.15, 0.62, 1.05, createPixelMaterial("#cfd6dc"));
        hvac.position.set(hx, slabH + wallH + 0.62, -d * 0.12);
        hvac.userData.buildingProp = hx < 0 ? "hvac:0" : "hvac:1";
        root.add(hvac);
      }
    } else {
      const mainRoof = createGableRoof({
        width: w,
        depth: d,
        ridgeHeight: roofH,
        overhangX: 0.36,
        overhangZ: 0.36,
        thickness: 0.15,
        roofMaterial: roofMat,
        trimMaterial: trimMat,
        gableWallMaterial: wallMat,
        ridgeAxis: "x",
      });
      mainRoof.position.y = slabH + wallH;
      root.add(mainRoof);
    }

    // Wide front storefront awning canopy
    const awning = createLeanToRoof({
      width: w + 0.4,
      depth: 1.35,
      slopeDrop: 0.36,
      thickness: 0.1,
      roofMaterial: createPixelMaterial(pal.awning || "#e06d26"),
      trimMaterial: createPixelMaterial(pal.awningTrim || pal.roofTrim || "#2c3240"),
    });
    awning.position.set(0, slabH + wallH * 0.68, d * 0.5 + 0.72);
    awning.userData.buildingProp = "awning";
    root.add(awning);
    // Neon strip + warm bulb row along the awning front edge, and a
    // neon header line over the storefront windows/door.
    const awnEdgeY = slabH + wallH * 0.68 - 0.2;
    addNeonStrip(root, neonMat, w + 0.44, 0.06, 0.06, 0, awnEdgeY + 0.06, d * 0.5 + 1.42);
    addBulbRow(
      root, bulbMat,
      [-w / 2 - 0.05, awnEdgeY - 0.1, d * 0.5 + 1.4],
      [w / 2 + 0.05, awnEdgeY - 0.1, d * 0.5 + 1.4],
      Math.round(w / 0.44), { r: 0.05 }
    );
    addNeonStrip(root, neonMat, w * 0.82, 0.055, 0.055, w * 0.05, slabH + 2.02, d * 0.5 + 0.07);

    // Storefront double door & large display windows
    const door = createFrontDoor({
      width: 1.25,
      height: 1.9,
      doorColor: pal.door || "#e06d26",
      hasAwning: false,
    });
    door.position.set(-w * 0.22, slabH, d * 0.5);
    root.add(door);

    for (const wx of [w * 0.08, w * 0.32]) {
      const win = createWindow({ width: 1.32, height: 1.08, hasAC: false });
      win.position.set(wx, slabH + 1.32, d * 0.5);
      root.add(win);
    }

    // Side windows
    for (const sz of [-d * 0.2, d * 0.2]) {
      const sw = createWindow({ width: 1.05, height: 0.92, hasAC: sz < 0 });
      sw.position.set(w * 0.5, slabH + 1.35, sz);
      sw.rotation.y = Math.PI / 2;
      root.add(sw);
    }

    // Dumpster / crates & trash can at side corner
    const dumpster = createWorldBox(1.35, 0.95, 0.95, createPixelMaterial("#2c6655"));
    dumpster.position.set(-w * 0.5 - 0.78, 0.48, -d * 0.25);
    dumpster.userData.buildingProp = "dumpster";
    root.add(dumpster);

    const trash = createTrashCan();
    trash.position.set(w * 0.5 + 0.45, 0, d * 0.42);
    trash.userData.buildingProp = "trash";
    root.add(trash);

    if (cfg.theme === "barber") {
      // Classic red/white/blue barber pole beside the front entrance
      const poleX = -w * 0.38;
      const poleZ = d * 0.5 + 0.16;
      const poleCapTop = createWorldBox(0.24, 0.12, 0.24, createPixelMaterial("#cfd6dc"));
      poleCapTop.position.set(poleX, slabH + 1.85, poleZ);
      root.add(poleCapTop);
      const poleCapBot = createWorldBox(0.24, 0.12, 0.24, createPixelMaterial("#cfd6dc"));
      poleCapBot.position.set(poleX, slabH + 0.85, poleZ);
      root.add(poleCapBot);
      const stripeColors = ["#d93838", "#f7f9fb", "#2c67c7", "#f7f9fb"];
      for (let i = 0; i < 6; i++) {
        const seg = createWorldBox(0.18, 0.15, 0.18, createGlowMaterial(stripeColors[i % stripeColors.length], { intensity: 0.9 }));
        seg.position.set(poleX, slabH + 0.98 + i * 0.15, poleZ);
        root.add(seg);
      }
    } else if (cfg.theme === "grocery") {
      // Produce crate bins out front under the awning
      const binColors = ["#d9503b", "#6aa83f", "#e8a838"];
      for (let i = 0; i < 3; i++) {
        const crate = createCrateStack();
        crate.scale.set(0.65, 0.65, 0.65);
        crate.position.set(w * 0.04 + i * 1.1, slabH, d * 0.5 + 0.58);
        crate.userData.buildingProp = "crate:" + i;
        root.add(crate);
        const fruitTop = createWorldBox(0.45, 0.12, 0.45, createPixelMaterial(binColors[i]));
        fruitTop.position.set(w * 0.04 + i * 1.1, slabH + 0.52, d * 0.5 + 0.58);
        fruitTop.userData.buildingProp = "crate:" + i;
        root.add(fruitTop);
      }
    }
  }

  // Prominent rooftop/gable signs are reserved for enterable venues so
  // repeated decorative shops don't spam duplicate labels on the same block.
  const showSign = Boolean(cfg.forceSign) || hasEnterableSign(signWord);
  const isHarborLabel = isBoatShed && ["NET & LINE", "FISH PACKING", "ICE STORAGE"].includes(signWord);
  // Dark-backed boards keep the letter silhouettes at gameplay scale;
  // a bright board and bright neon blend into a white stripe in the pixel pass.
  const labelBackground = isHarborLabel ? "#211f26" : pal.signBg || "#f2c144";
  const labelInk = isHarborLabel ? "#ffefcb" : pal.signText || "#241d29";
  const labelGlow = isHarborLabel ? (signWord === "NET & LINE" ? "#ffd28b" : "#bff9ee") : neonColor;
  const roofPeakY = !isBoatShed && cfg.flatRoof ? slabH + wallH + 0.36 : slabH + wallH + roofH;
  if (showSign && !isHarborLabel) {
    // Keep all venue, lighting and panel-size rules tied to the original sign.
    const text = recipe.shopSignText ?? signWord;
    root.userData.shopSign = { text, defaultText: signWord };
    const sign = createRooftopSign({
      text,
      width: Math.min(w * 0.81, Math.max(4.4, signWord.length * 0.54)),
      height: 1.12,
      bgColor: labelBackground,
      textColor: labelInk,
      borderColor: pal.signBorder || "#241d29",
      neonColor: labelGlow,
      neonFlicker: signWord === "DINER",
    });
    // Flat-roof signs read from the street without the parapet masking their lower edge.
    const flatSign = !isBoatShed && cfg.flatRoof;
    sign.group.position.set(0, roofPeakY + (flatSign ? 0.08 : 0.02),
      flatSign ? d * 0.5 + 0.12 : d * (isBoatShed ? 0.24 : 0.28));
    root.add(sign.group);
  }

  // Decorative waterfront sheds only show a gable board when enterable or explicitly forced.
  if (showSign && isHarborLabel) {
    const gableSign = createRooftopSign({
      text: signWord,
      width: Math.min(d * .89, 5.4), height: 1.02, mounted: true,
      bgColor: labelBackground, textColor: labelInk, borderColor: pal.roofTrim,
      neonColor: labelGlow,
    });
    gableSign.group.position.set(-w * .5 - .17, slabH + wallH - 1.11, 0);
    gableSign.group.rotation.y = -Math.PI / 2;
    root.add(gableSign.group);
  }

  if (cfg.roofPretzel) {
    const pretzel = createRoofPretzel();
    pretzel.position.set(0, roofPeakY + 1.55, -d * 0.08);
    root.add(pretzel);
  }

  // Roof vents (lightly varied position/count by seed)
  const propRng = createVariationRng((recipe.seed || 1) + 773);
  if ((recipe.seed || 1) <= 1 || propRng() < 0.82) {
    const vent = createRoofVent();
    const ventSide = (recipe.seed || 1) <= 1 || propRng() < 0.5 ? 1 : -1;
    vent.position.set(ventSide * w * 0.28, roofPeakY - 0.15, -d * 0.22);
    vent.userData.buildingProp = "vent";
    root.add(vent);
  }

  // Opt-in integrated parking + exterior dressing (presets only; procedural
  // halls keep the bare footprint). Shop shifts to the back of the parcel,
  // lot fills the front. Footprint/body math mirrors shared/island-layout.js.
  if (cfg.parking && !isBoatShed) {
    const lotDepth = cfg.parking.depth || 9.4;
    const lotW = cfg.parking.lotWidth || Math.max(w + 3, (cfg.parking.stalls || 5) * 2.6 + 1.6);
    const shopGroup = new THREE.Group();
    shopGroup.position.z = -lotDepth / 2;
    for (const child of [...root.children]) shopGroup.add(child);
    root.add(shopGroup);
    const parking = buildShopParking({
      lotW,
      lotDepth,
      stalls: cfg.parking.stalls || 5,
      doubleRow: cfg.parking.doubleRow || false,
      theme: cfg.theme || signWord.toLowerCase(),
      seed: recipe.seed || 1,
      textures,
    });
    parking.position.z = d / 2 - lotDepth / 2;
    root.add(parking);
    root.userData.supportSize = [w, d, 0, -lotDepth / 2];
  }

  return root;
}
