import * as THREE from "three";
import {
  createSidingTexture,
  createCorrugatedTexture,
  createWoodPlankTexture,
  createPixelMaterial,
} from "../textures.js";
import { createWorldBox, createGableRoof, createRailing } from "../geometry.js";
import {
  createWindow,
  createFrontDoor,
  createRoofVent,
  createWaterTank,
  createMailbox,
} from "../props.js";

/**
 * Archetype: Compact Coastal Mobile Home / Trailer
 * Adds realistic scale hierarchy alongside larger bungalows and commercial halls.
 */
export function buildMobileHome(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.mobile || {};

  const w = cfg.width || 6.6;
  const d = cfg.depth || 2.85;
  root.userData.fitFoundation = true;
  root.userData.supportSize = [w, d];
  const wallH = cfg.wallHeight || 2.02;
  const roofH = cfg.roofHeight || 0.56;
  const skirtH = 0.32;

  const wallTex = createSidingTexture(pal.wall, recipe.seed + 11);
  const roofTex = createCorrugatedTexture(pal.roof || "#d8dde0", recipe.seed + 22);
  const deckTex = createWoodPlankTexture(pal.porchWood || "#a5693c", recipe.seed + 33);
  textures.push(wallTex, roofTex, deckTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const trimMat = createPixelMaterial(pal.roofTrim || "#363b47");
  const skirtMat = createPixelMaterial(pal.foundation || "#8a8e94");
  const stripeMat = createPixelMaterial(pal.awning || "#e06d26");
  const deckMat = createPixelMaterial(deckTex);

  // Under-trailer metal skirting
  const skirt = createWorldBox(w - 0.14, skirtH, d - 0.14, skirtMat);
  skirt.position.y = skirtH * 0.5;
  skirt.userData.footing = "slab";
  root.add(skirt);

  // Trailer body
  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.y = skirtH + wallH * 0.5;
  root.add(walls);

  // Classic coastal mobile-home accent stripe
  const stripe = createWorldBox(w + 0.04, 0.24, d + 0.04, stripeMat);
  stripe.position.y = skirtH + wallH * 0.78;
  root.add(stripe);

  // Low-pitched metal gable roof
  const roof = createGableRoof({
    width: w,
    depth: d,
    ridgeHeight: roofH,
    overhangX: 0.18,
    overhangZ: 0.2,
    thickness: 0.1,
    roofMaterial: roofMat,
    trimMaterial: trimMat,
    gableWallMaterial: wallMat,
    ridgeAxis: "x",
  });
  roof.position.y = skirtH + wallH;
  root.add(roof);

  // Small wooden entry deck & steps on front (+Z) face
  const deckW = 2.0;
  const deckD = 1.05;
  const deckX = -w * 0.18;
  const deck = createWorldBox(deckW, 0.14, deckD, deckMat, 1.4);
  deck.position.set(deckX, skirtH, d * 0.5 + deckD * 0.5);
  root.add(deck);

  const rail = createRailing({
    length: deckW - 0.9,
    height: 0.62,
    material: createPixelMaterial(pal.railColor || "#eceae2"),
    slatted: true,
  });
  rail.position.set(deckX + 0.45, skirtH + 0.07, d * 0.5 + deckD - 0.08);
  root.add(rail);

  const steps = createWorldBox(0.95, skirtH * 0.65, 0.45, deckMat);
  steps.position.set(deckX - 0.48, skirtH * 0.325, d * 0.5 + deckD + 0.2);
  steps.userData.footing = "slab";
  root.add(steps);

  // Front door + compact trailer windows (one with AC)
  const door = createFrontDoor({
    width: 0.78,
    height: 1.62,
    doorColor: pal.door || "#d96b27",
    hasAwning: false,
  });
  door.position.set(deckX - 0.2, skirtH, d * 0.5);
  root.add(door);

  const win1 = createWindow({ width: 0.84, height: 0.72, hasAC: false });
  win1.position.set(w * 0.16, skirtH + 1.12, d * 0.5);
  root.add(win1);

  const win2 = createWindow({ width: 0.72, height: 0.68, hasAC: true });
  win2.position.set(w * 0.38, skirtH + 1.12, d * 0.5);
  root.add(win2);

  const sideWin = createWindow({ width: 0.74, height: 0.68, hasAC: false });
  sideWin.position.set(w * 0.5, skirtH + 1.12, 0);
  sideWin.rotation.y = Math.PI / 2;
  root.add(sideWin);

  // Roof vents & propane tank
  const vent = createRoofVent();
  vent.position.set(-w * 0.22, skirtH + wallH + roofH * 0.6, 0.2);
  root.add(vent);

  const tank = createWaterTank();
  tank.position.set(-w * 0.5 - 0.34, 0, -0.3);
  tank.userData.groundY = tank.position.y;
  root.add(tank);

  const mailbox = createMailbox();
  mailbox.position.set(w * 0.45, 0, d * 0.5 + 1.25);
  mailbox.userData.groundY = mailbox.position.y;
  root.add(mailbox);

  return root;
}
