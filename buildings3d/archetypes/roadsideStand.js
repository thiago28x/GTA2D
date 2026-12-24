import * as THREE from "three";
import { addViceKeyWallDetail } from "../vice-key-building-looks.js";
import {
  createSidingTexture,
  createCorrugatedTexture,
  createGrassTexture,
  createDrivewayTexture,
  pickDrivewayColor,
  createPixelMaterial,
} from "../textures.js";
import { createGroundPad, createWorldBox, createGableRoof, createLeanToRoof } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";
import { hasEnterableSign } from "../../shared/interiors.js";
import { BAIT_PERSONNEL_DOOR } from "../../shared/service-exterior-entries.js";
import {
  createWindow,
  createFrontDoor,
  createRooftopSign,
  createPicnicTable,
  createLawnChair,
  createCrateStack,
  createBarrel,
  createTrashCan,
  createStreetlight,
  createPicketFence,
  createGlowMaterial,
  createNeonMaterial,
  createBulbMaterial,
  addNeonStrip,
  addBulbRow,
} from "../props.js";

const STAND_NEON = {
  HONEY: "#ffb020", FRUIT: "#2ee66b", FISH: "#22d3ee", BAIT: "#2dd4bf",
  TACOS: "#ff5a2e", JUICE: "#ff2e88",
};

/**
 * Archetype: Roadside Market Kiosk / Stand (References #5 "HONEY" & #7 "FRUIT")
 */
