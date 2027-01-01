import { storyPoint } from "./story-anchors.js";
import { getVehicleSpec } from "./vehicle-catalog.js";
import { isOnLandOrBridge } from "./island-math.js";
import { buildIslandStaticLayout } from "./island-layout.js";
import { closestPointOnSegment2D, getRoadTypeSpec, sampleRoadCurve } from "./road-network.js";
import { roadFurnitureColliders } from "./road-furniture.js";
import { canMoveTo } from "./vehicle-physics.js";

export const DOCKSIDE_REGION = "vice-key-1";
export const DOCKSIDE_MISSION = "dockside_drop";
export const DOCKSIDE_NPC = "redban";
export const DOCKSIDE_OFFER = "redban:dockside_drop:2";
export const DOCKSIDE_MARINA_ID = "vk-redban-marina";
export const DOCKSIDE_CAR_ID = "cargoVan";
export const DOCKSIDE_CAR_COLOR = 0x38adbc;
export const DOCKSIDE_CAR_NAME = getVehicleSpec(DOCKSIDE_CAR_ID).name;
export const DOCKSIDE_BAIT_SHOP_ID = "vk-lot-198";


export function soleDocksideMarina(map) {
  const authored = map?.objects?.filter((object) => !object.deleted && object.assetType === "house:redban") ?? [];
  return authored.length === 1 ? authored[0] : null;
}

// Pins are intentional map edits and always take precedence. A building
// supplies defaults only when the author left exactly one valid marina.
export function docksideMarinaPoint(map, id, localX, localZ, { allowUnplaced = false } = {}) {
  const saved = storyPoint(map, id, null);
  if (saved) return saved;
  const marina = soleDocksideMarina(map);
  if (!marina) {
    if (allowUnplaced) return undefined;
    throw new Error("Story marker " + id + " needs a saved pin or exactly one Redban Marina. Remove the duplicate in your map editor or place the missing pin.");
  }
  const cos = Math.cos(marina.rotY), sin = Math.sin(marina.rotY);
  return {
    x: marina.pos[0] + localX * cos + localZ * sin,
    z: marina.pos[2] - localX * sin + localZ * cos,
  };
}

export function marinaPlacementColliders(map, layout = buildIslandStaticLayout({ map })) {
  return [...layout.colliders, ...roadFurnitureColliders(map)];
}

function dryMarinaPickup(map, defaultPoint, getMarinaColliders) {
  if (!defaultPoint || storyPoint(map, "dockside.pickup", null)
      || isOnLandOrBridge(defaultPoint.x, defaultPoint.z, 1.44, map)) return defaultPoint;
  const colliders = getMarinaColliders?.() ?? marinaPlacementColliders(map);
  let best, nearest = 45;
  for (const path of map.roads?.paths ?? []) {
    const spec = getRoadTypeSpec(path.type);
    if (!spec.lanes || spec.hasMedian) continue;
    const points = sampleRoadCurve(path.points, path.smooth);
    for (let i = 1; i < points.length; i++) {
      const hit = closestPointOnSegment2D(defaultPoint.x, defaultPoint.z, ...points[i - 1], ...points[i]);
      for (const candidate of [hit, { x: points[i][0], z: points[i][1] }]) {
        const dist = Math.hypot(defaultPoint.x - candidate.x, defaultPoint.z - candidate.z);
        if (dist >= nearest || !canMoveTo(candidate.x, candidate.z, colliders, 1.44, 1.5, map)) continue;
        nearest = dist;
        best = { x: candidate.x, z: candidate.z };
      }
    }
  }
  return best;
}

const marinaCollision = new WeakMap();
export function dryMarinaNpcOrPark(map, id, localX, localZ, { radius = 0.4, avoid, allowUnplaced = false, getMarinaColliders } = {}) {
  const candidate = docksideMarinaPoint(map, id, localX, localZ, { allowUnplaced });
  if (!candidate || storyPoint(map, id, null)) return candidate;
  let colliders = getMarinaColliders?.() ?? marinaCollision.get(map);
  if (!colliders) {
    colliders = marinaPlacementColliders(map);
    marinaCollision.set(map, colliders);
  }
  const clear = (x, z) => (!avoid || Math.hypot(x - avoid.x, z - avoid.z) >= 2.4) &&
    canMoveTo(x, z, colliders, radius, 1.6, map);
  if (clear(candidate.x, candidate.z)) return candidate;
  // A shoreline edit can submerge an unsaved prefab offset. Keep the
  // building and explicit pins where the author put them. Search the lot.
  for (let offset = 0.75; offset <= 15; offset += 0.75) {
    for (let step = 0; step < 24; step++) {
      const angle = step * Math.PI / 12;
      const x = candidate.x + Math.cos(angle) * offset;
      const z = candidate.z + Math.sin(angle) * offset;
      if (clear(x, z)) return { x, z };
    }
  }
  if (!allowUnplaced) throw new Error("Set a dry " + id + " pin in Map Editor Story Mode.");
  return undefined;
}

