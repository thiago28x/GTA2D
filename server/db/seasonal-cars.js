import { wallet, postHeat } from "./heat.js";
import { seasonalCarOffer, SHOWROOM_CAR_EDITION } from "../../shared/seasonal-car-offers.js";
import { canGarageStoreKind, extractGaragesFromMap } from "../../shared/vehicle-ownership.js";
import { seasonalSaleError } from "../services/seasonal-cars.js";

const fail=error=>({error});
const VALID_KEY=/^[\w-]{8,100}$/;
const ownedShape=row=>({id:row.sku,vehicleId:String(row.vehicle_id),garageId:row.garage_id ?? null,edition:row.edition,
  heatPaid:Number(row.heat_paid),acquiredAt:row.created_at instanceof Date?row.created_at.toISOString():String(row.created_at)});

// Snapshot of actual server-authored garage access and reserved bays. Purchase
// and claim call this *after* locking the same player row as dealership/store
// and deed acquisition, so a concurrent operation cannot spend the last bay.
async function garageChoices(tx,player,map) {
  const result=extractGaragesFromMap(map).filter(g=>canGarageStoreKind(g.garage,"car"));
  const owned=await tx`SELECT garage_id FROM player_garages WHERE player_id=${player}`;
  const access=new Set(owned.map(r=>r.garage_id));
  const deeds=await tx`SELECT p.property_definition_id AS id,p.housing_garage_id AS garage_id,p.garage_capacity AS capacity
    FROM owned_properties p JOIN player_garages g ON g.player_id=p.owner_player_id AND g.garage_id=p.housing_garage_id
    WHERE p.owner_player_id=${player} AND p.housing_source IS NOT NULL`;
  const capacities=new Map(deeds.map(d=>[d.id,d]));
  const counts=await tx`SELECT garage_id,count(*)::int AS count FROM owned_vehicles
    WHERE owner_player_id=${player} AND garage_id IS NOT NULL GROUP BY garage_id`;
  const reserved=new Map(counts.map(r=>[r.garage_id,Number(r.count)]));
  return result.flatMap(g=>{
    const deed=g.propertyId?capacities.get(g.propertyId):null;
    if (g.propertyId ? deed?.garage_id!==g.id : g.garage.buyable&&!access.has(g.id)) return [];
    const capacity=deed?Number(deed.capacity):g.garage.capacity;
    return [{id:g.id,label:g.label,free:Math.max(0,capacity-(reserved.get(g.id)||0)),public:!g.propertyId&&!g.garage.buyable}];
  }).sort((a,b)=>Number(b.public)-Number(a.public)||a.id.localeCompare(b.id))
    .map(({id,label,free})=>({id,label,free}));
}
async function receipts(tx,player) {
  const rows=await tx`SELECT r.*,v.garage_id FROM seasonal_car_receipts r
    JOIN owned_vehicles v ON v.id=r.vehicle_id WHERE r.player_id=${player}
    ORDER BY r.created_at,r.id`;
  return rows.map(ownedShape);
}
// An authorized Play-as credential is never allowed to spend a real or
// unclassified wallet. Include pending orders because they could settle while
// the purchase is waiting; legacy HEAT pack transactions must have a verified
// test order as well. Check after the wallet lock before every write.
async function testWalletAllowed(tx,player,isTest) {
  if(!isTest)return false;
  const [blocked]=await tx`SELECT 1 FROM payment_orders WHERE player_id=${player}
    AND (live_mode IS DISTINCT FROM false OR reversed > recovered) LIMIT 1`;
  if(blocked)return false;
  const [legacy]=await tx`SELECT 1 FROM economy_transactions t
    WHERE (t.actor_player_id=${player} OR t.metadata->>'player'=${player}) AND t.reason='stripe_pack'
      AND NOT EXISTS(SELECT 1 FROM payment_orders p WHERE p.player_id=${player} AND p.live_mode=false
        AND t.idempotency_key='heat:pack:'||p.id::text) LIMIT 1`;
  return !legacy;
}
async function lockPlayer(tx,player,testOnly=false) {
  // NO KEY UPDATE serializes with ordinary car movement/location/cash changes,
  // without blocking FK checks from HEAT-only wallet-first transactions.
  const [row]=await tx`SELECT id,banned,is_test FROM players WHERE id=${player} FOR NO KEY UPDATE`;
  return !row ? "PLAYER_NOT_FOUND" : row.banned ? "UNAUTHORIZED"
    : testOnly&&!row.is_test ? "IMPERSONATION_FORBIDDEN" : null;
}
async function receiptBySku(tx,player,sku) {
  const [row]=await tx`SELECT r.*,v.garage_id FROM seasonal_car_receipts r
    JOIN owned_vehicles v ON v.id=r.vehicle_id WHERE r.player_id=${player} AND r.sku=${sku}`;
  return row;
}
function result(account,row,idempotentReplay=false) {
  return {ok:true,balance:account.balance,owned:ownedShape(row),idempotentReplay};
}
export async function readSeasonalCars(sql,player,map,{testOnly=false}={}) {
  if (!sql) return fail("POSTGRES_REQUIRED");
  return sql.begin(async tx=>{
    // Read only: a zero/uninitialized wallet doesn't need to create a row.
    await tx`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`;
    const [row]=await tx`SELECT p.banned,p.is_test,COALESCE(w.balance,0) AS balance FROM players p
      LEFT JOIN economy_accounts w ON w.owner_type='player' AND w.owner_player_id=p.id AND w.currency_code='HEAT'
      WHERE p.id=${player}`;
    if (!row) return fail("PLAYER_NOT_FOUND");
    if (row.banned) return fail("UNAUTHORIZED");
    if(testOnly&&!await testWalletAllowed(tx,player,row.is_test))return fail("IMPERSONATION_FORBIDDEN");
    return {balance:Number(row.balance),owned:await receipts(tx,player),garages:await garageChoices(tx,player,map)};
  });
}

