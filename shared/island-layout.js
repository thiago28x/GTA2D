import { getApproxBuildingSize, getAssetApproxSize, recipeSignText } from "./building-footprints.js";
export { getApproxBuildingSize, getAssetApproxSize, recipeSignText } from "./building-footprints.js";
import { taxiDepotColliders } from "./taxi-depot.js";
import { impoundColliders } from "./impound-yard.js";
import { resolveMapGround } from "./ground-resolver.js";
import { getMangroveAsset } from "./mangrove-assets.js";
import { RUST_HARBOR_ID } from "./rust-harbor.js";
import { bridgeHeight, getIslandBoundsZ, getMainRoadZ, getNorthRoadBaseZ, getNorthRoadZ, getPierDefs, getSouthRoadZ, isOnLandOrBridge } from "./island-math.js";
import { isHolidayCar } from "./holiday-car-models.js";
import { getVehicleSpec, pickWeightedVehicle, rollVehiclePaletteColor } from "./vehicle-catalog.js";
import {
  getEffectiveParkingSpots,
  isPierParkingTarget,
  isSeaplaneParkingModel,
  localOffsetToWorldSpot,
  pickVehicleForParkingSpot,
  PIER_BOAT_SPAWN_CHANCE,
} from "./parking-spots.js";
import { addAuthoredPierParking, fillViceKeyPierSupply } from "./pier-parking.js";
import { faceBerthOffshore, pierSeawardSign } from "./pier-shore.js";
import { canVehicleSpawnInZone, vehicleSpawnZoneAt } from "./vehicle-zones.js";
import { createParkingRoadQuery } from "./parking-road-footprint.js";
export { isVehicleFootprintClearOfRoads } from "./parking-road-footprint.js";
import { getRoadLayout } from "./road-furniture.js";
import { PRESETS, generateRecipeFromSeed } from "../buildings3d/recipes.js";
import { manateeMailboxCollider } from "./manatee-mailbox.js";
import { beachShowerColliders } from "./beach-shower.js";
import { roadClosureCollider } from "./road-closure-props.js";
import { poolPropCollider } from "./pool-props.js";
import { beehivePropCollider } from "./beehive-prop.js";
import { fishingCampCollider } from "./fishing-camp-props.js";
import { fenderBenderColliders } from "./fender-bender-billboard.js";

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getTargetRoadCurbZ(x, z, facingSouth, map = null) {
  const southRoadZ = getSouthRoadZ(map);
  const northRoadBaseZ = getNorthRoadBaseZ(map);
  if (z > southRoadZ + 2) return southRoadZ + 4.3;
  if (z < northRoadBaseZ - 2) return getNorthRoadZ(x, map) - 4.3;
  if (facingSouth) return getMainRoadZ(x, map) - 6.0;
  return getMainRoadZ(x, map) + 6.0;
}

// On Vice Key, the broad lot rectangle remains useful for indexing and parking
// layout. For actual driving, narrow-phase collision follows the rotated lot.
// The listed storefronts have separately described walls and open frontage,
// so vehicles must not hit their unbuilt parking/porch envelope.
const VICE_KEY_OPEN_FRONTAGE = new Set([
  "citrus-grocery", "garden-grocery", "salt-coffee", "shoreline-diner",
  "vk-lot-37", "vk-lot-225", "vk-lot-227", "vk-lot-239", "vk-lot-280",
]);

export function buildingDrivingFootprint(map, id, size) {
  if (size.shopDriveShape) return size.shopDriveShape;
  if (map?.regionId !== "vice-key-1") return undefined;
  if (VICE_KEY_OPEN_FRONTAGE.has(id) && size.body) return size.body;
  return { halfW: size.radiusX, halfD: size.radiusZ, offsetZ: 0 };
}

export function getRotatedAabbExtents(radiusX, radiusZ, rotY = 0) {
  const c = Math.abs(Math.cos(rotY));
  const s = Math.abs(Math.sin(rotY));
  return {
    halfW: radiusX * c + radiusZ * s,
    halfD: radiusX * s + radiusZ * c,
  };
}

/** Index the entire lot and any real structure that overhangs it. */
export function getBuildingColliderExtents(size, rotY) {
  let radiusX = size.radiusX, radiusZ = size.radiusZ;
  const shape = size.shopDriveShape;
  if (shape) {
    for (const part of [shape, ...(shape.wings ?? [])]) {
      radiusX = Math.max(radiusX, Math.abs(part.offsetX ?? 0) + part.halfW);
      radiusZ = Math.max(radiusZ, Math.abs(part.offsetZ) + part.halfD);
    }
  }
  return getRotatedAabbExtents(radiusX, radiusZ, rotY);
}