export function docksideLocations(map, { allowUnplaced = false, getMarinaColliders } = {}) {
  if (map?.regionId !== DOCKSIDE_REGION) throw new Error("Dockside playtest only runs on Vice Key");
  const point = (id, x, z) => docksideMarinaPoint(map, id, x, z, { allowUnplaced });
  const car = dryMarinaNpcOrPark(map, "dockside.car", 7.3, 3.3, { radius: getVehicleSpec(DOCKSIDE_CAR_ID).radius, allowUnplaced, getMarinaColliders });
  const pickup = dryMarinaPickup(map, point("dockside.pickup", 15.4, 9.5), getMarinaColliders);
  if (!pickup && !allowUnplaced) throw new Error("Set the Dockside pickup pin on a road in Map Editor → Story Mode.");
  const spawn = dryMarinaNpcOrPark(map, "dockside.spawn", 9.7, 2, { radius: 0.55, avoid: car, allowUnplaced, getMarinaColliders });
  const bait = map.objects.find(({ id, deleted }) => id === DOCKSIDE_BAIT_SHOP_ID && !deleted);
  // The van parks parallel to the counter, beyond the side entrance.
  const atBait = (x, z) => {
    const c = Math.cos(bait.rotY ?? 0), s = Math.sin(bait.rotY ?? 0);
    return { x: bait.pos[0] + x * c + z * s, z: bait.pos[2] - x * s + z * c };
  };
  const drop = storyPoint(map, "dockside.drop", bait ? atBait(-4.2, 4.45) : null);
  if (!drop && !allowUnplaced) throw new Error("Dockside playtest needs a saved delivery pin or Sundial Bait & Ice.");
  const marina = soleDocksideMarina(map);
  // Loading dock at the Citrus Fish Packing Warehouse east of the marina:
  // the van parks in the painted bay and a worker carries the crate out. Pins
  // (dockside.load / dockside.door) override; without the warehouse the
  // sequence falls back to the marina pickup point so boot never breaks.
  const warehouse = map.objects.find((o) => !o.deleted && o.assetType === "house:viceFishPacking");
  const atWarehouse = (localX, localZ) => {
    if (!warehouse) return null;
    const cos = Math.cos(warehouse.rotY), sin = Math.sin(warehouse.rotY);
    return {
      x: warehouse.pos[0] + localX * cos + localZ * sin,
      z: warehouse.pos[2] - localX * sin + localZ * cos,
    };
  };
  const loadPad = map.objects.find((o) => !o.deleted && o.id === "vk-coastal-pass-marina-1")
    ?? (warehouse && map.objects.find((o) => !o.deleted && o.assetType === "house:rh-guestpair"
      && Math.hypot(o.pos[0] - warehouse.pos[0], o.pos[2] - warehouse.pos[2]) < 12));
  const loadStall = (() => {
    if (!loadPad) return null;
    const s = loadPad.scale ?? 1;
    const rotY = loadPad.rotY ?? 0;
    const cos = Math.cos(rotY), sin = Math.sin(rotY);
    const lx = -6.8 * 0.22 * s, lz = -0.22 * s;
    return {
      x: Math.round((loadPad.pos[0] + lx * cos + lz * sin) * 100) / 100,
      z: Math.round((loadPad.pos[2] - lx * sin + lz * cos) * 100) / 100,
      parkingBox: {
        width: Math.round(6.8 * 0.44 * s * 100) / 100,
        length: Math.round(6.4 * 0.77 * s * 100) / 100,
        heading: rotY,
      },
    };
  })();
  const defaultLoadBox = loadStall?.parkingBox ?? { width: 2.57, length: 4.24, heading: warehouse?.rotY ?? 0 };
  const loadPoint = storyPoint(map, "dockside.load", loadStall ? { x: loadStall.x, z: loadStall.z } : atWarehouse(-1.8, 5.3));
  const doorPoint = storyPoint(map, "dockside.door", atWarehouse(2.2, 3.8));
  const dropDoor = (() => {
    if (!drop) return null;
    if (bait) {
      // Keep the worker and pallet clear of the shop's pedestrian entrance.
      // A pin moved away from this frontage still gets its own local handoff.
      const staging = atBait(-4.2, 1.8);
      const gap = Math.hypot(staging.x - drop.x, staging.z - drop.z);
      if (gap > 2 && gap < 5) return staging;
      const dx = bait.pos[0] - drop.x, dz = bait.pos[2] - drop.z;
      const d = Math.hypot(dx, dz);
      if (d > 2 && d < 20) {
        const step = Math.min(3.8, d * 0.45);
        return {
          x: Math.round((drop.x + (dx / d) * step) * 100) / 100,
          z: Math.round((drop.z + (dz / d) * step) * 100) / 100,
        };
      }
    }
    return { x: Math.round((drop.x + 3.4) * 100) / 100, z: Math.round((drop.z + 1.2) * 100) / 100 };
  })();
  const dropBox = { width: 2.57, length: 4.24, heading: drop?.heading ?? (bait ? Math.PI / 2 - (bait.rotY ?? 0) : 0) };
  const meet = dryMarinaNpcOrPark(map, "wake.redban", 6.2, 0.2, { allowUnplaced, getMarinaColliders });
  return {
    meet,
    REDBAN_MEET: meet && { ...meet, radius: 3.4 },
    MARINA_VAN: car && { x: car.x, z: car.z, radius: 4 },
    MARINA_LOAD: loadPoint
      ? { ...loadPoint, radius: 3.6, door: doorPoint ?? loadPoint, parkingBox: defaultLoadBox }
      : pickup && { ...pickup, radius: 3.6, door: meet ?? pickup, parkingBox: defaultLoadBox },
    spawn: spawn && { ...spawn, heading: spawn.heading ?? (marina ? marina.rotY - 1.7 : 0) },
    car: car && { ...car, modelId: DOCKSIDE_CAR_ID, colorHex: DOCKSIDE_CAR_COLOR,
      heading: car.heading ?? (pickup ? Math.atan2(pickup.x - car.x, pickup.z - car.z) : 0), respawnDelay: 2 },
    MARINA: pickup && { ...pickup, radius: 3.5 },
    BAIT_SHOP: drop && { ...drop, radius: 3.5, door: dropDoor ?? drop, parkingBox: dropBox },
  };
}

