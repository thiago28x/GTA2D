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

// Use the real boatyard preset inland of Aster Coast dock 1. The playtest
// overlays this lot without modifying any map editor data.
const MARINA_LOT = {
  id: DOCKSIDE_MARINA_ID, source: "added", name: "Redban Marina & Boatyard", category: "building",
  assetType: "house:redban", pos: [-205, 0, -49], rotY: -Math.PI / 2, scale: 1, seed: 75221,
  pad: { mode: "hidden" },
};
export function withDocksideMarina(map) {
  if (map?.regionId !== DOCKSIDE_REGION) throw new Error("Dockside playtest only runs on Vice Key");
  const existing = map.objects.find(({ id }) => id === DOCKSIDE_MARINA_ID);
  if (existing && !existing.deleted && existing.assetType === MARINA_LOT.assetType) return map;
  return { ...map, objects: [...map.objects.filter(({ id }) => id !== DOCKSIDE_MARINA_ID), { ...MARINA_LOT }] };
}

export function docksideLocations(inputMap) {
  const map = withDocksideMarina(inputMap);
  const marina = map.objects.find(({ id }) => id === DOCKSIDE_MARINA_ID);
  const bait = map.objects.find(({ id, deleted }) => id === DOCKSIDE_BAIT_SHOP_ID && !deleted);
  if (!bait) throw new Error("Dockside playtest needs building " + DOCKSIDE_BAIT_SHOP_ID);
  const cos = Math.cos(marina.rotY), sin = Math.sin(marina.rotY);
  const near = (x, z) => ({
    x: marina.pos[0] + x * cos + z * sin,
    z: marina.pos[2] - x * sin + z * cos,
  });
  const car = storyPoint(map, "dockside.car", near(7.3, 3.3));
  const pickup = storyPoint(map, "dockside.pickup", { ...near(15.4, 9.5), radius: 3.5 });
  return {
    meet: storyPoint(map, "wake.redban", near(6.2, 0.2)),
    spawn: storyPoint(map, "dockside.spawn", { ...near(9.7, 2), heading: marina.rotY - 1.7 }),
    car: { ...car, modelId: DOCKSIDE_CAR_ID, colorHex: DOCKSIDE_CAR_COLOR,
      heading: car.heading ?? Math.atan2(pickup.x - car.x, pickup.z - car.z), respawnDelay: 2 },
    MARINA: pickup,
    BAIT_SHOP: storyPoint(map, "dockside.drop", { x: bait.pos[0] - 10.8, z: bait.pos[2] - 0.2, radius: 3.5 }),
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
