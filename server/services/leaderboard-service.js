import { levelProgress } from "../../shared/crime-levels.js";

/**
 * Public "Most Wanted" board: top 10 by banked crime points.
 * Cached 60s — the landing page can hammer it without touching the DB.
 * Only public fields leave here (name/title/level/points/money/kills/missions).
 */
export function createLeaderboardService(store, { limit = 10, cacheMs = 60_000 } = {}) {
  let cache = null;
  let cachedAt = 0;
  let inFlight = null;

  async function refresh() {
    const rows = await store.getLeaderboard(limit);
    cache = {
      entries: rows.map((row, i) => {
        const progress = levelProgress(row.points);
        return {
          rank: i + 1,
          name: row.username,
          title: progress.title,
          level: progress.level,
          points: row.points,
          money: row.money,
          kills: row.kills,
          missions: row.missions,
        };
      }),
      updatedAt: new Date().toISOString(),
    };
    cachedAt = Date.now();
    return cache;
  }

  return {
    async getBoard() {
      if (cache && Date.now() - cachedAt < cacheMs) return cache;
      inFlight ??= refresh().finally(() => { inFlight = null; });
      return inFlight;
    },
  };
}