/** Solid parts of a building with an intentionally open court or bay. */
export function getBuildingPartColliders(size, x, z, rotY = 0) {
  if (size.bodyParts) {
    const sin = Math.sin(rotY), cos = Math.cos(rotY);
    return size.bodyParts.map(({ x: u, z: v, heading, halfW, halfD, walkY }) => {
      const rotation = rotY + heading;
      const part = { halfW, halfD, offsetZ: 0 };
      return {
        x: x + u * cos + v * sin, z: z - u * sin + v * cos,
        ...getRotatedAabbExtents(halfW, halfD, rotation),
        rotY: rotation, body: part, drivingFootprint: part,
        ...(walkY != null ? {walkY} : {}),
      };
    });
  }
  const opening = size.bayHalfWidth;
  if (!(opening > 0) || opening >= size.radiusX) return null;
  const wallHalfW = (size.radiusX - opening) * .5;
  const wallOffset = opening + wallHalfW;
  // Short overlapping boxes keep the conservative world AABB from swallowing
  // the open lane when the garage is placed at an angle.
  const count = Math.max(1, Math.ceil(size.d / 2.10));
  const run = size.d / count;
  const halfD = run * .5 + .012;
  const extents = getRotatedAabbExtents(wallHalfW, halfD, rotY);
  const sin = Math.sin(rotY), cos = Math.cos(rotY);
  const walls = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const u = side * wallOffset, v = -size.radiusZ + (i + .5) * run;
      walls.push({
        x: x + u * cos + v * sin, z: z - u * sin + v * cos,
        ...extents, rotY, body: { halfW: wallHalfW, halfD, offsetZ: 0 },
      });
    }
  }
  return walls;
}

const HOUSE_ARCHETYPES = new Set(["bungalow", "porchCottage", "mobileHome", "stiltHouse", "floridaSuburban"]);

// Reverse lookup so default lots built from a PRESETS entry report their key.
const PRESET_KEY_BY_RECIPE = new Map(Object.entries(PRESETS).map(([key, recipe]) => [recipe, key]));

export function buildingAnchor({ id, recipe, presetKey, x, z, rotY, scale,
    sz = getApproxBuildingSize(recipe,scale), interior }) {
  return {
    id,
    presetKey: presetKey ?? PRESET_KEY_BY_RECIPE.get(recipe) ?? null,
    category: recipe?.category || null,
    archetype: recipe?.archetype || "bungalow",
    signText: recipeSignText(recipe),
    ...(interior ? { interior } : {}),
    x,
    z,
    rotY,
    scale,
    radiusX: sz.radiusX,
    radiusZ: sz.radiusZ,
    bodyHalfW: sz.body?.halfW ?? sz.radiusX,
    bodyHalfD: sz.body?.halfD ?? sz.radiusZ,
    bodyOffsetZ: sz.body?.offsetZ ?? 0,
    ...(sz.platform ? { platformFloorY: sz.platform.floorY } : {}),
  };
}
const BACKYARD_BIKE_IDS = ["bmxBike", "bicycle", "scooter"];

// Used by runtime layout and the editor's selection inspector. Detailed
// aliases, model dimensions, and raised approach height resolve identically.
export function authoredBuildingAnchor(entry, sz = getAssetApproxSize(entry.assetType,entry.seed,
  Number(entry.scale) || 1,entry.shopMassing)) {
  if (!entry.assetType?.startsWith("house:") || sz.isFlat) return null;
  const x=Number(entry.pos?.[0]) || 0,z=Number(entry.pos?.[2]) || 0;
  const rotY=Number(entry.rotY) || 0,scale=Number(entry.scale) || 1;
  return {
    id: entry.id,
    assetType: entry.assetType,
    presetKey: sz.presetKey ?? null,
    category: sz.category ?? null,
    archetype: sz.archetype || "bungalow",
    signText: sz.signText ?? null,
    ...(entry.interior ? { interior: entry.interior } : {}),
    x,
    z,
    rotY,
    scale,
    radiusX: sz.radiusX,
    radiusZ: sz.radiusZ,
    bodyHalfW: sz.body?.halfW ?? sz.radiusX,
    bodyHalfD: sz.body?.halfD ?? sz.radiusZ,
    bodyOffsetZ: sz.body?.offsetZ ?? 0,
    ...(sz.platform ? { platformFloorY: sz.platform.floorY } : {}),
  };
}

