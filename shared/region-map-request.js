import { DEFAULT_REGION_ID, REGIONS_BY_ID } from "./regions.js";

// Start map IO without importing map validation, building recipes, or Three.
// Resolving a failed speculative request to null also prevents an unhandled
// rejection if the auth gate redirects before the game consumes the result.
export async function requestRegionMap(regionId, { request = fetch, timeoutMs = 15000 } = {}) {
  const id = Object.hasOwn(REGIONS_BY_ID, regionId) ? regionId : DEFAULT_REGION_ID;
  try {
    const response = await request(`./data/island-maps/${encodeURIComponent(id)}.json`, {
      cache: "no-cache",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
