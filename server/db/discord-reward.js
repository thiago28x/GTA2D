import { postHeat, wallet } from "./heat.js";

export const DISCORD_JOIN_HEAT = 100;

// Credit the one-time Discord join reward. The discord_links row is the
// guard: unique per player and per Discord account, inserted in the same
// transaction as the ledger credit, so retries and races cannot double-pay.
export async function claimDiscordReward(sql, player, discordUserId, amount = DISCORD_JOIN_HEAT) {
  return sql.begin(async (tx) => {
    const [owner] = await tx`SELECT id FROM players WHERE id=${player} AND NOT banned FOR SHARE`;
    if (!owner) return { error: "PLAYER_NOT_FOUND" };
    const account = await wallet(tx, player);
    const [link] = await tx`INSERT INTO discord_links(player_id,discord_user_id,heat_awarded)
      VALUES (${player},${discordUserId},${amount})
      ON CONFLICT DO NOTHING RETURNING player_id`;
    if (!link) {
      const [existing] = await tx`SELECT player_id,discord_user_id FROM discord_links
        WHERE player_id=${player} OR discord_user_id=${discordUserId}`;
      const samePair = existing?.player_id === player && existing?.discord_user_id === discordUserId;
      return samePair
        ? { rewarded: false, already: true, amount: 0, balance: account.balance }
        : { error: "DISCORD_ALREADY_LINKED", balance: account.balance };
    }
    await postHeat(tx, account, `heat:discord:${discordUserId}`, amount, "discord_join");
    return { rewarded: true, already: false, amount, balance: account.balance };
  });
}

export async function discordLinkStatus(sql, player) {
  if (!sql || !player) return { linked: false };
  const [row] = await sql`SELECT discord_user_id,heat_awarded,created_at FROM discord_links WHERE player_id=${player}`;
  return row ? { linked: true, heatAwarded: Number(row.heat_awarded) } : { linked: false };
}