export function getViceKeyLots(map = null) {
  if (map?.regionId === RUST_HARBOR_ID || map?.terrain?.authoredOnly) return [];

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
    { id: "lot-01-ref6", recipe: PRESETS.ref6, x: 8.5, z: 18.2, rotY: Math.PI, scale: 1.0, lotKind: "residential", borderStyle: "picket", parkCar: true },
    { id: "lot-02-cottage-3105", recipe: generateRecipeFromSeed(3105, "porchCottage"), x: -4.5, z: 18.0, rotY: Math.PI, scale: 0.94, lotKind: "residential", borderStyle: "hedge", parkCar: true },
    { id: "lot-03-ref5", recipe: PRESETS.ref5, x: -24.5, z: 18.0, rotY: Math.PI, scale: 1.0, lotKind: "commercial", borderStyle: "picket" },
    { id: "lot-04-mobile-3202", recipe: generateRecipeFromSeed(3202, "mobileHome"), x: -37.5, z: 18.5, rotY: Math.PI, scale: 0.96, lotKind: "residential", borderStyle: "wall", parkCar: true },
    { id: "lot-05-ref7", recipe: PRESETS.ref7, x: 42.5, z: 18.5, rotY: Math.PI, scale: 1.0, lotKind: "commercial", borderStyle: "hedge" },
    { id: "lot-06-bungalow-3106", recipe: generateRecipeFromSeed(3106, "bungalow"), x: 28.5, z: 18.5, rotY: Math.PI, scale: 0.95, lotKind: "residential", borderStyle: "picket", parkCar: true },
    { id: "lot-07-market-6101", recipe: marketRec, x: 69.5, z: 18.5, rotY: Math.PI, scale: 1.0, lotKind: "commercial", borderStyle: "wall" },
    { id: "lot-08-bait-3102", recipe: baitRec, x: -71.0, z: 18.0, rotY: Math.PI, scale: 0.96, lotKind: "commercial", borderStyle: "picket" },
    { id: "lot-09-cottage-3103", recipe: generateRecipeFromSeed(3103, "porchCottage"), x: -57.5, z: 18.0, rotY: Math.PI, scale: 0.94, lotKind: "residential", borderStyle: "hedge", parkCar: true },
    { id: "lot-10-bungalow-3101", recipe: generateRecipeFromSeed(3101, "bungalow"), x: -95.0, z: 17.5, rotY: Math.PI, scale: 0.92, lotKind: "residential", borderStyle: "picket", parkCar: true },
    { id: "lot-11-tacos-3110", recipe: tacosRec, x: 96.5, z: 18.2, rotY: Math.PI, scale: 0.95, lotKind: "commercial", borderStyle: "wall" },
    { id: "lot-12-ref4", recipe: PRESETS.ref4, x: -3.5, z: -14.8, rotY: 0, scale: 1.0, lotKind: "residential", borderStyle: "picket", parkCar: true },
    { id: "lot-13-bungalow-4106", recipe: generateRecipeFromSeed(4106, "bungalow"), x: 10.0, z: -14.8, rotY: 0, scale: 0.94, lotKind: "residential", borderStyle: "wall", parkCar: true },
    { id: "lot-14-ref1", recipe: PRESETS.ref1, x: -37.0, z: -15.2, rotY: 0, scale: 1.0, lotKind: "residential", borderStyle: "picket", parkCar: true },
    { id: "lot-15-mobile-4202", recipe: generateRecipeFromSeed(4202, "mobileHome"), x: -23.5, z: -15.2, rotY: 0, scale: 0.96, lotKind: "residential", borderStyle: "hedge", parkCar: true },
    { id: "lot-16-diner-6102", recipe: dinerRec, x: -65.5, z: -15.4, rotY: 0, scale: 0.98, lotKind: "commercial", borderStyle: "wall" },
    { id: "lot-17-surf-6103", recipe: surfRec, x: 36.5, z: -14.2, rotY: 0, scale: 0.98, lotKind: "commercial", borderStyle: "hedge" },
    { id: "lot-18-juice-4109", recipe: juiceRec, x: 64.0, z: -13.5, rotY: 0, scale: 0.94, lotKind: "commercial", borderStyle: "picket" },
    { id: "lot-19-cottage-4110", recipe: generateRecipeFromSeed(4110, "porchCottage"), x: 76.0, z: -13.2, rotY: 0, scale: 0.94, lotKind: "residential", borderStyle: "hedge", parkCar: true },
    { id: "lot-20-cottage-4101", recipe: generateRecipeFromSeed(4101, "porchCottage"), x: -95.0, z: -15.2, rotY: 0, scale: 0.94, lotKind: "residential", borderStyle: "picket", parkCar: true },
    { id: "lot-21-marina-6201", recipe: marinaRec, x: -65.0, z: 44.5, rotY: Math.PI, scale: 1.04, lotKind: "boatShed", borderStyle: "wood" },
    { id: "lot-22-mobile-2201", recipe: generateRecipeFromSeed(2201, "mobileHome"), x: -37.5, z: 42.5, rotY: Math.PI, scale: 0.95, lotKind: "residential", borderStyle: "picket", parkCar: true },
    { id: "lot-23-cottage-2104", recipe: generateRecipeFromSeed(2104, "porchCottage"), x: -24.5, z: 43.0, rotY: Math.PI, scale: 0.95, lotKind: "waterfront", borderStyle: "wood", parkCar: true },
    { id: "lot-24-ref2", recipe: PRESETS.ref2, x: -5.5, z: 43.0, rotY: Math.PI, scale: 1.0, lotKind: "waterfront", borderStyle: "wood", parkCar: true },
    { id: "lot-25-mobile-2203", recipe: generateRecipeFromSeed(2203, "mobileHome"), x: 10.5, z: 42.5, rotY: Math.PI, scale: 0.95, lotKind: "residential", borderStyle: "hedge", parkCar: true },
    { id: "lot-26-ref3", recipe: PRESETS.ref3, x: 28.0, z: 43.5, rotY: Math.PI, scale: 1.0, lotKind: "waterfront", borderStyle: "wood", parkCar: true },
    { id: "lot-27-stilt-2106", recipe: generateRecipeFromSeed(2106, "stiltHouse"), x: 42.5, z: 43.0, rotY: Math.PI, scale: 0.95, lotKind: "waterfront", borderStyle: "wood", parkCar: true },
    { id: "lot-28-boats-6202", recipe: boatShed2, x: 68.0, z: 43.5, rotY: Math.PI, scale: 0.98, lotKind: "boatShed", borderStyle: "wood" },
    { id: "lot-29-stilt-2109", recipe: generateRecipeFromSeed(2109, "stiltHouse"), x: 95.0, z: 39.5, rotY: Math.PI, scale: 0.92, lotKind: "waterfront", borderStyle: "wood" },
  ];

  const nwLots = [
    { id: "lot-30-stilt-5101", x: -88, seed: 5101, arch: "stiltHouse" },
    { id: "lot-31-stilt-5102", x: -69, seed: 5102, arch: "stiltHouse" },
    { id: "lot-32-cottage-5103", x: -56, seed: 5103, arch: "porchCottage" },
    { id: "lot-33-stilt-5104", x: -36, seed: 5104, arch: "stiltHouse" },
  ];
  for (const lot of nwLots) {
    const b = getIslandBoundsZ(lot.x, map);
    if (!b) continue;
    const z = Math.max(b.northZ + 7.5, -39.2);
    if (z > -33.5) continue;
    lots.push({
      id: lot.id,
      recipe: generateRecipeFromSeed(lot.seed, lot.arch),
      x: lot.x,
      z,
      rotY: 0,
      scale: 0.94,
      lotKind: lot.arch === "stiltHouse" ? "waterfront" : "residential",
      borderStyle: "picket",
      parkCar: lot.x > -75,
    });
  }

  lots.push({
    id: "lot-34-fish-5202",
    recipe: beachShack,
    x: 34,
    z: -36.5,
    rotY: 0,
    scale: 0.92,
    lotKind: "commercial",
    borderStyle: "wood",
  });

  return lots;
}

