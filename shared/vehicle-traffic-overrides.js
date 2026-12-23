import { isHolidayCar } from "./holiday-car-models.js";
import TRAFFIC_OVERRIDES from "./vehicle-traffic-overrides-data.js";

export { TRAFFIC_OVERRIDES };

// Any land vehicle may be dragged into ambient traffic from the population
// editor (Thiago, 2026-12-22). Watercraft and aircraft are never enableable
// and are excluded from the population list entirely.
export const TRAFFIC_LOCKED_CATEGORIES = new Set(["watercraft", "aircraft"]);

export function canEnableInTraffic(spec) {
  return Boolean(spec) && !isHolidayCar(spec.id) && !TRAFFIC_LOCKED_CATEGORIES.has(spec.category);
}

export function trafficOverride(id) {
  return isHolidayCar(id) ? null : TRAFFIC_OVERRIDES[id] ?? null;
}
