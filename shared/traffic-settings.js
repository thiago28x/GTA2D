// Spacing is in meters per vehicle. Road multipliers share the same island budget.
export const DEFAULT_TRAFFIC = { spacing: 60, limit: 32, roads: {} };

export function trafficSettings(raw, paths = []) {
  const bounded = (n, fallback, min, max) =>
    Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  const roads = {};
  for (const { id } of paths) {
    const weight = bounded(raw?.roads?.[id], 1, 0, 4);
    if (weight !== 1) roads[id] = weight;
  }
  return {
    spacing: Math.round(bounded(raw?.spacing, DEFAULT_TRAFFIC.spacing, 12, 200)),
    limit: Math.round(bounded(raw?.limit, DEFAULT_TRAFFIC.limit, 0, 120)),
    roads,
  };
}

export function trafficPopulation(lanes, raw, paths = [], fallbackCount = null) {
  const settings = trafficSettings(raw, paths);
  let totalLength = 0;
  let weightedLength = 0;
  for (const lane of lanes) {
    const len = lane.length || 0;
    totalLength += len;
    const roadId = lane.roadId ?? lane.corridor;
    const weight = settings.roads[roadId] ?? 1;
    weightedLength += len * weight;
  }
  const hasSettings = raw != null;
  const rawTarget = hasSettings
    ? Math.round(weightedLength / settings.spacing)
    : (fallbackCount ?? Math.round(weightedLength / settings.spacing));
  const population = Math.min(settings.limit, Math.max(0, hasSettings ? rawTarget : (fallbackCount ?? rawTarget)));
  return { settings, totalLength, weightedLength, population };
}