// Existing wallet UI is useful for admin gameplay QA, but a Play-as read
// must neither mint the daily login reward nor advertise a card checkout.
export async function readSeasonalTestWallet(sql,player) {
  if(!sql)return fail("POSTGRES_REQUIRED");
  return sql.begin(async tx=>{
    await tx`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`;
    const [row]=await tx`SELECT p.money,p.banned,p.is_test,COALESCE(w.balance,0) AS balance FROM players p
      LEFT JOIN economy_accounts w ON w.owner_type='player' AND w.owner_player_id=p.id AND w.currency_code='HEAT'
      WHERE p.id=${player}`;
    if(!row||row.banned||!await testWalletAllowed(tx,player,row.is_test))return fail("IMPERSONATION_FORBIDDEN");
    const items=await tx`SELECT item_id FROM player_entitlements WHERE player_id=${player}`;
    return {cash:Number(row.money),balance:Number(row.balance),owned:items.map(i=>i.item_id)};
  });
}

export async function buySeasonalCar(sql,player,map,{sku,quoteVersion,idempotencyKey},{clock,testOnly=false}={}) {
  const offer=seasonalCarOffer(sku);
  if (!offer) return fail("INVALID_SEASONAL_ITEM");
  if (typeof idempotencyKey!=="string"||!VALID_KEY.test(idempotencyKey)) return fail("IDEMPOTENCY_KEY_REQUIRED");
  if (typeof quoteVersion!=="string"||quoteVersion.length>512) return fail("INVALID_QUOTE");
  if (!sql) return fail("POSTGRES_REQUIRED");
  return sql.begin(async tx=>{
    const invalid=await lockPlayer(tx,player,testOnly);
    if (invalid) return fail(invalid);
    const account=await wallet(tx,player);
    if(testOnly&&!await testWalletAllowed(tx,player,true))return fail("IMPERSONATION_FORBIDDEN");
    // Handle successful replay before any time-window/pause/current-price
    // check. A delayed response cannot charge twice or lose permanent delivery.
    const [existing]=await tx`SELECT r.*,v.garage_id,k.quote_version AS request_quote_version
      FROM seasonal_car_request_keys k JOIN seasonal_car_receipts r ON r.player_id=k.player_id AND r.sku=k.sku
      JOIN owned_vehicles v ON v.id=r.vehicle_id
      WHERE k.player_id=${player} AND k.request_key=${idempotencyKey}`;
    if (existing) {
      if (existing.sku!==sku||existing.request_quote_version!==quoteVersion) return fail("IDEMPOTENCY_CONFLICT");
      return result(account,existing,true);
    }
    const prior=await receiptBySku(tx,player,sku);
    // Different tabs using different keys still get the existing exact car.
    if (prior) {
      await tx`INSERT INTO seasonal_car_request_keys(player_id,request_key,sku,quote_version)
        VALUES (${player},${idempotencyKey},${sku},${quoteVersion})`;
      return result(account,prior,true);
    }
    if (quoteVersion!==offer.quoteVersion) return fail("PRICE_CHANGED");
    // Use the database's current wall clock after acquiring both locks, not
    // transaction-start now(), so waiting at midnight cannot extend the event.
    const [{at}]=await tx`SELECT extract(epoch FROM clock_timestamp())*1000 AS at`;
    const unavailable=seasonalSaleError(offer,{now:clock?clock():Number(at)});
    if (unavailable) return fail(unavailable);
    if (account.balance<offer.heatPrice) return fail("INSUFFICIENT_HEAT");
    const garage=(await garageChoices(tx,player,map)).find(g=>g.free>0);
    const garageId=garage?.id??null;
    const receiptId=crypto.randomUUID(),vehicleId=crypto.randomUUID();
    // A pending delivery is stored without a garage and cannot be retrieved
    // until claimed into an accessible, available bay at no additional cost.
    // Unique owner/SKU receipt + source index prevent duplicate vehicle rows.
    const source=offer.edition===SHOWROOM_CAR_EDITION?"showroom":"seasonal";
    if (!await postHeat(tx,account,source+":buy:"+receiptId,-offer.heatPrice,source+"_vehicle_purchase")) {
      throw new Error("Vehicle purchase ledger conflict");
    }
    await tx`INSERT INTO owned_vehicles(id,owner_player_id,vehicle_model,kind,color_hex,garage_id,status,
      acquisition_type,acquisition_reference)
      VALUES (${vehicleId}::uuid,${player},${sku},'car',${offer.paint},${garageId},'stored',${source},${receiptId})`;
    const [receipt]=await tx`INSERT INTO seasonal_car_receipts
      (id,player_id,sku,edition,request_key,quote_version,heat_paid,vehicle_id)
      VALUES (${receiptId}::uuid,${player},${sku},${offer.edition},${idempotencyKey},${quoteVersion},${offer.heatPrice},${vehicleId}::uuid)
      RETURNING *`;
    await tx`INSERT INTO seasonal_car_request_keys(player_id,request_key,sku,quote_version)
      VALUES (${player},${idempotencyKey},${sku},${quoteVersion})`;
    await tx`UPDATE players SET stats=stats || jsonb_build_object('carsBought',COALESCE((stats->>'carsBought')::bigint,0)+1),
      updated_at=now() WHERE id=${player}`;
    return result(account,{...receipt,garage_id:garageId});
  });
}

