import {
  SOUTH_ROAD_Z,
  getIslandBoundsZ,
  getMainRoadZ,
  getNorthRoadZ,
  isOnLandOrBridge,
} from "./island-math.js";
import { getVehicleSpec, pickWeightedVehicle } from "./vehicle-catalog.js";
import { PRESETS, generateRecipeFromSeed } from "../buildings3d/recipes.js";

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getTargetRoadCurbZ(x, z, facingSouth) {
  if (z > SOUTH_ROAD_Z) return SOUTH_ROAD_Z + 4.3;
  if (z < getNorthRoadZ(x)) return getNorthRoadZ(x) - 4.3;
  if (facingSouth) return getMainRoadZ(x) - 6.0;
  return getMainRoadZ(x) + 6.0;
}

export function getApproxBuildingSize(recipe, scale) {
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
  if (arch === "bungalow") return { w: 9.2 * scale, d: 6.2 * scale, radiusX: 4.5 * scale, radiusZ: 3.3 * scale };
  if (arch === "stiltHouse") return { w: 6.8 * scale, d: 5.6 * scale, radiusX: 3.5 * scale, radiusZ: 2.9 * scale };
  if (arch === "roadsideStand") return { w: 4.6 * scale, d: 3.6 * scale, radiusX: 2.4 * scale, radiusZ: 1.9 * scale };
  return { w: 5.8 * scale, d: 5.4 * scale, radiusX: 3.0 * scale, radiusZ: 2.8 * scale };
}

