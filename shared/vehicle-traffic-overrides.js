import TRAFFIC_OVERRIDES from "./vehicle-traffic-overrides-data.js";

export { TRAFFIC_OVERRIDES };

// Fast cars missing from ambient traffic that the population editor may add.
// Boats, planes and famous/movie cars are deliberately not enableable.
export const TRAFFIC_ENABLEABLE = [
  "kittTransAm",
  "cybertruck",
  "countachWing",
  "shelbyCobra",
  "gt40Gulf",
  "ae86Tofu",
  "r34Skyline",
  "screaminChicken",
];

export function trafficOverride(id) {
  return TRAFFIC_OVERRIDES[id] ?? null;
}
