import { expect, test } from "bun:test";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import {
  createPerformanceTuning,
  PERFORMANCE_LIMITS,
  PERFORMANCE_STORAGE_KEY,
} from "../../cars3d/performance-tuning.js";

function storage() {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
}

test("studio tuning saves each change and reloads without mutating the shared catalog", () => {
  const browser = storage();
  const setup = createPerformanceTuning(() => browser);
  const base = VEHICLE_SPECS.redHatchback;
  setup.set(base.id, "maxSpeed", 35.12);
  expect(JSON.parse(browser.getItem(PERFORMANCE_STORAGE_KEY))).toEqual({ [base.id]: { maxSpeed: 35.1 } });
  setup.set(base.id, "accel", 27.2);
  const reloaded = createPerformanceTuning(() => browser);
  expect(reloaded.spec(base.id)).toEqual({ ...base, maxSpeed: 35.1, accel: 27.2 });
  expect(base.maxSpeed).toBe(26);
  expect(base.accel).toBe(19.5);
  reloaded.set(base.id, "accel", base.accel);
  expect(reloaded.spec(base.id).maxSpeed).toBe(35.1);
  reloaded.reset(base.id);
  expect(reloaded.isTuned(base.id)).toBe(false);
  expect(createPerformanceTuning(() => browser).spec(base.id)).toBe(base);
});

test("tuning validates stored data and clamps edits to the slider bounds", () => {
  const browser = storage();
  browser.setItem(PERFORMANCE_STORAGE_KEY, JSON.stringify({
    redHatchback: { maxSpeed: 36, accel: "20", mass: 4 },
    helicopter: { accel: -3, maxSpeed: 999 },
    removedCar: { accel: 1 },
    constructor: { accel: 1 },
  }));
  const setup = createPerformanceTuning(() => browser);
  expect(setup.spec("redHatchback")).toEqual({ ...VEHICLE_SPECS.redHatchback, maxSpeed: 36 });
  expect(setup.isTuned("helicopter")).toBe(false);
  expect(setup.isTuned("removedCar")).toBe(false);
  expect(setup.isTuned("constructor")).toBe(false);
  setup.set("redHatchback", "accel", 1e5);
  setup.set("redHatchback", "maxSpeed", -10);
  setup.set("redHatchback", "mass", 10);
  expect(setup.spec("redHatchback")).toEqual({
    ...VEHICLE_SPECS.redHatchback, maxSpeed: 0, accel: PERFORMANCE_LIMITS.accel,
  });
});

test("blocked browser storage leaves test-track tuning usable for the current session", () => {
  const setup = createPerformanceTuning(() => { throw new Error("Storage blocked"); });
  setup.set("redHatchback", "maxSpeed", 34);
  expect(setup.saved).toBe(false);
  expect(setup.spec("redHatchback").maxSpeed).toBe(34);
});
