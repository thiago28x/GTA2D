import { heatCatalog } from "../services/heat-catalog.js";

export const DAILY_LOGIN_HEAT = 10;

// Lock the wallet before checking ownership, affordability or reversal limits.
export async function wallet(tx, player) {
  await tx`INSERT INTO economy_accounts(owner_type,owner_player_id,account_key,currency_code)
    VALUES ('player',${player},'wallet','HEAT') ON CONFLICT DO NOTHING`;
  const [row] = await tx`SELECT id,balance FROM economy_accounts
    WHERE owner_player_id=${player} AND currency_code='HEAT' FOR UPDATE`;
  return { id: row.id, player, balance: Number(row.balance) };
}

export async function postHeat(tx, account, key, amount, reason, actor = account.player, audit = null) {
  const [entry] = await tx`INSERT INTO economy_transactions
    (idempotency_key,actor_player_id,transaction_type,reason,metadata)
    VALUES (${key},${actor},'heat',${reason},
      jsonb_strip_nulls(jsonb_build_object('player', ${account.player}::text, 'amount', ${amount}::int,
        'verified_admin', ${audit}::text)))
    ON CONFLICT DO NOTHING RETURNING id`;
  if (!entry) return false;
  if (amount) {
    await tx`INSERT INTO economy_entries(transaction_id,account_id,amount)
      VALUES (${entry.id},${account.id},${amount})`;
    await tx`UPDATE economy_accounts SET balance=balance+${amount},updated_at=now() WHERE id=${account.id}`;
    account.balance += amount;
  }
  return true;
}

export async function dailyHeat(sql, player) {
  if (!sql) return;
  return sql.begin(async (tx) => {
    const account = await wallet(tx, player);
    const [{ day }] = await tx`SELECT to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD') AS day`;
    const amount = DAILY_LOGIN_HEAT;
    await postHeat(tx, account, `heat:daily:${player}:${day}`, amount, "daily_login");
    return { amount, nextAt: Date.parse(day + "T00:00:00Z") + 86400000 };
  });
}

export async function buyHeatItem(sql, player, item, expectedHeat) {
  const price = heatCatalog.get(item);
  if (!price) return { error: "UNKNOWN_HEAT_ITEM" };
  if(expectedHeat!==undefined&&(!Number.isSafeInteger(expectedHeat)||expectedHeat!==price))return {error:"PRICE_CHANGED"};
  return sql.begin(async (tx) => {
    const account = await wallet(tx, player);
    const [owned] = await tx`SELECT 1 FROM player_entitlements WHERE player_id=${player} AND item_id=${item}`;
    if (!owned) {
      if (account.balance < price) return { error: "INSUFFICIENT_HEAT" };
      await postHeat(tx, account, `heat:buy:${player}:${item}`, -price, "item_purchase");
      await tx`INSERT INTO player_entitlements(player_id,item_id,source) VALUES (${player},${item},'heat')`;
    }
    return { balance: account.balance, itemId: item };
  });
}

export async function grantHeat(sql, actor, player, amount, key, { verifiedPrincipal = null } = {}) {
  return sql.begin(async (tx) => {
    const [target] = await tx`SELECT id FROM players WHERE id=${player}`;
    if (!target) return { error: "PLAYER_NOT_FOUND" };
    const account = await wallet(tx, player);
    const intent = `heat:grant:${actor}:${key}`;
    // A verified Google console principal is not a player row. Its stable
    // identity is retained as audit metadata rather than as a player FK.
    if (!(await postHeat(tx, account, intent, amount, "admin_grant",
      verifiedPrincipal ? null : actor, verifiedPrincipal))) {
      const [entry] = await tx`SELECT metadata FROM economy_transactions WHERE idempotency_key=${intent}`;
      // Previous releases could serialize JSON as a JSON string.
      let metadata = entry?.metadata;
      if (typeof metadata === "string") {
        try { metadata = JSON.parse(metadata); } catch { metadata = null; }
      }
      if (metadata?.player !== player || metadata?.amount !== amount) return { error: "IDEMPOTENCY_CONFLICT" };
    }
    return { balance: account.balance };
  });
}
