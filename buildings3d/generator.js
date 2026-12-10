import * as THREE from "three";
import {
  createSidingTexture,
  createShingleTexture,
  createCorrugatedTexture,
  createGrassTexture,
  createDrivewayTexture,
  createPixelMaterial,
} from "./textures.js";
import { createWorldBox, createGableRoof, createLeanToRoof } from "./geometry.js";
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
} from "./props.js";

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function range(rng, min, max) {
  return min + rng() * (max - min);
}

/**
 * Curated cozy coastal/suburban color palettes matching the reference art direction.
 */
export const PALETTES = {
  ref6Coastal: {
    name: "Coastal Salmon & Teal (Ref #6)",
    wall: "#d47c64",
    roof: "#2b6e55",
    roofTrim: "#194338",
    carportRoof: "#3b4248",
    carportPost: "#1d6864",
    door: "#e06d26",
    awning: "#1d7068",
    shutter: "#8a5634",
    chimney: "#dbd8ce",
    foundation: "#5e4c47",
  },
  keyWestBlue: {
    name: "Key West Blue & Slate",
    wall: "#7eaec4",
    roof: "#4e565e",
    roofTrim: "#2d333a",
    carportRoof: "#5c646c",
    carportPost: "#e4e2d8",
    door: "#d95040",
    awning: "#d44d5c",
    shutter: "#6c4832",
    chimney: "#c96f55",
    foundation: "#52555a",
  },
  sunnyKeyLime: {
    name: "Warm Cream & Forest",
    wall: "#d9c28a",
    roof: "#346848",
    roofTrim: "#1d3d2b",
    carportRoof: "#464d52",
    carportPost: "#2f6b53",
    door: "#b84534",
    awning: "#c95b32",
    shutter: "#7d4f2e",
    chimney: "#c45f46",
    foundation: "#665c4e",
  },
  bayouRust: {
    name: "Bayou Sage & Rust Metal",
    wall: "#7ca382",
    roof: "#8c4d32",
    roofTrim: "#4a2719",
    carportRoof: "#4d5256",
    carportPost: "#5b412e",
    door: "#d9822b",
    awning: "#2c5f63",
    shutter: "#5c3b24",
    chimney: "#d6d1c4",
    foundation: "#4e4a44",
  },
};

/**
 * Preset recipes (declarative building blueprints).
 */
export const PRESETS = {
  ref6: {
    label: "Ref #6 — Coastal Bungalow",
    seed: 606,
    palette: PALETTES.ref6Coastal,
    mainWing: {
      width: 4.1,
      depth: 5.4,
      wallHeight: 2.35,
      roofHeight: 1.45,
      ridgeAxis: "z",
    },
    sideWing: {
      enabled: true,
      width: 3.6,
      depth: 3.4,
      wallHeight: 2.25,
      roofHeight: 1.35,
      offsetZ: -0.95,
    },
    carport: {
      enabled: true,
      width: 2.75,
      depth: 3.1,
      height: 2.05,
    },
    roofStyle: "shingles",
    features: {
      doorAwning: true,
      shutteredBay: true,
      acUnit: true,
      skylight: true,
      chimney: true,
      roofVent: true,
      tvAntenna: true,
      waterTank: true,
      pottedShrubs: true,
      mailbox: true,
      yardBase: true,
    },
  },
  keyWest: {
    label: "Key West Cottage",
    seed: 1204,
    palette: PALETTES.keyWestBlue,
    mainWing: {
      width: 4.6,
      depth: 4.8,
      wallHeight: 2.4,
      roofHeight: 1.5,
      ridgeAxis: "z",
    },
    sideWing: {
      enabled: true,
      width: 3.1,
      depth: 3.2,
      wallHeight: 2.3,
      roofHeight: 1.25,
      offsetZ: -0.6,
    },
    carport: {
      enabled: true,
      width: 2.5,
      depth: 2.9,
      height: 2.05,
    },
    roofStyle: "shingles",
    features: {
      doorAwning: true,
      shutteredBay: false,
      acUnit: true,
      skylight: false,
      chimney: true,
      roofVent: true,
      tvAntenna: false,
      waterTank: true,
      pottedShrubs: true,
      mailbox: true,
      yardBase: true,
    },
  },
  compactBungalow: {
    label: "Compact Bungalow",
    seed: 882,
    palette: PALETTES.sunnyKeyLime,
    mainWing: {
      width: 4.2,
      depth: 4.6,
      wallHeight: 2.3,
      roofHeight: 1.4,
      ridgeAxis: "z",
    },
    sideWing: {
      enabled: false,
      width: 3.0,
      depth: 3.0,
      wallHeight: 2.2,
      roofHeight: 1.2,
      offsetZ: -0.6,
    },
    carport: {
      enabled: true,
      width: 2.5,
      depth: 3.2,
      height: 2.0,
    },
    roofStyle: "shingles",
    features: {
      doorAwning: true,
      shutteredBay: true,
      acUnit: true,
      skylight: true,
      chimney: true,
      roofVent: false,
      tvAntenna: true,
      waterTank: false,
      pottedShrubs: true,
      mailbox: true,
      yardBase: true,
    },
  },
};