const EN = {
  "phone.open": "SMS [P]",
  "phone.label": "VICE KEY / MESSAGES",
  "phone.sender": "Redban",
  "phone.incoming": "Incoming text message",
  "phone.inbox": "SMS inbox",
  "phone.sms": "Text message",
  "phone.preview": "Message about a delivery from the marina.",
  "phone.readKey": "E · Read message",
  "phone.ignoreKey": "Esc · Ignore",
  "phone.closeKey": "E · Close phone",
  "phone.closeEsc": "Esc · Close",
  "phone.accepted": "Mission started. Go talk to Redban at the marina.",
  "dockside.title": "Dockside Drop",
  "dockside.offer": "Come see me at Redban Marina. Travis rides with you. I need my stuff delivered cold and intact. Pays ${cash}.",
  "dockside.meet": "Talk to Redban at the marina.",
  "dockside.van": "Get into Redban's van outside the marina.",
  "dockside.load": "Park at Citrus Fish Packing. Wait for Travis to load up and get in.",
  "dockside.delivery": "Protect the crate. Lose the bikers, then park at Sundial Bait & Ice.",
  "dockside.timeout": "The ice melted. Retry from Missions.",
  "dockside.retry": "Retry job",
  "dockside.pending": "Delivery confirmed. Waiting for payment…",
  "dockside.paid": "Good run. ${cash} paid. This test profile has collected its one-time reward.",
  "dockside.replay": "Replay Dockside Drop",
  "dockside.sendFailed": "Could not start the job. Get out of the car or wait for the server to reconnect.",
  "dockside.loadingError": "Could not open the local playtest. Run bun run playtest:dockside, then refresh.",
};
export function docksideText(key, vars = {}) {
  const text = EN[key];
  if (text === undefined) throw new Error("Missing Dockside text: " + key);
  return text.replace(/\$\{(\w+)\}/g, (_match, name) => String(vars[name] ?? ""));
}
