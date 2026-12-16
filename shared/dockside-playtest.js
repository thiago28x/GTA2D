// One authored Vice Key spot for the local review build. The offsets are
// relative to actual saved buildings, not independent NPC/mission pins.
export const DOCKSIDE_REGION = "vice-key-1";
export const DOCKSIDE_MISSION = "dockside_drop";
export const DOCKSIDE_NPC = "redban";
export const DOCKSIDE_OFFER = "redban:dockside_drop:1";

const MARINA_COUNTER = "seagrape-fish";
const BAIT_SHOP = "vk-lot-198";

function fromBuilding(map, id, dx, dz) {
  const building = map?.objects?.find((item) => item.id === id && !item.deleted);
  if (!building || !Array.isArray(building.pos)) throw new Error("Dockside playtest needs building " + id);
  return { x: building.pos[0] + dx, z: building.pos[2] + dz };
}

export function docksideLocations(map) {
  if (map?.regionId !== DOCKSIDE_REGION) throw new Error("Dockside playtest only runs on Vice Key");
  // Seagrape Fish Counter is the shore landmark just inland of Aster Coast dock 7.
  const meet = fromBuilding(map, MARINA_COUNTER, 6.9, -3.8);
  return {
    meet,
    spawn: { ...fromBuilding(map, MARINA_COUNTER, 9.3, -4.4), heading: -1.35 },
    loaner: {
      ...fromBuilding(map, MARINA_COUNTER, 4.9, -5.4),
      modelId: "redHatchback", colorHex: 0xf2ae53, heading: 1.35, respawnDelay: 2,
    },
    MARINA: { ...fromBuilding(map, MARINA_COUNTER, 5.5, -13.0), radius: 7 },
    BAIT_SHOP: { ...fromBuilding(map, BAIT_SHOP, -10.8, -0.2), radius: 7 },
  };
}

// Stable translation keys with English defaults. No language switcher or
// extra catalog is needed to review this one mission.
const EN = {
  "phone.open": "Messages",
  "phone.close": "Close",
  "phone.label": "VICE KEY • MISSION PLAYTEST",
  "phone.sender": "Redban",
  "dockside.title": "Dockside Drop",
  "dockside.offer": "Got a package for Sundial Bait & Ice. Take my yellow hatchback by the fish counter, then swing through the marina pickup. Pays ${cash}.",
  "dockside.accept": "Accept job",
  "dockside.pickup": "Take the yellow loaner (F) and drive through the marina pickup.",
  "dockside.deliver": "Package loaded. Drive to Sundial Bait & Ice.",
  "dockside.timeout": "Too late. Come back through the marina pickup to try again. No penalty.",
  "dockside.retry": "Retry job",
  "dockside.exitToRetry": "Get out of the car before retrying.",
  "dockside.pending": "Delivery confirmed. Waiting for payment…",
  "dockside.paid": "Good run. ${cash} paid. This test profile has collected its one-time reward.",
  "dockside.newProfile": "New test profile",
  "dockside.busy": "Connecting to the test server…",
  "dockside.sendFailed": "Not connected. Try again once the game reconnects.",
  "dockside.loadingError": "Could not open the local playtest. Run bun run playtest:dockside, then refresh.",
};
export function docksideText(key, vars = {}) {
  const text = EN[key];
  if (text === undefined) throw new Error("Missing Dockside text: " + key);
  return text.replace(/\$\{(\w+)\}/g, (_match, name) => String(vars[name] ?? ""));
}
