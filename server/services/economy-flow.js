// Ledger-only cash telemetry for admin. Never expose a player identity,
// include HEAT in USD/cash, or treat escrow and gifts as generated income.
const TRANSFER = new Set(["give_money","receive_money","give_money_refund","challenge_stake","challenge_refund","challenge_win"]);
const CASH_FLOW = new Set(["mission_reward","mission_debt_settlement","level_up_bonus","pickup_money","collectible_flamingo",
  "vehicle_buy","vehicle_upgrade","garage_buy","property_purchase","police_fine","pay_n_spray","sudden_foam","companion_order_for_two","collection_sale","collection_donation","collection_wardrobe"]);

export function categorizeCashReason(reason) {
  if (TRANSFER.has(reason)) return "transfer";
  if (CASH_FLOW.has(reason) || reason.startsWith("interior_") || reason.startsWith("shop_")) return "gameplay";
  return "other";
}

export function summarizeCashFlow(raw, {players=0, totalCash=0, activePlayers=0, newPlayers=0}={}) {
  const summary={days:7,players,totalCash,activePlayers,newPlayers,created:0,spent:0,transferNet:0,otherNet:0,rows:[]};
  for(const row of raw) {
    const {reason}=row, category=categorizeCashReason(reason);
    const incoming=Number(row.incoming), outgoing=Number(row.outgoing), count=Number(row.count);
    if(category==="gameplay"){summary.created+=incoming;summary.spent+=outgoing;}
    else if(category==="transfer")summary.transferNet+=incoming-outgoing;
    else summary.otherNet+=incoming-outgoing;
    summary.rows.push({reason,category,incoming,outgoing,count,net:incoming-outgoing});
  }
  summary.gameplayNet=summary.created-summary.spent;
  summary.netLedger=summary.gameplayNet+summary.transferNet+summary.otherNet;
  summary.sinkCoverage=summary.created>0 ? summary.spent/summary.created : null;
  summary.netPerActive=activePlayers>0 ? summary.gameplayNet/activePlayers : null;
  // Avoid calling a fresh/small server "inflationary" from a few transactions.
  summary.balanceSignal=activePlayers<10 || summary.created<20000 ? "Too little gameplay volume to assess."
    : summary.sinkCoverage<0.5 ? "Watch: gameplay cash creation exceeds sinks by more than 2×; compare with player growth and the next seven-day window."
    : "No severe source/sink imbalance at the current threshold.";

  summary.rows.sort((a,b)=>Math.abs(b.net)-Math.abs(a.net)||a.reason.localeCompare(b.reason));
  return summary;
}

export async function readEconomyFlow(sql) {
  if(!sql)return null;
  return sql.begin(async tx=>{
    await tx`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`;
    // Date index restricts this to a fixed seven-day window; not a per-frame query.
    const rows=await tx`SELECT reason,count(*)::int AS count,
      COALESCE(SUM(GREATEST(delta_money,0)),0) AS incoming,COALESCE(SUM(GREATEST(-delta_money,0)),0) AS outgoing
      FROM economy_ledger WHERE created_at >= now()-interval '7 days' AND delta_money<>0 GROUP BY reason`;
    const [info]=await tx`SELECT count(*)::int AS players,COALESCE(sum(money),0) AS "totalCash",
      count(*) FILTER (WHERE created_at>=now()-interval '7 days')::int AS "newPlayers" FROM players`;
    const [activity]=await tx`SELECT count(DISTINCT player_id)::int AS "activePlayers" FROM economy_ledger
      WHERE created_at>=now()-interval '7 days' AND delta_money<>0`;
    return summarizeCashFlow(rows,{players:Number(info.players),totalCash:Number(info.totalCash),newPlayers:Number(info.newPlayers),activePlayers:Number(activity.activePlayers)});
  });
}
