import * as THREE from "three";
import {
  createSidingTexture,
  createShingleTexture,
  createCorrugatedTexture,
  createGrassTexture,
  createDrivewayTexture,
  pickDrivewayColor,
  createPixelMaterial,
} from "../textures.js";
import { createGroundPad, createWorldBox, createGableRoof, createLeanToRoof } from "../geometry.js";
import {
  createWindow,
  createShutteredWindow,
  createFrontDoor,
  createChimney,
  createRoofVent,
  createSkylight,
  createTVAntenna,
  createWaterTank,
  createPottedShrub,
  createMailbox,
} from "../props.js";

/**
 * Archetype: Coastal L-Shaped Bungalow (Reference #6)
 */
export function buildBungalow(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const f = recipe.features;
  const mw = recipe.mainWing;
  root.userData.fitFoundation = true;
  root.userData.supportSize = [mw.width, mw.depth];
  const sw = recipe.sideWing;
  const cp = recipe.carport;

  const wallTex = createSidingTexture(pal.wall, recipe.seed + 11);
  const roofTex =
    recipe.roofStyle === "corrugated"
      ? createCorrugatedTexture(pal.roof, recipe.seed + 22)
      : createShingleTexture(pal.roof, recipe.seed + 22);
  const carportTex = createCorrugatedTexture(pal.carportRoof, recipe.seed + 33);
  textures.push(wallTex, roofTex, carportTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const roofTrimMat = createPixelMaterial(pal.roofTrim);
  const carportRoofMat = createPixelMaterial(carportTex);
  const carportPostMat = createPixelMaterial(pal.carportPost);
  const foundationMat = createPixelMaterial(pal.foundation);

  const slabH = 0.14;

  // 1. MAIN WING
  const mainGroup = new THREE.Group();

  const mainSlab = createWorldBox(mw.width + 0.12, slabH, mw.depth + 0.12, foundationMat);
  mainSlab.position.y = slabH * 0.5;
  mainSlab.userData.footing = "slab";
  mainGroup.add(mainSlab);

  const mainWalls = createWorldBox(mw.width, mw.wallHeight, mw.depth, wallMat);
  mainWalls.position.y = slabH + mw.wallHeight * 0.5;
  mainGroup.add(mainWalls);

  const mainRoof = createGableRoof({
    width: mw.width,
    depth: mw.depth,
    ridgeHeight: mw.roofHeight,
    overhangX: 0.32,
    overhangZ: 0.3,
    thickness: 0.14,
    roofMaterial: roofMat,
    trimMaterial: roofTrimMat,
    gableWallMaterial: wallMat,
    ridgeAxis: mw.ridgeAxis || "z",
  });
  mainRoof.position.y = slabH + mw.wallHeight;
  mainGroup.add(mainRoof);

  const doorX = -mw.width * 0.22;
  const door = createFrontDoor({
    doorColor: pal.door,
    hasAwning: f.doorAwning,
    awningColor: pal.awning,
    awningTrimColor: pal.roofTrim,
  });
  door.position.set(doorX, slabH, mw.depth * 0.5);
  mainGroup.add(door);

  if (f.shutteredBay) {
    const bay = createShutteredWindow({
      width: 1.05,
      height: 0.92,
      woodColor: pal.shutter,
      seed: recipe.seed + 5,
    });
    bay.position.set(mw.width * 0.18, slabH + 1.15, mw.depth * 0.5);
    mainGroup.add(bay);
  } else {
    const frontWin = createWindow({ hasAC: false });
    frontWin.position.set(mw.width * 0.19, slabH + 1.18, mw.depth * 0.5);
    mainGroup.add(frontWin);
  }

  if (f.pottedShrubs) {
    const shrubL = createPottedShrub();
    shrubL.position.set(doorX - 0.68, 0, mw.depth * 0.5 + 0.45);
    shrubL.userData.groundY = shrubL.position.y;
    shrubL.userData.buildingProp = "shrubL";
    mainGroup.add(shrubL);

    const shrubR = createPottedShrub();
    shrubR.position.set(doorX + 0.72, 0, mw.depth * 0.5 + 0.45);
    shrubR.userData.groundY = shrubR.position.y;
    shrubR.userData.buildingProp = "shrubR";
    mainGroup.add(shrubR);
  }

  const sideWinZ1 = mw.depth * 0.22;
  const sideWinZ2 = -mw.depth * 0.22;

  const win1 = createWindow({ hasAC: false });
  win1.position.set(mw.width * 0.5, slabH + 1.2, sideWinZ1);
  win1.rotation.y = Math.PI / 2;
  mainGroup.add(win1);

  const win2 = createWindow({ hasAC: f.acUnit });
  win2.position.set(mw.width * 0.5, slabH + 1.2, sideWinZ2);
  win2.rotation.y = Math.PI / 2;
  mainGroup.add(win2);

  if (f.waterTank) {
    const tank = createWaterTank();
    tank.position.set(mw.width * 0.5 + 0.36, 0, sideWinZ2 + 0.68);
    tank.userData.groundY = tank.position.y;
    tank.userData.buildingProp = "tank";
    mainGroup.add(tank);
  }

  const backWin = createWindow({ hasAC: false });
  backWin.position.set(0, slabH + 1.2, -mw.depth * 0.5);
  backWin.rotation.y = Math.PI;
  mainGroup.add(backWin);

  if (f.roofVent) {
    const slopeAngle = Math.atan2(mw.roofHeight, mw.width * 0.5);
    const ventX = mw.width * 0.24;
    const ventY = slabH + mw.wallHeight + mw.roofHeight - Math.abs(ventX) * Math.tan(slopeAngle);
    const vent = createRoofVent();
    vent.position.set(ventX, ventY, -mw.depth * 0.14);
    vent.userData.buildingProp = "vent";
    mainGroup.add(vent);
  }

  if (f.tvAntenna) {
    const antenna = createTVAntenna();
    antenna.position.set(0.15, slabH + mw.wallHeight + mw.roofHeight - 0.1, -mw.depth * 0.38);
    antenna.rotation.y = -0.35;
    antenna.userData.buildingProp = "antenna";
    mainGroup.add(antenna);
  }

  root.add(mainGroup);

  // 2. SECONDARY WING
  let carportAttachX = -mw.width * 0.5;
  let carportCenterZ = -0.35;

  if (sw.enabled) {
    const sideGroup = new THREE.Group();
    const overlap = 0.65;
    const sideCenterX = -mw.width * 0.5 - sw.width * 0.5 + overlap;
    const sideCenterZ = sw.offsetZ;

    const sideSlab = createWorldBox(sw.width + 0.1, slabH, sw.depth + 0.1, foundationMat);
    sideSlab.position.set(sideCenterX, slabH * 0.5, sideCenterZ);
    sideSlab.userData.footing = "slab";
    sideGroup.add(sideSlab);

    const sideWalls = createWorldBox(sw.width, sw.wallHeight, sw.depth, wallMat);
    sideWalls.position.set(sideCenterX, slabH + sw.wallHeight * 0.5, sideCenterZ);
    sideGroup.add(sideWalls);

    const sideRoof = createGableRoof({
      width: sw.width + 0.4,
      depth: sw.depth,
      ridgeHeight: sw.roofHeight,
      overhangX: 0.26,
      overhangZ: 0.3,
      thickness: 0.14,
      roofMaterial: roofMat,
      trimMaterial: roofTrimMat,
      gableWallMaterial: wallMat,
      ridgeAxis: "x",
    });
    sideRoof.position.set(sideCenterX + 0.2, slabH + sw.wallHeight, sideCenterZ);
    sideGroup.add(sideRoof);

    if (f.skylight) {
      const slopeAngle = Math.atan2(sw.roofHeight, sw.depth * 0.5);
      const skyZ = sw.depth * 0.23;
      const skyY = slabH + sw.wallHeight + sw.roofHeight - skyZ * Math.tan(slopeAngle) + 0.12;
      const skylight = createSkylight({ width: 0.68, depth: 0.92 });
      skylight.position.set(sideCenterX - 0.15, skyY, sideCenterZ + skyZ);
      skylight.rotation.x = slopeAngle;
      skylight.userData.buildingProp = "skylight";
      sideGroup.add(skylight);
    }

    if (f.chimney) {
      const chimney = createChimney({ bodyColor: pal.chimney });
      chimney.position.set(
        sideCenterX - sw.width * 0.16,
        slabH + sw.wallHeight + sw.roofHeight - 0.35,
        sideCenterZ - 0.32
      );
      chimney.userData.buildingProp = "chimney";
      sideGroup.add(chimney);
    }

    const sideWin = createWindow({ width: 0.7, height: 0.76, hasAC: false });
    sideWin.position.set(sideCenterX - 0.2, slabH + 1.15, sideCenterZ + sw.depth * 0.5);
    sideGroup.add(sideWin);

    root.add(sideGroup);

    carportAttachX = sideCenterX - sw.width * 0.5;
    carportCenterZ = sideCenterZ + 0.45;
  } else if (f.chimney) {
    const chimney = createChimney({ bodyColor: pal.chimney });
    chimney.position.set(-mw.width * 0.25, slabH + mw.wallHeight + mw.roofHeight - 0.4, -0.6);
    chimney.userData.buildingProp = "chimney";
    root.add(chimney);
  }

  // 3. ATTACHED CARPORT
  if (cp.enabled) {
    const cpGroup = new THREE.Group();
    const cpCenterX = carportAttachX - cp.width * 0.5 + 0.12;
    const cpCenterZ = carportCenterZ;

    const cpRoof = createLeanToRoof({
      width: cp.depth + 0.35,
      depth: cp.width + 0.3,
      slopeDrop: 0.24,
      thickness: 0.1,
      roofMaterial: carportRoofMat,
      trimMaterial: createPixelMaterial(pal.carportPost),
    });
    cpRoof.rotation.y = -Math.PI / 2;
    cpRoof.position.set(cpCenterX, cp.height, cpCenterZ);
    cpGroup.add(cpRoof);

    const postT = 0.15;
    const outerX = carportAttachX - cp.width + 0.2;
    const postPositions = [
      [outerX, cpCenterZ - cp.depth * 0.44],
      [outerX, cpCenterZ + cp.depth * 0.44],
      [carportAttachX - 0.15, cpCenterZ + cp.depth * 0.44],
    ];

    for (const [px, pz] of postPositions) {
      const post = createWorldBox(postT, cp.height + 0.04, postT, carportPostMat);
      post.position.set(px, (cp.height + 0.04) * 0.5, pz);
      post.userData.footing = "post";
      cpGroup.add(post);
    }

    const mowerBody = createWorldBox(0.55, 0.34, 0.68, createPixelMaterial("#cc3d2b"));
    mowerBody.position.set(cpCenterX + 0.2, 0.22, cpCenterZ + 0.1);
    mowerBody.userData.groundY = mowerBody.position.y;
    mowerBody.userData.buildingProp = "mower";
    cpGroup.add(mowerBody);

    const mowerHandle = createWorldBox(0.42, 0.55, 0.06, createPixelMaterial("#2c3238"));
    mowerHandle.position.set(cpCenterX + 0.2, 0.55, cpCenterZ - 0.22);
    mowerHandle.rotation.x = -0.35;
    mowerHandle.userData.groundY = mowerHandle.position.y;
    mowerHandle.userData.buildingProp = "mower";
    cpGroup.add(mowerHandle);

    root.add(cpGroup);
  }

  // 4. COZY YARD PLOT
  if (f.yardBase) {
    const yardGroup = new THREE.Group();
    const grassTex = createGrassTexture("#6aa83f", recipe.seed + 77);
    const driveTex = createDrivewayTexture(pickDrivewayColor(recipe.seed), recipe.seed + 88);
    textures.push(grassTex, driveTex);

    const grass = createGroundPad(16, 0.24, 14, createPixelMaterial(grassTex), 3.0);
    grass.userData.lawn = true;
    grass.position.set(-1.0, -0.12, 0.4);
    grass.castShadow = false;
    yardGroup.add(grass);

    if (cp.enabled) {
      const driveLen = 6.2;
      const driveW = cp.depth - 0.25;
      const drive = createGroundPad(driveLen, 0.04, driveW, createPixelMaterial(driveTex), 2.0);
      drive.position.set(carportAttachX - driveLen * 0.5 + 0.2, 0.015, carportCenterZ);
      drive.castShadow = false;
      drive.userData.isDriveway = true;
      yardGroup.add(drive);

      if (f.mailbox) {
        const mailbox = createMailbox();
        mailbox.position.set(carportAttachX - driveLen + 0.9, 0, carportCenterZ + driveW * 0.5 + 0.45);
        mailbox.rotation.y = Math.PI / 2;
        mailbox.userData.buildingProp = "mailbox";
        yardGroup.add(mailbox);
      }
    }

    const path = createGroundPad(1.05, 0.04, 1.8, createPixelMaterial(driveTex), 2.0);
    path.position.set(doorX, 0.015, mw.depth * 0.5 + 1.2);
    path.castShadow = false;
    yardGroup.add(path);

    yardGroup.userData.groundY = yardGroup.position.y;
    root.add(yardGroup);
  }

  root.position.set(0.8, 0, 0);
  return root;
}