/**
 * Generates a reproducible procedural Building Recipe from any integer seed.
 */
export function generateRecipeFromSeed(seed) {
  const rng = makeRng(seed);
  const paletteList = Object.values(PALETTES);
  const palette = pick(rng, paletteList);

  const mainW = Number(range(rng, 3.8, 4.8).toFixed(2));
  const mainD = Number(range(rng, 4.6, 5.8).toFixed(2));
  const wallH = Number(range(rng, 2.25, 2.55).toFixed(2));
  const roofH = Number(range(rng, 1.25, 1.65).toFixed(2));

  const hasSideWing = rng() > 0.22;
  const sideW = Number(range(rng, 2.9, 3.9).toFixed(2));
  const sideD = Number(range(rng, 2.9, 3.6).toFixed(2));

  const hasCarport = rng() > 0.28;

  return {
    label: `Procedural #${seed}`,
    seed,
    palette,
    mainWing: {
      width: mainW,
      depth: mainD,
      wallHeight: wallH,
      roofHeight: roofH,
      ridgeAxis: "z",
    },
    sideWing: {
      enabled: hasSideWing,
      width: sideW,
      depth: sideD,
      wallHeight: Number((wallH - 0.08).toFixed(2)),
      roofHeight: Number((roofH * 0.9).toFixed(2)),
      offsetZ: Number(range(rng, -mainD * 0.24, -mainD * 0.1).toFixed(2)),
    },
    carport: {
      enabled: hasCarport,
      width: Number(range(rng, 2.3, 2.9).toFixed(2)),
      depth: Number(range(rng, 2.7, 3.3).toFixed(2)),
      height: Number((wallH - 0.28).toFixed(2)),
    },
    roofStyle: rng() > 0.2 ? "shingles" : "corrugated",
    features: {
      doorAwning: rng() > 0.2,
      shutteredBay: rng() > 0.35,
      acUnit: rng() > 0.25,
      skylight: hasSideWing && rng() > 0.35,
      chimney: rng() > 0.25,
      roofVent: rng() > 0.3,
      tvAntenna: rng() > 0.4,
      waterTank: rng() > 0.35,
      pottedShrubs: rng() > 0.2,
      mailbox: rng() > 0.25,
      yardBase: true,
    },
  };
}

/**
 * Builds the complete Three.js Group for a procedural building from a recipe.
 * Also returns a `dispose()` helper to free geometries/textures cleanly on rebuild.
 */
