import { isNightTime } from "./night-workers.js";

export const COMPANION_EVENT = "companion";
export const COMPANION_REGION = "vice-key-1";
export const COMPANIONS = Object.freeze({
  "companion:kandy": Object.freeze({
    id: "companion:kandy", name: "Kandy", presetId: "diva_noite",
    anchor: "added-12-house-midnightBar", favorite: "diner", preferred: "day",
  }),
  "companion:peaches": Object.freeze({
    id: "companion:peaches", name: "Peaches", presetId: "modelo_fashion",
    anchor: "added-2-house-tikiBar", favorite: "bar", preferred: "joke",
  }),
});

export const COMPANION_VENUES = Object.freeze({
  diner: Object.freeze({
    key: "diner", name: "Seagrape Diner", doorId: "door:shoreline-diner", type: "diner",
    items: ["coffee", "meal"],
    social: { x: -2.4, z: .02, seat: .51, heading: 0 },
    fallback: {x: -1.56, z: 2.35, heading: .64},
  }),
  bar: Object.freeze({
    key: "bar", name: "Midnight Bar", doorId: "door:added-12-house-midnightBar", type: "bar",
    items: ["beer", "rum"],
    social: { x: 0, z: -2.31, seat: .89, heading: Math.PI },
    fallback: { x: 2.15, z: 2.98, heading: -1.1 },
    dance: { x: -1.35, z: 2.42, heading: .5 },
  }),
});

// Explicit seats only. Coordinates follow rider-config.js: +X forward, +Z right.
export const COMPANION_SEATS = Object.freeze({
  redHatchback: Object.freeze({x: .11, y: .48, z: .37}),
  tanCompactSedan: Object.freeze({x: .11, y: .49, z: .38}),
  slateBoxySedan: Object.freeze({x: .13, y: .52, z: .39}),
  elCamino: Object.freeze({x: .12, y: .54, z: .41}),
});

export const companionProfile = key => Object.hasOwn(COMPANIONS, key) ? COMPANIONS[key] : null;
export const companionForSpot = (map, sourceId) => map?.regionId === COMPANION_REGION
  ? Object.values(COMPANIONS).find(profile => profile.anchor === sourceId) : null;
export const availableAtNight = room => room.regionId === COMPANION_REGION && isNightTime(room.getWorldTime());
export const getCompanionSeat = id => Object.hasOwn(COMPANION_SEATS, id) ? COMPANION_SEATS[id] : null;
