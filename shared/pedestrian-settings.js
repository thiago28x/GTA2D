// Spacing is in meters per civilian. Road multipliers share the same island budget.
export const DEFAULT_PEDESTRIANS = { spacing: 48, limit: 120, roads: {} };

export function pedestrianSettings(raw, paths = []) {
  const bounded = (n, fallback, min, max) =>
    Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  const roads = {};
  for (const { id } of paths) {
    const weight = bounded(raw?.roads?.[id], 1, 0, 4);
    if (weight !== 1) roads[id] = weight;
  }
  return {
    spacing: Math.round(bounded(raw?.spacing, DEFAULT_PEDESTRIANS.spacing, 12, 150)),
    limit: Math.round(bounded(raw?.limit, DEFAULT_PEDESTRIANS.limit, 0, 500)),
    roads,
  };
}
