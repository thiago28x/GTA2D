// Deeds are instances, not cosmetic entitlements. A car's existing garage
// reservation is left untouched; only the new address becomes accessible.
import { postHeat, wallet } from "./heat.js";

export function propertyQuote(p) {
  // An opaque content version, not a signature: the server always resolves
  // and checks its own authored quote. No secrets or clock dependency.
  return JSON.stringify([1,p.id,p.modelId,p.garageId,p.cashPrice,p.heatPrice,p.capacity,!!p.storyOnly]);
}

const asDeed = row => ({
  id: String(row.id), propertyId: row.property_definition_id, regionId: row.region_id,
  name: row.state?.name, modelId: row.state?.modelId, capacity: Number(row.garage_capacity), garageId: row.housing_garage_id, source: row.housing_source,
  used: Number(row.used ?? 0), cashPaid: Number(row.cash_paid), heatPaid: Number(row.heat_paid), acquiredAt: row.acquired_at,
});

export async function listPlayerDeeds(sql, playerId) {
  if (!sql) return [];
  const rows = await sql`SELECT p.*, (SELECT count(*) FROM owned_vehicles v WHERE v.owner_player_id=p.owner_player_id
      AND v.garage_id=p.housing_garage_id) AS used FROM owned_properties p WHERE owner_player_id=${playerId}
    AND housing_source IS NOT NULL ORDER BY acquired_at,id`;
  return rows.map(asDeed);
}

export async function ownsProperty(sql, playerId, propertyId) {
  if (!sql || !propertyId) return false;
  const [row] = await sql`SELECT 1 FROM owned_properties WHERE owner_player_id=${playerId}
    AND property_definition_id=${propertyId} AND housing_source IS NOT NULL`;
  return !!row;
}

async function canPlaytestPremium(tx,playerId) {
  // This release has no real-money deed reversal policy. Never exercise
  // premium deductions on an account funded with live or unclassified money.
  const [blocked] = await tx`SELECT 1 FROM payment_orders WHERE player_id=${playerId}
    AND paid_at IS NOT NULL AND (live_mode IS DISTINCT FROM false OR reversed > recovered) LIMIT 1`;
  return !blocked;
}

export async function readHousingAccount(sql, playerId) {
  if (!sql) return {money:null,heat:null,canPlaytestPremium:false,deeds:[]};
  // One consistent read; does not create a wallet or award daily HEAT.
  return sql.begin(async tx => {
    await tx`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`;
    const [account] = await tx`SELECT p.money, COALESCE(w.balance,0) AS heat,
      (SELECT progress FROM mission_progress WHERE player_id=p.id AND mission_id='pay_redban' AND status='succeeded') AS story_progress FROM players p
      LEFT JOIN economy_accounts w ON w.owner_type='player' AND w.owner_player_id=p.id AND w.currency_code='HEAT'
      WHERE p.id=${playerId}`;
    let story=account?.story_progress;
    if (typeof story === 'string') { try { story=JSON.parse(story); } catch { story=null; } }
    return {storyPlacementId:story?.housingIneligible !== true && typeof story?.homeId === 'string' ? story.homeId : null, money: Number(account?.money ?? 0), heat:Number(account?.heat ?? 0), canPlaytestPremium:await canPlaytestPremium(tx,playerId), deeds:await listPlayerDeeds(tx,playerId)};
  });
}

function validDefinition(p) {
  return p && p.id === p.regionId + ":" + p.placementId && typeof p.garageId === "string" && !!p.garageId &&
    [p.cashPrice,p.heatPrice,p.capacity].every(x => Number.isSafeInteger(x) && x >= 0 && x <= 2147483647) &&
    p.capacity >= 1 && p.capacity <= 20;
}

async function existingDeed(tx, player, id) {
  const [row] = await tx`SELECT * FROM owned_properties WHERE owner_player_id=${player}
    AND property_definition_id=${id} AND housing_source IS NOT NULL`;
  return row && asDeed(row);
}

async function createDeed(tx, player, p, source) {
  const [row] = await tx`INSERT INTO owned_properties
    (owner_player_id,property_definition_id,region_id,garage_capacity,housing_garage_id,housing_source,cash_paid,heat_paid,state)
    VALUES (${player},${p.id},${p.regionId},${p.capacity},${p.garageId},${source},
      ${source === "story" ? 0 : p.cashPrice},${source === "story" ? 0 : p.heatPrice},
      jsonb_build_object('name',${p.name}::text,'modelId',${p.modelId}::text)) RETURNING *`;
  await tx`INSERT INTO player_garages(player_id,garage_id) VALUES (${player},${p.garageId}) ON CONFLICT DO NOTHING`;
  return asDeed(row);
}

