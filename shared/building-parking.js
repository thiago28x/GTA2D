import { FLORIDA_HOME_LAYOUTS, suburbanDrive, suburbanGarageBays } from "./florida-suburban.js";
import { luxuryEstateSpec, luxuryGarageParts } from "./luxury-estates.js";
import { isTrailerParkingTarget, trailerParkingWorld } from "./trailer-parking.js";
import {
  getEffectiveParkingSpots,
  getPresetRecipeForAssetType,
  localOffsetToWorldSpot,
  parkingSpotStyle,
} from "./parking-spots.js";
import { getApproxBuildingSize } from "./building-footprints.js";
import { isOnLandOrBridge } from "./island-math.js";
import {
  closestPointOnSegment2D,
  getEffectiveRoadPaths,
  getRoadTypeSpec,
  sampleRoadCurve,
} from "./road-network.js";
import { canMoveTo } from "./vehicle-physics.js";

export const DEFAULT_CAR_PARKING_SIZE = Object.freeze({ width: 2.6, length: 5.0 });
export const DEFAULT_GARAGE_BAY_SIZE = Object.freeze({ width: 3.0, length: 5.4 });

const SUBURBAN_LAYOUT_BY_MODEL = Object.freeze({
  palm_bend_garage_house: "palmBend",
  coral_split_level: "coral",
  biscayne_l_wing: "biscayne",
  suncoast_lanai_court: "suncoast",
  evergreen_family_house: "evergreenFamilyHouse",
  jacaranda_ranch: "jacarandaRanch",
  cypress_screen_court: "cypressCourt",
  kingfisher_split: "kingfisherSplit",
  buttonwood_bend: "buttonwoodBend",
});

const LUXURY_DESIGN_BY_MODEL = Object.freeze({
  mansion_maravilla: "maravilla",
  mansion_magnolia: "magnolia",
  mansion_azulejo: "azulejo",
  mansion_tidelens: "tidelens",
  mansion_aurelia: "aurelia",
});

function modelIdForEntry(entry) {
  if (!entry || typeof entry.assetType !== "string" || !entry.assetType.startsWith("house:")) return null;
  return entry.assetType.replace(/^house:(?:detailed_)?/, "");
}

function validScale(entry) {
  const s = Number(entry?.scale);
  return Number.isFinite(s) && s > 0 ? s : 1;
}

function makeBox(x, z, width, length, heading, source, bayIndex = 1) {
  return {
    x,
    z,
    width: Math.max(1.6, Math.round(width * 100) / 100),
    length: Math.max(2.4, Math.round(length * 100) / 100),
    heading: Number.isFinite(heading) ? heading : 0,
    source,
    bayIndex,
  };
}

/**
 * Returns one canonical parking box per usable bay for a placed building.
 * - 2-bay suburban homes & luxury estates return 2 separate bay boxes inside the garage.
 * - 1-bay suburban homes return 1 bay box inside the garage.
 * - Gulfstream trailers return 1 outdoor gravel pad box.
 * - Other buildings return 1 box from `resolveBuildingParkingSpot` (or `[]`).
 */
export function resolveBuildingParkingBays(entry, opts = {}) {
  if (!entry || entry.deleted || !Array.isArray(entry.pos) || entry.pos.length < 3) return [];
  const scale = validScale(entry);
  const modelId = opts.property?.modelId ?? modelIdForEntry(entry);

  // Suburban homes with enclosed 1-bay or 2-bay drive-in garages
  const suburbanKey = modelId && SUBURBAN_LAYOUT_BY_MODEL[modelId];
  if (suburbanKey && FLORIDA_HOME_LAYOUTS[suburbanKey]) {
    const layout = FLORIDA_HOME_LAYOUTS[suburbanKey];
    const g = layout.parts.find((p) => p.role === "garage");
    if (g) {
      const gh = g.heading || 0;
      const c = Math.cos(gh), s = Math.sin(gh);
      const bayDepth = Math.max(4.0, (g.d - 0.55) * scale);
      return suburbanGarageBays(g).map((bay, i) => {
        const localX = g.x + bay.x * c + 0.15 * s;
        const localZ = g.z - bay.x * s + 0.15 * c;
        const pose = localOffsetToWorldSpot(entry, { offset: [localX, localZ], headingOffset: gh });
        return makeBox(pose.x, pose.z, Math.max(2.0, (bay.w - 0.14) * scale), bayDepth, pose.heading, "garage-bay", i + 1);
      });
    }
  }

  // Luxury estates with 2-bay drive-in garages
  const luxuryDesign = modelId && LUXURY_DESIGN_BY_MODEL[modelId];
  if (luxuryDesign) {
    const spec = luxuryEstateSpec({ archetype: "mansion", mansion: { design: luxuryDesign } });
    const g = spec?.parts?.find((p) => p.role === "garage");
    if (g) {
      const bayDepth = Math.max(4.4, (g.d - 0.6) * scale);
      return luxuryGarageParts(spec).map((bay, i) => {
        const pose = localOffsetToWorldSpot(entry, { offset: [g.x + bay.x, g.z + 0.15], headingOffset: 0 });
        return makeBox(pose.x, pose.z, Math.max(2.1, (bay.w - 0.16) * scale), bayDepth, pose.heading, "garage-bay", i + 1);
      });
    }
  }

  const single = resolveBuildingParkingSpot(entry, opts);
  return single ? [single] : [];
}