function getViceKeyLots() {
  const marketRec = generateRecipeFromSeed(6101, "commercialHall");
  marketRec.commercial.variant = "commercial";
  marketRec.commercial.signText = "MARKET";
  marketRec.commercial.flatRoof = true;

  const baitRec = generateRecipeFromSeed(3102, "roadsideStand");
  if (baitRec.stand) baitRec.stand.signText = "BAIT";

  const tacosRec = generateRecipeFromSeed(3110, "roadsideStand");
  if (tacosRec.stand) tacosRec.stand.signText = "TACOS";

  const dinerRec = generateRecipeFromSeed(6102, "commercialHall");
  dinerRec.commercial.variant = "commercial";
  dinerRec.commercial.signText = "DINER";
  dinerRec.commercial.flatRoof = false;

  const surfRec = generateRecipeFromSeed(6103, "commercialHall");
  surfRec.commercial.variant = "commercial";
  surfRec.commercial.signText = "SURF";
  surfRec.commercial.flatRoof = true;

  const juiceRec = generateRecipeFromSeed(4109, "roadsideStand");
  if (juiceRec.stand) juiceRec.stand.signText = "JUICE";

  const marinaRec = generateRecipeFromSeed(6201, "commercialHall");
  marinaRec.commercial.variant = "boatShed";
  marinaRec.commercial.signText = "MARINA";

  const boatShed2 = generateRecipeFromSeed(6202, "commercialHall");
  boatShed2.commercial.variant = "boatShed";
  boatShed2.commercial.signText = "BOATS";

  const beachShack = generateRecipeFromSeed(5202, "roadsideStand");
  if (beachShack.stand) beachShack.stand.signText = "FISH";

  const lots = [
    { recipe: PRESETS.ref6, x: 8.5, z: 18.2, rotY: Math.PI, scale: 1.0, lotKind: "residential", parkCar: true },
    { recipe: generateRecipeFromSeed(3105, "porchCottage"), x: -4.5, z: 18.0, rotY: Math.PI, scale: 0.94, lotKind: "residential", parkCar: true },
    { recipe: PRESETS.ref5, x: -24.5, z: 18.0, rotY: Math.PI, scale: 1.0, lotKind: "commercial" },
    { recipe: generateRecipeFromSeed(3202, "mobileHome"), x: -37.5, z: 18.5, rotY: Math.PI, scale: 0.96, lotKind: "residential", parkCar: true },
    { recipe: PRESETS.ref7, x: 42.5, z: 18.5, rotY: Math.PI, scale: 1.0, lotKind: "commercial" },
    { recipe: generateRecipeFromSeed(3106, "bungalow"), x: 28.5, z: 18.5, rotY: Math.PI, scale: 0.95, lotKind: "residential", parkCar: true },
    { recipe: marketRec, x: 69.5, z: 18.5, rotY: Math.PI, scale: 1.0, lotKind: "commercial" },
    { recipe: baitRec, x: -71.0, z: 18.0, rotY: Math.PI, scale: 0.96, lotKind: "commercial" },
    { recipe: generateRecipeFromSeed(3103, "porchCottage"), x: -57.5, z: 18.0, rotY: Math.PI, scale: 0.94, lotKind: "residential", parkCar: true },
    { recipe: generateRecipeFromSeed(3101, "bungalow"), x: -95.0, z: 17.5, rotY: Math.PI, scale: 0.92, lotKind: "residential", parkCar: true },
    { recipe: tacosRec, x: 96.5, z: 18.2, rotY: Math.PI, scale: 0.95, lotKind: "commercial" },
    { recipe: PRESETS.ref4, x: -3.5, z: -14.8, rotY: 0, scale: 1.0, lotKind: "residential", parkCar: true },
    { recipe: generateRecipeFromSeed(4106, "bungalow"), x: 10.0, z: -14.8, rotY: 0, scale: 0.94, lotKind: "residential", parkCar: true },
    { recipe: PRESETS.ref1, x: -37.0, z: -15.2, rotY: 0, scale: 1.0, lotKind: "residential", parkCar: true },
    { recipe: generateRecipeFromSeed(4202, "mobileHome"), x: -23.5, z: -15.2, rotY: 0, scale: 0.96, lotKind: "residential", parkCar: true },
    { recipe: dinerRec, x: -65.5, z: -15.4, rotY: 0, scale: 0.98, lotKind: "commercial" },
    { recipe: surfRec, x: 36.5, z: -14.2, rotY: 0, scale: 0.98, lotKind: "commercial" },
    { recipe: juiceRec, x: 64.0, z: -13.5, rotY: 0, scale: 0.94, lotKind: "commercial" },
    { recipe: generateRecipeFromSeed(4110, "porchCottage"), x: 76.0, z: -13.2, rotY: 0, scale: 0.94, lotKind: "residential", parkCar: true },
    { recipe: generateRecipeFromSeed(4101, "porchCottage"), x: -95.0, z: -15.2, rotY: 0, scale: 0.94, lotKind: "residential", parkCar: true },
    { recipe: marinaRec, x: -65.0, z: 44.5, rotY: Math.PI, scale: 1.04, lotKind: "boatShed" },
    { recipe: generateRecipeFromSeed(2201, "mobileHome"), x: -37.5, z: 42.5, rotY: Math.PI, scale: 0.95, lotKind: "residential", parkCar: true },
    { recipe: generateRecipeFromSeed(2104, "porchCottage"), x: -24.5, z: 43.0, rotY: Math.PI, scale: 0.95, lotKind: "waterfront", parkCar: true },
    { recipe: PRESETS.ref2, x: -5.5, z: 43.0, rotY: Math.PI, scale: 1.0, lotKind: "waterfront", parkCar: true },
    { recipe: generateRecipeFromSeed(2203, "mobileHome"), x: 10.5, z: 42.5, rotY: Math.PI, scale: 0.95, lotKind: "residential", parkCar: true },
    { recipe: PRESETS.ref3, x: 28.0, z: 43.5, rotY: Math.PI, scale: 1.0, lotKind: "waterfront", parkCar: true },
    { recipe: generateRecipeFromSeed(2106, "stiltHouse"), x: 42.5, z: 43.0, rotY: Math.PI, scale: 0.95, lotKind: "waterfront", parkCar: true },
    { recipe: boatShed2, x: 68.0, z: 43.5, rotY: Math.PI, scale: 0.98, lotKind: "boatShed" },
    { recipe: generateRecipeFromSeed(2109, "stiltHouse"), x: 95.0, z: 39.5, rotY: Math.PI, scale: 0.92, lotKind: "waterfront" },
    { recipe: beachShack, x: 34, z: -36.5, rotY: 0, scale: 0.92, lotKind: "commercial" },
  ];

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
    lots.push({
      recipe: generateRecipeFromSeed(lot.seed, lot.arch),
      x: lot.x,
      z,
      rotY: 0,
      scale: 0.94,
      lotKind: lot.arch === "stiltHouse" ? "waterfront" : "residential",
      parkCar: lot.x > -75,
    });
  }

  return lots;
}

/**
 * Pure-JS deterministic static layout for the Vice Key island (no Three.js).
 * Produces the exact building colliders and initial parked vehicle placements
 * used by the authoritative server.
 */
