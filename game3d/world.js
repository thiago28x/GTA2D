import * as THREE from "three";
import {
  PRESETS,
  generateRecipeFromSeed,
  buildProceduralHouse,
} from "../buildings3d/generator.js";
import {
  createConcreteTexture,
  createDrivewayTexture,
  createWoodPlankTexture,
  createPixelMaterial,
} from "../buildings3d/textures.js";
import { createWorldBox } from "../buildings3d/geometry.js";
import { createPicketFence, createPicnicTable, createTrashCan } from "../buildings3d/props.js";
import {
  CROSS_STREETS_X,
  NORTH_ROAD_Z,
  SOUTH_ROAD_Z,
  getIslandBoundsZ,
  getMainRoadZ,
  getNorthRoadZ,
  isOnLandOrBridge,
} from "./island.js";
import {
  createPalmTree,
  createTreeCluster,
  createGrassTuftCluster,
  createGroundBush,
  createHedgeRow,
} from "./foliage.js";
import { buildCar } from "../cars3d/builders.js";
import { pickWeightedVehicle } from "../shared/vehicle-catalog.js";

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Populates the coastal island with grounded building lots (concrete pads,
 * driveways to the nearest road, parking lots, yard patches, fences/hedges/walls),
 * natural tree clusters, scattered lawn grass tufts, and parked cars in driveways/lots/streets.
 */
