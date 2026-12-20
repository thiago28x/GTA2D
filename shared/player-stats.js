/** Lifetime counter keys stored in players.stats (JSONB). */
export const STAT_KEYS = [
  "copsKilled", "runOvers", "vehiclesWrecked", "explosionsCaused",
  "timesWasted", "timesBusted", "deathsByCop", "finesPaid", "starsEarned",
  "resprays", "pickupsCollected", "flamingosCollected", "carsBought",
  "cashEarned", "cashSpent", "biggestPayout",
  "racesWon", "racesLost", "duelsWon", "duelsLost",
  "missionsFailed", "deathsByDrowning", "deathsByOwnExplosion",
];

export function cleanStats(raw = {}) {
  const out = {};
  for (const key of STAT_KEYS) out[key] = Math.max(0, Math.floor(Number(raw?.[key]) || 0));
  return out;
}