export function buildIslandStaticLayout(seed = 7777) {
  const rng = makeRng(seed);
  const lots = getViceKeyLots();
  const colliders = [];
  const parkingLotSpots = [];
  const drivewaySpots = [];

  for (const lot of lots) {
    const { recipe, x, z, rotY = 0, scale = 1.0, lotKind = "residential", parkCar = false } = lot;
    const arch = recipe.archetype || "bungalow";
    const sz = getApproxBuildingSize(recipe, scale);
    colliders.push({ x, z, halfW: sz.radiusX, halfD: sz.radiusZ });

    const facingSouth = Math.abs(rotY) < Math.PI * 0.5;
    const frontDirZ = facingSouth ? 1 : -1;
    const roadCurbZ = getTargetRoadCurbZ(x, z, facingSouth);

    if (lotKind === "commercial" || lotKind === "boatShed") {
      const stallBaseZ = roadCurbZ - frontDirZ * 2.35;
      const stallXs = [x - 3.3, x - 0.5, x + 2.3];
      for (let i = 0; i < stallXs.length; i++) {
        parkingLotSpots.push({
          x: stallXs[i],
          z: stallBaseZ,
          rotY: facingSouth ? -Math.PI * 0.5 : Math.PI * 0.5,
          axis: "ns",
        });
      }
      continue;
    }

    if (lotKind === "waterfront") {
      const driveX = x + (facingSouth ? -sz.radiusX * 0.55 : sz.radiusX * 0.55);
      const startZ = z + frontDirZ * (sz.radiusZ * 0.5);
      const driveLen = Math.abs(roadCurbZ - startZ);
      if (driveLen > 1.2 && parkCar) {
        const driveZ = (startZ + roadCurbZ) * 0.5;
        drivewaySpots.push({
          x: driveX,
          z: driveZ - frontDirZ * Math.min(1.1, driveLen * 0.2),
          rotY: facingSouth ? -Math.PI * 0.5 : Math.PI * 0.5,
          axis: "ns",
        });
      }
      continue;
    }

    const driveSide = arch === "bungalow" ? -1 : 1;
    const driveX = x + (facingSouth ? driveSide : -driveSide) * (sz.radiusX * 0.65);
    const driveStartZ = z + frontDirZ * (sz.radiusZ * 0.45);
    const driveLen = Math.abs(roadCurbZ - driveStartZ);
    if (driveLen > 4.0 && parkCar) {
      const driveZ = (driveStartZ + roadCurbZ) * 0.5;
      drivewaySpots.push({
        x: driveX,
        z: driveZ - frontDirZ * 0.5,
        rotY: facingSouth ? -Math.PI * 0.5 : Math.PI * 0.5,
        axis: "ns",
      });
    }
  }

  function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const parkedCarBounds = [];
  const initialParkedVehicles = [];

  function canPlace(px, pz) {
    if (!isOnLandOrBridge(px, pz, 2.0)) return false;
    for (const c of colliders) {
      if (Math.abs(px - c.x) < c.halfW + 1.8 && Math.abs(pz - c.z) < c.halfD + 1.8) return false;
    }
    for (const c of parkedCarBounds) {
      if (Math.abs(px - c.x) < c.halfW + 1.8 && Math.abs(pz - c.z) < c.halfD + 1.8) return false;
    }
    return true;
  }

  function addParked(spot, jitter = 0.04, pool = "all", forcedModelId = null) {
    if (!canPlace(spot.x, spot.z)) return false;
    const picked = forcedModelId
      ? { modelId: forcedModelId, colorHex: null }
      : pickWeightedVehicle(rng, { pool });
    const spec = getVehicleSpec(picked.modelId);
    const rotY = spot.rotY + (rng() - 0.5) * jitter;
    const heading = rotY + Math.PI * 0.5;
    const estLen = (spec.radius || 1.44) * 3.0;
    const estWid = (spec.radius || 1.44) * 1.4;
    const halfW = spot.axis === "ew" ? estLen * 0.46 : estWid * 0.48;
    const halfD = spot.axis === "ew" ? estWid * 0.48 : estLen * 0.46;
    parkedCarBounds.push({ x: spot.x, z: spot.z, halfW, halfD });
    initialParkedVehicles.push({
      modelId: picked.modelId,
      colorHex: picked.colorHex ?? null,
      x: Math.round(spot.x * 100) / 100,
      z: Math.round(spot.z * 100) / 100,
      heading: Math.round(heading * 1000) / 1000,
    });
    return true;
  }

  shuffleInPlace(parkingLotSpots);
  const signatureCommercial = ["policeCruiser", "iceCreamTruck", "cargoVan", "towTruck", "ambulance"];
  for (const spot of parkingLotSpots) {
    if (rng() < 0.8) {
      const forced = signatureCommercial.length > 0 ? signatureCommercial.shift() : null;
      addParked(spot, 0.06, "commercial", forced);
    }
  }

  shuffleInPlace(drivewaySpots);
  const signatureResidential = ["offroadJeep", "redConvertible", "beachBuggy", "classicMuscle"];
  for (const spot of drivewaySpots) {
    if (rng() < 0.72) {
      const forced = signatureResidential.length > 0 ? signatureResidential.shift() : null;
      addParked(spot, 0.04, "residential", forced);
    }
  }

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
    if (addParked(spot, 0.05, "roadside", forced)) roadCars++;
  }

  // Water vehicles moored next to piers (30% chance per pier)
  const pierDefs = [];
  const southPierXs = [-96, -82, -65, -52, -38, -24, -10, 6, 22, 37, 56, 72, 88, 102];
  southPierXs.forEach((px, idx) => {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    const len = idx % 3 === 0 ? 15.5 : idx % 2 === 0 ? 11.5 : 8.5;
    pierDefs.push({ x: px, shoreZ: b.southZ, dirZ: 1, length: len, width: px === -65 || px === 37 ? 3.2 : 2.5 });
  });
  const nwPierXs = [-98, -84, -70, -56, -42];
  nwPierXs.forEach((px, idx) => {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    pierDefs.push({ x: px, shoreZ: b.northZ, dirZ: -1, length: idx % 2 === 0 ? 11.0 : 8.0, width: 2.4 });
  });
  for (const px of [12, 46, 76]) {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    pierDefs.push({ x: px, shoreZ: b.northZ, dirZ: -1, length: 14.5, width: 2.8 });
  }

  for (const pier of pierDefs) {
    if (rng() >= 0.3) continue;
    let picked = pickWeightedVehicle(rng, { pool: "water" });
    let spec = getVehicleSpec(picked.modelId);
    for (let tries = 0; tries < 8 && spec.category !== "watercraft"; tries++) {
      picked = pickWeightedVehicle(rng, { pool: "water" });
      spec = getVehicleSpec(picked.modelId);
    }
    if (spec.category !== "watercraft") continue;

    const side = rng() < 0.5 ? -1 : 1;
    const vx = pier.x + side * (pier.width * 0.5 + (spec.radius || 1.3) * 0.85 + 0.35);
    const vz = pier.shoreZ + pier.dirZ * (pier.length * 0.65);
    const heading = (pier.dirZ > 0 ? 0 : Math.PI) + (rng() - 0.5) * 0.14;
    initialParkedVehicles.push({
      modelId: picked.modelId,
      colorHex: picked.colorHex ?? null,
      x: Math.round(vx * 100) / 100,
      z: Math.round(vz * 100) / 100,
      heading: Math.round(heading * 1000) / 1000,
    });
  }

  return { colliders, initialParkedVehicles };
}

