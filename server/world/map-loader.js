import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "fs";
import { dirname, resolve } from "path";
import { DEFAULT_REGION_ID, REGIONS, REGIONS_BY_ID } from "../../shared/regions.js";
import { createDefaultIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";

import { islandMapContentRevision } from "./map-writer.js";

const MAPS_DIR = resolve(import.meta.dir, "..", "..", "data", "island-maps");
export const DEFAULT_REGION_STATUS_PATH = resolve(MAPS_DIR, "regions-status.json");

// Each loader has its own cache, permitting isolated fixture checks and a
// precise distinction between authored map data and editor-only recovery.
export class MapSourceError extends Error {
  constructor(regionId, message) {
    super(`Authored map ${regionId}.json: ${message}`);
    this.name = "MapSourceError";
    this.regionId = regionId;
    this.code = "MAP_UNAVAILABLE";
  }
}

export function createRegionMapLoader({ mapsDir = MAPS_DIR, warn = console.warn } = {}) {
  const cache = new Map();
  const safeRegion = regionId => Object.hasOwn(REGIONS_BY_ID, regionId) ? regionId : DEFAULT_REGION_ID;
  const path = regionId => resolve(mapsDir, `${safeRegion(regionId)}.json`);
  function stat(regionId) {
    try { return statSync(path(regionId)); }
    catch { return null; }
  }
  function revision(info) {
    // A sibling-temp rename changes inode/ctime even on a coarse timestamp
    // filesystem. Also track size to invalidate external in-place writes.
    return info ? [info.mtimeMs, info.ctimeMs, info.size, info.ino].join(":") : "missing";
  }
  function inspect(regionId = DEFAULT_REGION_ID, { reload = false } = {}) {
    const id = safeRegion(regionId);
    const info = stat(id);
    const sourceRevision = revision(info);
    const cached = cache.get(id);
    if (!reload && cached?.revision === sourceRevision) return cached;
    let authored, authoringRevision, error;
    try {
      if (!info || !info.isFile()) throw new Error("file is missing or is not a regular file");
      const bytes = readFileSync(path(id));
      const raw = JSON.parse(bytes.toString("utf8"));
      const result = validateIslandMap(raw, id);
      if (!result.ok) throw new Error(result.errors.join("; "));
      authored = result.map;
      authoringRevision = islandMapContentRevision(bytes);
    } catch (failure) {
      error = new MapSourceError(id, failure?.message || "could not read or validate map");
      warn(`[map-loader] ${error.message}`);
    }
    const lastGood = authored ?? cached?.lastGood ?? null;
    const state = {ok: !error, revision: sourceRevision, mtimeMs: info?.mtimeMs ?? 0,
      map: authored ?? lastGood ?? createDefaultIslandMap(id), lastGood, authoringRevision, error};
    cache.set(id, state);
    return state;
  }
  function load(regionId = DEFAULT_REGION_ID, { reload = false, strict = false } = {}) {
    if (strict && !Object.hasOwn(REGIONS_BY_ID, regionId)) throw new MapSourceError(String(regionId), "unknown canonical region");
    const state = inspect(regionId, { reload });
    if (strict && !state.ok) throw state.error;
    return state.map;
  }
  function clear(regionId = null) {
    if (regionId) cache.delete(regionId); else cache.clear();
  }
  return { path, mtime: regionId => stat(regionId)?.mtimeMs ?? 0, inspect, load, clear };
}

const canonicalMaps = createRegionMapLoader();
export const getRegionMapPath = canonicalMaps.path;
export const getRegionMapMtime = canonicalMaps.mtime;
export const inspectRegionMap = canonicalMaps.inspect;
export const clearMapCache = canonicalMaps.clear;
// Editor callers can keep a last-known-good map or a default for repair.
// The multiplayer server must opt into strict authored loading instead.
export const loadRegionMap = canonicalMaps.load;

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
