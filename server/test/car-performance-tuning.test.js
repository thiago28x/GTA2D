import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import {
  createPerformanceTuning,
  PERFORMANCE_LIMITS,
  PERFORMANCE_STORAGE_KEY,
} from "../../cars3d/performance-tuning.js";
import {
  patchVehicleCatalogSource,
  saveVehiclePerformance,
  validateVehiclePerformancePayload,
} from "../vehicle-performance-store.js";
import { createGameServer } from "../index.js";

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

test("vehicle performance store validates payloads and patches vehicle-catalog.js in place", async () => {
  expect(validateVehiclePerformancePayload({ id: "unknownCar", maxSpeed: 30 }).ok).toBe(false);
  expect(validateVehiclePerformancePayload({ id: "constructor", maxSpeed: 30 }).ok).toBe(false);
  expect(validateVehiclePerformancePayload({ id: "redHatchback" }).ok).toBe(false);
  expect(validateVehiclePerformancePayload({ id: "redHatchback", maxSpeed: "bad" }).ok).toBe(false);

  const clamped = validateVehiclePerformancePayload({
    id: "redHatchback",
    maxSpeed: 999,
    accel: -5,
  });
  expect(clamped).toEqual({
    ok: true,
    id: "redHatchback",
    values: { maxSpeed: PERFORMANCE_LIMITS.maxSpeed, accel: 0 },
  });

  const catalogSrc = readFileSync(resolve(import.meta.dir, "../../shared/vehicle-catalog.js"), "utf8");
  const patched = patchVehicleCatalogSource(catalogSrc, "redHatchback", { maxSpeed: 31.4, accel: 22.8 });
  expect(patched).toContain("maxSpeed: 31.4,");
  expect(patched).toContain("accel: 22.8,");
  // Neighboring vehicle entry remains intact.
  expect(patched).toContain(`name: "${VEHICLE_SPECS.tanCompactSedan.name}",`);

  const dir = mkdtempSync(join(tmpdir(), "veh-perf-"));
  const tempCatalog = join(dir, "vehicle-catalog.js");
  try {
    writeFileSync(tempCatalog, catalogSrc, "utf8");
    const res = await saveVehiclePerformance(tempCatalog, {
      id: "redHatchback",
      maxSpeed: 33.2,
      accel: 24.5,
    });
    expect(res).toEqual({
      ok: true,
      id: "redHatchback",
      values: { maxSpeed: 33.2, accel: 24.5 },
      path: "shared/vehicle-catalog.js",
      restartRequired: true,
    });
    const written = readFileSync(tempCatalog, "utf8");
    expect(written).toMatch(/redHatchback:\s*\{[\s\S]*?maxSpeed:\s*33\.2,[\s\S]*?accel:\s*24\.5,/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("PUT /__save-vehicle-performance saves to vehicle catalog on loopback and blocks forwarded requests", async () => {
  const dir = mkdtempSync(join(tmpdir(), "veh-perf-srv-"));
  const tempCatalog = join(dir, "vehicle-catalog.js");
  const catalogSrc = readFileSync(resolve(import.meta.dir, "../../shared/vehicle-catalog.js"), "utf8");
  writeFileSync(tempCatalog, catalogSrc, "utf8");

  const game = await createGameServer({
    host: "127.0.0.1",
    port: 0,
    databaseUrl: "",
    devMode: true,
    trustProxy: false,
    trafficCount: 0,
    localDev: {
      checkout: { root: dir, branch: "test" },
      vehicleCatalogPath: tempCatalog,
    },
  });

  try {
    const baseUrl = `http://127.0.0.1:${game.port}`;
    const okRes = await fetch(`${baseUrl}/__save-vehicle-performance`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "redHatchback", maxSpeed: 29.7, accel: 21.3 }),
    });
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody).toEqual({
      ok: true,
      id: "redHatchback",
      values: { maxSpeed: 29.7, accel: 21.3 },
      path: "shared/vehicle-catalog.js",
      restartRequired: true,
    });
    const written = readFileSync(tempCatalog, "utf8");
    expect(written).toMatch(/redHatchback:\s*\{[\s\S]*?maxSpeed:\s*29\.7,[\s\S]*?accel:\s*21\.3,/);

    const badRes = await fetch(`${baseUrl}/__save-vehicle-performance`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "doesNotExist", maxSpeed: 25 }),
    });
    expect(badRes.status).toBe(400);

    const forwardedRes = await fetch(`${baseUrl}/__save-vehicle-performance`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "203.0.113.9",
      },
      body: JSON.stringify({ id: "redHatchback", maxSpeed: 28 }),
    });
    expect(forwardedRes.status).toBe(403);
  } finally {
    await game.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});
