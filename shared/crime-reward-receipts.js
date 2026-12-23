import { recordEconomyStats } from "./player-stats.js";
import { validWalletBalance } from "./economy-validation.js";

// New level events are the only source of rewards. Never infer/backfill
// historical bonuses from a stored level or points. Preserve the existing
// per-event final-level receipt key (including multi-level jump amounts).
export function earnedLevelReceipts(playerId, level, rewards = []) {
  if (!Array.isArray(rewards)) throw Error("Invalid level rewards");
  const entries = new Map();
  for (const reward of rewards) {
    if (!Number.isSafeInteger(reward?.level) || reward.level < 2 || reward.level > level ||
        !Number.isSafeInteger(reward.cash) || reward.cash <= 0) {
      throw Error("Invalid newly earned level reward");
    }
    if (entries.has(reward.level)) continue;
    entries.set(reward.level, {
      playerId, idempotencyKey: "levelup:" + playerId + ":" + reward.level,
      deltaMoney: reward.cash, reason: "level_up_bonus", itemId: null, deltaQty: 0,
      meta: { level: reward.level },
    });
  }
  return [...entries.values()];
}

export function existingLevelReceiptMatches(row, playerId) {
  return row && (row.playerId ?? row.player_id) === playerId &&
    (row.reason === "level_up_bonus" || row.reason === "tx");
}

// Check every existing key first before changing a session-only wallet.
// The map is authoritative; same-key historical receipts suppress a second
// reward even if payout balancing changed in a newer release.
export function unpaidLevelReceipts(ledger, playerId, entries) {
  return entries.filter(entry => {
    const existing = ledger.get(entry.idempotencyKey);
    if (!existing) return true;
    if (!existingLevelReceiptMatches(existing, playerId)) throw Error("Level reward receipt conflict");
    return false;
  });
}

// No asynchronous boundary inside the memory/solo commit. Validate every
// pending receipt before updating the snapshot, cash or counters.
export function commitSessionCrimeStats(store, playerId, { points, level, counters, levelRewards = [] }) {
  const entries = earnedLevelReceipts(playerId, level, levelRewards);
  const player = store.players.get(playerId);
  if (!player) return entries.length ? { ok: false, error: "PLAYER_NOT_FOUND" } : undefined;
  const unpaid = unpaidLevelReceipts(store.ledger, playerId, entries);
  const paid = unpaid.reduce((total, receipt) => total + receipt.deltaMoney, 0);
  if (entries.length && (!validWalletBalance(player.money) || !Number.isSafeInteger(paid) ||
      !validWalletBalance(player.money + paid))) {
    return { ok:false, error:"INVALID_TRANSACTION" };
  }
  for (const receipt of unpaid) {
    player.money += receipt.deltaMoney;
    recordEconomyStats(player, receipt);
    store.ledger.set(receipt.idempotencyKey, { ...receipt, createdAt: Date.now() });
  }
  player.crimePoints = points;
  if (level) player.level = level;
  player.crimeCounters = { ...counters };
  return entries.length ? { ok: true, money: player.money, paid } : undefined;
}
