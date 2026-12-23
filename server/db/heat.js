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

const DAY_MS = 86400000;
const MAX_DAILY_CACHE = 4096;
const dailyStates = new WeakMap();

function dailyState(sql) {
  let state = dailyStates.get(sql);
  if (!state) {
    state = { entries: new Map(), jobs: new Map() };
    dailyStates.set(sql, state);
  }
  return state;
}

export function isDailyRewardCurrent(reward, now = Date.now()) {
  return Number.isFinite(reward?.nextAt) && now >= reward.nextAt - DAY_MS && now < reward.nextAt;
}

async function grantDailyHeat(sql, player, tokenHash) {
  return sql.begin(async (tx) => {
    // Lock in the same order as account bans: player, session, wallet.
    const [owner] = await tx`SELECT id FROM players WHERE id=${player} AND NOT banned FOR SHARE`;
    if (!owner) return null;
    if (tokenHash) {
      const [session] = await tx`SELECT token_hash FROM auth_sessions WHERE token_hash=${tokenHash}
        AND player_id=${player} AND revoked_at IS NULL AND expires_at>NOW() AND NOT is_impersonation FOR SHARE`;
      if (!session) return null;
    }
    const account = await wallet(tx, player);
    const [{ day }] = await tx`SELECT to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD') AS day`;
    const amount = DAILY_LOGIN_HEAT;
    await postHeat(tx, account, `heat:daily:${player}:${day}`, amount, "daily_login");
    return { amount, nextAt: Date.parse(day + "T00:00:00Z") + DAY_MS };
  });
}

export async function dailyHeat(sql, player, { tokenHash = null } = {}) {
  if (!sql) return null;
  const { entries } = dailyState(sql);
  // One per-account grant in flight. Another authenticated session may retry if
  // the initial session was revoked, and midnight invalidates yesterday's result.
  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = entries.get(player);
    if (isDailyRewardCurrent(existing?.reward)) return { ...existing.reward };
    if (existing?.pending) {
      const reward = await existing.pending;
      if (isDailyRewardCurrent(reward)) return { ...reward };
      if (!reward && existing.tokenHash === tokenHash) return null;
      continue;
    }
    entries.delete(player);
    if (entries.size >= MAX_DAILY_CACHE) {
      for (const [id, entry] of entries) {
        if (!entry.pending) { entries.delete(id); break; }
      }
    }
    // Bound retained state even during a burst of distinct logins. SQL still
    // provides cross-process and untracked-call idempotency.
    if (entries.size >= MAX_DAILY_CACHE) return grantDailyHeat(sql, player, tokenHash);
    const entry = { tokenHash, pending: grantDailyHeat(sql, player, tokenHash) };
    entries.set(player, entry);
    try {
      const reward = await entry.pending;
      if (isDailyRewardCurrent(reward)) {
        entries.set(player, { reward });
        return { ...reward };
      }
      entries.delete(player);
      if (!reward) return null;
    } catch (error) {
      entries.delete(player);
      throw error;
    }
  }
  // A skewed clock must never permanently suppress a valid DB reward.
  return grantDailyHeat(sql, player, tokenHash);
}

export function scheduleDailyHeat(sql, player, tokenHash) {
  if (!sql || !tokenHash) return;
  const state = dailyState(sql);
  if (isDailyRewardCurrent(state.entries.get(player)?.reward) || state.jobs.has(tokenHash)) return;
  const tracked = state.jobs.size < MAX_DAILY_CACHE;
  const job = (async () => {
    for (let attempt = 0; attempt < (tracked ? 3 : 1); attempt++) {
      try { await dailyHeat(sql, player, { tokenHash }); return; }
      catch {
        if (attempt < 2 && tracked) await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
    console.warn("[heat] Daily reward temporarily unavailable; will retry on next authenticated visit.");
  })();
  if (tracked) {
    state.jobs.set(tokenHash, job);
    void job.finally(() => state.jobs.delete(tokenHash));
  }
}

export async function drainDailyHeat(sql) {
  const state = dailyStates.get(sql);
  if (state) await Promise.allSettled([
    ...state.jobs.values(),
    ...[...state.entries.values()].map(entry => entry.pending).filter(Boolean),
  ]);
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
