// Studio overrides only. The shared catalog remains the game's source of truth.
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";

export const PERFORMANCE_STORAGE_KEY = "cars3d.performance-tuning.v1";
export const PERFORMANCE_STEP = 0.1;
const fields = ["maxSpeed", "accel"];

export const PERFORMANCE_LIMITS = Object.freeze(Object.fromEntries(fields.map(field => [
  field,
  // Fixed across the roster so the other bars don't move while editing.
  Math.ceil(Math.max(...Object.values(VEHICLE_SPECS).map(spec => spec[field] ?? 0)) * 1.25 / 10) * 10,
])));

export function createPerformanceTuning(getStorage) {
  const overrides = new Map();
  let saved = true;
  try {
    const stored = JSON.parse(getStorage().getItem(PERFORMANCE_STORAGE_KEY));
    for (const [id, values] of Object.entries(stored ?? {})) {
      if (!Object.hasOwn(VEHICLE_SPECS, id) || !values || typeof values !== "object") continue;
      const clean = {};
      for (const field of fields) {
        const value = values[field];
        if (Number.isFinite(value) && value >= 0 && value <= PERFORMANCE_LIMITS[field]
          && value !== VEHICLE_SPECS[id][field]) clean[field] = value;
      }
      if (Object.keys(clean).length) overrides.set(id, clean);
    }
  } catch {
    saved = false;
  }

  function save() {
    try {
      getStorage().setItem(PERFORMANCE_STORAGE_KEY, JSON.stringify(Object.fromEntries(overrides)));
      saved = true;
    } catch {
      // Keep the current session usable even when browser storage is blocked.
      saved = false;
    }
  }

  return {
    get saved() { return saved; },
    isTuned: id => overrides.has(id),
    spec(id, base = VEHICLE_SPECS[id]) {
      const tune = overrides.get(id);
      return tune ? { ...base, ...tune } : base;
    },
    set(id, field, value) {
      if (!Object.hasOwn(VEHICLE_SPECS, id) || !fields.includes(field) || !Number.isFinite(value)) return;
      const next = { ...overrides.get(id) };
      const rounded = Number(Math.min(PERFORMANCE_LIMITS[field], Math.max(0, value)).toFixed(1));
      if (rounded === VEHICLE_SPECS[id][field]) delete next[field];
      else next[field] = rounded;
      if (Object.keys(next).length) overrides.set(id, next);
      else overrides.delete(id);
      save();
    },
    reset(id) {
      if (overrides.delete(id)) save();
    },
  };
}