/**
 * Spatial index for static AABB building colliders so physics checks only nearby buildings.
 */
export class StaticColliderGrid {
  constructor(colliders = [], cellSize = 24) {
    this.cellSize = cellSize;
    this.all = colliders;
    this.cells = new Map();
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const minX = Math.floor((c.x - c.halfW) / cellSize);
      const maxX = Math.floor((c.x + c.halfW) / cellSize);
      const minZ = Math.floor((c.z - c.halfD) / cellSize);
      const maxZ = Math.floor((c.z + c.halfD) / cellSize);
      for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          const key = `${cx},${cz}`;
          let bucket = this.cells.get(key);
          if (!bucket) {
            bucket = [];
            this.cells.set(key, bucket);
          }
          bucket.push(c);
        }
      }
    }
  }

  query(x, z, pad = 4) {
    const cs = this.cellSize;
    const minX = Math.floor((x - pad) / cs);
    const maxX = Math.floor((x + pad) / cs);
    const minZ = Math.floor((z - pad) / cs);
    const maxZ = Math.floor((z + pad) / cs);
    const out = [];
    const seen = new Set();
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const bucket = this.cells.get(`${cx},${cz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (!seen.has(c)) {
            seen.add(c);
            out.push(c);
          }
        }
      }
    }
    return out;
  }
}