export function buildRoadsideStand(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const f = recipe.features;
  const cfg = recipe.stand;

  const w = cfg.width;
  const d = cfg.depth;
  root.userData.fitFoundation = true;
  root.userData.supportSize = [w, d];
  const wallH = cfg.wallHeight;
  const roofH = cfg.roofHeight + (recipe.shopMassing?.roof ?? 0);
  const slabH = 0.14;

  const wallTex = createSidingTexture(pal.wall, recipe.seed + 11);
  const roofTex = createCorrugatedTexture(pal.roof, recipe.seed + 22);
  textures.push(wallTex, roofTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const roofTrimMat = createPixelMaterial(pal.roofTrim);
  const foundationMat = createPixelMaterial(pal.foundation || "#7f868d");

  // 1. KIOSK BODY & ROOF
  const slab = createWorldBox(w + 0.14, slabH, d + 0.14, foundationMat);
  slab.position.y = slabH * 0.5;
  slab.userData.footing = "slab";
  root.add(slab);

  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.y = slabH + wallH * 0.5;
  root.add(walls);

  const neonColor = cfg.neon || STAND_NEON[cfg.signText] || "#ffd34d";
  const neonMat = createNeonMaterial(neonColor);
  const bulbMat = createBulbMaterial("#ffd9a0");

  // Counter opening + counter ledge on front (+Z) face. The opening
  // glows warm at night like a lit interior.
  const counterHole = createWorldBox(
    w * 0.72, 0.76, 0.08,
    createGlowMaterial("#232933", { emissive: "#ffb45e", intensity: 0.6 })
  );
  counterHole.position.set(0, slabH + wallH * 0.62, d * 0.5 + 0.02);
  root.add(counterHole);

  const counterLedge = createWorldBox(w * 0.82, 0.1, 0.28, createPixelMaterial("#d9d4c7"));
  counterLedge.position.set(0, slabH + wallH * 0.38, d * 0.5 + 0.12);
  root.add(counterLedge);
  addViceKeyWallDetail(root, recipe.exteriorLook, w * -.26, slabH + wallH * .23, d * .5);

  // Main gable roof (ridge along X so sign & counter face +Z down-left)
  const mainRoof = createGableRoof({
    width: w,
    depth: d,
    ridgeHeight: roofH,
    overhangX: 0.3,
    overhangZ: 0.36,
    thickness: 0.13,
    roofMaterial: roofMat,
    trimMaterial: roofTrimMat,
    gableWallMaterial: wallMat,
    ridgeAxis: "x",
  });
  mainRoof.position.y = slabH + wallH;
  root.add(mainRoof);

  // Bold colored front awning/canopy extending off the front eave (orange for HONEY, red for FRUIT)
  if (f.doorAwning) {
    const awning = createLeanToRoof({
      width: w + 0.58,
      depth: 0.85,
      slopeDrop: 0.42,
      thickness: 0.08,
      roofMaterial: createPixelMaterial(pal.awning),
      trimMaterial: createPixelMaterial(pal.awningTrim || pal.awning),
    });
    awning.position.set(0, slabH + wallH - 0.32, d * 0.5 + 0.52);
    awning.userData.buildingProp = "awning";
    root.add(awning);
    // Neon edge + bulb row under the awning front.
    addNeonStrip(root, neonMat, w + 0.62, 0.055, 0.055, 0, slabH + wallH - 0.5, d * 0.5 + 0.97);
    addBulbRow(
      root, bulbMat,
      [-w / 2 - 0.1, slabH + wallH - 0.64, d * 0.5 + 0.95],
      [w / 2 + 0.1, slabH + wallH - 0.64, d * 0.5 + 0.95],
      Math.round(w / 0.4), { r: 0.05 }
    );
  }
  // Bulbs over the counter opening.
  addBulbRow(
    root, bulbMat,
    [-w * 0.34, slabH + wallH * 0.62 + 0.48, d * 0.5 + 0.1],
    [w * 0.34, slabH + wallH * 0.62 + 0.48, d * 0.5 + 0.1],
    Math.max(5, Math.round(w / 0.45)), { r: 0.045 }
  );

  // Only enterable stands (or forced signs) get a rooftop billboard so repeated
  // filler kiosks don't plaster duplicate labels across the same neighborhood.
  if (cfg.forceSign || hasEnterableSign(cfg.signText)) {
    const defaultText = cfg.signText || "HONEY";
    const text = recipe.shopSignText ?? defaultText;
    root.userData.shopSign = { text, defaultText };
    const sign = createRooftopSign({
      text,
      width: Math.min(w * 0.86, 2.95),
      height: 0.94,
      bgColor: pal.signBg,
      textColor: pal.signText,
      borderColor: pal.signBorder,
      neonColor,
    });
    sign.group.position.set(0, slabH + wallH + roofH + 0.04, 0.05);
    root.add(sign.group);
  }

  // The Sundial-model counter is a walk-up window, not an entrance.
  // Add a real side door, preserving counter access and the loading bays.
  if(cfg.serviceEntrance===true) {
    const door=createFrontDoor({width:.92,height:1.85,doorColor:"#486b64",frameColor:"#e8e1cd",hasAwning:false});
    door.rotation.y=BAIT_PERSONNEL_DOOR.yaw;
    door.position.set(-w/2,slabH,BAIT_PERSONNEL_DOOR.z);
    root.add(door);
    const lamp=createWorldBox(.13,.10,.48,bulbMat);
    lamp.position.set(-w/2-.08,slabH+1.78,BAIT_PERSONNEL_DOOR.z+.72);
    root.add(lamp);
    // Small gable nameplate rather than a second large billboard.
    const sign=createSignPanel("BAIT",1.10,.25,{bgColor:"#324a4e",textColor:"#e9e2c5",depth:.04});
    sign.rotation.y=BAIT_PERSONNEL_DOOR.yaw;
    sign.position.set(-w/2-.12,slabH+wallH-.035,BAIT_PERSONNEL_DOOR.z);
    root.add(sign);
  }

  // Side window + wooden crate awning on +X side
  const sideWin = createWindow({ width: 0.72, height: 0.72, hasAC: false });
  sideWin.position.set(w * 0.5, slabH + 1.15, -0.15);
  sideWin.rotation.y = Math.PI / 2;
  root.add(sideWin);

  const sideAwning = createLeanToRoof({
    width: 1.55,
    depth: 0.72,
    slopeDrop: 0.28,
    thickness: 0.08,
    roofMaterial: createPixelMaterial("#9e6b3f"),
    trimMaterial: createPixelMaterial("#614025"),
  });
  sideAwning.rotation.y = Math.PI / 2;
  sideAwning.position.set(w * 0.5 + 0.34, slabH + 1.38, 0.25);
  sideAwning.userData.buildingProp = "sideAwning";
  root.add(sideAwning);

  // Stacked produce crates & barrels beside kiosk
  const crates = createCrateStack();
  crates.position.set(w * 0.5 + 0.38, 0, 0.15);
  crates.userData.groundY = crates.position.y;
  crates.userData.buildingProp = "crates";
  root.add(crates);

  const barrel = createBarrel({ color: "#e6e4dc" });
  barrel.position.set(w * 0.5 + 0.38, 0, 0.95);
  barrel.userData.groundY = barrel.position.y;
  barrel.userData.buildingProp = "barrel";
  root.add(barrel);

  // 2. PARKING LOT, PICNIC TABLE, LAWN CHAIR, TRASH CAN & STREETLIGHT
  if (f.yardBase) {
    const yardGroup = new THREE.Group();
    const grassTex = createGrassTexture("#6aa83f", recipe.seed + 77);
    const lotTex = createDrivewayTexture(pickDrivewayColor(recipe.seed), recipe.seed + 88);
    textures.push(grassTex, lotTex);

    const grass = createGroundPad(16, 0.24, 15, createPixelMaterial(grassTex), 3.0);
    grass.userData.lawn = true;
    grass.position.set(-1.0, -0.12, 1.4);
    grass.castShadow = false;
    yardGroup.add(grass);

    // Paved tan parking lot in front & left of stand
    const lotW = 8.4;
    const lotD = 7.4;
    const lotX = -1.6;
    const lotZ = 3.2;
    const lot = createGroundPad(lotW, 0.04, lotD, createPixelMaterial(lotTex), 2.5);
    lot.position.set(lotX, 0.015, lotZ);
    lot.castShadow = false;
    lot.userData.parking = true;
    yardGroup.add(lot);

    // Painted white parking stall stripes
    const stripeMat = createPixelMaterial("#eae6da");
    for (const sx of [-4.2, -2.2]) {
      const stripe = createGroundPad(0.14, 0.05, 2.7, stripeMat);
      stripe.position.set(sx, 0.02, 1.2);
      stripe.castShadow = false;
      yardGroup.add(stripe);
    }

    // Asphalt road strip along the front edge
    const road = createGroundPad(16, 0.05, 2.3, createPixelMaterial("#4a4e57"));
    road.position.set(-1.0, 0.02, 7.6);
    road.castShadow = false;
    road.userData.isDriveway = true;
    yardGroup.add(road);

    const roadLine = createGroundPad(15, 0.06, 0.14, stripeMat);
    roadLine.position.set(-1.0, 0.025, 6.65);
    roadLine.castShadow = false;
    roadLine.userData.isDriveway = true;
    yardGroup.add(roadLine);

    // Picnic table in front of kiosk
    const picnic = createPicnicTable();
    picnic.position.set(0.3, 0, d * 0.5 + 2.35);
    picnic.rotation.y = 0.05;
    picnic.userData.buildingProp = "picnic";
    yardGroup.add(picnic);

    // Lawn chair in parking lot
    const chair = createLawnChair({
      seatColor: pal.chairSeat || "#e8eaec",
      frameColor: "#eef0f2",
    });
    chair.position.set(-1.8, 0, d * 0.5 + 1.9);
    chair.rotation.y = 0.6;
    chair.userData.buildingProp = "chair";
    yardGroup.add(chair);

    // Trash can near street corner
    const trash = createTrashCan();
    trash.position.set(-5.3, 0, 5.4);
    trash.userData.buildingProp = "trash";
    yardGroup.add(trash);

    // Picket fence or streetlight on right corner
    if (cfg.hasStreetlight) {
      const light = createStreetlight();
      light.position.set(3.4, 0, 5.8);
      light.rotation.y = Math.PI;
      light.userData.buildingProp = "light";
      yardGroup.add(light);
    } else {
      const fence = createPicketFence(3.0);
      fence.position.set(3.2, 0, 4.6);
      fence.rotation.y = Math.PI / 2;
      fence.userData.buildingProp = "fence";
      yardGroup.add(fence);
    }

    yardGroup.userData.groundY = yardGroup.position.y;
    root.add(yardGroup);
  }

  root.position.set(1.2, 0, -1.6);
  return root;
}