export function buildProceduralHouse(recipe) {
  const root = new THREE.Group();
  root.name = recipe.label || "ProceduralHouse";

  const textures = [];
  const pal = recipe.palette;
  const f = recipe.features;
  const mw = recipe.mainWing;
  const sw = recipe.sideWing;
  const cp = recipe.carport;

  // Shared pixel-art textures & materials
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

  // =========================================================
  // 1. MAIN WING (Foreground Gable Wing)
  // =========================================================
  const mainGroup = new THREE.Group();

  // Foundation plinth
  const mainSlab = createWorldBox(mw.width + 0.12, slabH, mw.depth + 0.12, foundationMat);
  mainSlab.position.y = slabH * 0.5;
  mainGroup.add(mainSlab);

  // Main wall box
  const mainWalls = createWorldBox(mw.width, mw.wallHeight, mw.depth, wallMat);
  mainWalls.position.y = slabH + mw.wallHeight * 0.5;
  mainGroup.add(mainWalls);

  // Main gable roof (ridge along Z so front gable faces +Z down-left)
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

  // --- Front Gable Wall Openings (+Z face) ---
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

  // Potted shrubs flanking the front doorway
  if (f.pottedShrubs) {
    const shrubL = createPottedShrub();
    shrubL.position.set(doorX - 0.68, 0, mw.depth * 0.5 + 0.45);
    mainGroup.add(shrubL);

    const shrubR = createPottedShrub();
    shrubR.position.set(doorX + 0.72, 0, mw.depth * 0.5 + 0.45);
    mainGroup.add(shrubR);
  }

  // --- Right Side Wall Openings (+X face, facing down-right) ---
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

  // Water / propane tank tucked against +X wall
  if (f.waterTank) {
    const tank = createWaterTank();
    tank.position.set(mw.width * 0.5 + 0.36, 0, sideWinZ2 + 0.68);
    mainGroup.add(tank);
  }

  // --- Back Wall Window (-Z face) ---
  const backWin = createWindow({ hasAC: false });
  backWin.position.set(0, slabH + 1.2, -mw.depth * 0.5);
  backWin.rotation.y = Math.PI;
  mainGroup.add(backWin);

  // --- Main Roof Details (Vent Pipe & TV Antenna) ---
  if (f.roofVent) {
    const slopeAngle = Math.atan2(mw.roofHeight, mw.width * 0.5);
    const ventX = mw.width * 0.24;
    const ventY = slabH + mw.wallHeight + mw.roofHeight - Math.abs(ventX) * Math.tan(slopeAngle);
    const vent = createRoofVent();
    vent.position.set(ventX, ventY, -mw.depth * 0.14);
    mainGroup.add(vent);
  }

  if (f.tvAntenna) {
    const antenna = createTVAntenna();
    antenna.position.set(0.15, slabH + mw.wallHeight + mw.roofHeight - 0.1, -mw.depth * 0.38);
    antenna.rotation.y = -0.35;
    mainGroup.add(antenna);
  }

  root.add(mainGroup);

  // =========================================================
  // 2. SECONDARY INTERSECTING WING (Back-Left L-Shape Wing)
  // =========================================================
  let carportAttachX = -mw.width * 0.5;
  let carportCenterZ = -0.35;

  if (sw.enabled) {
    const sideGroup = new THREE.Group();
    const overlap = 0.65;
    const sideCenterX = -mw.width * 0.5 - sw.width * 0.5 + overlap;
    const sideCenterZ = sw.offsetZ;

    const sideSlab = createWorldBox(sw.width + 0.1, slabH, sw.depth + 0.1, foundationMat);
    sideSlab.position.set(sideCenterX, slabH * 0.5, sideCenterZ);
    sideGroup.add(sideSlab);

    const sideWalls = createWorldBox(sw.width, sw.wallHeight, sw.depth, wallMat);
    sideWalls.position.set(sideCenterX, slabH + sw.wallHeight * 0.5, sideCenterZ);
    sideGroup.add(sideWalls);

    // Perpendicular gable roof (ridge along X)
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

    // Skylight on the front-facing (+Z) slope of the secondary roof
    if (f.skylight) {
      const slopeAngle = Math.atan2(sw.roofHeight, sw.depth * 0.5);
      const skyZ = sw.depth * 0.23;
      const skyY = slabH + sw.wallHeight + sw.roofHeight - skyZ * Math.tan(slopeAngle) + 0.12;
      const skylight = createSkylight({ width: 0.68, depth: 0.92 });
      skylight.position.set(sideCenterX - 0.15, skyY, sideCenterZ + skyZ);
      skylight.rotation.x = slopeAngle;
      sideGroup.add(skylight);
    }

    // Chimney near the ridge of the secondary wing
    if (f.chimney) {
      const chimney = createChimney({ bodyColor: pal.chimney });
      chimney.position.set(
        sideCenterX - sw.width * 0.16,
        slabH + sw.wallHeight + sw.roofHeight - 0.35,
        sideCenterZ - 0.32
      );
      sideGroup.add(chimney);
    }

    // Side wing front (+Z) small window
    const sideWin = createWindow({ width: 0.7, height: 0.76, hasAC: false });
    sideWin.position.set(sideCenterX - 0.2, slabH + 1.15, sideCenterZ + sw.depth * 0.5);
    sideGroup.add(sideWin);

    root.add(sideGroup);

    carportAttachX = sideCenterX - sw.width * 0.5;
    carportCenterZ = sideCenterZ + 0.45;
  } else if (f.chimney) {
    // Place chimney on main wing if no secondary wing
    const chimney = createChimney({ bodyColor: pal.chimney });
    chimney.position.set(-mw.width * 0.25, slabH + mw.wallHeight + mw.roofHeight - 0.4, -0.6);
    root.add(chimney);
  }

  // =========================================================
  // 3. ATTACHED CARPORT (Dark Corrugated Roof + Teal Posts)
  // =========================================================
  if (cp.enabled) {
    const cpGroup = new THREE.Group();
    const cpCenterX = carportAttachX - cp.width * 0.5 + 0.12;
    const cpCenterZ = carportCenterZ;

    // Slightly sloped corrugated carport roof (slopes outward toward -X)
    const cpRoof = createLeanToRoof({
      width: cp.depth + 0.35,
      depth: cp.width + 0.3,
      slopeDrop: 0.24,
      thickness: 0.1,
      roofMaterial: carportRoofMat,
      trimMaterial: createPixelMaterial(pal.carportPost),
    });
    // Rotate so slope runs downward toward -X
    cpRoof.rotation.y = -Math.PI / 2;
    cpRoof.position.set(cpCenterX, cp.height, cpCenterZ);
    cpGroup.add(cpRoof);

    // Support posts along the outer (-X) edge + front/back corners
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
      cpGroup.add(post);
    }

    // Small cozy prop tucked under carport (red lawnmower / toolbox silhouette like ref #6)
    const mowerBody = createWorldBox(0.55, 0.34, 0.68, createPixelMaterial("#cc3d2b"));
    mowerBody.position.set(cpCenterX + 0.2, 0.22, cpCenterZ + 0.1);
    cpGroup.add(mowerBody);

    const mowerHandle = createWorldBox(0.42, 0.55, 0.06, createPixelMaterial("#2c3238"));
    mowerHandle.position.set(cpCenterX + 0.2, 0.55, cpCenterZ - 0.22);
    mowerHandle.rotation.x = -0.35;
    cpGroup.add(mowerHandle);

    root.add(cpGroup);
  }

  // =========================================================
  // 4. COZY YARD PLOT (Grass Lawn + Sandy Driveway + Mailbox)
  // =========================================================
  if (f.yardBase) {
    const yardGroup = new THREE.Group();
    const grassTex = createGrassTexture("#6aa83f", recipe.seed + 77);
    const driveTex = createDrivewayTexture("#c8be9f", recipe.seed + 88);
    textures.push(grassTex, driveTex);

    const yardW = 16;
    const yardD = 14;
    const grass = createWorldBox(yardW, 0.24, yardD, createPixelMaterial(grassTex), 3.0);
    grass.position.set(-1.0, -0.12, 0.4);
    grass.castShadow = false;
    yardGroup.add(grass);

    // Driveway strip leading from carport toward -X / +Z
    if (cp.enabled) {
      const driveLen = 6.2;
      const driveW = cp.depth - 0.25;
      const drive = createWorldBox(driveLen, 0.04, driveW, createPixelMaterial(driveTex), 2.0);
      drive.position.set(carportAttachX - driveLen * 0.5 + 0.2, 0.015, carportCenterZ);
      drive.castShadow = false;
      yardGroup.add(drive);

      if (f.mailbox) {
        const mailbox = createMailbox();
        mailbox.position.set(carportAttachX - driveLen + 0.9, 0, carportCenterZ + driveW * 0.5 + 0.45);
        mailbox.rotation.y = Math.PI / 2;
        yardGroup.add(mailbox);
      }
    }

    // Small front garden path from stoop
    const path = createWorldBox(1.05, 0.04, 1.8, createPixelMaterial(driveTex), 2.0);
    path.position.set(doorX, 0.015, mw.depth * 0.5 + 1.2);
    path.castShadow = false;
    yardGroup.add(path);

    root.add(yardGroup);
  }

  // Center the house nicely around origin
  root.position.set(0.8, 0, 0);

  return {
    group: root,
    dispose() {
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      textures.forEach((t) => t.dispose());
    },
  };
}
