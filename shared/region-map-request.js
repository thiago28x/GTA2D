import { DEFAULT_REGION_ID, REGIONS_BY_ID } from "./regions.js";

// Start map IO without importing map validation, building recipes, or Three.
// Resolving a failed speculative request to null also prevents an unhandled
// rejection if the auth gate redirects before the game consumes the result.
export async function requestRegionMap(regionId, { request = fetch, timeoutMs = 15000, baseUrl } = {}) {
  const id = Object.hasOwn(REGIONS_BY_ID, regionId) ? regionId : DEFAULT_REGION_ID;
  try {
    const path = `data/island-maps/${encodeURIComponent(id)}.json`;
    const url = baseUrl ? new URL(`${baseUrl}/${path}`) : new URL(`../${path}`, import.meta.url);
    const response = await request(url, {
      // On a staged SHA route the server may guarantee immutability. Legacy
      // serving still returns no-cache, and editors force revalidation.
      cache: /^\/game-ui\/[0-9a-f]{40}\//.test(url.pathname) ? "default" : "no-cache",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
