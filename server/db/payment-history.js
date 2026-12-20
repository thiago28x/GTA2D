const pageSize = 25;

export async function paymentHistory(sql, player, order, page) {
  const rows = await sql`
    SELECT id, heat, cents, currency, created_at, paid_at, live_mode, reversed, reversed_cents,
      reversal_kind, coalesce(expires_at, created_at + interval '24 hours') <= now() AS expired
    FROM payment_orders
    WHERE player_id=${player} AND session_id IS NOT NULL
      AND (${order}::uuid IS NULL OR id=${order}::uuid)
    ORDER BY created_at DESC, id LIMIT ${pageSize+1} OFFSET ${page*pageSize}`;
  return {
    more: rows.length > pageSize,
    payments: rows.slice(0,pageSize).map(row => ({
      id: row.id, heat: row.heat, cents: row.cents, currency: row.currency,
      date: row.paid_at || row.created_at, test: row.live_mode === false,
      reversedCents: row.reversed_cents, reversedHeat: row.reversed,
      status: !row.paid_at ? (row.expired ? "expired" : "pending")
        : row.reversal_kind === "dispute" ? "disputed"
        : row.reversed_cents === row.cents || (row.reversed_cents == null && row.reversed === row.heat) ? "refunded"
        : row.reversed_cents || row.reversed ? "partial" : "paid",
    })),
  };
}

// Attribute reversals to the original purchase date. Legacy orders have no
// verified live/test flag, so they never contribute to live revenue.
export async function paymentReport(sql, days, mode, page, orders, search) {
  const live = mode === "legacy" ? null : mode === "live";
  const result = await sql`
    WITH payments AS (
      SELECT o.id, o.player_id, p.username, o.heat, o.cents, o.paid_at, o.reversal_kind,
        CASE WHEN o.reversed_cents IS NULL AND o.reversed > 0 THEN NULL
          ELSE o.cents - coalesce(o.reversed_cents,0) END AS net
      FROM payment_orders o JOIN players p ON p.id=o.player_id
      WHERE o.paid_at IS NOT NULL AND o.live_mode IS NOT DISTINCT FROM ${live}::boolean
        AND (${search}::text='' OR strpos(lower(p.username),lower(${search}))>0
          OR o.id::text=lower(${search}) OR o.player_id=${search})
        AND (${days}::int=0 OR o.paid_at >= now() - ${days}::int * interval '1 day')
    ), report AS (
      SELECT player_id, username, CASE WHEN ${orders}::boolean THEN id END AS receipt,
        count(*) AS purchases, sum(cents) AS gross, sum(heat) AS heat,
        CASE WHEN count(net)=count(*) THEN sum(net) END AS net,
        max(paid_at) AS latest, max(reversal_kind) AS reversal
      FROM payments GROUP BY player_id, username, receipt
      ORDER BY CASE WHEN ${orders}::boolean THEN NULL ELSE sum(net) END DESC NULLS LAST,
        latest DESC, player_id, receipt LIMIT ${pageSize+1} OFFSET ${page*pageSize}
    )
    SELECT count(*)::int AS purchases, count(distinct player_id)::int AS buyers,
      coalesce(sum(cents),0)::bigint AS gross,
      CASE WHEN count(net)=count(*) THEN coalesce(sum(net),0)::bigint END AS net,
      (SELECT json_agg(report) FROM report) AS rows FROM payments`;
  const {rows, ...totals} = result[0];
  return { totals, more: (rows?.length || 0) > pageSize, rows: (rows || []).slice(0,pageSize) };
}