/**
 * Resolves a single canonical parking box `{ x, z, width, length, heading, source }`
 * for any placed building entry without altering its garage or parkingSpots config.
 *
 * Resolution order:
 * 1. Property / suburban driveway / Gulfstream outdoor pad / explicit garage spawn
 * 2. Effective authored or recipe `parkingSpots`
 * 3. Resolved ground driveway connector (when `ground` is provided)
 * 4. Standardized front-lot default stall derived from building footprint
 */
export function resolveBuildingParkingSpot(entry, {
  map = null,
  property = null,
  garage = null,
  ground = null,
  near = null,
  includeDefault = true,
} = {}) {
  if (!entry || entry.deleted || !Array.isArray(entry.pos) || entry.pos.length < 3) return null;
  const scale = validScale(entry);
  const modelId = property?.modelId ?? modelIdForEntry(entry);

  // 1a. A trailer's actual full-size, per-placement gravel parking pad.
  if (isTrailerParkingTarget(entry)) return trailerParkingWorld(entry);

  // 1b. Florida suburban garage homes (mirrors suburbanDrive)
  const suburbanKey = modelId && SUBURBAN_LAYOUT_BY_MODEL[modelId];
  if (suburbanKey && FLORIDA_HOME_LAYOUTS[suburbanKey]) {
    const drive = suburbanDrive(FLORIDA_HOME_LAYOUTS[suburbanKey]);
    const pose = localOffsetToWorldSpot(entry, { offset: [drive.x, drive.z], headingOffset: drive.heading });
    return makeBox(pose.x, pose.z, drive.halfW * 2 * scale, drive.halfD * 2 * scale, pose.heading, "property-driveway");
  }

  // 1c. Explicit property / garage spawn pose
  const gp = property?.garagePoint ?? garage;
  if (gp && Number.isFinite(gp.spawnX) && Number.isFinite(gp.spawnZ)) {
    return makeBox(
      gp.spawnX,
      gp.spawnZ,
      DEFAULT_GARAGE_BAY_SIZE.width,
      DEFAULT_GARAGE_BAY_SIZE.length,
      gp.spawnHeading ?? (Number(entry.rotY) || 0),
      "garage",
    );
  }

  // 2. Authored or recipe parkingSpots
  const spots = getEffectiveParkingSpots(entry);
  if (spots.length > 0) {
    let bestSpot = spots[0];
    let bestPose = localOffsetToWorldSpot(entry, bestSpot);
    if (near && Number.isFinite(near.x) && Number.isFinite(near.z) && spots.length > 1) {
      let bestDist = Math.hypot(bestPose.x - near.x, bestPose.z - near.z);
      for (let i = 1; i < spots.length; i++) {
        const pose = localOffsetToWorldSpot(entry, spots[i]);
        const d = Math.hypot(pose.x - near.x, pose.z - near.z);
        if (d < bestDist) {
          bestDist = d;
          bestSpot = spots[i];
          bestPose = pose;
        }
      }
    }
    const style = parkingSpotStyle(bestSpot);
    return makeBox(bestPose.x, bestPose.z, style.width, style.length, bestPose.heading, "parking-spot");
  }

  // 3. Resolved ground driveway connector
  const driveway = ground?.driveways?.find((d) => d.objectId === entry.id);
  if (driveway && Array.isArray(driveway.port) && Array.isArray(driveway.target)) {
    const [px, pz] = driveway.port;
    const [tx, tz] = driveway.target;
    const dx = tx - px;
    const dz = tz - pz;
    const len = Math.hypot(dx, dz);
    if (len > 0.5) {
      const mx = (px + tx) * 0.5;
      const mz = (pz + tz) * 0.5;
      const heading = Math.atan2(dx, dz);
      const width = Math.max(2.4, Math.min(3.8, Number(driveway.width) || DEFAULT_CAR_PARKING_SIZE.width));
      const length = Math.max(4.4, Math.min(6.2, len));
      return makeBox(mx, mz, width, length, heading, "driveway");
    }
  }

  if (!includeDefault) return null;

  // 4. Standardized building default: a front-lot stall derived from footprint
  const recipe = getPresetRecipeForAssetType(entry.assetType);
  const size = recipe ? getApproxBuildingSize(recipe, scale) : null;
  const bodyHalfD = size?.body?.halfD ?? 3.5 * scale;
  const bodyOffsetZ = size?.body?.offsetZ ?? 0;
  const localZ = (bodyOffsetZ + bodyHalfD + DEFAULT_CAR_PARKING_SIZE.length * 0.5 + 0.5) / scale;
  const pose = localOffsetToWorldSpot(entry, { offset: [0, localZ], headingOffset: 0 });
  if (map && !isOnLandOrBridge(pose.x, pose.z, 0, map)) return null;
  return makeBox(
    pose.x,
    pose.z,
    DEFAULT_CAR_PARKING_SIZE.width,
    DEFAULT_CAR_PARKING_SIZE.length,
    pose.heading,
    "building-default",
  );
}

