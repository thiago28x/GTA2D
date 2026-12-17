import { storyPoint } from "./story-anchors.js";
import { getVehicleSpec } from "./vehicle-catalog.js";

export const DOCKSIDE_REGION = "vice-key-1";
export const DOCKSIDE_MISSION = "dockside_drop";
export const DOCKSIDE_NPC = "redban";
export const DOCKSIDE_OFFER = "redban:dockside_drop:1";
export const DOCKSIDE_MARINA_ID = "vk-redban-marina";
export const DOCKSIDE_CAR_ID = "redHatchback";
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

export function docksideLocations(map, { allowUnplaced = false } = {}) {
  if (map?.regionId !== DOCKSIDE_REGION) throw new Error("Dockside playtest only runs on Vice Key");
  const point = (id, x, z) => docksideMarinaPoint(map, id, x, z, { allowUnplaced });
  const car = point("dockside.car", 7.3, 3.3);
  const pickup = point("dockside.pickup", 15.4, 9.5);
  const spawn = point("dockside.spawn", 9.7, 2);
  const bait = map.objects.find(({ id, deleted }) => id === DOCKSIDE_BAIT_SHOP_ID && !deleted);
  const drop = storyPoint(map, "dockside.drop", bait ? { x: bait.pos[0] - 10.8, z: bait.pos[2] - 0.2 } : null);
  if (!drop && !allowUnplaced) throw new Error("Dockside playtest needs a saved delivery pin or Sundial Bait & Ice.");
  const marina = soleDocksideMarina(map);
  return {
    meet: point("wake.redban", 6.2, 0.2),
    spawn: spawn && { ...spawn, heading: spawn.heading ?? (marina ? marina.rotY - 1.7 : 0) },
    car: car && { ...car, modelId: DOCKSIDE_CAR_ID, colorHex: DOCKSIDE_CAR_COLOR,
      heading: car.heading ?? (pickup ? Math.atan2(pickup.x - car.x, pickup.z - car.z) : 0), respawnDelay: 2 },
    MARINA: pickup && { ...pickup, radius: 3.5 },
    BAIT_SHOP: drop && { ...drop, radius: 3.5 },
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
  "phone.accepted": "Mission started. Close your phone to drive.",
  "dockside.title": "Dockside Drop",
  "dockside.offer": "Meet me at Redban Marina. Take the ${car} out front, pick up my package at the yellow marker, and drop it at Sundial Bait & Ice. Pays ${cash}.",
  "dockside.pickup": "Take the ${car} (F) and drive through the marina pickup.",
  "dockside.deliver": "Package loaded. Drive to Sundial Bait & Ice.",
  "dockside.timeout": "Too late. No penalty. Get out of the car and reopen Messages to retry.",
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