/**
 * Pure-JS deterministic static layout for any island region (no Three.js).
 * Produces the exact building colliders and initial parked vehicle placements
 * used by the authoritative server.
 */
export function buildIslandStaticLayout(seedOrOptions = 7777) {
  const opts =
    typeof seedOrOptions === "object" && seedOrOptions !== null
      ? seedOrOptions
      : { seed: seedOrOptions };
  return buildLayout(opts, { includeColliders: true, includeParking: true });
}

// Online doors and pickups need the same ordered anchors as the room.
// Only the marina story placement also needs the canonical colliders.
// Keep the partial result out of the server/solo layout API.
export function buildIslandClientLayout(map, { includeColliders = false } = {}) {
  return buildLayout({ map }, { includeColliders, includeParking: false });
}

function buildLayout(opts, { includeColliders, includeParking }) {
  const map = opts.map ?? null;
  const ground = includeParking && map?.objects?.length ? resolveMapGround(map) : null;
  const lots = getViceKeyLots(map);
  const lotById = new Map(lots.map((l) => [l.id, l]));
  const overridesById = new Map();
  const addedObjects = [];
  const clonedObjects = [];

  if (Array.isArray(map?.objects)) {
    for (const entry of map.objects) {
      if (!entry || typeof entry.id !== "string") continue;
      if (entry.source === "default" || !entry.source) {
        overridesById.set(entry.id, entry);
      } else if (entry.source === "added" && !entry.deleted) {
        addedObjects.push(entry);
      } else if (entry.source === "clone" && !entry.deleted) {
        clonedObjects.push(entry);
      }
    }
  }

  const colliders = includeColliders ? [] : null;
  const buildingAnchors = [];
  const parkingLotSpots = [];
  const drivewaySpots = [];
  const backyardSpots = [];
  const authoredParkingSpots = [];

  function queueAuthoredSpots(entry, explicitSpots = null) {
    if (isPierParkingTarget(entry)) return false;
    const spots = Array.isArray(explicitSpots) ? explicitSpots : getEffectiveParkingSpots(entry);
    if (!spots.length) return false;
    for (const spot of spots) {
      authoredParkingSpots.push({ entry, spot });
    }
    return true;
  }

  function addHouseBackyardSpot(x, z, rotY, sz) {
    backyardSpots.push({ x, z, rotY, radiusX: sz.radiusX, radiusZ: sz.radiusZ });
  }

  for (const lot of lots) {
    const ov = overridesById.get(lot.id);
    if (ov?.deleted) continue;

    const x = Array.isArray(ov?.pos) ? Number(ov.pos[0]) : lot.x;
    const z = Array.isArray(ov?.pos) ? Number(ov.pos[2]) : lot.z;
    const rotY = ov?.rotY !== undefined ? Number(ov.rotY) : (lot.rotY ?? 0);
    const scale = ov?.scale !== undefined ? Number(ov.scale) : (lot.scale ?? 1.0);

    const recipe = ov?.randomBuildingSeed ? generateRecipeFromSeed(ov.randomBuildingSeed) : lot.recipe;
    const sz = getApproxBuildingSize(recipe, scale);
    buildingAnchors.push(buildingAnchor({ id: lot.id, recipe, x, z, rotY, scale, sz, interior: ov?.interior }));
    if (!includeColliders) continue;
    const rotExt = getBuildingColliderExtents(sz, rotY);
    colliders.push({ x, z, ...rotExt, rotY, body: sz.body, platform: sz.platform, radiusX: sz.radiusX, radiusZ: sz.radiusZ,
      ownerId: lot.id,
      drivingFootprint: buildingDrivingFootprint(map, lot.id, sz) });
    if (!includeParking) continue;

    const { lotKind = "residential", parkCar = false } = lot;
    const arch = recipe.archetype || "bungalow";
    if (Array.isArray(ov?.parkingSpots)) {
      queueAuthoredSpots({ pos: [x, 0, z], rotY, scale, id: lot.id }, ov.parkingSpots);
      continue;
    }

    if (HOUSE_ARCHETYPES.has(arch)) {
      addHouseBackyardSpot(x, z, rotY, sz);
    }

    const facingSouth = Math.abs(rotY) < Math.PI * 0.5;
    const frontDirZ = facingSouth ? 1 : -1;
    const roadCurbZ = getTargetRoadCurbZ(x, z, facingSouth, map);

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

  for (const entry of addedObjects) {
    if (includeColliders) {
      const mailbox = manateeMailboxCollider(entry);
      if (mailbox) colliders.push(mailbox);
      colliders.push(...beachShowerColliders(entry));
      colliders.push(...fenderBenderColliders(entry));
      const propObstacle = roadClosureCollider(entry) ?? poolPropCollider(entry) ?? fishingCampCollider(entry) ?? beehivePropCollider(entry);
      if (propObstacle) colliders.push(propObstacle);
    }
    if (entry.assetType?.startsWith("house:")) {
      const sz = getAssetApproxSize(entry.assetType, entry.seed, Number(entry.scale) || 1, entry.shopMassing);
      const anchor = authoredBuildingAnchor(entry, sz);
      if (anchor) buildingAnchors.push(anchor);
      if (!includeColliders) continue;

      // Flat sites can still own obstacles and parking, even without a door.
      colliders.push(...(entry.assetType === "house:taxiDepot" ? taxiDepotColliders(entry) : impoundColliders(entry)).map((c) => ({ ...c, ownerId: entry.id })));
      const queuedSpots = includeParking && queueAuthoredSpots(entry);
      if (!anchor) continue;
      const { x, z, rotY } = anchor;
      const rotExt = getBuildingColliderExtents(sz, rotY);
      const walls = getBuildingPartColliders(sz, x, z, rotY);
      if (walls) colliders.push(...walls.map((w) => ({ ...w, ownerId: entry.id })));
      else colliders.push({ x, z, ...rotExt, rotY, body: sz.body, platform: sz.platform, radiusX: sz.radiusX, radiusZ: sz.radiusZ,
      ownerId: entry.id,
      drivingFootprint: buildingDrivingFootprint(map, entry.id, sz) });

      // Buildings with authored (or explicitly cleared) parkingSpots suppress
      // legacy auto-generated driveway spots so cars never double-spawn.
      if (!includeParking || Array.isArray(entry.parkingSpots) || queuedSpots) continue;

      // Editor road-generated lots have authored parking (explicit car objects
      // parented to the lot). Curated district frontage stays car-free unless
      // parking is authored explicitly, so narrow verges remain clear.
      if (entry.roadGen || entry.id?.startsWith("fd-") || map?.regionId === RUST_HARBOR_ID
          || sz.skipLegacyParking || sz.archetype === "bluthsFrozenBanana" || getMangroveAsset(entry.assetType)) continue;

      if (HOUSE_ARCHETYPES.has(sz.archetype)) {
        addHouseBackyardSpot(x, z, rotY, sz);
      }

      if (!ground) {
        const offsetX = rotExt.halfW + 3.4;
        const offsetZ = rotExt.halfD + 3.4;
        const isHouse = HOUSE_ARCHETYPES.has(sz.archetype);
        const facingSouth = Math.cos(rotY) >= 0;
        drivewaySpots.push(
          { x: x - offsetX, z, rotY: Math.PI * 0.5, axis: "ew" },
          { x: x + offsetX, z, rotY: Math.PI * 0.5, axis: "ew" }
        );
        if (!isHouse || !facingSouth) {
          drivewaySpots.push({ x, z: z - offsetZ, rotY: 0, axis: "ns" });
        }
        if (!isHouse || facingSouth) {
          drivewaySpots.push({ x, z: z + offsetZ, rotY: 0, axis: "ns" });
        }
        continue;
      }
      const drive = ground.getOwner(entry.id)?.driveway;
      if (!drive) continue;
      const [px,pz] = drive.port;
      const dx = drive.target[0]-px, dz = drive.target[1]-pz;
      const length = Math.hypot(dx,dz);
      const heading = Math.atan2(dx,dz);
      for (let dist = 2.5; dist < length; dist += .5) {
        const sx = px + dx * dist / length, sz = pz + dz * dist / length;
        if (!ground.validateCarAt(sx,sz,heading)) continue;
        drivewaySpots.push({x:sx, z:sz, rotY:heading-Math.PI/2,
          axis:Math.abs(dx)>Math.abs(dz) ? "ew" : "ns", resolved:true});
        break;
      }
    }
  }

  for (const entry of clonedObjects) {
    if (entry.category === "building") {
      const srcLot = lotById.get(entry.cloneFrom);
      if (!srcLot) continue;
      const x = Number(entry.pos?.[0]) || 0;
      const z = Number(entry.pos?.[2]) || 0;
      const rotY = Number(entry.rotY) || 0;
      const scale = Number(entry.scale) || 1;
      const recipe = entry.randomBuildingSeed ? generateRecipeFromSeed(entry.randomBuildingSeed) : srcLot.recipe;
      const sz = getApproxBuildingSize(recipe, scale);
      buildingAnchors.push(buildingAnchor({ id: entry.id, recipe, x, z, rotY, scale, sz, interior: entry.interior }));
      if (!includeColliders) continue;
      const rotExt = getBuildingColliderExtents(sz, rotY);
      colliders.push({ x, z, ...rotExt, rotY, body: sz.body, platform: sz.platform, radiusX: sz.radiusX, radiusZ: sz.radiusZ,
      ownerId: entry.id,
      drivingFootprint: buildingDrivingFootprint(map, entry.id, sz) });
      if (!includeParking) continue;
      if (Array.isArray(entry.parkingSpots)) {
        queueAuthoredSpots(entry, entry.parkingSpots);
      } else if (HOUSE_ARCHETYPES.has(recipe.archetype)) {
        addHouseBackyardSpot(x, z, rotY, sz);
      }
    }
  }

  if (!includeParking) return { buildingAnchors, colliders };

  const seed = opts.seed ?? 7777;
  const rng = makeRng(seed);
  const sampledRoads = getRoadLayout(map).sampledRoads;
  let parkingRoadQuery;
  const clearOfRoads = (...args) => (parkingRoadQuery ??= createParkingRoadQuery(sampledRoads))(...args);

  function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const parkedCarBounds = [];
  const initialParkedVehicles = [];

  function canPlace(px, pz, heading, halfLength, halfWidth, { colliderPad = 1.8, roadClearance = 0.15, ignoreOwnerId = null } = {}) {
    if (!isOnLandOrBridge(px, pz, 2.0, map)) return false;
    if (!clearOfRoads(px, pz, heading, halfLength, halfWidth, roadClearance)) return false;
    for (const c of colliders) {
      if (ignoreOwnerId && c.ownerId === ignoreOwnerId) continue;
      if (Math.abs(px - c.x) < c.halfW + colliderPad && Math.abs(pz - c.z) < c.halfD + colliderPad) return false;
    }
    for (const c of parkedCarBounds) {
      if (Math.abs(px - c.x) < c.halfW + colliderPad && Math.abs(pz - c.z) < c.halfD + colliderPad) return false;
    }
    return true;
  }

  // Spawn authored / recipe-default parking spots first so they always claim their bays,
  // even on maps where ambient roadside parking is disabled (`noParkedVehicles: true`).
  const isTaxiSpot = (spot) =>
    spot.allowedCategories?.includes("taxi") || spot.allowedModels?.includes("yellowTaxiCab");
  const depotSpawnedTaxi = new Set();
  const depotTaxiFallbackCandidates = new Map();

  function tryPlaceAuthoredSpot(entry, spot) {
    const picked = pickVehicleForParkingSpot(rng, spot);
    if (!picked) return null;
    const spec = getVehicleSpec(picked.modelId);
    const pose = localOffsetToWorldSpot(entry, spot);
    const heading = Math.round(pose.heading * 1000) / 1000;
    const estLen = (spec.radius || 1.44) * 3.0;
    const estWid = (spec.radius || 1.44) * 1.4;
    const halfLength = estLen * 0.46;
    const halfWidth = estWid * 0.48;
    const rotExt = getRotatedAabbExtents(halfWidth, halfLength, heading);
    const isWater = spec.category === "watercraft";
    if (isWater) {
      if (isOnLandOrBridge(pose.x, pose.z, 0, map)) return null;
    } else if (!canPlace(pose.x, pose.z, heading, halfLength, halfWidth, {
      colliderPad: 0.6,
      roadClearance: 0.05,
      ignoreOwnerId: entry.id,
    })) {
      return null;
    }
    parkedCarBounds.push({ x: pose.x, z: pose.z, halfW: rotExt.halfW, halfD: rotExt.halfD });
    initialParkedVehicles.push({
      modelId: picked.modelId,
      colorHex: picked.colorHex ?? null,
      x: Math.round(pose.x * 100) / 100,
      z: Math.round(pose.z * 100) / 100,
      heading,
      ownerId: entry.id,
      ...(spot.respawnDelay > 0 ? { respawnDelay: spot.respawnDelay } : {}),
    });
    return picked;
  }

  for (const { entry, spot } of authoredParkingSpots) {
    const chance = Number.isFinite(spot.spawnChance) ? spot.spawnChance : 0.35;
    const isDepotTaxi = entry.assetType === "house:taxiDepot" && isTaxiSpot(spot) && chance > 0;
    if (isDepotTaxi) {
      if (!depotTaxiFallbackCandidates.has(entry.id)) depotTaxiFallbackCandidates.set(entry.id, []);
      depotTaxiFallbackCandidates.get(entry.id).push({ entry, spot, chance });
    }
    if (chance <= 0 || rng() >= chance) continue;
    const picked = tryPlaceAuthoredSpot(entry, spot);
    if (picked && isDepotTaxi) depotSpawnedTaxi.add(entry.id);
  }

  // Guarantee every taxi depot with at least one enabled taxi spot spawns at least 1 cab.
  for (const [depotId, candidates] of depotTaxiFallbackCandidates) {
    if (depotSpawnedTaxi.has(depotId)) continue;
    const ordered = [...candidates].sort((a, b) => b.chance - a.chance);
    for (const { entry, spot } of ordered) {
      if (tryPlaceAuthoredSpot(entry, spot)) break;
    }
  }

  const spawnZone = (x, z) => vehicleSpawnZoneAt(map?.zones, Math.round(x * 100) / 100, Math.round(z * 100) / 100);
  function addEditorParkedCars() {
    // Editor-added parked cars
    for (const entry of addedObjects) {
      if (!entry.assetType?.startsWith("car:")) continue;
      if (ground && !ground.isCarAllowed(entry.id)) continue;
      const modelId = entry.assetType.slice("car:".length);
      if (isHolidayCar(modelId)) continue; // Seasonal editions require an owned vehicle row.
      const x = Number(entry.pos?.[0]) || 0;
      const z = Number(entry.pos?.[2]) || 0;
      const heading = Number(entry.rotY) || 0;
      const spec = getVehicleSpec(modelId);
      // Editor-generated driveway cars remain subject to zoning on reload;
      // deliberate hand placements and authored service cars are not ambient.
      if (entry.roadGen && !canVehicleSpawnInZone(spec, spawnZone(x, z))) continue;
      if (
        spec?.category !== "watercraft" && (entry.roadGen || bridgeHeight(x, z, map) <= 0) &&
        !clearOfRoads(
          x, z, heading, (spec.radius || 1.44) * 1.5, (spec.radius || 1.44) * 0.7
        )
      ) continue;
      initialParkedVehicles.push({
        modelId,
        colorHex: null,
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        heading: Math.round(heading * 1000) / 1000,
      });
    }
  }

  // Use a separate seeded stream so adding a berth doesn't reroll unrelated cars.
  const authoredPierIds = addAuthoredPierParking(initialParkedVehicles, map, makeRng((seed ^ 0xf13b3a51) >>> 0));
  if (map?.terrain?.noParkedVehicles) {
    if (!opts.generatedLotsOnly) addEditorParkedCars();
    if (!opts.generatedLotsOnly) addMooredPierBoats(initialParkedVehicles, map, rng, authoredPierIds, colliders);
    return { colliders, buildingAnchors, initialParkedVehicles, map };
  }

  function addParked(spot, jitter = 0.04, pool = "all", forcedModelId = null) {
    const zoneId = spawnZone(spot.x, spot.z);
    const picked = forcedModelId && canVehicleSpawnInZone(getVehicleSpec(forcedModelId), zoneId)
      ? { modelId: forcedModelId, colorHex: null }
      : pickWeightedVehicle(rng, { pool, zoneId });
    if (!picked) return false;
    const spec = getVehicleSpec(picked.modelId);
    const rotY = spot.rotY + (rng() - 0.5) * jitter;
    const heading = rotY + Math.PI * 0.5;
    const estLen = (spec.radius || 1.44) * 3.0;
    const estWid = (spec.radius || 1.44) * 1.4;
    const halfW = spot.axis === "ew" ? estLen * 0.46 : estWid * 0.48;
    const halfD = spot.axis === "ew" ? estWid * 0.48 : estLen * 0.46;
    if (spot.resolved && !ground.validateCarAt(spot.x, spot.z, heading, picked.modelId)) return false;
    if (!canPlace(spot.x, spot.z, heading, estLen * 0.46, estWid * 0.48)) return false;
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
  const signatureCommercial = ["iceCreamTruck", "cargoVan", "towTruck", "foodTruckBurger", "foodTruckTaco"];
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

  // 50% chance for any house to have a bicycle, BMX, or scooter parked in its backyard
  const backyardRng = makeRng((seed ^ 0x9e3779b9) >>> 0);
  for (const spot of backyardSpots) {
    if (backyardRng() >= 0.5) continue;
    const modelId = BACKYARD_BIKE_IDS[Math.floor(backyardRng() * BACKYARD_BIKE_IDS.length) % BACKYARD_BIKE_IDS.length];
    const spec = getVehicleSpec(modelId);
    const backX = -Math.sin(spot.rotY);
    const backZ = -Math.cos(spot.rotY);
    const rightX = Math.cos(spot.rotY);
    const rightZ = -Math.sin(spot.rotY);
    const backDist = spot.radiusZ + 1.35;
    const lateralJitter = (backyardRng() - 0.5) * spot.radiusX * 0.7;
    const heading = spot.rotY + Math.PI * 0.5 + (backyardRng() - 0.5) * 0.6;
    const halfLength = (spec.radius || 0.7) * 1.2;
    const halfWidth = (spec.radius || 0.7) * 0.55;
    const rotExt = getRotatedAabbExtents(halfWidth, halfLength, heading);

    const lateralCandidates = [lateralJitter, 0, -spot.radiusX * 0.45, spot.radiusX * 0.45];
    for (const lat of lateralCandidates) {
      const bx = spot.x + backX * backDist + rightX * lat;
      const bz = spot.z + backZ * backDist + rightZ * lat;
      if (!canVehicleSpawnInZone(spec, spawnZone(bx, bz)) ||
          !canPlace(bx, bz, heading, halfLength, halfWidth, { colliderPad: 0.8, roadClearance: 0.55 })) continue;
      parkedCarBounds.push({ x: bx, z: bz, halfW: rotExt.halfW, halfD: rotExt.halfD });
      initialParkedVehicles.push({
        modelId,
        colorHex: null,
        x: Math.round(bx * 100) / 100,
        z: Math.round(bz * 100) / 100,
        heading: Math.round(heading * 1000) / 1000,
      });
      break;
    }
  }

  // Taxi rank on the parkway verge by spawn: taxi fares require a yellow
  // taxi, and authored lots may all be suppressed while a map is rebuilt,
  // so guarantee two cabs. canPlace() guards land/road/collider clearance,
  // so on maps where these spots no longer fit they simply don't spawn.
  for (const spot of [
    { x: -10, z: 7, rotY: 0, axis: "ew" },
    { x: -4, z: 7, rotY: 0, axis: "ew" },
  ]) {
    addParked(spot, 0.02, "commercial", "yellowTaxiCab");
  }

  if (opts.generatedLotsOnly) return { colliders, buildingAnchors, initialParkedVehicles, map };

  addEditorParkedCars();
  const seaplaneSpawn = findMarinaPierSeaplaneSpawn(map);

  if (seaplaneSpawn && !authoredPierIds.has(seaplaneSpawn.pierId) &&
      (!authoredPierIds.size || !initialParkedVehicles.some(v => {
        const spec = getVehicleSpec(v.modelId);
        return (spec.category === "watercraft" || isSeaplaneParkingModel(spec)) &&
          Math.hypot(v.x - seaplaneSpawn.x, v.z - seaplaneSpawn.z) <
            3.75 + (isSeaplaneParkingModel(spec) ? 3.75 : spec.radius) + 0.3;
      }))) {
    initialParkedVehicles.push({
      modelId: "seaplane",
      colorHex: rollVehiclePaletteColor(getVehicleSpec("seaplane"), rng),
      x: seaplaneSpawn.x,
      z: seaplaneSpawn.z,
      heading: seaplaneSpawn.heading,
      respawnDelay: 20,
    });
  }

  addMooredPierBoats(initialParkedVehicles, map, rng, authoredPierIds, colliders);
  return { colliders, buildingAnchors, initialParkedVehicles, map };
}

// Ambient road parking can be disabled without suppressing pier moorings.
function addMooredPierBoats(vehicles, map, rng, authoredPierIds, colliders) {
  if(map?.regionId==="vice-key-1"){fillViceKeyPierSupply(vehicles,map,colliders,rng);return;}
  const moorings = vehicles.filter(({ modelId }) =>
    isSeaplaneParkingModel(getVehicleSpec(modelId)) || getVehicleSpec(modelId).category === "watercraft");
  for (const pier of getPierDefs(map)) {
    if (authoredPierIds.has(pier.id)) continue;
    if (rng() >= PIER_BOAT_SPAWN_CHANCE) continue;
    const { modelId, colorHex, spec } = pickWeightedVehicle(rng, { pool: "water", category: "watercraft" });
    if (spec.category !== "watercraft") continue;

    const radius = spec.radius || 1.3;
    const c = Math.cos(pier.rotY), s = Math.sin(pier.rotY);
    const side = rng() < 0.5 ? -1 : 1;
    const jitter = (rng() - 0.5) * 0.14;
    const out = pierSeawardSign(pier, map);
    const yaw = pier.rotY + (out < 0 ? Math.PI : 0) + jitter;
    // Put the berth toward the open-water end, parallel to the pier.
    let spot;
    for (const along of [pier.length * 0.15 + 1, pier.length * 0.42]) {
      for (const berth of [side, -side]) {
        const lateral = berth * (pier.width * 0.5 + radius * 0.85 + 0.35);
        const x = Math.round((pier.x + c * lateral + s * along * out) * 100) / 100;
        const z = Math.round((pier.zCenter - s * lateral + c * along * out) * 100) / 100;
        if (isOnLandOrBridge(x, z, 0, map)) continue;
        if (moorings.some(other => Math.hypot(other.x - x, other.z - z) <
          radius + (other.modelId === "seaplane" ? 3.2 : isSeaplaneParkingModel(getVehicleSpec(other.modelId)) ? 3.75 : getVehicleSpec(other.modelId).radius) + 0.3)) continue;
        const { heading } = faceBerthOffshore({ x, z, heading: yaw }, map);
        spot = { modelId, colorHex: colorHex ?? null, x, z, heading: Math.round(heading * 1000) / 1000 };
        break;
      }
      if (spot) break;
    }
    if (spot) {
      moorings.push(spot);
      vehicles.push(spot);
    }
  }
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
      const reachW = Math.max(c.halfW, c.platform?.boundRadius || 0);
      const reachD = Math.max(c.halfD, c.platform?.boundRadius || 0);
      const minX = Math.floor((c.x - reachW) / cellSize);
      const maxX = Math.floor((c.x + reachW) / cellSize);
      const minZ = Math.floor((c.z - reachD) / cellSize);
      const maxZ = Math.floor((c.z + reachD) / cellSize);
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

/**
 * Finds the marina building's pier on Map 1 (vice-key-1) and returns a safe
 * water spawn point next to it for the seaplane, or null if not found.
 */
export function findMarinaPierSeaplaneSpawn(map = null) {
  if (!map || map.regionId !== "vice-key-1") return null;
  const objects = Array.isArray(map.objects) ? map.objects : [];
  const marinas = objects.filter((o) => {
    if (!o || o.deleted) return false;
    const isBuilding = o.category === "building" || o.assetType?.startsWith("house:");
    if (!isBuilding) return false;
    const name = String(o.name || "").toLowerCase();
    const id = String(o.id || "").toLowerCase();
    return name.includes("marina") || id.includes("marina") || o.assetType === "house:redban";
  });
  if (marinas.length === 0) return null;

  const piers = getPierDefs(map);
  if (piers.length === 0) return null;

  let bestPier = null;
  let bestDist = 40; // max coastal search radius from marina building
  for (const m of marinas) {
    const mx = Number(m.pos?.[0]) || 0;
    const mz = Number(m.pos?.[2]) || 0;
    for (const pier of piers) {
      const dist = Math.hypot(pier.x - mx, pier.shoreZ - mz);
      if (dist <= bestDist) {
        bestDist = dist;
        bestPier = pier;
      }
    }
  }
  if (!bestPier) return null;

  const vz = bestPier.shoreZ + bestPier.dirZ * (bestPier.length * 0.72);
  const heading = bestPier.dirZ >= 0 ? 0 : Math.PI;
  const offset = bestPier.width * 0.5 + 3.2;

  for (const side of [1, -1]) {
    const vx = bestPier.x + side * offset;
    if (!isOnLandOrBridge(vx, vz, 2.2, map)) {
      return {
        pierId: bestPier.id,
        side,
        x: Math.round(vx * 100) / 100,
        z: Math.round(vz * 100) / 100,
        heading: Math.round(heading * 1000) / 1000,
      };
    }
  }

  return null;
}
