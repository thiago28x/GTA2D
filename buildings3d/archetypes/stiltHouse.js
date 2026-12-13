import * as THREE from "three";
import {
  createSidingTexture,
  createShingleTexture,
  createCorrugatedTexture,
  createPatchedCorrugatedTexture,
  createWoodPlankTexture,
  createGrassTexture,
  createDrivewayTexture,
  pickDrivewayColor,
  createPixelMaterial,
} from "../textures.js";
import {
  createWorldBox,
  createGableRoof,
  createHipRoof,
  createLeanToRoof,
  createStairs,
  createRailing,
} from "../geometry.js";
import {
  createWindow,
  createFrontDoor,
  createRoofVent,
  createSkylight,
  createBarrel,
  createCrateStack,
  createBasketballHoop,
  createSatelliteDish,
  createClothesline,
  createPottedShrub,
  createLawnChair,
} from "../props.js";

/**
 * Archetype: Elevated Stilt Houses (References #2 & #3)
 * - variant "coastalHip": Ref #2 Coastal Stilt House (tall X-braced stilts, grey hip roof,
 *   blue siding, brown cantilevered bump-out room w/ silver awning, side deck + white railing + stairs,
 *   barrels & crates underneath)
 * - variant "bayouCabin": Ref #3 Bayou Stilt Cabin (stilts, vertical teal siding, silver patched-rust
 *   corrugated gable roof + rusty back wing, wrap-around slatted wooden deck, basketball hoop,
 *   satellite dish, roof vents, clothesline)
 */
