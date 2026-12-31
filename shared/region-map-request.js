import { DEFAULT_REGION_ID, REGIONS_BY_ID } from "./regions.js";

// Start map IO without importing map validation, building recipes, or Three.
// Resolving a failed speculative request to null also prevents an unhandled
// rejection if the auth gate redirects before the game consumes the result.
export async function requestRegionMap(regionId, { request = fetch, timeoutMs = 15000, baseUrl, apiPath = false } = {}) {
  const id = Object.hasOwn(REGIONS_BY_ID, regionId) ? regionId : DEFAULT_REGION_ID;
  try {
    const cleanBase = baseUrl ? String(baseUrl).replace(/\/+$/, "") : "";
    const url = cleanBase
      ? new URL(apiPath ? `${cleanBase}/api/region-map/${encodeURIComponent(id)}` : `${cleanBase}/data/island-maps/${encodeURIComponent(id)}.json`)
      : new URL(`../data/island-maps/${encodeURIComponent(id)}.json`, import.meta.url);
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

// Bundled mobile shells (Capacitor https://localhost) prefer the CORS-enabled
// /api/region-map/:id endpoint so server map edits reach installed APKs, but
// always fall back to the local bundled map inside mobile/www/ if the remote
// endpoint is unavailable, older, or blocked.
export async function requestBundledRegionMap(
  regionId,
  { apiUrl = "", request = fetch, remoteTimeoutMs = 4000, localTimeoutMs = 15000 } = {},
) {
  if (apiUrl) {
    const remote = await requestRegionMap(regionId, {
      request,
      timeoutMs: remoteTimeoutMs,
      baseUrl: apiUrl,
      apiPath: true,
    });
    if (remote) return remote;
  }
  return requestRegionMap(regionId, { request, timeoutMs: localTimeoutMs });
}