export async function claimSeasonalCar(sql,player,map,{sku,garageId},{testOnly=false}={}) {
  if (!seasonalCarOffer(sku)) return fail("INVALID_SEASONAL_ITEM");
  if (typeof garageId!=="string"||!garageId||garageId.length>300) return fail("GARAGE_NOT_FOUND");
  if (!sql) return fail("POSTGRES_REQUIRED");
  return sql.begin(async tx=>{
    const invalid=await lockPlayer(tx,player,testOnly);
    if (invalid) return fail(invalid);
    const account=await wallet(tx,player);
    if(testOnly&&!await testWalletAllowed(tx,player,true))return fail("IMPERSONATION_FORBIDDEN");
    const [row]=await tx`SELECT r.*,v.garage_id,v.status FROM seasonal_car_receipts r
      JOIN owned_vehicles v ON v.id=r.vehicle_id WHERE r.player_id=${player} AND r.sku=${sku} FOR UPDATE OF v`;
    if (!row) return fail("VEHICLE_NOT_FOUND");
    if (row.garage_id!==null) {
      if (row.garage_id!==garageId) return fail("WRONG_GARAGE");
      return result(account,row,true);
    }
    if (row.status!=="stored") return fail("VEHICLE_IN_USE");
    const garage=(await garageChoices(tx,player,map)).find(g=>g.id===garageId);
    if (!garage) return fail(extractGaragesFromMap(map).some(g=>g.id===garageId)?"GARAGE_NOT_OWNED":"GARAGE_NOT_FOUND");
    if (!garage.free) return fail("GARAGE_FULL");
    await tx`UPDATE owned_vehicles SET garage_id=${garageId},updated_at=now()
      WHERE id=${row.vehicle_id}::uuid AND owner_player_id=${player} AND status='stored'`;
    return result(account,{...row,garage_id:garageId});
  });
}
