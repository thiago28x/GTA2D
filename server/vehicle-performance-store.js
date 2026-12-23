import { readFileSync } from "node:fs";
import { writeAtomicAuthoringFile } from "./world/map-writer.js";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";

export const PERFORMANCE_FIELDS = Object.freeze(["maxSpeed", "accel"]);

export const PERFORMANCE_LIMITS = Object.freeze(
  Object.fromEntries(
    PERFORMANCE_FIELDS.map((field) => [
      field,
      Math.ceil((Math.max(...Object.values(VEHICLE_SPECS).map((spec) => spec[field] ?? 0)) * 1.25) / 10) * 10,
    ])
  )
);

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeFieldValue(field, rawValue) {
  if (!Number.isFinite(rawValue)) return null;
  const num = rawValue;
  const clamped = Math.min(PERFORMANCE_LIMITS[field], Math.max(0, num));
  return Number(clamped.toFixed(1));
}

/**
 * Validates a vehicle performance save payload.
 * Accepts `{ id, maxSpeed?, accel? }`.
 */
export function validateVehiclePerformancePayload(rawBody) {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const id = typeof rawBody.id === "string" ? rawBody.id.trim() : "";
  if (!id || !Object.hasOwn(VEHICLE_SPECS, id)) {
    return { ok: false, error: `Unknown vehicle id '${id}'.` };
  }
  const values = {};
  for (const field of PERFORMANCE_FIELDS) {
    if (rawBody[field] === undefined) continue;
    const normalized = normalizeFieldValue(field, rawBody[field]);
    if (normalized === null) {
      return { ok: false, error: `Invalid numeric value for '${field}'.` };
    }
    values[field] = normalized;
  }
  if (!Object.keys(values).length) {
    return { ok: false, error: "At least one performance field (maxSpeed or accel) is required." };
  }
  return { ok: true, id, values };
}

/**
 * Patches `maxSpeed` and/or `accel` for a single vehicle inside `shared/vehicle-catalog.js`
 * source text without disturbing formatting, comments, or other vehicles.
 */
export function patchVehicleCatalogSource(source, id, values) {
  const blockPattern = new RegExp(`((?:^|\\r?\\n)  ${escapeRegExp(id)}: \\{[\\s\\S]*?\\r?\\n  \\},)`);
  const match = source.match(blockPattern);
  if (!match) {
    throw new Error(`Could not locate vehicle block for '${id}' in vehicle-catalog.js.`);
  }
  let block = match[1];
  for (const [field, value] of Object.entries(values)) {
    const fieldPattern = new RegExp(`(\\b${field}:\\s*)[-+]?\\d+(?:\\.\\d+)?(\\s*,)`);
    if (!fieldPattern.test(block)) {
      throw new Error(`Could not locate '${field}' for '${id}' in vehicle-catalog.js.`);
    }
    block = block.replace(fieldPattern, `$1${value}$2`);
  }
  return source.slice(0, match.index) + block + source.slice(match.index + match[1].length);
}

// Serialize concurrent writes so rapid slider changes never clobber each other.
let writeQueue = Promise.resolve();

export function saveVehiclePerformance(catalogPath, rawBody) {
  const check = validateVehiclePerformancePayload(rawBody);
  if (!check.ok) return Promise.resolve(check);

  const task = writeQueue.then(() => {
    const current = readFileSync(catalogPath, "utf8");
    const next = patchVehicleCatalogSource(current, check.id, check.values);
    if (next !== current) {
      writeAtomicAuthoringFile(catalogPath, next, { label: "Vehicle catalog" });
    }
    return {
      ok: true,
      id: check.id,
      values: check.values,
      path: "shared/vehicle-catalog.js",
      restartRequired: true,
    };
  });

  writeQueue = task.catch(() => {});
  return task;
}

export const VEHICLE_PRICE_ROUTE = "/__save-vehicle-price";
export const VEHICLE_PRICE_MAX = 10000000;

/** Validates `{ id, price }` for the cars.html price editor. */
export function validateVehiclePricePayload(rawBody) {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const id = typeof rawBody.id === "string" ? rawBody.id.trim() : "";
  if (!id || !Object.hasOwn(VEHICLE_SPECS, id)) {
    return { ok: false, error: `Unknown vehicle id '${id}'.` };
  }
  if (!Number.isFinite(VEHICLE_SPECS[id].price)) {
    return { ok: false, error: `'${id}' has no price to edit (premium).` };
  }
  if (!Number.isFinite(rawBody.price)) return { ok: false, error: "Price must be a finite number." };
  const price = Math.round(rawBody.price);
  if (!Number.isFinite(price) || price < 0 || price > VEHICLE_PRICE_MAX) {
    return { ok: false, error: `Price must be between 0 and ${VEHICLE_PRICE_MAX}.` };
  }
  return { ok: true, id, values: { price } };
}

export function saveVehiclePrice(catalogPath, rawBody) {
  const check = validateVehiclePricePayload(rawBody);
  if (!check.ok) return Promise.resolve(check);
  const task = writeQueue.then(() => {
    const current = readFileSync(catalogPath, "utf8");
    const next = patchVehicleCatalogSource(current, check.id, check.values);
    if (next !== current) writeAtomicAuthoringFile(catalogPath, next, { label: "Vehicle catalog" });
    return { ok: true, id: check.id, values: check.values, path: "shared/vehicle-catalog.js" };
  });
  writeQueue = task.catch(() => {});
  return task;
}
