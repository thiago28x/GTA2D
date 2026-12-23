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

// Memory/offline equivalent of counters committed with a successful durable
// economy operation. Call only after validation/replay guards, alongside the
// actual wallet mutation, never from an HTTP response callback.
export function recordEconomyStats(player, { deltaMoney = 0, carsBought = 0, resprays = 0, finesPaid = 0 } = {}) {
  const stats = player.stats ||= {};
  if (deltaMoney > 0) {
    stats.cashEarned = (stats.cashEarned || 0) + deltaMoney;
    stats.biggestPayout = Math.max(stats.biggestPayout || 0, deltaMoney);
  } else if (deltaMoney < 0) {
    stats.cashSpent = (stats.cashSpent || 0) - deltaMoney;
  }
  if (carsBought) stats.carsBought = (stats.carsBought || 0) + carsBought;
  if (resprays) stats.resprays = (stats.resprays || 0) + resprays;
  if (finesPaid) stats.finesPaid = (stats.finesPaid || 0) + finesPaid;
}
