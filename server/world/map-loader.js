import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "fs";
import { dirname, resolve } from "path";
import { DEFAULT_REGION_ID, REGIONS, REGIONS_BY_ID } from "../../shared/regions.js";
import { createDefaultIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";

const MAPS_DIR = resolve(import.meta.dir, "..", "..", "data", "island-maps");
export const DEFAULT_REGION_STATUS_PATH = resolve(MAPS_DIR, "regions-status.json");

const mapCache = new Map();

export function getRegionMapPath(regionId) {
  const safeId = REGIONS_BY_ID[regionId] ? regionId : DEFAULT_REGION_ID;
  return resolve(MAPS_DIR, `${safeId}.json`);
}

export function getRegionMapMtime(regionId = DEFAULT_REGION_ID) {
  const filePath = getRegionMapPath(regionId);
  if (!existsSync(filePath)) return 0;
  try {
    return statSync(filePath).mtimeMs;
  } catch {
    return 0;
  }
}

export function clearMapCache(regionId = null) {
  if (regionId) {
    mapCache.delete(regionId);
  } else {
    mapCache.clear();
  }
}

/**
 * Loads and caches a region's source-controlled map JSON from disk.
 * Falls back to createDefaultIslandMap(regionId) if missing or invalid.
 */
export function loadRegionMap(regionId = DEFAULT_REGION_ID, { reload = false } = {}) {
  const safeId = REGIONS_BY_ID[regionId] ? regionId : DEFAULT_REGION_ID;
  const filePath = getRegionMapPath(safeId);
  let fileMtimeMs = 0;
  const fileExists = existsSync(filePath);
  if (fileExists) {
    try {
      fileMtimeMs = statSync(filePath).mtimeMs;
    } catch {
      fileMtimeMs = 0;
    }
  }

  const cached = mapCache.get(safeId);
  if (!reload && cached && cached.mtimeMs === fileMtimeMs) {
    return cached.map;
  }

  let resolved = null;
  if (fileExists) {
    try {
      const raw = JSON.parse(readFileSync(filePath, "utf8"));
      const check = validateIslandMap(raw, safeId);
      if (check.ok) {
        resolved = check.map;
      } else {
        console.warn(`[map-loader] Invalid map file for ${safeId}:`, check.errors.join("; "));
      }
    } catch (err) {
      console.warn(`[map-loader] Failed reading ${filePath}:`, err?.message || err);
    }
  }

  if (!resolved) {
    resolved = createDefaultIslandMap(safeId);
  }

  mapCache.set(safeId, { map: resolved, mtimeMs: fileMtimeMs });
  return resolved;
}

/**
 * Loads per-island admin enable/disable status map ({ [regionId]: boolean }).
 * All regions default to true if the file does not exist or omits an entry.
 */
export function loadRegionStatus(filePath = DEFAULT_REGION_STATUS_PATH) {
  const status = {};
  for (const r of REGIONS) {
    status[r.id] = true;
  }

  if (!filePath || !existsSync(filePath)) {
    return status;
  }

  try {
    const raw = JSON.parse(readFileSync(filePath, "utf8"));
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      for (const r of REGIONS) {
        if (typeof raw[r.id] === "boolean") {
          status[r.id] = raw[r.id];
        }
      }
    }
  } catch (err) {
    console.warn(`[map-loader] Failed reading region status ${filePath}:`, err?.message || err);
  }

  return status;
}

export function saveRegionStatus(statusObj, filePath = DEFAULT_REGION_STATUS_PATH) {
  if (!filePath) return;
  const normalized = {};
  for (const r of REGIONS) {
    normalized[r.id] = statusObj?.[r.id] !== false;
  }
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(normalized, null, 2) + "\n", "utf8");
}