/**
 * Returns the heading (radians, matching vehicle heading atan2(dx, dz)) of the
 * closest road segment to `(x, z)`, or `0` if none is within `maxDist`.
 */
export function nearestRoadHeading(x, z, sampledRoads, maxDist = 28) {
  if (!Array.isArray(sampledRoads) || !Number.isFinite(x) || !Number.isFinite(z)) return 0;
  let bestDist = maxDist;
  let bestHeading = 0;
  for (const road of sampledRoads) {
    const samples = road?.samples;
    if (!Array.isArray(samples) || samples.length < 2) continue;
    for (let i = 0; i + 1 < samples.length; i++) {
      const [ax, az] = samples[i];
      const [bx, bz] = samples[i + 1];
      const near = closestPointOnSegment2D(x, z, ax, az, bx, bz);
      if (near.dist < bestDist) {
        const dx = bx - ax;
        const dz = bz - az;
        if (Math.hypot(dx, dz) > 1e-4) {
          bestDist = near.dist;
          bestHeading = Math.atan2(dx, dz);
        }
      }
    }
  }
  return bestHeading;
}

/**
 * Resolves a destination (waypoint, map pin, or mission objective) to a
 * canonical parking box when it corresponds to a property, garage, dealership,
 * customs shop, Pay 'n Spray, or building with a parking spot/pad.
 */