export async function buyProperty(sql, player, p, { quoteVersion, idempotencyKey }) {
  if (!sql) return { error:"DURABLE_STORAGE_REQUIRED" };
  if (!validDefinition(p) || (!p.storyOnly && !p.cashPrice)) return { error:"INVALID_PROPERTY" };
  if (p.storyOnly) return { error:"STORY_PROPERTY" };
  if (typeof idempotencyKey !== "string" || !/^[\w-]{8,100}$/.test(idempotencyKey)) return {error:"IDEMPOTENCY_KEY_REQUIRED"};
  if (typeof quoteVersion !== "string" || quoteVersion.length > 512) return {error:"INVALID_QUOTE"};
  return sql.begin(async tx => {
    // The player lock serializes car/cash/home operations. NO KEY UPDATE
    // permits FK checks by concurrent HEAT-only transactions (wallet/entitlements).
    const [row] = await tx`SELECT money FROM players WHERE id=${player} FOR NO KEY UPDATE`;
    if (!row) return {error:"PLAYER_NOT_FOUND"};
    const account = await wallet(tx, player);
    const [receipt] = await tx`SELECT * FROM housing_purchase_receipts WHERE player_id=${player} AND request_key=${idempotencyKey}`;
    if (receipt) {
      if (receipt.property_id !== p.id || receipt.quote_version !== quoteVersion) return {error:"IDEMPOTENCY_CONFLICT"};
      return {ok:true,idempotentReplay:true,deed:await existingDeed(tx,player,p.id),money:Number(row.money),heat:account.balance};
    }
    if (quoteVersion !== propertyQuote(p)) return {error:"PRICE_CHANGED"};
    if (await existingDeed(tx,player,p.id)) return {error:"PROPERTY_ALREADY_OWNED"};
    if (Number(row.money) < p.cashPrice) return {error:"INSUFFICIENT_FUNDS"};
    if (p.heatPrice && !await canPlaytestPremium(tx,player)) return {error:"PREMIUM_DISABLED"};
    if (account.balance < p.heatPrice) return {error:"INSUFFICIENT_HEAT"};
    const deed = await createDeed(tx,player,p,"purchase");
    const key = "housing:buy:" + deed.id;
    const [updated] = await tx`UPDATE players SET money=money-${p.cashPrice},
      stats=stats || jsonb_build_object('cashSpent',COALESCE((stats->>'cashSpent')::bigint,0)+${p.cashPrice}::bigint),updated_at=now() WHERE id=${player} RETURNING money`;
    await tx`INSERT INTO economy_ledger(idempotency_key,player_id,delta_money,reason,meta)
      VALUES (${key},${player},${-p.cashPrice},'property_purchase',${JSON.stringify({propertyId:p.id,deedId:deed.id,heat:p.heatPrice})}::jsonb)`;
    if (p.heatPrice && !await postHeat(tx,account,key,-p.heatPrice,"property_purchase")) throw Error("Housing ledger conflict");
    await tx`INSERT INTO housing_purchase_receipts(player_id,request_key,property_id,quote_version,deed_id)
      VALUES (${player},${idempotencyKey},${p.id},${quoteVersion},${deed.id}::uuid)`;
    return {ok:true,idempotentReplay:false,deed,money:Number(updated.money),heat:account.balance};
  });
}

export async function grantStoryProperty(sql, player, p) {
  if (!sql || !validDefinition(p) || !p.storyOnly) return {ok:false,error:"INVALID_STORY_PROPERTY"};
  return sql.begin(async tx => {
    const [playerRow] = await tx`SELECT id FROM players WHERE id=${player} FOR NO KEY UPDATE`;
    if (!playerRow) return {ok:false,error:"PLAYER_NOT_FOUND"};
    const [progress] = await tx`SELECT progress FROM mission_progress WHERE player_id=${player}
      AND mission_id='pay_redban' AND status='succeeded'`;
    let saved = progress?.progress;
    if (typeof saved === "string") { try { saved=JSON.parse(saved); } catch { saved=null; } }
    if (!saved || saved.housingIneligible === true || saved.homeId !== p.placementId) return {ok:false,error:"STORY_REWARD_NOT_EARNED"};
    const owned = await existingDeed(tx,player,p.id);
    return {ok:true,idempotentReplay:!!owned,deed:owned ?? await createDeed(tx,player,p,"story")};
  });
}
