import { yardColliders } from "./impound-yard.js";

export const depotParking = { size: "medium", width: 16.4, depth: 9.6, stalls: 6, taxiSign: true };
export const bayPitch = 2.6;
export const depotSpots = [0, 1, -1].flatMap(row => [-1, 1].map(side => ({
  offset: [side * 5.45, row * bayPitch], headingOffset: -side * Math.PI / 2,
}))).map((pose, i) => ({
  ...pose, id: `taxi-stall-${i + 1}`, label: `Taxi Stall ${i + 1}`,
  allowedCategories: ["taxi"], allowedModels: [], spawnChance: 0.8, respawnDelay: 60,
}));

const { width, depth } = depotParking;
export const depotFences = [
  [0, -depth / 2, width, .1],
  ...[-1, 1].map(side => [side * width / 2, 0, .1, depth]),
];
export const cabin = [0, -3.35, 3.8, 2.5];

export function taxiDepotColliders(entry) {
  return entry.assetType === "house:taxiDepot" ? yardColliders(entry, [...depotFences, cabin], 0, 1.2) : [];
}