export function resolveDestinationParkingSpot(target, {
  map = null,
  properties = [],
  garages = [],
  dealerships = [],
  customs = [],
  garageLocation = null,
  ground = null,
  sampledRoads = null,
  maxSearchDist = 14,
  includeDefault = true,
  fallbackToRoadStall = false,
} = {}) {
  if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.z)) return null;

  if (target.parkingBox && Number.isFinite(target.parkingBox.width) && Number.isFinite(target.parkingBox.length)) {
    return makeBox(
      Number.isFinite(target.parkingBox.x) ? target.parkingBox.x : target.x,
      Number.isFinite(target.parkingBox.z) ? target.parkingBox.z : target.z,
      target.parkingBox.width,
      target.parkingBox.length,
      target.parkingBox.heading ?? 0,
      target.parkingBox.source ?? "explicit",
    );
  }

  const objects = Array.isArray(map?.objects) ? map.objects : [];
  const objById = new Map();
  for (const o of objects) {
    if (o && !o.deleted && o.id) objById.set(o.id, o);
  }

  // 1. Direct property match
  const matchedProperty =
    (target.propertyId && properties.find((p) => p.id === target.propertyId))
    || (target.garageId && properties.find((p) => p.garageId === target.garageId))
    || (target.buildingId && properties.find((p) => p.placementId === target.buildingId))
    || properties.find((p) =>
      Math.hypot(p.x - target.x, p.z - target.z) <= 3.5
      || (p.garagePoint && Math.hypot(p.garagePoint.x - target.x, p.garagePoint.z - target.z) <= 3.5)
      || (p.garagePoint && Math.hypot(p.garagePoint.spawnX - target.x, p.garagePoint.spawnZ - target.z) <= 3.5));

  if (matchedProperty) {
    const entry = objById.get(matchedProperty.placementId);
    const box = entry
      ? resolveBuildingParkingSpot(entry, { map, property: matchedProperty, ground, near: target })
      : null;
    if (box) return box;
    if (matchedProperty.garagePoint) {
      return makeBox(
        matchedProperty.garagePoint.spawnX,
        matchedProperty.garagePoint.spawnZ,
        DEFAULT_GARAGE_BAY_SIZE.width,
        DEFAULT_GARAGE_BAY_SIZE.length,
        matchedProperty.garagePoint.spawnHeading ?? 0,
        "garage",
      );
    }
  }

  // 2. Direct non-property garage / dealership / customs match
  for (const list of [garages, dealerships, customs]) {
    const hit =
      (target.garageId && list.find((s) => s.id === target.garageId))
      || (target.buildingId && list.find((s) => s.id === target.buildingId))
      || list.find((s) =>
        Math.hypot(s.x - target.x, s.z - target.z) <= 4.5
        || (Number.isFinite(s.spawnX) && Math.hypot(s.spawnX - target.x, s.spawnZ - target.z) <= 4.5));
    if (hit) {
      const entry = objById.get(hit.id);
      if (entry) {
        const box = resolveBuildingParkingSpot(entry, { map, garage: hit, ground, near: target });
        if (box) return box;
      }
      if (Number.isFinite(hit.spawnX) && Number.isFinite(hit.spawnZ)) {
        return makeBox(
          hit.spawnX,
          hit.spawnZ,
          DEFAULT_GARAGE_BAY_SIZE.width,
          DEFAULT_GARAGE_BAY_SIZE.length,
          hit.spawnHeading ?? 0,
          "garage",
        );
      }
    }
  }

  // 3. Pay 'n Spray
  if (garageLocation) {
    const gx = garageLocation.approach?.x ?? garageLocation.x;
    const gz = garageLocation.approach?.z ?? garageLocation.z;
    if (Number.isFinite(gx) && Number.isFinite(gz) && Math.hypot(gx - target.x, gz - target.z) <= 6) {
      return makeBox(
        gx,
        gz,
        DEFAULT_GARAGE_BAY_SIZE.width,
        DEFAULT_GARAGE_BAY_SIZE.length,
        garageLocation.heading ?? 0,
        "pay-n-spray",
      );
    }
  }

  // 4. Direct buildingId match
  if (target.buildingId && objById.has(target.buildingId)) {
    const box = resolveBuildingParkingSpot(objById.get(target.buildingId), { map, ground, near: target, includeDefault });
    if (box) return box;
  }

  // 5. Nearest building with an explicit parking spot or driveway within maxSearchDist
  let bestBox = null;
  let bestDist = maxSearchDist;
  for (const entry of objects) {
    if (!entry || entry.deleted || entry.category !== "building" || !Array.isArray(entry.pos)) continue;
    const coarse = Math.hypot(entry.pos[0] - target.x, entry.pos[2] - target.z);
    if (coarse > maxSearchDist + 18) continue;
    const box = resolveBuildingParkingSpot(entry, { map, ground, near: target, includeDefault: false });
    if (!box) continue;
    const d = Math.hypot(box.x - target.x, box.z - target.z);
    if (d < bestDist) {
      bestDist = d;
      bestBox = box;
    }
  }
  if (bestBox) return bestBox;

  // 6. Optional road-aligned car stall fallback (e.g. curbside taxi pickup/dropoff or car-required zone)
  if (fallbackToRoadStall) {
    const heading = nearestRoadHeading(target.x, target.z, sampledRoads);
    return makeBox(
      target.x,
      target.z,
      DEFAULT_CAR_PARKING_SIZE.width,
      DEFAULT_CAR_PARKING_SIZE.length,
      heading,
      "road-stall",
    );
  }

  return null;
}

/**
 * True when an objective or waypoint is a car parking / car-required destination
 * and should display the green dashed parking-spot rectangle indicator.
 */
export function isCarParkingObjective(objective) {
  if (!objective) return false;
  if (objective.kind === "talk" || objective.kind === "intro" || objective.kind === "take_car") return false;
  const dockStage = objective.dockside?.stage;
  return Boolean(
    objective.parkingBox
    || dockStage === "load"
    || dockStage === "delivery"
    || objective.mode === "vehicle"
    || objective.vehicleModel
    || objective.vehicleKind === "roadCar"
    || objective.isCarTarget,
  );
}

