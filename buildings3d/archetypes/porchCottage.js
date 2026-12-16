import * as THREE from "three";
import {
  createSidingTexture,
  createShingleTexture,
  createCorrugatedTexture,
  createWoodPlankTexture,
  createBrickTexture,
  createGrassTexture,
  createDrivewayTexture,
  pickDrivewayColor,
  createPixelMaterial,
} from "../textures.js";
import { createGroundPad, createWorldBox, createGableRoof, createLeanToRoof, createRailing } from "../geometry.js";
import {
  createWindow,
  createFrontDoor,
  createRoofVent,
  createSatelliteDish,
  createCrateStack,
  createPicketFence,
  createStreetlight,
} from "../props.js";

/**
 * Archetype: Porch Cottage & Brick-Chimney Farmhouse (References #1 & #4)
 * - variant "recessedPorch": Ref #1 Front-Porch Cottage (blue siding, grey gable roof,
 *   recessed wooden porch, pink window awning, AC unit, picket fence, utility pole)
 * - variant "farmhouse": Ref #4 Brick-Chimney Farmhouse (salmon siding, dark green corrugated
 *   gable roof, silver lean-to porch with white railings, tall brick side chimney, satellite dish)
 */
export function buildPorchCottage(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const f = recipe.features;
  const cfg = recipe.cottage;
  const isFarmhouse = cfg.variant === "farmhouse";

  const wallTex = createSidingTexture(pal.wall, recipe.seed + 11);
  const roofTex =
    recipe.roofStyle === "corrugated"
      ? createCorrugatedTexture(pal.roof, recipe.seed + 22)
      : createShingleTexture(pal.roof, recipe.seed + 22);
  const porchFloorTex = createWoodPlankTexture(pal.porchWood || "#a5693c", recipe.seed + 33);
  textures.push(wallTex, roofTex, porchFloorTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const roofTrimMat = createPixelMaterial(pal.roofTrim);
  const porchFloorMat = createPixelMaterial(porchFloorTex);
  const railMat = createPixelMaterial(pal.railColor || "#7d4c2c");
  const foundationMat = createPixelMaterial(pal.foundation || "#585250");

  const w = cfg.width;
  const d = cfg.depth;
  root.userData.fitFoundation = true;
  root.userData.supportSize = [w, d];
  const wallH = cfg.wallHeight;
  const roofH = cfg.roofHeight;
  const slabH = 0.16;

  // Main house body
  const slab = createWorldBox(w + 0.1, slabH, d + 0.1, foundationMat);
  slab.position.y = slabH * 0.5;
  slab.userData.footing = "slab";
  root.add(slab);

  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.y = slabH + wallH * 0.5;
  root.add(walls);

  // Gable roof (ridge runs along X so front porch faces +Z down-left, gable end faces +X down-right)
  const mainRoof = createGableRoof({
    width: w,
    depth: d + (isFarmhouse ? 0 : cfg.porchDepth),
    ridgeHeight: roofH,
    overhangX: 0.34,
    overhangZ: 0.32,
    thickness: 0.14,
    roofMaterial: roofMat,
    trimMaterial: roofTrimMat,
    gableWallMaterial: wallMat,
    ridgeAxis: "x",
  });
  mainRoof.position.set(0, slabH + wallH, isFarmhouse ? 0 : cfg.porchDepth * 0.5);
  root.add(mainRoof);

  // =========================================================
  // PORCH (+Z front face)
  // =========================================================
  const pDepth = cfg.porchDepth;
  const porchZ = d * 0.5 + pDepth * 0.5;

  // Wooden porch deck
  const deck = createWorldBox(w, 0.18, pDepth, porchFloorMat, 1.5);
  deck.position.set(0, 0.09, porchZ);
  deck.userData.footing = "slab";
  root.add(deck);

  // Porch posts along +Z front edge
  const postY = isFarmhouse ? wallH - 0.36 : wallH;
  const postXs = [-w * 0.46, -w * 0.05, w * 0.46];
  for (const px of postXs) {
    const post = createWorldBox(0.15, postY, 0.15, railMat);
    post.position.set(px, 0.18 + postY * 0.5, d * 0.5 + pDepth - 0.1);
    root.add(post);
  }

  // Porch railing on right half of porch (leaving left opening for front step)
  const rightRailLen = w * 0.5;
  const frontRail = createRailing({
    length: rightRailLen,
    height: 0.72,
    material: railMat,
    slatted: !isFarmhouse,
  });
  frontRail.position.set(w * 0.21, 0.18, d * 0.5 + pDepth - 0.1);
  root.add(frontRail);

  const sideRailR = createRailing({
    length: pDepth - 0.12,
    height: 0.72,
    material: railMat,
    slatted: !isFarmhouse,
  });
  sideRailR.rotation.y = Math.PI / 2;
  sideRailR.position.set(w * 0.46, 0.18, porchZ);
  root.add(sideRailR);

  // Front concrete step mat
  const stepMat = createWorldBox(1.15, 0.1, 0.52, createPixelMaterial("#dcd3be"));
  stepMat.position.set(-w * 0.26, 0.05, d * 0.5 + pDepth + 0.26);
  stepMat.userData.footing = "slab";
  root.add(stepMat);

  // Lean-to silver corrugated porch roof for Farmhouse (Ref #4)
  if (isFarmhouse) {
    const porchRoofTex = createCorrugatedTexture(pal.porchRoof || "#c4c8c9", recipe.seed + 44);
    textures.push(porchRoofTex);
    const porchRoof = createLeanToRoof({
      width: w + 0.45,
      depth: pDepth + 0.38,
      slopeDrop: 0.42,
      thickness: 0.1,
      roofMaterial: createPixelMaterial(porchRoofTex),
      trimMaterial: createPixelMaterial(pal.railColor || "#e4e6e8"),
    });
    porchRoof.position.set(0, slabH + wallH - 0.42, porchZ + 0.14);
    root.add(porchRoof);
  }

  // Front door + porch window on +Z wall
  const door = createFrontDoor({
    doorColor: pal.door,
    hasAwning: false,
  });
  door.position.set(-w * 0.24, slabH, d * 0.5);
  root.add(door);

  const porchWin = createWindow({ hasAC: false });
  porchWin.position.set(w * 0.22, slabH + 1.15, d * 0.5);
  root.add(porchWin);

  // =========================================================
  // SIDE WALLS (+X right gable & -X left gable)
  // =========================================================
  if (isFarmhouse) {
    // Two windows flanking the tall external brick chimney on +X wall (Ref #4)
    const winA = createWindow({ width: 0.76, height: 0.84, hasAC: false });
    winA.position.set(w * 0.5, slabH + 1.15, d * 0.28);
    winA.rotation.y = Math.PI / 2;
    root.add(winA);

    const winB = createWindow({ width: 0.72, height: 0.8, hasAC: false });
    winB.position.set(w * 0.5, slabH + 1.15, -d * 0.28);
    winB.rotation.y = Math.PI / 2;
    root.add(winB);

    if (f.chimney) {
      const brickTex = createBrickTexture(pal.chimney || "#a84b39", recipe.seed + 55);
      textures.push(brickTex);
      const brickMat = createPixelMaterial(brickTex);

      // Wide chimney base rising from ground up past roof
      const chimBase = createWorldBox(0.72, wallH + 0.4, 1.05, brickMat);
      chimBase.position.set(w * 0.5 + 0.28, (wallH + 0.4) * 0.5, 0.05);
      root.add(chimBase);

      const chimShaft = createWorldBox(0.56, roofH + 1.25, 0.68, brickMat);
      chimShaft.position.set(w * 0.5 + 0.2, wallH + (roofH + 1.25) * 0.5, 0.05);
      root.add(chimShaft);

      const chimCap = createWorldBox(0.66, 0.14, 0.78, createPixelMaterial("#dcd8cc"));
      chimCap.position.set(w * 0.5 + 0.2, wallH + roofH + 1.28, 0.05);
      root.add(chimCap);
    }

    // Stacked firewood/crates along front-right corner (Ref #4)
    const crates = createCrateStack({ colorA: "#7c4c2c", colorB: "#5c351e" });
    crates.position.set(w * 0.5 + 0.45, 0, d * 0.5 + pDepth * 0.35);
    crates.userData.groundY = crates.position.y;
    root.add(crates);
  } else {
    // Ref #1: Centered 4-pane window with AC unit on +X gable wall
    const gableWin = createWindow({ hasAC: f.acUnit });
    gableWin.position.set(w * 0.5, slabH + 1.15, 0.15);
    gableWin.rotation.y = Math.PI / 2;
    root.add(gableWin);

    // Left wall (-X) window + bright pink fabric awning (Ref #1 signature detail!)
    const leftWin = createWindow({ hasAC: false });
    leftWin.position.set(-w * 0.5, slabH + 1.15, 0.1);
    leftWin.rotation.y = -Math.PI / 2;
    root.add(leftWin);

    if (f.doorAwning) {
      const awning = createLeanToRoof({
        width: 1.55,
        depth: 0.85,
        slopeDrop: 0.38,
        thickness: 0.08,
        roofMaterial: createPixelMaterial(pal.awning || "#e5567b"),
        trimMaterial: createPixelMaterial("#a83454"),
      });
      awning.rotation.y = -Math.PI / 2;
      awning.position.set(-w * 0.5 - 0.42, slabH + 1.65, 0.1);
      root.add(awning);
    }
  }

  // Roof details
  if (f.roofVent) {
    const vent = createRoofVent();
    vent.position.set(w * 0.28, slabH + wallH + roofH * 0.55, 0.55);
    root.add(vent);
  }
  if (f.tvAntenna || isFarmhouse) {
    const dish = createSatelliteDish();
    dish.position.set(-w * 0.15, slabH + wallH + roofH + 0.04, -0.15);
    root.add(dish);
  }

  // Yard base
  if (f.yardBase) {
    const yardGroup = new THREE.Group();
    const grassTex = createGrassTexture("#6aa83f", recipe.seed + 77);
    const driveTex = createDrivewayTexture(pickDrivewayColor(recipe.seed), recipe.seed + 88);
    textures.push(grassTex, driveTex);

    const grass = createGroundPad(15, 0.24, 14, createPixelMaterial(grassTex), 3.0);
    grass.userData.lawn = true;
    grass.position.set(0, -0.12, 0.4);
    grass.castShadow = false;
    yardGroup.add(grass);

    // Side driveway strip
    const drive = createGroundPad(3.4, 0.04, 11, createPixelMaterial(driveTex), 2.0);
    drive.position.set(-w * 0.5 - 2.3, 0.015, 0.5);
    drive.castShadow = false;
    drive.userData.isDriveway = true;
    yardGroup.add(drive);

    if (!isFarmhouse) {
      // Wooden picket fence with clean entrance gap & utility pole/streetlight (Ref #1)
      const fenceL = createPicketFence(1.7);
      fenceL.position.set(-w * 0.48, 0, d * 0.5 + pDepth + 1.85);
      yardGroup.add(fenceL);

      const fenceR = createPicketFence(2.3);
      fenceR.position.set(w * 0.25, 0, d * 0.5 + pDepth + 1.85);
      yardGroup.add(fenceR);

      const pole = createStreetlight("#6d452c");
      pole.position.set(-w * 0.5 - 0.65, 0, d * 0.5 + pDepth + 0.5);
      pole.rotation.y = Math.PI;
      yardGroup.add(pole);
    }

    yardGroup.userData.groundY = yardGroup.position.y;
    root.add(yardGroup);
  }

  return root;
}
