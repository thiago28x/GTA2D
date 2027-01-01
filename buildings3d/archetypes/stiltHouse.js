import * as THREE from "three";
import { addViceKeyWallDetail } from "../vice-key-building-looks.js";
import { getStiltHouseMetrics, jakeUpperSlider } from "../../shared/stilt-house-layout.js";
import { createVariationRng } from "../variations.js";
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
  shadeHex,
} from "../textures.js";
import {
  createGroundPad, createWorldBox,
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

// Follow the four-pixel boards in the existing wall tile. Keep wear on its
// own seed so a new paint chip never moves a chair or changes a prop roll.
function weatherSiding(texture, color, seed, vertical) {
  const ctx = texture.image.getContext("2d");
  const random = createVariationRng(seed + 913);
  const chip = shadeHex(color, .14);
  const grain = shadeHex(color, -.13, -.25);
  for (let i = 0; i < 8; i++) {
    const board = i * 4 + 1;
    const start = Math.floor(random() * 26);
    const length = 2 + Math.floor(random() * 5);
    ctx.fillStyle = grain;
    if (vertical) ctx.fillRect(board, start, 1, length);
    else ctx.fillRect(start, board, length, 1);
    ctx.fillStyle = chip;
    if (vertical) ctx.fillRect(board + 1, start + 1, 1, 2);
    else ctx.fillRect(start + 1, board + 1, 2, 1);
  }
}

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
  // Every copy rolls its own props: presence and colors vary by seed.
  const rng = createVariationRng((recipe.seed || 1) * 104729 + 7);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const chance = (p) => rng() < p;
  const propColors = ["#e0345a", "#1fa8b8", "#e0a81c", "#2e6b3e", "#6d3b8a", "#e4572e", "#2b4c7e", "#ef7aa8"];
  const woodTones = ["#9a6538", "#7c4c2c", "#b07a45", "#6d452c", "#8a5a34"];
  const isJake = cfg.variant === "jakeBlue";

  const stiltH = cfg.stiltHeight;
  const w = cfg.width;
  const d = cfg.depth;
  root.userData.supportSize = [w, d];
  const wallH = cfg.wallHeight;
  const roofH = cfg.roofHeight;
  // Detailed and named homes retain their authored roof and antenna anchors.
  const coastalProfile = !recipe.details?.roofAntenna && !recipe.npcProperty && !recipe.exteriorLook;
  const roofStyle = (recipe.seed >>> 0) % 3;

  const wallTex = isBayou || isJake
    ? createWoodPlankTexture(pal.wall, recipe.seed + 11)
    : createSidingTexture(pal.wall, recipe.seed + 11);
  weatherSiding(wallTex, pal.wall, recipe.seed, isBayou || isJake);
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
  const metrics = getStiltHouseMetrics(cfg);
  const { deckW, deckD, deckOffX, deckOffZ, xMin, xMax, zMin, zMax, floorY } = metrics;
  // Decor stays up on the facade, away from deck stairs and the ground parking.
  if (isBayou || isJake) addViceKeyWallDetail(root, recipe.exteriorLook, -w * .26, floorY + .44, d * .5);

  const deckSlab = createWorldBox(deckW, 0.22, deckD, deckMat, 1.8);
  deckSlab.position.set(deckOffX, stiltH, deckOffZ);
  root.add(deckSlab);

  // Corner & mid stilt posts
  const cols = isJake ? 4 : 3;
  const rows = isJake ? 3 : 2;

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
    // Move the parking bay's cross-brace to the matching rear posts.
    const braceZ = recipe.npcProperty?.id === "vk-jake-blue-stilt" && ix === cols - 2 ? zMin : zMax;
    for (const dir of [-1, 1]) {
      const brace = createWorldBox(braceLen, 0.08, 0.08, stiltMat);
      brace.position.set(cx, stiltH * 0.48, braceZ);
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

    if (coastalProfile) {
      // A raised, glazed ridge lantern over the living room. Leave the west
      // end clear for the existing vent. The skirt sinks into both slopes.
      const span = w * (.42 + roofStyle * .075);
      const x = w * .14, y = floorY + wallH + roofH;
      const sash = createWorldBox(span, 1.04, 1.34, createPixelMaterial("#365963"));
      sash.position.set(x, y + .12, 0);
      root.add(sash);
      for (let i = 0; i <= 4; i++) {
        const rib = createWorldBox(.09, .99, 1.40, railMat);
        rib.position.set(x + (i - 2) * (span - .06) / 4, y + .16, 0);
        root.add(rib);
      }
      const cap = createHipRoof({
        width: span, depth: 1.35, ridgeHeight: .43 + roofStyle * .08,
        overhang: .2, fasciaHeight: .1, roofMaterial: roofMat, trimMaterial: railMat,
      });
      cap.position.set(x, y + .62, 0);
      root.add(cap);
    }

    const shutterMat = createPixelMaterial(pal.shutter || "#9aa39b");
    const addShutterWindow = (x, y, z, ry = 0, hasAC = false) => {
      const win = createWindow({ width: 0.72, height: 0.92, hasAC });
      win.position.set(x, y, z);
      win.rotation.y = ry;
      root.add(win);
      for (const side of [-1, 1]) {
        const shutter = createWorldBox(0.24, 0.98, 0.06, shutterMat);
        const off = side * 0.52;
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
    const sliderAt = jakeUpperSlider(cfg);
    // Keep every shutter inside the facade and clear of the slider.
    const windowPitch = (sliderAt.x - .635 + w * .5) / 3;
    for (let i = 0; i < 3; i++) {
      addShutterWindow(-w * .5 + (i + .5) * windowPitch, floorY + 1.25, d * .5, 0, i === 1 && f.acUnit);
    }
    const slider = createWorldBox(1.15, 1.85, 0.09, createPixelMaterial("#31424e"));
    slider.position.set(sliderAt.x, floorY + 0.95, sliderAt.z);
    root.add(slider);
    const sliderFrame = createWorldBox(1.27, 0.1, 0.11, createPixelMaterial("#e8e4da"));
    sliderFrame.position.set(sliderAt.x, floorY + 1.92, sliderAt.z);
    root.add(sliderFrame);
    for (const dx of [-.59, 0, .59]) {
      const stile = createWorldBox(.065, 1.87, .11, sliderFrame.material);
      stile.position.set(sliderAt.x + dx, floorY + .935, sliderAt.z);
      root.add(stile);
    }
    // Side walls
    addShutterWindow(-w * 0.5, floorY + 1.25, 0.5, -Math.PI / 2);
    addShutterWindow(-w * 0.5, floorY + 1.25, -0.9, -Math.PI / 2);
    addShutterWindow(w * 0.5, floorY + 1.25, 0.4, Math.PI / 2);
    addShutterWindow(w * 0.5, floorY + 1.25, -1.0, Math.PI / 2, true);

    // Wrap deck railing: front (gap at the stairs), left and right
    const [frontStair, backStair] = metrics.stairs;
    const stairX = frontStair.openingX;
    const stairGapHalf = frontStair.width * 0.5 + 0.08;
    const railSeg = (len, x, z, ry = 0) => {
      if (len < 0.3) return;
      const rail = createRailing({ length: len, height: 0.82, material: railMat, slatted: true });
      rail.rotation.y = ry;
      rail.position.set(x, floorY, z);
      root.add(rail);
    };
    const frontLeftLen = stairX - stairGapHalf - xMin;
    railSeg(frontLeftLen, xMin + frontLeftLen * 0.5, zMax);
    const frontRightLen = xMax - (stairX + stairGapHalf);
    railSeg(frontRightLen, stairX + stairGapHalf + frontRightLen * 0.5, zMax);
    railSeg(deckD - 0.2, xMin, deckOffZ, Math.PI / 2);
    railSeg(deckD - 0.2, xMax, deckOffZ, Math.PI / 2);

    // Back deck railing, gap at the second (back) staircase
    const backStairX = backStair.openingX;
    const backLeftLen = backStairX - stairGapHalf - xMin;
    railSeg(backLeftLen, xMin + backLeftLen * 0.5, zMin);
    const backRightLen = xMax - (backStairX + stairGapHalf);
    railSeg(backRightLen, backStairX + stairGapHalf + backRightLen * 0.5, zMin);

    // Turn at each deck opening before descending alongside the railing.
    for (const stair of metrics.stairs) {
      const stairDepth = stair.depth;
      const handHalfW = stair.width / 2 + 0.04;
      const handLen = Math.hypot(stiltH, stairDepth);
      const handAng = Math.atan2(stiltH, stairDepth);
      const landingDepth = Math.abs(stair.outerZ - stair.edgeZ);
      const landingZ = (stair.edgeZ + stair.outerZ) / 2;
      const landing = createWorldBox(stair.width, 0.22, landingDepth, deckMat, 1.8);
      landing.position.set(stair.openingX, stiltH, landingZ);
      root.add(landing);
      railSeg(stair.width, stair.openingX, stair.outerZ);
      railSeg(landingDepth, stair.openingX - stair.dirX * stair.width / 2, landingZ, Math.PI / 2);

      const flight = new THREE.Group();
      flight.rotation.y = stair.rotY;
      flight.position.set(stair.x, 0, stair.z);
      root.add(flight);
      const steps = createStairs({
        width: stair.width,
        height: stiltH,
        depth: stairDepth,
        steps: Math.max(8, Math.round(stiltH / 0.27)),
        stepMaterial: deckMat,
        stringerMaterial: stiltMat,
      });
      flight.add(steps);
      for (const side of [-1, 1]) {
        const hand = createWorldBox(0.07, 0.09, handLen, railMat);
        hand.position.set(side * handHalfW, stiltH * 0.5 + 0.82, stairDepth * 0.5);
        hand.rotation.x = handAng;
        flight.add(hand);
        for (let i = 0; i <= 3; i++) {
          const t = i / 3;
          const post = createWorldBox(0.07, 0.82, 0.07, railMat);
          post.position.set(
            side * handHalfW,
            stiltH * (1 - t) + 0.41,
            0.1 + t * (stairDepth - 0.2)
          );
          flight.add(post);
        }
      }
    }

    // Satellite dish by the stair head (signature detail in the refs)
    const dish = createSatelliteDish();
    dish.position.set(stairX - 1.05, floorY + 0.55, zMax - 0.35);
    dish.userData.buildingProp = "dish";
    root.add(dish);

    // Front deck: one chair + cooler by the door
    const frontChair = createLawnChair({ seatColor: recipe.exteriorLook?.accent ?? "#3ec2b8", frameColor: "#e8e4da" });
    frontChair.position.set(xMin + 1.1, floorY, zMax - 0.85);
    frontChair.rotation.y = 0.4;
    frontChair.userData.buildingProp = "frontChair";
    root.add(frontChair);
    const cooler = createWorldBox(0.62, 0.42, 0.4, createPixelMaterial(recipe.exteriorLook?.accent ?? "#e03428"));
    cooler.position.set(xMax - 0.7, floorY + 0.21, zMax - 0.6);
    cooler.userData.buildingProp = "cooler";
    root.add(cooler);
    const coolerLid = createWorldBox(0.66, 0.1, 0.44, createPixelMaterial("#f2f0e8"));
    coolerLid.position.set(xMax - 0.7, floorY + 0.47, zMax - 0.6);
    coolerLid.userData.buildingProp = "cooler";
    root.add(coolerLid);

    // BACK DECK (the big one): patio table + umbrella, towel on the rail,
    // and the outdoor gym -- bench, squat rack, dumbbell rack.
    const backZ = zMin + 1.35;
    const tableTop = createWorldBox(1.5, 0.08, 0.95, createPixelMaterial("#e8e4da"));
    tableTop.position.set(-1.9, floorY + 0.74, backZ);
    tableTop.userData.buildingProp = "tableTop";
    root.add(tableTop);
    for (const tx of [-2.55, -1.25]) {
      for (const tz of [-0.36, 0.36]) {
        const leg = createWorldBox(0.07, 0.74, 0.07, createPixelMaterial("#9aa39b"));
        leg.position.set(tx, floorY + 0.37, backZ + tz);
        leg.userData.buildingProp = "tableTop";
        root.add(leg);
      }
    }
    const umbPole = createWorldBox(0.06, 1.9, 0.06, createPixelMaterial("#e8e4da"));
    umbPole.position.set(-1.9, floorY + 0.95, backZ);
    umbPole.userData.buildingProp = "tableTop";
    root.add(umbPole);
    const umbTop = new THREE.Mesh(
      new THREE.ConeGeometry(1.25, 0.48, 10),
      createPixelMaterial("#f2e39a")
    );
    umbTop.position.set(-1.9, floorY + 2.02, backZ);
    umbTop.castShadow = true;
    umbTop.userData.buildingProp = "tableTop";
    root.add(umbTop);
    const umbBand = new THREE.Mesh(
      new THREE.ConeGeometry(0.82, 0.34, 10),
      createPixelMaterial("#f6f2e4")
    );
    umbBand.position.set(-1.9, floorY + 2.12, backZ);
    umbBand.userData.buildingProp = "tableTop";
    root.add(umbBand);
    let chairIndex = 0;
    for (const [cx, cz, ry] of [[-2.75, backZ + 0.15, 1.2], [-1.05, backZ - 0.1, -1.4], [-1.9, backZ + 0.95, 3.1]]) {
      const chair = createLawnChair({ seatColor: "#cfd6da", frameColor: "#9aa39b" });
      chair.position.set(cx, floorY, cz);
      chair.rotation.y = ry;
      chair.userData.buildingProp = "chair:" + chairIndex++;
      root.add(chair);
    }
    const towel = createWorldBox(0.85, 0.72, 0.05, createPixelMaterial("#2ec8c0"));
    towel.position.set(0.4, floorY + 0.52, zMin - 0.05);
    towel.userData.buildingProp = "towel";
    root.add(towel);
    const towelStripe = createWorldBox(0.85, 0.16, 0.06, createPixelMaterial("#f2e39a"));
    towelStripe.position.set(0.4, floorY + 0.62, zMin - 0.05);
    towelStripe.userData.buildingProp = "towel";
    root.add(towelStripe);

    // Gym corner: squat rack with barbell, bench, dumbbell rack, mat
    const gymMat = createWorldBox(2.6, 0.04, 1.9, createPixelMaterial("#3a4048"));
    gymMat.position.set(2.2, floorY + 0.02, backZ);
    root.add(gymMat);
    const rackMat = createPixelMaterial("#454d59");
    for (const rx of [1.55, 2.85]) {
      const upright = createWorldBox(0.1, 1.85, 0.1, rackMat);
      upright.position.set(rx, floorY + 0.93, backZ - 0.55);
      root.add(upright);
      const foot = createWorldBox(0.12, 0.08, 0.85, rackMat);
      foot.position.set(rx, floorY + 0.04, backZ - 0.3);
      root.add(foot);
    }
    const rackBar = createWorldBox(1.9, 0.05, 0.05, createPixelMaterial("#7d8794"));
    rackBar.position.set(2.2, floorY + 1.72, backZ - 0.55);
    root.add(rackBar);
    for (const px of [1.38, 3.02]) {
      const plate = createWorldBox(0.13, 0.62, 0.62, createPixelMaterial("#22262c"));
      plate.position.set(px, floorY + 1.72, backZ - 0.55);
      root.add(plate);
    }
    const bench = createWorldBox(1.25, 0.12, 0.36, createPixelMaterial("#2c3138"));
    bench.position.set(2.2, floorY + 0.44, backZ + 0.35);
    root.add(bench);
    for (const bx of [1.75, 2.65]) {
      const leg = createWorldBox(0.09, 0.44, 0.32, rackMat);
      leg.position.set(bx, floorY + 0.22, backZ + 0.35);
      root.add(leg);
    }
    const dbRack = createWorldBox(1.3, 0.09, 0.42, rackMat);
    dbRack.position.set(3.55, floorY + 0.52, backZ + 0.55);
    root.add(dbRack);
    for (const rx of [3.0, 4.1]) {
      const leg = createWorldBox(0.08, 0.52, 0.36, rackMat);
      leg.position.set(rx, floorY + 0.26, backZ + 0.55);
      root.add(leg);
    }
    for (let i = 0; i < 4; i++) {
      const dx = 3.12 + i * 0.3;
      const handle = createWorldBox(0.05, 0.05, 0.34, createPixelMaterial("#7d8794"));
      handle.position.set(dx, floorY + 0.62, backZ + 0.55);
      root.add(handle);
      for (const dz of [-0.15, 0.15]) {
        const bell = createWorldBox(0.16, 0.2, 0.09, createPixelMaterial("#22262c"));
        bell.position.set(dx, floorY + 0.62, backZ + 0.55 + dz);
        root.add(bell);
      }
    }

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

    // Basketball hoop facing out from the left deck edge
    const hoop = createBasketballHoop();
    hoop.position.set(xMin - 0.125, stiltH - 1.05, (zMin + zMax) / 2);
    hoop.rotation.y = -Math.PI / 2;
    hoop.userData.buildingProp = "hoop";
    root.add(hoop);

    if (f.roofVent) {
      const vent = createRoofVent();
      vent.position.set(-1.4, floorY + wallH + roofH * 0.72, -0.4);
      vent.userData.buildingProp = "vent";
      root.add(vent);
    }
  } else if (isBayou) {
    // The front gable turns across the rusty wing, revealing the timber truss.
    const bayouRise = coastalProfile ? roofH * (1.03 + roofStyle * .12) : roofH;
    const mainRoof = createGableRoof({
      width: w,
      depth: d,
      ridgeHeight: bayouRise,
      overhangX: 0.32,
      overhangZ: 0.34,
      thickness: 0.14,
      roofMaterial: roofMat,
      trimMaterial: roofTrimMat,
      gableWallMaterial: wallMat,
      ridgeAxis: coastalProfile ? "z" : "x",
    });
    mainRoof.position.set(0, floorY + wallH, 0);
    root.add(mainRoof);

    if (coastalProfile) {
      const y = floorY + wallH;
      const tie = createWorldBox(w, .13, .14, stiltMat);
      tie.position.set(0, y, d * .5 + .04);
      root.add(tie);
      for (const side of [-1, 1]) {
        const run = w * .24, rise = bayouRise * .49;
        const strut = createWorldBox(Math.hypot(run, rise), .105, .10, railMat);
        strut.rotation.z = side * Math.atan2(rise, run);
        strut.position.set(side * run * .5, y + rise * .5, d * .5 + .06);
        root.add(strut);
      }
      const post = createWorldBox(.14, bayouRise, .13, stiltMat);
      post.position.set(0, y + bayouRise * .5, d * .5 + .045);
      root.add(post);
    }

    // Secondary rusty-brown back-right addition (Ref #3) — random prop,
    // present on ~60% of placed copies (see bayouAdditionForSeed).
    if (recipe.details?.bayouAddition !== false) {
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

    const backLeftLen = -w * 0.5 - xMin;
    if (backLeftLen > 0.3) {
      const backLeftRail = createRailing({
        length: backLeftLen,
        height: 0.78,
        material: railMat,
        slatted: true,
      });
      backLeftRail.position.set(xMin + backLeftLen * 0.5, floorY, zMin);
      root.add(backLeftRail);
    }

    // Iconic basketball hoop mounted right on front deck railing (Ref #3!)
    const hoop = createBasketballHoop();
    hoop.position.set(0.2, floorY + 0.25, zMax + 0.08);
    hoop.userData.buildingProp = "hoop";
    root.add(hoop);

    // Satellite dish on deck corner
    const dish = createSatelliteDish();
    dish.position.set(xMax - 0.15, floorY + 0.72, zMax - 0.12);
    dish.userData.buildingProp = "dish";
    root.add(dish);

    // Cozy deck props on left wrap-around deck (patio chairs + potted plants)
    if (chance(0.85)) {
      const chair = createLawnChair({ seatColor: pick(propColors), frameColor: pick(woodTones) });
      chair.position.set(xMin + 0.55, floorY, -0.35);
      chair.rotation.y = 0.6;
      chair.userData.buildingProp = "chair";
      root.add(chair);
    }

    if (chance(0.8)) {
      const shrub1 = createPottedShrub();
      shrub1.position.set(xMin + 0.42, floorY, zMax - 0.42);
      shrub1.userData.buildingProp = "shrub1";
      root.add(shrub1);
    }

    // Front wall windows & orange door
    const door = createFrontDoor({ doorColor: pal.door || "#d96b3b", hasAwning: false });
    door.position.set(w * 0.3, floorY, d * 0.5);
    root.add(door);

    for (const wx of [-w * 0.28, 0.02]) {
      const win = createWindow({ hasAC: false });
      win.position.set(wx, floorY + 1.15, d * 0.5);
      root.add(win);
    }

    // A scrap of the patched roof folded into a rain hood for both windows.
    const hoodW = w * .28 + 1.12;
    const hood = createWorldBox(hoodW, .065, .51, roofMat);
    hood.position.set(-w * .14, floorY + 1.76, d * .5 + .22);
    hood.rotation.x = .24;
    root.add(hood);
    const lip = createWorldBox(hoodW, .09, .05, stiltMat);
    lip.position.set(hood.position.x, hood.position.y - .09, hood.position.z + .24);
    root.add(lip);

    // Roof vents
    if (f.roofVent) {
      const v1 = createRoofVent();
      v1.position.set(-0.6, floorY + wallH + (coastalProfile ? bayouRise * (1 - 1.2 / w) : roofH * 0.65), 0.55);
      v1.userData.buildingProp = "v1";
      root.add(v1);
      const v2 = createRoofVent();
      v2.position.set(1.2, floorY + wallH + (coastalProfile ? bayouRise * (1 - 2.4 / w) : roofH * 0.85), -0.35);
      v2.userData.buildingProp = "v2";
      root.add(v2);
    }

    // Wooden stairs descending from the right side of the front deck
    const [bayouStair] = metrics.stairs;
    const bayouStairs = createStairs({
      width: bayouStair.width,
      height: stiltH,
      depth: bayouStair.depth,
      steps: Math.max(6, Math.round(stiltH / 0.27)),
      stepMaterial: deckMat,
      stringerMaterial: stiltMat,
    });
    bayouStairs.rotation.y = bayouStair.rotY;
    bayouStairs.position.set(bayouStair.x, 0, bayouStair.z);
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
      const slopeAng = Math.atan2(roofH, (Math.min(w, d) + .64) * .5);
      const skyZ = 0.95;
      // Seat the frame into the front hip plane, including north-south ridges.
      const skyY = floorY + wallH + .14 + (d * .5 + .32 - skyZ) * Math.tan(slopeAng) + .035;
      const sky = createSkylight({ width: 0.66, depth: 0.88 });
      sky.position.set(0.1, skyY, skyZ);
      sky.rotation.x = slopeAng;
      sky.userData.buildingProp = "sky";
      root.add(sky);
    }
    if (f.roofVent) {
      const vent = createRoofVent();
      vent.position.set(-0.6, floorY + wallH + roofH - 0.1, -0.3);
      vent.userData.buildingProp = "vent";
      root.add(vent);
    }

    // Front-right cantilevered brown wooden bump-out room with silver corrugated awning (Ref #2!)
    const bumpW = 1.55;
    const bumpH = wallH * (coastalProfile ? 1.04 + roofStyle * .08 : .78);
    const bumpD = 1.15;
    const bumpWoodTex = createWoodPlankTexture(pal.bumpWood || "#a5693c", recipe.seed + 55);
    const bumpRoofTex = createCorrugatedTexture("#c9ced1", recipe.seed + 66);
    textures.push(bumpWoodTex, bumpRoofTex);

    const bumpMat = createPixelMaterial(bumpWoodTex);
    const bumpBox = createWorldBox(bumpW, bumpH, bumpD, bumpMat);
    bumpBox.position.set(w * 0.22, floorY + bumpH * 0.5, d * 0.5 + bumpD * 0.45);
    root.add(bumpBox);

    // Grounded stilt posts supporting the front corners of the wooden bump-out room
    for (const bx of [w * 0.22 - bumpW * 0.42, w * 0.22 + bumpW * 0.42]) {
      const bPost = createWorldBox(0.16, stiltH + 0.12, 0.16, stiltMat);
      bPost.position.set(bx, (stiltH + 0.12) * 0.5, d * 0.5 + bumpD * 0.88);
      root.add(bPost);
    }

    // Carry the projecting window bay up through the eave as a lookout.
    const bumpRoof = coastalProfile ? createHipRoof({
      width: bumpW, depth: bumpD, ridgeHeight: .72 + roofStyle * .11,
      overhang: .16, fasciaHeight: .11, roofMaterial: createPixelMaterial(bumpRoofTex),
      trimMaterial: railMat,
    }) : createLeanToRoof({
      width: bumpW + 0.35,
      depth: bumpD + 0.35,
      slopeDrop: 0.28,
      thickness: 0.09,
      roofMaterial: createPixelMaterial(bumpRoofTex),
      trimMaterial: createPixelMaterial("#464d54"),
      // Close the open triangles between bump walls and the sloped slab.
      fillMaterial: bumpMat,
      fillWidth: bumpW,
    });
    bumpRoof.position.set(w * 0.22, floorY + bumpH, d * 0.5 + bumpD * 0.5);
    root.add(bumpRoof);
    if (coastalProfile) {
      const sill = createWorldBox(bumpW + .09, .09, bumpD + .08, railMat);
      sill.position.set(w * .22, floorY + bumpH * .52 - .43, d * .5 + bumpD * .45);
      root.add(sill);
      for (const side of [-1, 1]) {
        const jamb = createWorldBox(.1, bumpH, .1, railMat);
        jamb.position.set(w * .22 + side * (bumpW - .06) / 2, floorY + bumpH / 2, d * .5 + bumpD * .95);
        root.add(jamb);
      }
    }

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
      length: deckD - 0.24,
      height: 0.72,
      material: railMat,
      slatted: false,
    });
    deckRail.rotation.y = Math.PI / 2;
    deckRail.position.set(xMax, floorY, deckOffZ);
    root.add(deckRail);

    const backRightLen = xMax - w * 0.5;
    if (backRightLen > 0.3) {
      const backRightRail = createRailing({
        length: backRightLen,
        height: 0.72,
        material: railMat,
        slatted: false,
      });
      backRightRail.position.set(w * 0.5 + backRightLen * 0.5, floorY, zMin);
      root.add(backRightRail);
    }

    const [coastalStair] = metrics.stairs;
    const stairs = createStairs({
      width: coastalStair.width,
      height: stiltH,
      depth: coastalStair.depth,
      steps: Math.max(6, Math.round(stiltH / 0.28)),
      stepMaterial: deckMat,
      stringerMaterial: stiltMat,
    });
    stairs.position.set(coastalStair.x, 0, coastalStair.z);
    root.add(stairs);
  }

  // =========================================================
  // 3. UNDER-STILT STORAGE CLUTTER (Barrels & Crates)
  // =========================================================
  const barrelColors = ["#e6e5de", "#1d6f6a", "#b03030", "#2b4c7e", "#c98f10", "#3a3f44"];
  if (chance(0.85)) {
    const barrelA = createBarrel({ color: pick(barrelColors) });
    barrelA.position.set(xMin + 0.5, 0, zMax - 0.15);
    barrelA.userData.buildingProp = "barrelA";
    root.add(barrelA);
  }

  if (chance(0.85)) {
    const barrelB = createBarrel({ color: pick(barrelColors) });
    barrelB.position.set(xMin + 1.15, 0, zMax - 0.1);
    barrelB.userData.buildingProp = "barrelB";
    root.add(barrelB);
  }

  if (chance(0.85)) {
    const crates = createCrateStack({ colorA: pick(woodTones), colorB: pick(woodTones) });
    crates.position.set(0.2, 0, zMax - 0.45);
    crates.userData.buildingProp = "crates";
    root.add(crates);
  }

  // =========================================================
  // 4. YARD BASE
  // =========================================================
  if (f.yardBase || recipe.details?.yardProps) {
    const yardGroup = new THREE.Group();
    if (f.yardBase) {
      const grassTex = createGrassTexture("#6aa83f", recipe.seed + 77);
      const sandTex = createDrivewayTexture(isBayou ? "#e0c88a" : pickDrivewayColor(recipe.seed), recipe.seed + 88);
      textures.push(grassTex, sandTex);

      const grass = createGroundPad(16, 0.24, 15, createPixelMaterial(grassTex), 3.0);
      grass.userData.lawn = true;
      grass.position.set(0, -0.12, 0.5);
      grass.castShadow = false;
      yardGroup.add(grass);

      if (isBayou) {
        // Sandy yard pad (Ref #3!)
        const sandPad = createGroundPad(9.5, 0.04, 7.2, createPixelMaterial(sandTex), 2.5);
        sandPad.position.set(0.8, 0.015, 2.2);
        sandPad.castShadow = false;
        sandPad.userData.sand = true;
        yardGroup.add(sandPad);
      } else {
        // Driveway strip running past front of stilt house
        const road = createGroundPad(16, 0.04, 2.6, createPixelMaterial(sandTex), 2.5);
        road.position.set(0, 0.015, zMax + 2.4);
        road.castShadow = false;
        road.userData.isDriveway = true;
        yardGroup.add(road);
      }
    }

    if (isBayou) {
      if (chance(0.85)) {
        const clothesline = createClothesline();
        clothesline.position.set(1.2, 0, zMax + 2.1);
        clothesline.rotation.y = 0.25;
        clothesline.userData.buildingProp = "clothesline";
        yardGroup.add(clothesline);
      }
    }

    root.add(yardGroup);
  }

  return root;
}
