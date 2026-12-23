import { earnedLevelReceipts, existingLevelReceiptMatches } from "../../shared/crime-reward-receipts.js";
import { validWalletBalance } from "../../shared/economy-validation.js";

export async function commitPgCrimeStats(sql, playerId, { points, level, counters, levelRewards = [] }) {
  const rewards = earnedLevelReceipts(playerId, level, levelRewards);
  if (!rewards.length) {
    // Ordinary banked points remain a single update (no additional lock
    // round trip or receipt query); only explicitly earned level bonuses
    // need the atomic snapshot/wallet transaction.
    await sql`
      UPDATE players
      SET crime_points = ${points},
          level = COALESCE(${level ?? null}, level),
          crime_kills = ${counters.kills ?? 0},
          crime_missions = ${counters.missions ?? 0},
          crime_fares = ${counters.fares ?? 0},
          crime_arrests = ${counters.arrests ?? 0},
          crime_escapes = ${counters.escapes ?? 0},
          crime_cars_stolen = ${counters.carsStolen ?? 0},
          updated_at = NOW()
      WHERE id = ${playerId}
    `;
    return;
  }
  return sql.begin(async tx => {
    const [player] = await tx`SELECT money FROM players WHERE id=${playerId} FOR UPDATE`;
    if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };
    // Preflight exact unpaid keys while holding the same player lock.
    // A replay at the safe wallet ceiling is valid; a new overflowing
    // reward must leave both snapshot and ledger unchanged.
    const unpaid = [];
    let paid = 0, largest = 0;
    for (const reward of rewards) {
      const [existing] = await tx`SELECT player_id,reason FROM economy_ledger WHERE idempotency_key=${reward.idempotencyKey}`;
      if (existing) {
        if (!existingLevelReceiptMatches(existing, playerId)) throw Error("Level reward receipt conflict");
        continue;
      }
      unpaid.push(reward);
      paid += reward.deltaMoney;
      largest = Math.max(largest, reward.deltaMoney);
    }
    const current = Number(player.money);
    if (!validWalletBalance(current) || !Number.isSafeInteger(paid) || !validWalletBalance(current + paid)) {
      return {ok:false,error:"INVALID_TRANSACTION"};
    }
    for (const { idempotencyKey, deltaMoney, reason, meta } of unpaid) {
      // A different actor cannot legitimately mint this player's key. If
      // an incompatible concurrent insert nevertheless wins, rollback.
      const inserted = await tx`
        INSERT INTO economy_ledger (player_id, idempotency_key, delta_money, reason, meta)
        VALUES (${playerId},${idempotencyKey},${deltaMoney},${reason},${JSON.stringify(meta)}::text::jsonb)
        ON CONFLICT (idempotency_key) DO NOTHING RETURNING idempotency_key
      `;
      if (!inserted.length) throw Error("Level reward receipt conflict");
    }
    const [updated] = await tx`
      UPDATE players SET
        crime_points=${points}, level=COALESCE(${level ?? null}, level),
        crime_kills=${counters.kills ?? 0}, crime_missions=${counters.missions ?? 0},
        crime_fares=${counters.fares ?? 0}, crime_arrests=${counters.arrests ?? 0},
        crime_escapes=${counters.escapes ?? 0}, crime_cars_stolen=${counters.carsStolen ?? 0},
        money=money+${paid},
        stats=CASE WHEN ${paid}>0 THEN stats
          || jsonb_build_object('cashEarned',COALESCE((stats->>'cashEarned')::bigint,0)+${paid})
          || jsonb_build_object('biggestPayout',GREATEST(COALESCE((stats->>'biggestPayout')::bigint,0),${largest}))
          ELSE stats END,
        updated_at=NOW()
      WHERE id=${playerId} RETURNING money
    `;
    return { ok: true, money: Number(updated.money), paid };
  });
}
