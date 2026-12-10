import * as THREE from "three";
import {
  PRESETS,
  generateRecipeFromSeed,
  buildProceduralHouse,
} from "../buildings3d/generator.js";
import {
  CROSS_STREETS_X,
  NORTH_ROAD_Z,
  SOUTH_ROAD_Z,
  getIslandBoundsZ,
  getMainRoadZ,
  isOnLandOrBridge,
} from "./island.js";
import { createPalmTree, createLeafyTree } from "./foliage.js";
import { CAR_ORDER, buildCar } from "../cars3d/builders.js";

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Populates the entire 2x-wide island with ~48 procedural 3D buildings across all 7 reference
 * styles + tropical palms and leafy trees, returning colliders & minimap footprints.
 */
export function populateIslandWorld() {
  const root = new THREE.Group();
  root.name = "IslandBuildingsAndFoliage";

  const colliders = []; // { x, z, halfW, halfD }
  const footprints = []; // for minimap rendering

  function placeBuilding(recipe, x, z, rotY = 0, scale = 1.0) {
    // Strip standalone studio yard slab so building sits natively on island terrain
    const cleanRecipe = structuredClone(recipe);
    if (cleanRecipe.features) cleanRecipe.features.yardBase = false;

    const { group } = buildProceduralHouse(cleanRecipe);
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    group.scale.setScalar(scale);
    root.add(group);

    // Approximate collision box & minimap footprint
    const arch = cleanRecipe.archetype || "bungalow";
    const radius = arch === "bungalow" ? 4.4 : arch === "stiltHouse" ? 3.8 : 3.2;
    colliders.push({ x, z, halfW: radius * scale, halfD: radius * scale });
    footprints.push({
      x,
      z,
      w: radius * 1.9 * scale,
      d: radius * 1.6 * scale,
      color: cleanRecipe.palette?.roof || "#2b6e55",
    });
  }

  // =========================================================
  // 1. HERO LANDMARK LOTS (All 7 Reference Presets featured prominently!)
  // =========================================================
  // Center-south block: Hero Ref #6 Coastal Bungalow right near player spawn
  placeBuilding(PRESETS.ref6, 4, 18.5, Math.PI, 1.0);
  // Roadside Honey & Fruit stands along the Main Boulevard
  placeBuilding(PRESETS.ref5, -28, 17.5, Math.PI, 1.0);
  placeBuilding(PRESETS.ref7, 36, 18.5, Math.PI, 1.0);
  // Hero Ref #4 Brick-Chimney Farmhouse & Ref #1 Front-Porch Cottage on north-central blocks
  placeBuilding(PRESETS.ref4, -2, -14.5, 0, 1.0);
  placeBuilding(PRESETS.ref1, -30, -14.5, 0, 1.0);
  // Hero Ref #2 Coastal Stilt House & Ref #3 Bayou Stilt Cabin on south waterfront
  placeBuilding(PRESETS.ref2, -6, 42.5, Math.PI, 1.0);
  placeBuilding(PRESETS.ref3, 28, 43.0, Math.PI, 1.0);

  // =========================================================
  // 2. SOUTH WATERFRONT STILT HOUSES & COTTAGES (overlooking piers)
  // =========================================================
  const southLots = [
    { x: -74, seed: 2101, arch: "stiltHouse" },
    { x: -58, seed: 2102, arch: "porchCottage" },
    { x: -38, seed: 2103, arch: "stiltHouse" },
    { x: -22, seed: 2104, arch: "bungalow" },
    { x: 10, seed: 2105, arch: "porchCottage" },
    { x: 44, seed: 2106, arch: "stiltHouse" },
    { x: 64, seed: 2107, arch: "stiltHouse" },
    { x: 78, seed: 2108, arch: "porchCottage" },
    { x: 96, seed: 2109, arch: "stiltHouse" },
  ];

  for (const lot of southLots) {
    const b = getIslandBoundsZ(lot.x);
    if (!b) continue;
    const z = Math.min(b.southZ - 6.8, 43.5);
    if (z < 37) continue;
    const rec = generateRecipeFromSeed(lot.seed, lot.arch);
    placeBuilding(rec, lot.x, z, Math.PI, 0.96);
  }

  // =========================================================
  // 3. SOUTH-CENTRAL COMMERCIAL & RESIDENTIAL BLOCKS (between Main Blvd & South Rd)
  // =========================================================
  const southMidLots = [
    { x: -94, seed: 3101, arch: "bungalow" },
    { x: -66, seed: 3102, arch: "roadsideStand", word: "BAIT" },
    { x: -58, seed: 3103, arch: "porchCottage" },
    { x: -38, seed: 3104, arch: "bungalow" },
    { x: -5, seed: 3105, arch: "porchCottage" },
    { x: 27, seed: 3106, arch: "bungalow" },
    { x: 46, seed: 3107, arch: "roadsideStand", word: "TACOS" },
    { x: 66, seed: 3108, arch: "bungalow" },
    { x: 77, seed: 3109, arch: "porchCottage" },
    { x: 96, seed: 3110, arch: "roadsideStand", word: "BOATS" },
  ];

  for (const lot of southMidLots) {
    const mz = getMainRoadZ(lot.x);
    const z = Math.max(mz + 13.5, 17.5);
    if (z > 24) continue;
    const rec = generateRecipeFromSeed(lot.seed, lot.arch);
    if (lot.word && rec.stand) rec.stand.signText = lot.word;
    placeBuilding(rec, lot.x, z, Math.PI, 0.94);
  }

  // =========================================================
  // 4. NORTH-CENTRAL NEIGHBORHOOD BLOCKS (between Main Blvd & North Loop)
  // =========================================================
  const northMidLots = [
    { x: -94, seed: 4101, arch: "porchCottage" },
    { x: -72, seed: 4102, arch: "bungalow" },
    { x: -58, seed: 4103, arch: "roadsideStand", word: "CAFE" },
    { x: -40, seed: 4104, arch: "bungalow" },
    { x: -20, seed: 4105, arch: "porchCottage" },
    { x: 10, seed: 4106, arch: "bungalow" },
    { x: 30, seed: 4107, arch: "porchCottage" },
    { x: 44, seed: 4108, arch: "bungalow" },
    { x: 66, seed: 4109, arch: "roadsideStand", word: "JUICE" },
    { x: 76, seed: 4110, arch: "porchCottage" },
  ];

  for (const lot of northMidLots) {
    const mz = getMainRoadZ(lot.x);
    const z = Math.min(mz - 13.5, -14.0);
    if (z < -21.5) continue;
    const rec = generateRecipeFromSeed(lot.seed, lot.arch);
    if (lot.word && rec.stand) rec.stand.signText = lot.word;
    placeBuilding(rec, lot.x, z, 0, 0.94);
  }

  // =========================================================
  // 5. NORTHWEST BAYOU WATERFRONT & NORTHEAST BEACH KIOSKS
  // =========================================================
  const nwLots = [
    { x: -88, seed: 5101, arch: "stiltHouse" },
    { x: -70, seed: 5102, arch: "stiltHouse" },
    { x: -54, seed: 5103, arch: "stiltHouse" },
    { x: -38, seed: 5104, arch: "porchCottage" },
  ];

  for (const lot of nwLots) {
    const b = getIslandBoundsZ(lot.x);
    if (!b) continue;
    const z = Math.max(b.northZ + 7.2, -39.5);
    if (z > -33) continue;
    const rec = generateRecipeFromSeed(lot.seed, lot.arch);
    placeBuilding(rec, lot.x, z, 0, 0.94);
  }

  // Beachfront fish shack overlooking the north sandy beach
  const beachShack = generateRecipeFromSeed(5202, "roadsideStand");
  if (beachShack.stand) beachShack.stand.signText = "FISH";
  placeBuilding(beachShack, 28, -36.5, 0, 0.9);

  // =========================================================
  // 6. TROPICAL PALM TREES & LEAFY TREES (Coastal Florida atmosphere)
  // =========================================================
  const rng = makeRng(7777);

  function isSpotFreeForTree(tx, tz) {
    if (!isOnLandOrBridge(tx, tz, 2.8)) return false;
    // Keep clear of main boulevard, north road, south road, and cross streets
    if (Math.abs(tz - getMainRoadZ(tx)) < 7.2) return false;
    if (Math.abs(tz - 31) < 5.4 && tx > -96 && tx < 100) return false;
    if (Math.abs(tz - -27) < 5.4 && tx > -96 && tx < 94) return false;
    for (const cx of [-82, -48, -14, 20, 54, 86]) {
      if (Math.abs(tx - cx) < 5.2 && tz > -29 && tz < 33) return false;
    }
    // Keep clear of placed buildings
    for (const c of colliders) {
      if (Math.abs(tx - c.x) < c.halfW + 2.4 && Math.abs(tz - c.z) < c.halfD + 2.4) {
        return false;
      }
    }
    return true;
  }

  // Beachfront palm grove along the golden north beach
  for (let x = -20; x <= 98; x += 8) {
    const b = getIslandBoundsZ(x);
    if (!b) continue;
    const tz = b.northZ + 5.5 + (rng() - 0.5) * 3.5;
    if (isSpotFreeForTree(x, tz)) {
      const palm = createPalmTree(0.85 + rng() * 0.45, rng() * Math.PI * 2);
      palm.position.set(x, 0, tz);
      root.add(palm);
    }
  }

  // Scatter cozy leafy trees, poincianas, and palms across yards & parks
  let placedTrees = 0;
  for (let attempt = 0; attempt < 260 && placedTrees < 75; attempt++) {
    const tx = -114 + rng() * 228;
    const tz = -48 + rng() * 96;
    if (!isSpotFreeForTree(tx, tz)) continue;

    const r = rng();
    const tree =
      r < 0.45
        ? createPalmTree(0.8 + rng() * 0.45, rng() * Math.PI * 2)
        : createLeafyTree(r > 0.84, 0.8 + rng() * 0.4);
    tree.position.set(tx, 0, tz);
    root.add(tree);
    placedTrees++;
  }

  // =========================================================
  // 7. RANDOMLY SORTED PARKED CARS DOTTING THE ROADS
  // =========================================================
  const parkedCars = [];
  const playerSpawnX = -6;
  const playerSpawnZ = getMainRoadZ(playerSpawnX) + 2.2;

  function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function isIntersectionNearX(x, pad = 7.5) {
    for (const cx of CROSS_STREETS_X) {
      if (Math.abs(x - cx) < pad) return true;
    }
    return false;
  }

  function canPlaceParkedCar(px, pz) {
    if (!isOnLandOrBridge(px, pz, 2.2)) return false;
    // Keep clear of player starting car
    if (Math.hypot(px - playerSpawnX, pz - playerSpawnZ) < 8.5) return false;
    // Keep clear of buildings and other parked cars
    for (const c of colliders) {
      if (Math.abs(px - c.x) < c.halfW + 2.2 && Math.abs(pz - c.z) < c.halfD + 2.2) {
        return false;
      }
    }
    return true;
  }

  // Gather candidate roadside parking spots across all roads
  const parkingSpots = [];

  // A) Main Boulevard curbsides (East-West S-curve)
  for (let x = -96; x <= 96; x += 14) {
    if (isIntersectionNearX(x, 8.2)) continue;
    const jitterX = (Math.random() - 0.5) * 4.5;
    const px = x + jitterX;
    if (isIntersectionNearX(px, 7.6)) continue;
    const mz = getMainRoadZ(px);
    const slope = (getMainRoadZ(px + 1) - getMainRoadZ(px - 1)) * 0.5;
    const baseAngle = Math.atan2(-slope, 1);

    // South curb (facing East) and North curb (facing West)
    parkingSpots.push({ x: px, z: mz + 3.65, rotY: baseAngle, axis: "ew" });
    parkingSpots.push({ x: px, z: mz - 3.65, rotY: baseAngle + Math.PI, axis: "ew" });
  }

  // B) South Waterfront Road curbsides
  for (let x = -74; x <= 78; x += 16) {
    const px = x + (Math.random() - 0.5) * 4.0;
    if (isIntersectionNearX(px, 7.2)) continue;
    parkingSpots.push({ x: px, z: SOUTH_ROAD_Z + 2.35, rotY: 0, axis: "ew" });
    parkingSpots.push({ x: px, z: SOUTH_ROAD_Z - 2.35, rotY: Math.PI, axis: "ew" });
  }

  // C) North Loop / Beachfront Road curbsides
  for (let x = -74; x <= 46; x += 16) {
    const px = x + (Math.random() - 0.5) * 4.0;
    if (isIntersectionNearX(px, 7.2)) continue;
    const nz = px <= 20 ? NORTH_ROAD_Z : NORTH_ROAD_Z + ((px - 20) / 34) * 2;
    const slope = px <= 20 ? 0 : 2 / 34;
    const baseAngle = Math.atan2(-slope, 1);
    parkingSpots.push({ x: px, z: nz + 2.35, rotY: baseAngle, axis: "ew" });
    parkingSpots.push({ x: px, z: nz - 2.35, rotY: baseAngle + Math.PI, axis: "ew" });
  }

  // D) North-South Cross Streets curbsides
  for (const cx of CROSS_STREETS_X) {
    const nZ = cx === 86 ? NORTH_ROAD_Z + 8 : cx === 54 ? NORTH_ROAD_Z + 2 : NORTH_ROAD_Z;
    const mz = getMainRoadZ(cx);
    for (const zBase of [-14, 15]) {
      const pz = zBase + (Math.random() - 0.5) * 4.0;
      if (pz < nZ + 6.5 || pz > SOUTH_ROAD_Z - 6.5) continue;
      if (Math.abs(pz - mz) < 8.8) continue;
      const side = Math.random() < 0.5 ? 1 : -1;
      parkingSpots.push({
        x: cx + side * 2.15,
        z: pz,
        rotY: side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        axis: "ns",
      });
    }
  }

  // Randomly shuffle candidate spots and build a shuffled bag of the 5 car models
  shuffleInPlace(parkingSpots);
  const targetParkedCars = 26;
  let modelBag = [];

  for (const spot of parkingSpots) {
    if (parkedCars.length >= targetParkedCars) break;
    if (!canPlaceParkedCar(spot.x, spot.z)) continue;

    if (modelBag.length === 0) {
      modelBag = shuffleInPlace([...CAR_ORDER]);
    }
    const carId = modelBag.pop();
    const built = buildCar(carId);
    const angleJitter = (Math.random() - 0.5) * 0.05;
    const rotY = spot.rotY + angleJitter;

    built.group.position.set(spot.x, 0.08, spot.z);
    built.group.rotation.y = rotY;
    root.add(built.group);

    const halfW = spot.axis === "ew" ? built.meta.length * 0.46 : built.meta.width * 0.48;
    const halfD = spot.axis === "ew" ? built.meta.width * 0.48 : built.meta.length * 0.46;
    colliders.push({ x: spot.x, z: spot.z, halfW, halfD });

    parkedCars.push({
      id: carId,
      name: built.meta.name,
      x: spot.x,
      z: spot.z,
      rotY,
      group: built.group,
      dispose: built.dispose,
    });
  }

  return {
    group: root,
    colliders,
    footprints,
    parkedCars,
    buildingCount: footprints.length,
    parkedCarCount: parkedCars.length,
  };
}