function normalizeAngleRad(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * True when world point `(x, z)` lies within a parking bay box (plus optional margins).
 */
export function isPointInParkingBay(bay, x, z, marginX = 0.35, marginZ = 0.35) {
  if (!bay || !Number.isFinite(x) || !Number.isFinite(z)) return false;
  const dx = x - bay.x;
  const dz = z - bay.z;
  const h = bay.heading ?? 0;
  const c = Math.cos(h);
  const s = Math.sin(h);
  const localX = dx * c - dz * s;
  const localZ = dx * s + dz * c;
  const halfW = (bay.width || DEFAULT_GARAGE_BAY_SIZE.width) * 0.5;
  const halfL = (bay.length || DEFAULT_GARAGE_BAY_SIZE.length) * 0.5;
  return Math.abs(localX) <= halfW + marginX && Math.abs(localZ) <= halfL + marginZ;
}

/**
 * True as soon as a vehicle's front bumper (or rear bumper when reversing in, or center)
 * crosses the garage doorway threshold into `bay`.
 */
export function doesVehicleCrossGarageBay(bay, vehicle, {
  marginX = 0.4,
  frontMargin = 0.35,
  backMargin = 0.5,
} = {}) {
  if (!bay || !vehicle || !Number.isFinite(vehicle.x) || !Number.isFinite(vehicle.z)) return false;
  const halfD = (vehicle.spec?.length ?? 4.2) * 0.5;
  const halfW = Math.max(0.35, (vehicle.spec?.width ?? 1.8) * 0.5 - 0.18);
  const vh = vehicle.heading || 0;
  const sinV = Math.sin(vh);
  const cosV = Math.cos(vh);
  const fx = vehicle.x + sinV * halfD;
  const fz = vehicle.z + cosV * halfD;
  const probes = [
    [fx, fz],
    [fx + cosV * halfW, fz - sinV * halfW],
    [fx - cosV * halfW, fz + sinV * halfW],
    [vehicle.x - sinV * halfD, vehicle.z - cosV * halfD],
    [vehicle.x, vehicle.z],
  ];
  const h = bay.heading ?? 0;
  const c = Math.cos(h);
  const s = Math.sin(h);
  const maxLocalX = (bay.width || DEFAULT_GARAGE_BAY_SIZE.width) * 0.5 + marginX;
  const halfL = (bay.length || DEFAULT_GARAGE_BAY_SIZE.length) * 0.5;
  for (const [px, pz] of probes) {
    const dx = px - bay.x;
    const dz = pz - bay.z;
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;
    if (Math.abs(localX) <= maxLocalX && localZ <= halfL + frontMargin && localZ >= -halfL - backMargin) {
      return true;
    }
  }
  return false;
}

/**
 * Computes a neatly centered, straight pose inside a garage bay so any vehicle
 * (even wide/long or parked crooked) sits cleanly inside the garage.
 */
export function alignVehicleInGarageBay(bay, vehicleHeading = 0) {
  const h = bay?.heading ?? 0;
  // bay.heading points outward toward the driveway (+localZ).
  // Shift slightly inward (-0.18 m) from the +0.15 m bay offset so even long cars
  // sit well clear of the garage door panel and back wall.
  const inward = 0.18;
  const noseIn = Math.cos((vehicleHeading || 0) - h) < 0;
  return {
    x: bay.x - Math.sin(h) * inward,
    z: bay.z - Math.cos(h) * inward,
    heading: normalizeAngleRad(noseIn ? h + Math.PI : h),
  };
}

/**
 * Picks an unoccupied garage bay from `bays`, preferring `preferredBayIndex` if free
 * or the free bay closest to `near`. Returns `null` if all bays are occupied.
 */
export function findFreeGarageBay(bays = [], vehicles = [], {
  excludeNetId = null,
  preferredBayIndex = null,
  near = null,
} = {}) {
  const occupied = (bay) => {
    for (const v of vehicles) {
      if (!v || v.netId === excludeNetId || v.sinking || v.state === "wrecked" || v.netState === "wrecked") continue;
      if (isPointInParkingBay(bay, v.x, v.z, 0.25, 0.35)) return true;
    }
    return false;
  };
  const freeBays = bays.filter((bay) => !occupied(bay));
  if (!freeBays.length) return null;
  if (preferredBayIndex != null) {
    const preferred = freeBays.find((b) => b.bayIndex === preferredBayIndex);
    if (preferred) return preferred;
  }
  if (near && Number.isFinite(near.x) && Number.isFinite(near.z)) {
    let best = freeBays[0];
    let bestDist = Math.hypot(best.x - near.x, best.z - near.z);
    for (let i = 1; i < freeBays.length; i++) {
      const d = Math.hypot(freeBays[i].x - near.x, freeBays[i].z - near.z);
      if (d < bestDist) {
        bestDist = d;
        best = freeBays[i];
      }
    }
    return best;
  }
  return freeBays[0];
}

const sampledRoadCache = new WeakMap();

function getSampledRoadsForMap(map) {
  if (!map) return [];
  let cached = sampledRoadCache.get(map);
  if (!cached) {
    cached = getEffectiveRoadPaths(map).map((r) => ({
      samples: sampleRoadCurve(r.points, r.smooth !== false, 3.0, r.spans),
      width: r.width || getRoadTypeSpec(r.type).width,
    }));
    sampledRoadCache.set(map, cached);
  }
  return cached;
}

/**
 * Resolves a clear, road-aligned spawn pose in front of a home's driveway
 * so exiting a home interior into a garage vehicle places the player on the road ready to drive.
 */
export function resolveGarageRoadExitPose(map, property, entry, {
  vehicles = [],
  excludeNetId = null,
  colliderGrid = null,
  vehicleSpec = null,
} = {}) {
  const drive = entry ? resolveBuildingParkingSpot(entry, { map, property }) : null;
  const anchorX = drive?.x ?? property?.garagePoint?.spawnX ?? property?.garagePoint?.x ?? entry?.pos?.[0] ?? 0;
  const anchorZ = drive?.z ?? property?.garagePoint?.spawnZ ?? property?.garagePoint?.z ?? entry?.pos?.[2] ?? 0;
  const fallbackHeading = drive?.heading ?? property?.garagePoint?.spawnHeading ?? entry?.rotY ?? 0;

  const sampledRoads = getSampledRoadsForMap(map);
  let best = null;
  for (const road of sampledRoads) {
    const samples = road.samples;
    if (!Array.isArray(samples) || samples.length < 2) continue;
    for (let i = 0; i + 1 < samples.length; i++) {
      const [ax, az] = samples[i];
      const [bx, bz] = samples[i + 1];
      const near = closestPointOnSegment2D(anchorX, anchorZ, ax, az, bx, bz);
      if (near.dist < 42 && (!best || near.dist < best.dist)) {
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len > 1e-4) {
          best = {
            dist: near.dist,
            x: near.x,
            z: near.z,
            tx: dx / len,
            tz: dz / len,
            width: road.width || 5.8,
          };
        }
      }
    }
  }

  if (!best) {
    return { x: anchorX, z: anchorZ, heading: fallbackHeading };
  }

  // Orient road tangent so the house's driveway sits on the right-hand (curb) side.
  // Forward = (tx, tz), right-hand vector = (-tz, tx).
  let { tx, tz } = best;
  const hx = anchorX - best.x;
  const hz = anchorZ - best.z;
  if (hx * -tz + hz * tx < 0) {
    tx = -tx;
    tz = -tz;
  }
  const roadHeading = Math.atan2(tx, tz);
  const rx = -tz;
  const rz = tx;
  const laneOffset = best.width >= 5.2 ? Math.min(1.45, best.width * 0.22) : 0;

  const isClear = (cx, cz) => {
    if (map && !isOnLandOrBridge(cx, cz, 0.5, map)) return false;
    for (const v of vehicles) {
      if (!v || v.netId === excludeNetId || v.sinking) continue;
      if (Math.hypot(v.x - cx, v.z - cz) < 4.2) return false;
    }
    if (colliderGrid && vehicleSpec) {
      const nearbyColliders = colliderGrid.query(cx, cz, 8);
      if (!canMoveTo(cx, cz, roadHeading, vehicleSpec, nearbyColliders, map)) return false;
    }
    return true;
  };

  const alongOffsets = [0, 5, -5, 10, -10, 15, -15];
  const lateralOffsets = laneOffset > 0 ? [laneOffset, 0] : [0];
  for (const lat of lateralOffsets) {
    for (const along of alongOffsets) {
      const cx = best.x + rx * lat + tx * along;
      const cz = best.z + rz * lat + tz * along;
      if (isClear(cx, cz)) {
        return { x: cx, z: cz, heading: roadHeading };
      }
    }
  }

  return {
    x: best.x + rx * laneOffset,
    z: best.z + rz * laneOffset,
    heading: roadHeading,
  };
}
