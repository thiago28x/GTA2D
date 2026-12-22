import { evaluateNightWorkerApproach, isNightTime, NIGHT_WORKER_RADII } from "./night-workers.js";
import { isOnLandOrBridge } from "./island-math.js";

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
  redWedgeSuper: Object.freeze({x: -.25, y: .12, z: .31}),
  countachWing: Object.freeze({x: -.24, y: .11, z: .31}),
});

export const COMPANION_PICKUP = Object.freeze({
  radius: NIGHT_WORKER_RADII.pullUp, maxPickupSpeed: 2, boardMs: 300,
});

// Drop-off still needs a safe position, but can use either side or the rear.
export function* companionExitPoints(car) {
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
  for (const [side, along] of [[1.34,.22],[1.67,-.50],[1.26,-1.8],[-1.34,.22],[-1.67,-.50],[0,-2.2]]) {
    yield {x:car.x-cos*side+sin*along, z:car.z+sin*side+cos*along};
  }
}

export const companionProfile = key => Object.hasOwn(COMPANIONS, key) ? COMPANIONS[key] : null;
export const companionForSpot = (map, sourceId) => map?.regionId === COMPANION_REGION
  ? Object.values(COMPANIONS).find(profile => profile.anchor === sourceId) : null;
export const availableAtNight = room => room.regionId === COMPANION_REGION && isNightTime(room.getWorldTime());
export const getCompanionSeat = id => Object.hasOwn(COMPANION_SEATS, id) ? COMPANION_SEATS[id] : null;

export function companionVehicleApproach(observer, map) {
  const approach = evaluateNightWorkerApproach(observer);
  if (approach.verdict !== "accept") return approach;
  const car = observer.vehicle;
  if (!getCompanionSeat(car.modelId ?? car.carId ?? car.spec?.id))
    return {verdict:"reject",reason:"unsupported_car"};
  if (!isOnLandOrBridge(car.x,car.z,0,map))
    return {verdict:"reject",reason:"unusable"};
  return approach;
}
export function companionCarProblem(car, map) {
  const {verdict,reason} = companionVehicleApproach({vehicle:car},map);
  if (verdict === "accept") return null;
  return reason === "unsupported_car" ? reason : "reject_" + reason;
}