export function buildStiltHouse(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const f = recipe.features;
  const cfg = recipe.stilt;
  const isBayou = cfg.variant === "bayouCabin";
  const isJake = cfg.variant === "jakeBlue";

  const stiltH = cfg.stiltHeight;
  const w = cfg.width;
  const d = cfg.depth;
  const wallH = cfg.wallHeight;
  const roofH = cfg.roofHeight;

  const wallTex = isBayou || isJake
    ? createWoodPlankTexture(pal.wall, recipe.seed + 11)
    : createSidingTexture(pal.wall, recipe.seed + 11);
  const deckTex = createWoodPlankTexture(pal.deckWood || "#9d683d", recipe.seed + 33);
  const roofTex = isBayou || isJake
    ? createPatchedCorrugatedTexture(pal.roof, pal.rustPatch || "#a85a32", recipe.seed + 22)
    : createShingleTexture(pal.roof, recipe.seed + 22);
  textures.push(wallTex, deckTex, roofTex);

  const wallMat = createPixelMaterial(wallTex);
  const deckMat = createPixelMaterial(deckTex);
  const roofMat = createPixelMaterial(roofTex);
  const roofTrimMat = createPixelMaterial(pal.roofTrim);
  const stiltMat = createPixelMaterial(pal.stiltWood || "#724628");
  const railMat = createPixelMaterial(pal.railColor || (isBayou ? "#8b5a34" : "#eceae2"));

  // =========================================================
  // 1. ELEVATED DECK PLATFORM & STILTS WITH X-BRACING
  // =========================================================
  const deckW = isJake ? w + 2.7 : isBayou ? w + 2.1 : w + 1.3;
  const deckD = isJake ? d + 2.3 : isBayou ? d + 1.5 : d + 0.2;
  const deckOffX = isJake ? -0.55 : isBayou ? -0.35 : 0.55;
  const deckOffZ = isJake ? 0.75 : isBayou ? 0.55 : 0;

  const deckSlab = createWorldBox(deckW, 0.22, deckD, deckMat, 1.8);
  deckSlab.position.set(deckOffX, stiltH, deckOffZ);
  root.add(deckSlab);

  // Corner & mid stilt posts
  const cols = 3;
  const rows = 2;
  const xMin = deckOffX - deckW * 0.5 + 0.24;
  const xMax = deckOffX + deckW * 0.5 - 0.24;
  const zMin = deckOffZ - deckD * 0.5 + 0.24;
  const zMax = deckOffZ + deckD * 0.5 - 0.24;

  for (let ix = 0; ix < cols; ix++) {
    const px = xMin + (ix / (cols - 1)) * (xMax - xMin);
    for (let iz = 0; iz < rows; iz++) {
      const pz = zMin + (iz / (rows - 1)) * (zMax - zMin);
      const post = createWorldBox(0.18, stiltH, 0.18, stiltMat);
      post.position.set(px, stiltH * 0.5, pz);
      root.add(post);
    }
  }

  // Diagonal X-bracing between front stilts (iconic coastal stilt detail from Ref #2)
  const spanX = (xMax - xMin) / (cols - 1);
  const braceLen = Math.hypot(spanX, stiltH * 0.85);
  const braceAng = Math.atan2(stiltH * 0.85, spanX);
  for (let ix = 0; ix < cols - 1; ix++) {
    const cx = xMin + (ix + 0.5) * spanX;
    for (const dir of [-1, 1]) {
      const brace = createWorldBox(braceLen, 0.08, 0.08, stiltMat);
      brace.position.set(cx, stiltH * 0.48, zMax);
      brace.rotation.z = dir * braceAng;
      root.add(brace);
    }
  }

  // Horizontal girt beams tying the tall posts together under the deck
  for (const gz of [zMin, zMax]) {
    const girt = createWorldBox(xMax - xMin + 0.18, 0.14, 0.12, stiltMat);
    girt.position.set((xMin + xMax) * 0.5, stiltH - 0.32, gz);
    root.add(girt);
  }
  for (const gx of [xMin, xMax]) {
    const girt = createWorldBox(0.12, 0.14, zMax - zMin + 0.18, stiltMat);
    girt.position.set(gx, stiltH - 0.32, (zMin + zMax) * 0.5);
    root.add(girt);
  }

  // =========================================================
  // 2. MAIN ELEVATED HOUSE VOLUME & ROOF
  // =========================================================
  const floorY = stiltH + 0.11;
  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.set(0, floorY + wallH * 0.5, 0);
  root.add(walls);


  if (isJake) {
    // jake_blue_stilt: faded teal Keys house on tall weathered posts,
    // big wrap deck, external front staircase, ground-floor room below.
    const roof = createGableRoof({
      width: w,
      depth: d,
      ridgeHeight: roofH,
      overhangX: 0.4,
      overhangZ: 0.42,
      thickness: 0.13,
      roofMaterial: roofMat,
      trimMaterial: roofTrimMat,
      gableWallMaterial: wallMat,
      ridgeAxis: "x",
    });
    roof.position.set(0, floorY + wallH, 0);
    root.add(roof);

    const shutterMat = createPixelMaterial(pal.shutter || "#9aa39b");
    const addShutterWindow = (x, y, z, ry = 0, hasAC = false) => {
      const win = createWindow({ width: 0.72, height: 0.92, hasAC });
      win.position.set(x, y, z);
      win.rotation.y = ry;
      root.add(win);
      for (const side of [-1, 1]) {
        const shutter = createWorldBox(0.3, 0.98, 0.06, shutterMat);
        const off = side * 0.56;
        shutter.position.set(
          x + (ry === 0 ? off : 0),
          y,
          z + (ry === 0 ? 0 : -off)
        );
        shutter.rotation.y = ry;
        root.add(shutter);
      }
    };

    // Front wall: shutter windows, sliding door onto the deck, AC unit
    addShutterWindow(-w * 0.34, floorY + 1.25, d * 0.5);
    addShutterWindow(-w * 0.08, floorY + 1.25, d * 0.5, 0, f.acUnit);
    const slider = createWorldBox(1.15, 1.85, 0.09, createPixelMaterial("#31424e"));
    slider.position.set(w * 0.3, floorY + 0.95, d * 0.5);
    root.add(slider);
    const sliderFrame = createWorldBox(1.27, 0.1, 0.11, createPixelMaterial("#e8e4da"));
    sliderFrame.position.set(w * 0.3, floorY + 1.92, d * 0.5);
    root.add(sliderFrame);
    addShutterWindow(w * 0.44, floorY + 1.25, d * 0.5);
    // Side walls
    addShutterWindow(-w * 0.5, floorY + 1.25, 0.5, -Math.PI / 2);
    addShutterWindow(-w * 0.5, floorY + 1.25, -0.9, -Math.PI / 2);
    addShutterWindow(w * 0.5, floorY + 1.25, 0.4, Math.PI / 2);
    addShutterWindow(w * 0.5, floorY + 1.25, -1.0, Math.PI / 2, true);

    // Wrap deck railing: front (gap at the stairs), left and right
    const stairX = 1.15;
    const railSeg = (len, x, z, ry = 0) => {
      if (len < 0.3) return;
      const rail = createRailing({ length: len, height: 0.82, material: railMat, slatted: true });
      rail.rotation.y = ry;
      rail.position.set(x, floorY, z);
      root.add(rail);
    };
    const frontLeftLen = stairX - 0.62 - xMin;
    railSeg(frontLeftLen, xMin + frontLeftLen * 0.5, zMax);
    const frontRightLen = xMax - (stairX + 0.62);
    railSeg(frontRightLen, stairX + 0.62 + frontRightLen * 0.5, zMax);
    railSeg(deckD - 0.2, xMin, deckOffZ, Math.PI / 2);
    railSeg(deckD - 0.2, xMax, deckOffZ, Math.PI / 2);

    // External staircase down the front, with handrails
    const stairDepth = stiltH * 0.98;
    const stairs = createStairs({
      width: 1.1,
      height: stiltH,
      depth: stairDepth,
      steps: Math.max(8, Math.round(stiltH / 0.27)),
      stepMaterial: deckMat,
      stringerMaterial: stiltMat,
    });
    stairs.position.set(stairX, 0, zMax - 0.05);
    root.add(stairs);
    const handLen = Math.hypot(stiltH, stairDepth);
    const handAng = Math.atan2(stiltH, stairDepth);
    for (const side of [-1, 1]) {
      const hand = createWorldBox(0.07, 0.09, handLen, railMat);
      hand.position.set(stairX + side * 0.58, stiltH * 0.5 + 0.82, zMax + stairDepth * 0.5);
      hand.rotation.x = handAng;
      root.add(hand);
      for (let i = 0; i <= 3; i++) {
        const t = i / 3;
        const post = createWorldBox(0.07, 0.82, 0.07, railMat);
        post.position.set(
          stairX + side * 0.58,
          stiltH * (1 - t) + 0.41,
          zMax + 0.1 + t * (stairDepth - 0.2)
        );
        root.add(post);
      }
    }

    // Satellite dish by the stair head (signature detail in the refs)
    const dish = createSatelliteDish();
    dish.position.set(stairX - 1.05, floorY + 0.55, zMax - 0.35);
    root.add(dish);

    // Deck life: umbrella, chairs, towel on the rail, weights bench, cooler
    const umbPole = createWorldBox(0.06, 1.7, 0.06, createPixelMaterial("#e8e4da"));
    umbPole.position.set(xMin + 1.5, floorY + 0.85, zMax - 1.1);
    root.add(umbPole);
    const umbTop = new THREE.Mesh(
      new THREE.ConeGeometry(1.05, 0.42, 10),
      createPixelMaterial("#f2e39a")
    );
    umbTop.position.set(xMin + 1.5, floorY + 1.82, zMax - 1.1);
    umbTop.castShadow = true;
    root.add(umbTop);
    const chairA = createLawnChair({ seatColor: "#3ec2b8", frameColor: "#e8e4da" });
    chairA.position.set(xMin + 1.0, floorY, zMax - 0.75);
    chairA.rotation.y = 0.5;
    root.add(chairA);
    const chairB = createLawnChair({ seatColor: "#f2c230", frameColor: "#e8e4da" });
    chairB.position.set(xMin + 2.05, floorY, zMax - 0.8);
    chairB.rotation.y = -0.4;
    root.add(chairB);
    const towel = createWorldBox(0.85, 0.72, 0.05, createPixelMaterial("#2ec8c0"));
    towel.position.set(-1.7, floorY + 0.52, zMax + 0.05);
    root.add(towel);
    const towelStripe = createWorldBox(0.85, 0.16, 0.06, createPixelMaterial("#f2e39a"));
    towelStripe.position.set(-1.7, floorY + 0.62, zMax + 0.05);
    root.add(towelStripe);
    const bench = createWorldBox(1.15, 0.12, 0.34, createPixelMaterial("#2c3138"));
    bench.position.set(-0.2, floorY + 0.42, zMax - 0.85);
    root.add(bench);
    for (const bx of [-0.65, 0.25]) {
      const leg = createWorldBox(0.09, 0.42, 0.3, createPixelMaterial("#454d59"));
      leg.position.set(bx, floorY + 0.21, zMax - 0.85);
      root.add(leg);
    }
    const bar = createWorldBox(1.5, 0.05, 0.05, createPixelMaterial("#7d8794"));
    bar.position.set(-0.2, floorY + 0.16, zMax - 0.35);
    root.add(bar);
    for (const bx of [-0.88, 0.48]) {
      const plate = createWorldBox(0.12, 0.44, 0.44, createPixelMaterial("#22262c"));
      plate.position.set(bx, floorY + 0.22, zMax - 0.35);
      root.add(plate);
    }
    const cooler = createWorldBox(0.62, 0.42, 0.4, createPixelMaterial("#e03428"));
    cooler.position.set(xMax - 0.7, floorY + 0.21, zMax - 0.6);
    root.add(cooler);
    const coolerLid = createWorldBox(0.66, 0.1, 0.44, createPixelMaterial("#f2f0e8"));
    coolerLid.position.set(xMax - 0.7, floorY + 0.47, zMax - 0.6);
    root.add(coolerLid);

    // Enclosed ground-floor room under the right half (refs show one)
    const roomW = 2.6;
    const roomD = d - 0.4;
    const roomH = stiltH - 0.18;
    const room = createWorldBox(roomW, roomH, roomD, wallMat);
    room.position.set(w * 0.5 - roomW * 0.5 + 0.3, roomH * 0.5, -0.2);
    root.add(room);
    const roomWin = createWindow({ width: 0.66, height: 0.8, hasAC: false });
    roomWin.position.set(w * 0.5 - 0.6, 1.35, roomD * 0.5 - 0.2);
    root.add(roomWin);
    const roomDoor = createFrontDoor({ doorColor: "#5d7a72", hasAwning: false });
    roomDoor.position.set(w * 0.5 - 1.7, 0, roomD * 0.5 - 0.2);
    root.add(roomDoor);

    // Lattice screen under the front-left of the deck
    const latticeMat = createPixelMaterial("#a88a68");
    const latW = 2.4;
    const latX = xMin + latW * 0.5 + 0.3;
    for (let i = 0; i < 7; i++) {
      for (const dir of [-1, 1]) {
        const slat = createWorldBox(0.07, stiltH * 1.18, 0.05, latticeMat);
        slat.position.set(latX - latW * 0.5 + i * (latW / 6), stiltH * 0.44, zMax - 0.55);
        slat.rotation.z = dir * 0.62;
        root.add(slat);
      }
    }

    // Basketball hoop mounted under the deck, right side
    const hoop = createBasketballHoop();
    hoop.position.set(xMax - 1.3, stiltH - 1.05, zMax - 0.5);
    root.add(hoop);

    if (f.roofVent) {
      const vent = createRoofVent();
      vent.position.set(-1.4, floorY + wallH + roofH * 0.72, -0.4);
      root.add(vent);
    }
  } else if (isBayou) {
    // Ref #3: Corrugated silver gable roof with rusty patches
    const mainRoof = createGableRoof({
      width: w,
      depth: d,
      ridgeHeight: roofH,
      overhangX: 0.32,
      overhangZ: 0.34,
      thickness: 0.14,
      roofMaterial: roofMat,
      trimMaterial: roofTrimMat,
      gableWallMaterial: wallMat,
      ridgeAxis: "x",
    });
    mainRoof.position.set(0, floorY + wallH, 0);
    root.add(mainRoof);

    // Secondary rusty-brown back-right addition (Ref #3)
    const addW = 2.0;
    const addD = d - 0.5;
    const addWall = createWorldBox(addW, wallH - 0.12, addD, wallMat);
    addWall.position.set(w * 0.5 + addW * 0.5 - 0.15, floorY + (wallH - 0.12) * 0.5, -0.15);
    root.add(addWall);

    const rustTex = createCorrugatedTexture(pal.rustPatch || "#9d5030", recipe.seed + 99);
    textures.push(rustTex);
    const addRoof = createGableRoof({
      width: addW + 0.3,
      depth: addD,
      ridgeHeight: roofH - 0.12,
      overhangX: 0.22,
      overhangZ: 0.25,
      thickness: 0.12,
      roofMaterial: createPixelMaterial(rustTex),
      trimMaterial: createPixelMaterial("#572c1b"),
      gableWallMaterial: wallMat,
      ridgeAxis: "x",
    });
    addRoof.position.set(w * 0.5 + addW * 0.5 - 0.15, floorY + wallH - 0.12, -0.15);
    root.add(addRoof);

    // AC unit on addition wall
    if (f.acUnit) {
      const acWin = createWindow({ width: 0.68, height: 0.74, hasAC: true });
      acWin.position.set(w * 0.5 + addW * 0.5, floorY + 1.05, addD * 0.5 - 0.15);
      root.add(acWin);
    }

    // Wrap-around slatted wooden deck railing (front +Z and left -X)
    const frontRail = createRailing({
      length: deckW - 0.2,
      height: 0.78,
      material: railMat,
      slatted: true,
    });
    frontRail.position.set(deckOffX, floorY, zMax);
    root.add(frontRail);

    const leftRail = createRailing({
      length: deckD - 0.2,
      height: 0.78,
      material: railMat,
      slatted: true,
    });
    leftRail.rotation.y = Math.PI / 2;
    leftRail.position.set(xMin, floorY, deckOffZ);
    root.add(leftRail);

    // Iconic basketball hoop mounted right on front deck railing (Ref #3!)
    const hoop = createBasketballHoop();
    hoop.position.set(0.2, floorY + 0.25, zMax + 0.08);
    root.add(hoop);

    // Satellite dish on deck corner
    const dish = createSatelliteDish();
    dish.position.set(xMax - 0.2, floorY + 0.72, zMax - 0.15);
    root.add(dish);

    // Cozy deck props on left wrap-around deck (patio chairs + potted plants)
    const chair = createLawnChair({ seatColor: "#c97b59", frameColor: "#8c5339" });
    chair.position.set(xMin + 0.65, floorY, 0.2);
    chair.rotation.y = 0.6;
    root.add(chair);

    const shrub1 = createPottedShrub();
    shrub1.position.set(xMin + 0.5, floorY, zMax - 0.45);
    root.add(shrub1);

    // Front wall windows & orange door
    const door = createFrontDoor({ doorColor: pal.door || "#d96b3b", hasAwning: false });
    door.position.set(w * 0.3, floorY, d * 0.5);
    root.add(door);

    for (const wx of [-w * 0.28, 0.02]) {
      const win = createWindow({ hasAC: false });
      win.position.set(wx, floorY + 1.15, d * 0.5);
      root.add(win);
    }

    // Roof vents
    if (f.roofVent) {
      const v1 = createRoofVent();
      v1.position.set(-0.6, floorY + wallH + roofH * 0.65, 0.55);
      root.add(v1);
      const v2 = createRoofVent();
      v2.position.set(1.2, floorY + wallH + roofH * 0.85, -0.35);
      root.add(v2);
    }

    // Wooden stairs descending from the right side of the front deck
    const bayouStairs = createStairs({
      width: 0.9,
      height: stiltH,
      depth: stiltH * 0.95,
      steps: Math.max(6, Math.round(stiltH / 0.27)),
      stepMaterial: deckMat,
      stringerMaterial: stiltMat,
    });
    bayouStairs.rotation.y = Math.PI / 2;
    bayouStairs.position.set(xMax + 0.12, 0, zMax - 0.55);
    root.add(bayouStairs);
  } else {
    // Ref #2: Coastal Stilt House with 4-sided Hip Roof
    const hipRoof = createHipRoof({
      width: w,
      depth: d,
      ridgeHeight: roofH,
      overhang: 0.32,
      fasciaHeight: 0.14,
      roofMaterial: roofMat,
      trimMaterial: roofTrimMat,
    });
    hipRoof.position.set(0, floorY + wallH, 0);
    root.add(hipRoof);

    // Roof skylight & vent pipe
    if (f.skylight) {
      const slopeAng = Math.atan2(roofH, (d + 0.64) * 0.5);
      const skyZ = 0.95;
      const skyY = floorY + wallH + 0.14 + roofH - skyZ * Math.tan(slopeAng) + 0.14;
      const sky = createSkylight({ width: 0.66, depth: 0.88 });
      sky.position.set(0.1, skyY, skyZ);
      sky.rotation.x = slopeAng;
      root.add(sky);
    }
    if (f.roofVent) {
      const vent = createRoofVent();
      vent.position.set(-0.6, floorY + wallH + roofH - 0.1, -0.3);
      root.add(vent);
    }

    // Front-right cantilevered brown wooden bump-out room with silver corrugated awning (Ref #2!)
    const bumpW = 1.55;
    const bumpH = wallH * 0.78;
    const bumpD = 1.15;
    const bumpWoodTex = createWoodPlankTexture(pal.bumpWood || "#a5693c", recipe.seed + 55);
    const bumpRoofTex = createCorrugatedTexture("#c9ced1", recipe.seed + 66);
    textures.push(bumpWoodTex, bumpRoofTex);

    const bumpBox = createWorldBox(bumpW, bumpH, bumpD, createPixelMaterial(bumpWoodTex));
    bumpBox.position.set(w * 0.22, floorY + bumpH * 0.5, d * 0.5 + bumpD * 0.45);
    root.add(bumpBox);

    // Grounded stilt posts supporting the front corners of the wooden bump-out room
    for (const bx of [w * 0.22 - bumpW * 0.42, w * 0.22 + bumpW * 0.42]) {
      const bPost = createWorldBox(0.16, stiltH + 0.12, 0.16, stiltMat);
      bPost.position.set(bx, (stiltH + 0.12) * 0.5, d * 0.5 + bumpD * 0.88);
      root.add(bPost);
    }

    const bumpRoof = createLeanToRoof({
      width: bumpW + 0.35,
      depth: bumpD + 0.35,
      slopeDrop: 0.28,
      thickness: 0.09,
      roofMaterial: createPixelMaterial(bumpRoofTex),
      trimMaterial: createPixelMaterial("#464d54"),
    });
    bumpRoof.position.set(w * 0.22, floorY + bumpH, d * 0.5 + bumpD * 0.5);
    root.add(bumpRoof);

    const bumpWin = createWindow({ width: 0.66, height: 0.66, hasAC: false });
    bumpWin.position.set(w * 0.22, floorY + bumpH * 0.52, d * 0.5 + bumpD * 0.95);
    root.add(bumpWin);

    // Front wall window with AC unit
    const frontWin = createWindow({ hasAC: f.acUnit });
    frontWin.position.set(-w * 0.24, floorY + 1.1, d * 0.5);
    root.add(frontWin);

    // Right wall window overlooking side deck
    const sideWin = createWindow({ hasAC: false });
    sideWin.position.set(w * 0.5, floorY + 1.1, 0.2);
    sideWin.rotation.y = Math.PI / 2;
    root.add(sideWin);

    // White railing on right deck + exterior wooden stairs descending to ground
    const deckRail = createRailing({
      length: deckD - 1.1,
      height: 0.72,
      material: railMat,
      slatted: false,
    });
    deckRail.rotation.y = Math.PI / 2;
    deckRail.position.set(xMax, floorY, -0.4);
    root.add(deckRail);

    const stairs = createStairs({
      width: 0.92,
      height: stiltH,
      depth: stiltH * 0.92,
      steps: Math.max(6, Math.round(stiltH / 0.28)),
      stepMaterial: deckMat,
      stringerMaterial: stiltMat,
    });
    stairs.position.set(xMax - 0.45, 0, zMax);
    root.add(stairs);
  }

  // =========================================================
  // 3. UNDER-STILT STORAGE CLUTTER (Barrels & Crates)
  // =========================================================
  const barrelA = createBarrel({ color: "#e6e5de" });
  barrelA.position.set(xMin + 0.5, 0, zMax - 0.15);
  root.add(barrelA);

  const barrelB = createBarrel({ color: "#1d6f6a" });
  barrelB.position.set(xMin + 1.15, 0, zMax - 0.1);
  root.add(barrelB);

  const crates = createCrateStack();
  crates.position.set(0.2, 0, zMax - 0.45);
  root.add(crates);

  // =========================================================
  // 4. YARD BASE
  // =========================================================
  if (f.yardBase) {
    const yardGroup = new THREE.Group();
    const grassTex = createGrassTexture("#6aa83f", recipe.seed + 77);
    const sandTex = createDrivewayTexture(isBayou ? "#e0c88a" : pickDrivewayColor(recipe.seed), recipe.seed + 88);
    textures.push(grassTex, sandTex);

    const grass = createWorldBox(16, 0.24, 15, createPixelMaterial(grassTex), 3.0);
    grass.position.set(0, -0.12, 0.5);
    grass.castShadow = false;
    yardGroup.add(grass);

    if (isBayou) {
      // Sandy yard pad + clothesline (Ref #3!)
      const sandPad = createWorldBox(9.5, 0.04, 7.2, createPixelMaterial(sandTex), 2.5);
      sandPad.position.set(0.8, 0.015, 2.2);
      sandPad.castShadow = false;
      sandPad.userData.isDriveway = true;
      yardGroup.add(sandPad);

      const clothesline = createClothesline();
      clothesline.position.set(1.2, 0, zMax + 2.1);
      clothesline.rotation.y = 0.25;
      yardGroup.add(clothesline);
    } else {
      // Driveway strip running past front of stilt house
      const road = createWorldBox(16, 0.04, 2.6, createPixelMaterial(sandTex), 2.5);
      road.position.set(0, 0.015, zMax + 2.4);
      road.castShadow = false;
      road.userData.isDriveway = true;
      yardGroup.add(road);
    }

    root.add(yardGroup);
  }

  return root;
}