export function populateIslandWorld(poleColliders = [], { spawnLocalParkedCars = true } = {}) {
  const root = new THREE.Group();
  root.name = "IslandBuildingsAndFoliage";

  const rng = makeRng(7777);
  const colliders = [...poleColliders]; // { x, z, halfW, halfD }
  const footprints = []; // for minimap rendering
  const noFoliageRects = []; // { xMin, xMax, zMin, zMax }
  const parkedCars = [];
  const drivewaySpots = [];
  const parkingLotSpots = [];
  const pois = []; // Points of interest for NPC routines (stores, homes, waterfronts)
  const cullables = []; // Distance-culled & LOD-managed static world entries

  // Shared ground-integration materials
  const concreteTex = createConcreteTexture("#ded5bc", 811);
  const gravelTex = createDrivewayTexture("#e2d4ae", 812);
  const sandPatchTex = createDrivewayTexture("#ead8a4", 813);
  const deckPatchTex = createWoodPlankTexture("#a67144", 814);

  const concreteMat = createPixelMaterial(concreteTex);
  const gravelMat = createPixelMaterial(gravelTex);
  const sandPatchMat = createPixelMaterial(sandPatchTex);
  const deckPatchMat = createPixelMaterial(deckPatchTex);
  const wallFenceMat = createPixelMaterial("#ebe5d4");
  const wallCapMat = createPixelMaterial("#cfc5b0");
  const stripeMat = createPixelMaterial("#f2efe4");
  const curbStopMat = createPixelMaterial("#c9ccd1");

  function registerNoFoliage(cx, cz, w, d) {
    noFoliageRects.push({
      xMin: cx - w * 0.5,
      xMax: cx + w * 0.5,
      zMin: cz - d * 0.5,
      zMax: cz + d * 0.5,
    });
  }

  function addLowWall(length, height = 0.54) {
    const g = new THREE.Group();
    const body = createWorldBox(length, height, 0.24, wallFenceMat, 2.0);
    body.position.y = height * 0.5;
    g.add(body);
    const cap = createWorldBox(length + 0.08, 0.09, 0.3, wallCapMat, 2.0);
    cap.position.y = height + 0.04;
    g.add(cap);
    return g;
  }

  function addBorderSegment(style, len, x, z, rotY = 0) {
    if (len < 0.8) return;
    let obj;
    if (style === "hedge") {
      obj = createHedgeRow(len);
    } else if (style === "wall") {
      obj = addLowWall(len);
    } else {
      obj = createPicketFence(len, style === "wood" ? "#9c6b42" : "#ede7d8");
    }
    obj.position.set(x, 0, z);
    obj.rotation.y = rotY;
    root.add(obj);
    cullables.push({
      obj,
      x,
      z,
      tier: "fence",
      lodNear: obj.userData?.lodNear || null,
      lodFar: obj.userData?.lodFar || null,
    });
  }

  /**
   * Determines the nearest road curb Z for a building facing North (rotY=PI) or South (rotY=0).
   */
  function getTargetRoadCurbZ(x, z, facingSouth) {
    if (z > SOUTH_ROAD_Z + 2) {
      // South waterfront -> faces North toward South Road south curb
      return SOUTH_ROAD_Z + 4.3;
    }
    if (z < NORTH_ROAD_Z - 2) {
      // North waterfront -> faces South toward North Road north curb
      return getNorthRoadZ(x) - 4.3;
    }
    if (facingSouth) {
      // North-central block -> faces South toward Main Boulevard north curb
      return getMainRoadZ(x) - 6.0;
    }
    // South-central block -> faces North toward Main Boulevard south curb
    return getMainRoadZ(x) + 6.0;
  }

  function getApproxSize(recipe, scale) {
    const arch = recipe.archetype || "bungalow";
    if (arch === "commercialHall") {
      const cfg = recipe.commercial || {};
      return {
        w: ((cfg.width || 8.4) + 1.8) * scale,
        d: ((cfg.depth || 6.0) + 1.2) * scale,
        radiusX: ((cfg.width || 8.4) * 0.5 + 0.8) * scale,
        radiusZ: ((cfg.depth || 6.0) * 0.5 + 0.4) * scale,
      };
    }
    if (arch === "mobileHome") {
      const cfg = recipe.mobile || {};
      return {
        w: (cfg.width || 6.6) * scale,
        d: ((cfg.depth || 2.85) + 1.1) * scale,
        radiusX: ((cfg.width || 6.6) * 0.5) * scale,
        radiusZ: ((cfg.depth || 2.85) * 0.5 + 0.5) * scale,
      };
    }
    if (arch === "bungalow") {
      return { w: 9.2 * scale, d: 6.2 * scale, radiusX: 4.5 * scale, radiusZ: 3.3 * scale };
    }
    if (arch === "stiltHouse") {
      return { w: 6.8 * scale, d: 5.6 * scale, radiusX: 3.5 * scale, radiusZ: 2.9 * scale };
    }
    if (arch === "roadsideStand") {
      return { w: 4.6 * scale, d: 3.6 * scale, radiusX: 2.4 * scale, radiusZ: 1.9 * scale };
    }
    return { w: 5.8 * scale, d: 5.4 * scale, radiusX: 3.0 * scale, radiusZ: 2.8 * scale };
  }

  /**
   * Places a building AND anchors it to the ground with pads, driveways,
   * parking lots, yard patches, and property perimeter fences/walls/hedges.
   */
  function placeIntegratedLot({
    recipe,
    x,
    z,
    rotY = 0,
    scale = 1.0,
    lotKind = "residential",
    borderStyle = "picket",
    parkCar = false,
  }) {
    const cleanRecipe = structuredClone(recipe);
    if (cleanRecipe.features) cleanRecipe.features.yardBase = false;

    const { group } = buildProceduralHouse(cleanRecipe);
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    group.scale.setScalar(scale);
    root.add(group);
    cullables.push({ obj: group, x, z, tier: "building" });

    const arch = cleanRecipe.archetype || "bungalow";
    const sz = getApproxSize(cleanRecipe, scale);
    colliders.push({ x, z, halfW: sz.radiusX, halfD: sz.radiusZ });
    footprints.push({
      x,
      z,
      w: sz.w * 0.9,
      d: sz.d * 0.9,
      color: cleanRecipe.palette?.roof || "#318264",
    });

    const facingSouth = Math.abs(rotY) < Math.PI * 0.5;
    const frontDirZ = facingSouth ? 1 : -1;
    const roadCurbZ = getTargetRoadCurbZ(x, z, facingSouth);

    const doorZ = z + frontDirZ * (sz.radiusZ + 1.35);
    const curbPullZ = roadCurbZ - frontDirZ * 1.65;
    pois.push({
      id: `poi_${pois.length + 1}_${lotKind}_${arch}`,
      kind: lotKind === "commercial" || lotKind === "boatShed" || arch === "roadsideStand"
        ? "store"
        : lotKind === "waterfront"
          ? "waterfront"
          : "residential",
      lotKind,
      archetype: arch,
      x,
      z,
      doorX: x,
      doorZ,
      curbX: x,
      curbZ: roadCurbZ,
      parkX: x + (lotKind === "commercial" || lotKind === "boatShed" ? 2.3 : 0),
      parkZ: curbPullZ,
      parkHeading: facingSouth ? 0 : Math.PI,
      frontDirZ,
    });

    // ---------------------------------------------------------
    // A) COMMERCIAL / ROADSIDE STAND / BOAT-SHED LOTS
    // ---------------------------------------------------------
    if (lotKind === "commercial" || lotKind === "boatShed") {
      const padW = lotKind === "boatShed" ? sz.w + 4.4 : Math.max(sz.w + 3.6, 10.6);
      const frontEdgeZ = z + frontDirZ * (sz.radiusZ + 0.6);
      const lotZStart = Math.min(frontEdgeZ, roadCurbZ);
      const lotZEnd = Math.max(frontEdgeZ, roadCurbZ);
      const apronDepth = Math.max(4.5, lotZEnd - lotZStart);
      const padZMin = Math.min(z - sz.radiusZ - 1.0, lotZStart);
      const padZMax = Math.max(z + sz.radiusZ + 1.0, lotZEnd);
      const fullD = padZMax - padZMin;
      const fullMidZ = (padZMin + padZMax) * 0.5;

      const padMat = lotKind === "boatShed" ? concreteMat : concreteMat;
      const pad = createWorldBox(padW, 0.036, fullD, padMat, 2.5);
      pad.position.set(x, 0.018, fullMidZ);
      pad.castShadow = false;
      root.add(pad);
      registerNoFoliage(x, fullMidZ, padW + 1.0, fullD + 1.0);

      // Boat-shed waterfront wooden/concrete launch apron toward ocean
      if (lotKind === "boatShed") {
        const b = getIslandBoundsZ(x);
        if (b) {
          const waterApronEnd = b.southZ - 0.5;
          const waterApronStart = z + sz.radiusZ - 0.4;
          if (waterApronEnd > waterApronStart) {
            const rampD = waterApronEnd - waterApronStart;
            const ramp = createWorldBox(padW * 0.78, 0.04, rampD, deckPatchMat, 2.2);
            ramp.position.set(x, 0.02, (waterApronStart + waterApronEnd) * 0.5);
            ramp.castShadow = false;
            root.add(ramp);
            registerNoFoliage(x, (waterApronStart + waterApronEnd) * 0.5, padW * 0.85, rampD);
          }
        }
      }

      // Painted parking stalls & parked car slots in front lot
      const stallBaseZ = roadCurbZ - frontDirZ * 2.35;
      const stallCount = lotKind === "commercial" || lotKind === "boatShed" ? 3 : 2;
      const stallXs =
        stallCount === 3
          ? [x - 3.3, x - 0.5, x + 2.3]
          : [x - 2.6, x + 0.4];

      for (const sx of stallXs) {
        const line = createWorldBox(0.14, 0.044, 2.8, stripeMat, 1.0);
        line.position.set(sx - 1.15, 0.022, stallBaseZ);
        line.castShadow = false;
        root.add(line);

        const stop = createWorldBox(1.45, 0.1, 0.18, curbStopMat, 1.0);
        stop.position.set(sx, 0.05, stallBaseZ - frontDirZ * 1.25);
        stop.castShadow = false;
        root.add(stop);
      }
      // Final stall boundary stripe
      const endLine = createWorldBox(0.14, 0.044, 2.8, stripeMat, 1.0);
      endLine.position.set(stallXs[stallXs.length - 1] + 1.15, 0.022, stallBaseZ);
      endLine.castShadow = false;
      root.add(endLine);

      for (let i = 0; i < stallXs.length; i++) {
        if (i === 1 && stallCount === 2 && arch === "roadsideStand") continue;
        parkingLotSpots.push({
          x: stallXs[i],
          z: stallBaseZ,
          rotY: facingSouth ? -Math.PI * 0.5 : Math.PI * 0.5,
          axis: "ns",
        });
      }

      // Picnic table + trash can on roadside stands & commercial corners
      if (arch === "roadsideStand") {
        const picnic = createPicnicTable();
        const px = x + padW * 0.28;
        const pz = z + frontDirZ * (sz.radiusZ + 1.6);
        picnic.position.set(px, 0, pz);
        root.add(picnic);
        cullables.push({ obj: picnic, x: px, z: pz, tier: "prop" });
      }
      const trash = createTrashCan();
      const tx = x - padW * 0.42;
      const tz = roadCurbZ - frontDirZ * 0.9;
      trash.position.set(tx, 0, tz);
      root.add(trash);
      cullables.push({ obj: trash, x: tx, z: tz, tier: "prop" });

      // Low perimeter hedges/walls on left & right lot edges
      const sideEdgeLen = Math.min(fullD - 1.8, apronDepth + sz.d * 0.5);
      addBorderSegment(borderStyle, sideEdgeLen, x - padW * 0.5 + 0.15, fullMidZ, Math.PI * 0.5);
      addBorderSegment(borderStyle, sideEdgeLen, x + padW * 0.5 - 0.15, fullMidZ, Math.PI * 0.5);
      return;
    }

    // ---------------------------------------------------------
    // B) WATERFRONT / STILT HOUSE LOTS (Sand/Wood Yard + Gravel Driveway)
    // ---------------------------------------------------------
    if (lotKind === "waterfront") {
      const padW = sz.w + 2.4;
      const padD = sz.d + 2.2;
      const yardPad = createWorldBox(padW, 0.036, padD, sandPatchMat, 2.5);
      yardPad.position.set(x, 0.018, z);
      yardPad.castShadow = false;
      root.add(yardPad);
      registerNoFoliage(x, z, padW + 1.0, padD + 1.0);

      // Wooden deck boardwalk border under stilt stairs
      const deckPad = createWorldBox(sz.w * 0.72, 0.044, 1.5, deckPatchMat, 1.5);
      deckPad.position.set(x, 0.022, z + frontDirZ * (sz.radiusZ + 0.4));
      deckPad.castShadow = false;
      root.add(deckPad);

      // Gravel driveway connecting yard straight to the road curb
      const driveX = x + (facingSouth ? -sz.radiusX * 0.55 : sz.radiusX * 0.55);
      const startZ = z + frontDirZ * (sz.radiusZ * 0.5);
      const driveLen = Math.abs(roadCurbZ - startZ);
      if (driveLen > 1.2) {
        const driveZ = (startZ + roadCurbZ) * 0.5;
        const drive = createWorldBox(2.6, 0.032, driveLen + 0.5, gravelMat, 2.0);
        drive.position.set(driveX, 0.016, driveZ);
        drive.castShadow = false;
        root.add(drive);
        registerNoFoliage(driveX, driveZ, 3.2, driveLen + 0.8);

        if (parkCar) {
          drivewaySpots.push({
            x: driveX,
            z: driveZ - frontDirZ * Math.min(1.1, driveLen * 0.2),
            rotY: facingSouth ? -Math.PI * 0.5 : Math.PI * 0.5,
            axis: "ns",
          });
        }
      }

      // Side wooden picket fences
      addBorderSegment("wood", padD * 0.72, x - padW * 0.48, z, Math.PI * 0.5);
      addBorderSegment("wood", padD * 0.72, x + padW * 0.48, z, Math.PI * 0.5);
      return;
    }

    // ---------------------------------------------------------
    // C) RESIDENTIAL & MOBILE HOME LOTS (Concrete Pad, Driveway to Road, Walkway, Perimeter Fence/Hedge)
    // ---------------------------------------------------------
    const padW = sz.w + 2.0;
    const padD = sz.d + 1.8;
    const housePad = createWorldBox(padW, 0.036, padD, concreteMat, 2.0);
    housePad.position.set(x, 0.018, z);
    housePad.castShadow = false;
    root.add(housePad);
    registerNoFoliage(x, z, padW + 1.0, padD + 1.0);

    // Driveway on carport / side edge reaching all the way to the road curb
    const driveSide = arch === "bungalow" ? -1 : 1;
    const driveX = x + (facingSouth ? driveSide : -driveSide) * (sz.radiusX * 0.65);
    const driveStartZ = z + frontDirZ * (sz.radiusZ * 0.45);
    const driveLen = Math.abs(roadCurbZ - driveStartZ);
    if (driveLen > 1.0) {
      const driveZ = (driveStartZ + roadCurbZ) * 0.5;
      const drive = createWorldBox(2.75, 0.034, driveLen + 0.5, concreteMat, 2.0);
      drive.position.set(driveX, 0.017, driveZ);
      drive.castShadow = false;
      root.add(drive);
      registerNoFoliage(driveX, driveZ, 3.3, driveLen + 0.8);

      if (parkCar && driveLen > 4.0) {
        drivewaySpots.push({
          x: driveX,
          z: driveZ - frontDirZ * 0.5,
          rotY: facingSouth ? -Math.PI * 0.5 : Math.PI * 0.5,
          axis: "ns",
        });
      }
    }

    // Front door walkway from house pad to road curb
    const walkX = x - (facingSouth ? driveSide : -driveSide) * 0.7;
    const walkStartZ = z + frontDirZ * (sz.radiusZ * 0.85);
    const walkLen = Math.abs(roadCurbZ - walkStartZ);
    if (walkLen > 0.8) {
      const walkZ = (walkStartZ + roadCurbZ) * 0.5;
      const walk = createWorldBox(1.15, 0.034, walkLen + 0.4, concreteMat, 1.5);
      walk.position.set(walkX, 0.017, walkZ);
      walk.castShadow = false;
      root.add(walk);
      registerNoFoliage(walkX, walkZ, 1.6, walkLen + 0.6);
    }

    // Perimeter fence / low wall / hedge on sides and front edge (leaving driveway/walkway gap)
    const sideFenceZ = z;
    addBorderSegment(borderStyle, padD * 0.82, x - padW * 0.5 + 0.1, sideFenceZ, Math.PI * 0.5);
    addBorderSegment(borderStyle, padD * 0.82, x + padW * 0.5 - 0.1, sideFenceZ, Math.PI * 0.5);

    const frontFenceZ = z + frontDirZ * (padD * 0.5 + 0.4);
    const gapSide = driveX < x ? -1 : 1;
    const frontSegLen = padW * 0.42;
    addBorderSegment(borderStyle, frontSegLen, x - gapSide * (padW * 0.28), frontFenceZ, 0);
  }

  // =========================================================
  // 1. HERO & LANDMARK LOTS (Bay-Aligned, Scale Hierarchy)
  // =========================================================
  // South-Central Bay 3: Hero Ref #6 Coastal Bungalow near spawn + Porch Cottage
  placeIntegratedLot({
    recipe: PRESETS.ref6,
    x: 8.5,
    z: 18.2,
    rotY: Math.PI,
    scale: 1.0,
    lotKind: "residential",
    borderStyle: "picket",
    parkCar: true,
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(3105, "porchCottage"),
    x: -4.5,
    z: 18.0,
    rotY: Math.PI,
    scale: 0.94,
    lotKind: "residential",
    borderStyle: "hedge",
    parkCar: true,
  });

  // South-Central Bay 2: Hero Ref #5 Honey Stand + Compact Mobile Home
  placeIntegratedLot({
    recipe: PRESETS.ref5,
    x: -24.5,
    z: 18.0,
    rotY: Math.PI,
    scale: 1.0,
    lotKind: "commercial",
    borderStyle: "picket",
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(3202, "mobileHome"),
    x: -37.5,
    z: 18.5,
    rotY: Math.PI,
    scale: 0.96,
    lotKind: "residential",
    borderStyle: "wall",
    parkCar: true,
  });

  // South-Central Bay 4: Hero Ref #7 Fruit Stand + Bungalow
  placeIntegratedLot({
    recipe: PRESETS.ref7,
    x: 42.5,
    z: 18.5,
    rotY: Math.PI,
    scale: 1.0,
    lotKind: "commercial",
    borderStyle: "hedge",
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(3106, "bungalow"),
    x: 28.5,
    z: 18.5,
    rotY: Math.PI,
    scale: 0.95,
    lotKind: "residential",
    borderStyle: "picket",
    parkCar: true,
  });

  // South-Central Bay 5: Large Commercial Store ("MARKET") with Big Parking Lot
  const marketRec = generateRecipeFromSeed(6101, "commercialHall");
  marketRec.commercial.variant = "commercial";
  marketRec.commercial.signText = "MARKET";
  marketRec.commercial.flatRoof = true;
  placeIntegratedLot({
    recipe: marketRec,
    x: 69.5,
    z: 18.5,
    rotY: Math.PI,
    scale: 1.0,
    lotKind: "commercial",
    borderStyle: "wall",
  });

  // South-Central Bay 1 & Ends
  const baitRec = generateRecipeFromSeed(3102, "roadsideStand");
  if (baitRec.stand) baitRec.stand.signText = "BAIT";
  placeIntegratedLot({
    recipe: baitRec,
    x: -71.0,
    z: 18.0,
    rotY: Math.PI,
    scale: 0.96,
    lotKind: "commercial",
    borderStyle: "picket",
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(3103, "porchCottage"),
    x: -57.5,
    z: 18.0,
    rotY: Math.PI,
    scale: 0.94,
    lotKind: "residential",
    borderStyle: "hedge",
    parkCar: true,
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(3101, "bungalow"),
    x: -95.0,
    z: 17.5,
    rotY: Math.PI,
    scale: 0.92,
    lotKind: "residential",
    borderStyle: "picket",
    parkCar: true,
  });
  const tacosRec = generateRecipeFromSeed(3110, "roadsideStand");
  if (tacosRec.stand) tacosRec.stand.signText = "TACOS";
  placeIntegratedLot({
    recipe: tacosRec,
    x: 96.5,
    z: 18.2,
    rotY: Math.PI,
    scale: 0.95,
    lotKind: "commercial",
    borderStyle: "wall",
  });

  // =========================================================
  // 2. NORTH-CENTRAL NEIGHBORHOOD & COMMERCIAL CORRIDOR
  // =========================================================
  // Bay 3: Hero Ref #4 Farmhouse + Bungalow
  placeIntegratedLot({
    recipe: PRESETS.ref4,
    x: -3.5,
    z: -14.8,
    rotY: 0,
    scale: 1.0,
    lotKind: "residential",
    borderStyle: "picket",
    parkCar: true,
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(4106, "bungalow"),
    x: 10.0,
    z: -14.8,
    rotY: 0,
    scale: 0.94,
    lotKind: "residential",
    borderStyle: "wall",
    parkCar: true,
  });

  // Bay 2: Hero Ref #1 Front-Porch Cottage + Mobile Home
  placeIntegratedLot({
    recipe: PRESETS.ref1,
    x: -37.0,
    z: -15.2,
    rotY: 0,
    scale: 1.0,
    lotKind: "residential",
    borderStyle: "picket",
    parkCar: true,
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(4202, "mobileHome"),
    x: -23.5,
    z: -15.2,
    rotY: 0,
    scale: 0.96,
    lotKind: "residential",
    borderStyle: "hedge",
    parkCar: true,
  });

  // Bay 1: Large Retro Diner ("DINER")
  const dinerRec = generateRecipeFromSeed(6102, "commercialHall");
  dinerRec.commercial.variant = "commercial";
  dinerRec.commercial.signText = "DINER";
  dinerRec.commercial.flatRoof = false;
  placeIntegratedLot({
    recipe: dinerRec,
    x: -65.5,
    z: -15.4,
    rotY: 0,
    scale: 0.98,
    lotKind: "commercial",
    borderStyle: "wall",
  });

  // Bay 4: Large Surf & Gear Warehouse ("SURF")
  const surfRec = generateRecipeFromSeed(6103, "commercialHall");
  surfRec.commercial.variant = "commercial";
  surfRec.commercial.signText = "SURF";
  surfRec.commercial.flatRoof = true;
  placeIntegratedLot({
    recipe: surfRec,
    x: 36.5,
    z: -14.2,
    rotY: 0,
    scale: 0.98,
    lotKind: "commercial",
    borderStyle: "hedge",
  });

  // Bay 5 & West End
  const juiceRec = generateRecipeFromSeed(4109, "roadsideStand");
  if (juiceRec.stand) juiceRec.stand.signText = "JUICE";
  placeIntegratedLot({
    recipe: juiceRec,
    x: 64.0,
    z: -13.5,
    rotY: 0,
    scale: 0.94,
    lotKind: "commercial",
    borderStyle: "picket",
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(4110, "porchCottage"),
    x: 76.0,
    z: -13.2,
    rotY: 0,
    scale: 0.94,
    lotKind: "residential",
    borderStyle: "hedge",
    parkCar: true,
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(4101, "porchCottage"),
    x: -95.0,
    z: -15.2,
    rotY: 0,
    scale: 0.94,
    lotKind: "residential",
    borderStyle: "picket",
    parkCar: true,
  });

  // =========================================================
  // 3. SOUTH WATERFRONT: MARINA BOAT-SHEDS, STILT HOUSES & TRAILERS
  // =========================================================
  // Bay 1: Prominent Waterfront Boat-Shed / Marina ("MARINA", matching ref bottom-left!)
  const marinaRec = generateRecipeFromSeed(6201, "commercialHall");
  marinaRec.commercial.variant = "boatShed";
  marinaRec.commercial.signText = "MARINA";
  placeIntegratedLot({
    recipe: marinaRec,
    x: -65.0,
    z: 44.5,
    rotY: Math.PI,
    scale: 1.04,
    lotKind: "boatShed",
    borderStyle: "wood",
  });

  // Bay 2: Mobile Home + Porch Cottage
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(2201, "mobileHome"),
    x: -37.5,
    z: 42.5,
    rotY: Math.PI,
    scale: 0.95,
    lotKind: "residential",
    borderStyle: "picket",
    parkCar: true,
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(2104, "porchCottage"),
    x: -24.5,
    z: 43.0,
    rotY: Math.PI,
    scale: 0.95,
    lotKind: "waterfront",
    parkCar: true,
  });

  // Bay 3: Hero Ref #2 Coastal Stilt House + Mobile Home
  placeIntegratedLot({
    recipe: PRESETS.ref2,
    x: -5.5,
    z: 43.0,
    rotY: Math.PI,
    scale: 1.0,
    lotKind: "waterfront",
    parkCar: true,
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(2203, "mobileHome"),
    x: 10.5,
    z: 42.5,
    rotY: Math.PI,
    scale: 0.95,
    lotKind: "residential",
    borderStyle: "hedge",
    parkCar: true,
  });

  // Bay 4: Hero Ref #3 Bayou Stilt Cabin + Coastal Stilt House
  placeIntegratedLot({
    recipe: PRESETS.ref3,
    x: 28.0,
    z: 43.5,
    rotY: Math.PI,
    scale: 1.0,
    lotKind: "waterfront",
    parkCar: true,
  });
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(2106, "stiltHouse"),
    x: 42.5,
    z: 43.0,
    rotY: Math.PI,
    scale: 0.95,
    lotKind: "waterfront",
    parkCar: true,
  });

  // Bay 5: Second Waterfront Boat-Shed ("BOATS")
  const boatShed2 = generateRecipeFromSeed(6202, "commercialHall");
  boatShed2.commercial.variant = "boatShed";
  boatShed2.commercial.signText = "BOATS";
  placeIntegratedLot({
    recipe: boatShed2,
    x: 68.0,
    z: 43.5,
    rotY: Math.PI,
    scale: 0.98,
    lotKind: "boatShed",
    borderStyle: "wood",
  });

  // East Waterfront Stilt House
  placeIntegratedLot({
    recipe: generateRecipeFromSeed(2109, "stiltHouse"),
    x: 95.0,
    z: 39.5,
    rotY: Math.PI,
    scale: 0.92,
    lotKind: "waterfront",
  });

  // =========================================================
  // 4. NORTHWEST BAYOU WATERFRONT & NORTHEAST BEACH KIOSK
  // =========================================================
  const nwLots = [
    { x: -88, seed: 5101, arch: "stiltHouse" },
    { x: -69, seed: 5102, arch: "stiltHouse" },
    { x: -56, seed: 5103, arch: "porchCottage" },
    { x: -36, seed: 5104, arch: "stiltHouse" },
  ];
  for (const lot of nwLots) {
    const b = getIslandBoundsZ(lot.x);
    if (!b) continue;
    const z = Math.max(b.northZ + 7.5, -39.2);
    if (z > -33.5) continue;
    const rec = generateRecipeFromSeed(lot.seed, lot.arch);
    placeIntegratedLot({
      recipe: rec,
      x: lot.x,
      z,
      rotY: 0,
      scale: 0.94,
      lotKind: lot.arch === "stiltHouse" ? "waterfront" : "residential",
      borderStyle: "picket",
      parkCar: lot.x > -75,
    });
  }

  // Beachfront Fish Shack overlooking North Beach
  const beachShack = generateRecipeFromSeed(5202, "roadsideStand");
  if (beachShack.stand) beachShack.stand.signText = "FISH";
  placeIntegratedLot({
    recipe: beachShack,
    x: 34,
    z: -36.5,
    rotY: 0,
    scale: 0.92,
    lotKind: "commercial",
    borderStyle: "wood",
  });

  // =========================================================
  // 5. NATURAL TREE CLUSTERS & SCATTERED LAWN GRASS TUFTS
  // =========================================================
  function isSpotFreeForFoliage(tx, tz, pad = 2.6) {
    if (!isOnLandOrBridge(tx, tz, pad + 0.6)) return false;
    // Clear of Main Blvd, South Rd, North Rd, and Cross Streets (including sidewalks)
    if (Math.abs(tz - getMainRoadZ(tx)) < 7.2 + pad * 0.4) return false;
    if (Math.abs(tz - SOUTH_ROAD_Z) < 5.2 + pad * 0.3 && tx > -98 && tx < 100) return false;
    if (Math.abs(tz - getNorthRoadZ(tx)) < 5.2 + pad * 0.3 && tx > -98 && tx < 96) return false;
    for (const cx of CROSS_STREETS_X) {
      if (Math.abs(tx - cx) < 5.0 + pad * 0.3 && tz > getNorthRoadZ(cx) - 2 && tz < SOUTH_ROAD_Z + 2) {
        return false;
      }
    }
    // Clear of buildings & utility poles
    for (const c of colliders) {
      if (Math.abs(tx - c.x) < c.halfW + pad && Math.abs(tz - c.z) < c.halfD + pad) {
        return false;
      }
    }
    // Clear of concrete pads, driveways, and parking lots
    for (const r of noFoliageRects) {
      if (tx >= r.xMin - pad * 0.5 && tx <= r.xMax + pad * 0.5 && tz >= r.zMin - pad * 0.5 && tz <= r.zMax + pad * 0.5) {
        return false;
      }
    }
    return true;
  }

  // Beachfront palm clusters along the golden north beach
  for (let x = -18; x <= 96; x += 11) {
    const b = getIslandBoundsZ(x);
    if (!b) continue;
    const tz = b.northZ + 5.8 + (rng() - 0.5) * 3.0;
    if (isSpotFreeForFoliage(x, tz, 2.0)) {
      const cluster = rng() > 0.35
        ? createTreeCluster(rng, "palm")
        : createPalmTree(0.95 + rng() * 0.4, rng() * Math.PI * 2);
      cluster.position.set(x, 0, tz);
      root.add(cluster);
      cullables.push({ obj: cluster, x, z: tz, tier: "tree" });
      registerNoFoliage(x, tz, 3.6, 3.6);
    }
  }

  // Tight multi-tree clusters (palms, leafy green, red poincianas) across parks & yard edges
  let placedClusters = 0;
  for (let attempt = 0; attempt < 360 && placedClusters < 34; attempt++) {
    const tx = -112 + rng() * 224;
    const tz = -46 + rng() * 92;
    if (!isSpotFreeForFoliage(tx, tz, 2.7)) continue;

    const r = rng();
    const style = r < 0.25 ? "palm" : r > 0.80 ? "poinciana" : "mixed";
    const cluster = createTreeCluster(rng, style);
    cluster.position.set(tx, 0, tz);
    root.add(cluster);
    cullables.push({ obj: cluster, x: tx, z: tz, tier: "tree" });
    registerNoFoliage(tx, tz, 4.4, 4.4);
    placedClusters++;
  }

  // Small flowering shrubs near building corners / yard edges
  let placedShrubs = 0;
  for (let attempt = 0; attempt < 220 && placedShrubs < 42; attempt++) {
    const sx = -108 + rng() * 216;
    const sz = -46 + rng() * 92;
    if (!isSpotFreeForFoliage(sx, sz, 0.9)) continue;
    const bush = createGroundBush(0.75 + rng() * 0.45, rng() > 0.5);
    bush.position.set(sx, 0, sz);
    root.add(bush);
    cullables.push({ obj: bush, x: sx, z: sz, tier: "prop" });
    placedShrubs++;
  }

  // Scatter small outlined grass/weed/bush tufts across open green lawns
  let placedTufts = 0;
  for (let attempt = 0; attempt < 650 && placedTufts < 210; attempt++) {
    const gx = -116 + rng() * 232;
    const gz = -48 + rng() * 96;
    // Skip sandy NE beach strip so tufts sit on grass
    const b = getIslandBoundsZ(gx);
    if (!b) continue;
    if (gx >= -24 && gx <= 108 && gz < Math.min(b.northZ + 14.5, NORTH_ROAD_Z - 4.5)) continue;
    if (!isSpotFreeForFoliage(gx, gz, 0.45)) continue;

    const tuft = createGrassTuftCluster(rng);
    tuft.position.set(gx, 0, gz);
    tuft.rotation.y = rng() * Math.PI * 2;
    root.add(tuft);
    cullables.push({ obj: tuft, x: gx, z: gz, tier: "grass" });
    placedTufts++;
  }

  // =========================================================
  // 6. PARKED CARS IN DRIVEWAYS, PARKING LOTS & CURBSIDES
  // =========================================================
  if (spawnLocalParkedCars) {
  const playerSpawnX = -6;
  const playerSpawnZ = getMainRoadZ(playerSpawnX) + 2.2;

  function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const parkedCarBounds = [];

  function canPlaceParkedCar(px, pz) {
    if (!isOnLandOrBridge(px, pz, 2.0)) return false;
    if (Math.hypot(px - playerSpawnX, pz - playerSpawnZ) < 8.5) return false;
    for (const c of colliders) {
      if (Math.abs(px - c.x) < c.halfW + 1.8 && Math.abs(pz - c.z) < c.halfD + 1.8) {
        return false;
      }
    }
    for (const c of parkedCarBounds) {
      if (Math.abs(px - c.x) < c.halfW + 1.8 && Math.abs(pz - c.z) < c.halfD + 1.8) {
        return false;
      }
    }
    return true;
  }

  let parkedCarSeq = 0;
  function spawnParkedCar(spot, jitter = 0.04, pool = "all", forcedCarId = null) {
    if (!canPlaceParkedCar(spot.x, spot.z)) return false;

    const picked = forcedCarId
      ? { modelId: forcedCarId, colorHex: null }
      : pickWeightedVehicle(rng, { pool });
    const carId = picked.modelId;
    const colorHex = picked.colorHex ?? null;
    const built = buildCar(carId, { forwardAxis: "z", color: colorHex });
    const rotY = spot.rotY + (rng() - 0.5) * jitter;
    const heading = rotY + Math.PI * 0.5;

    built.group.position.set(spot.x, 0.06, spot.z);
    built.group.rotation.y = heading;
    root.add(built.group);

    const halfW = spot.axis === "ew" ? built.meta.length * 0.46 : built.meta.width * 0.48;
    const halfD = spot.axis === "ew" ? built.meta.width * 0.48 : built.meta.length * 0.46;
    parkedCarBounds.push({ x: spot.x, z: spot.z, halfW, halfD });

    parkedCars.push({
      id: `parked_${++parkedCarSeq}_${carId}`,
      carId,
      colorHex,
      name: built.meta.name,
      x: spot.x,
      z: spot.z,
      heading,
      rotY,
      built,
      group: built.group,
      dispose: built.dispose,
    });
    return true;
  }

  // 1) Cars parked in commercial / stand / marina parking lots
  // Guarantee a few fun signature vehicles in commercial lots, then weighted catalog
  shuffleInPlace(parkingLotSpots);
  const signatureCommercial = ["policeCruiser", "iceCreamTruck", "cargoVan", "towTruck", "ambulance"];
  for (const spot of parkingLotSpots) {
    if (rng() < 0.80) {
      const forced = signatureCommercial.length > 0 ? signatureCommercial.shift() : null;
      spawnParkedCar(spot, 0.06, "commercial", forced);
    }
  }

  // 2) Cars parked in residential driveways (common sedans/SUVs/pickups + rare sports/exotics)
  shuffleInPlace(drivewaySpots);
  const signatureResidential = ["offroadJeep", "redConvertible", "beachBuggy", "classicMuscle"];
  for (const spot of drivewaySpots) {
    if (rng() < 0.72) {
      const forced = signatureResidential.length > 0 ? signatureResidential.shift() : null;
      spawnParkedCar(spot, 0.04, "residential", forced);
    }
  }

  // 3) Roadside parked vehicles along Main Boulevard (mix of utility, emergency, transit & rare cars)
  const roadsideSpots = [];
  for (const x of [-90, -58, -28, 12, 48, 78]) {
    const mz = getMainRoadZ(x);
    const slope = (getMainRoadZ(x + 1) - getMainRoadZ(x - 1)) * 0.5;
    const baseAngle = Math.atan2(-slope, 1);
    roadsideSpots.push({ x, z: mz + 3.8, rotY: baseAngle, axis: "ew" });
    roadsideSpots.push({ x: x + 4, z: mz - 3.8, rotY: baseAngle + Math.PI, axis: "ew" });
  }
  shuffleInPlace(roadsideSpots);
  const signatureRoadside = ["fireTruck", "policeSUV", "garbageTruck", "bugattiHypercar"];
  let roadCars = 0;
  for (const spot of roadsideSpots) {
    if (roadCars >= 9) break;
    const forced = signatureRoadside.length > 0 ? signatureRoadside.shift() : null;
    if (spawnParkedCar(spot, 0.05, "roadside", forced)) roadCars++;
  }
  }

  return {
    group: root,
    colliders,
    footprints,
    parkedCars,
    pois,
    cullables,
    buildingCount: footprints.length,
    parkedCarCount: parkedCars.length,
  };
}
