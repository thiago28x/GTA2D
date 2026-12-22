import { getProperty, listProperties } from "../../shared/property-catalog.js";
import { REGIONS_BY_ID } from "../../shared/regions.js";
import { normalizeGarageConfig } from "../../shared/vehicle-ownership.js";
import { buyProperty, grantStoryProperty, propertyQuote, readHousingAccount } from "../db/properties.js";
import { bearer, err, json, readJson } from "./util.js";

// Even an accidental HOUSING_PLAYTEST=1 on the production host cannot turn
// purchasing on. This iteration deliberately has no live-money activation.
export function housingPlaytestFlags(config, store, env = process.env) {
  const loopback = host => ["127.0.0.1","::1","[::1]","localhost"].includes(host);
  let dbLocal = false;
  try { dbLocal=loopback(new URL(config.databaseUrl).hostname); } catch {}
  const purchaseEnabled = !!(config.housingPlaytest === true && config.devMode === true && !config.trustProxy
    && env.NODE_ENV !== "production" && loopback(config.host) && dbLocal && store.sql);
  const stripeKey = env.STRIPE_SECRET_KEY;
  return { purchaseEnabled, premiumEnabled:purchaseEnabled && (!stripeKey || stripeKey.startsWith("sk_test_")) };
}

export function createPropertyRoutes({ auth, store, readMap, syncMoney }) {
  function publicSlots(selectedRegion,selectedMap) {
    const publicGarages=new Map();
    for (const id of Object.keys(REGIONS_BY_ID)) {
      const map=id===selectedRegion ? selectedMap : readMap(id);
      for (const obj of map?.objects ?? []) {
        if (!obj || obj.deleted || !obj.garage?.enabled) continue;
        const g=normalizeGarageConfig(obj.garage);
        if (g && !g.buyable) publicGarages.set(obj.id,g.capacity);
      }
    }
    return [...publicGarages.values()].reduce((sum,n)=>sum+n,0);
  }
  const statuses = { INSUFFICIENT_FUNDS:402, INSUFFICIENT_HEAT:402, PREMIUM_DISABLED:403, STORY_PROPERTY:403,
    PROPERTY_ALREADY_OWNED:409, PRICE_CHANGED:409, IDEMPOTENCY_CONFLICT:409 };
  return async function propertyRoutes(req,url,cors,directLocal) {
    const path = url.pathname;
    if (path !== "/api/properties" && path !== "/api/properties/buy") return null;
    const headers = {...cors,"Cache-Control":"private, no-store"};
    const fail = (code,status=400) => err(status,code,code,headers);
    const user = await auth.authenticate(bearer(req));
    if (!user) return fail("UNAUTHORIZED",401);
    if (user.isImpersonation) return fail("IMPERSONATION_FORBIDDEN",403);
    const purchaseEnabled=!!store.housingPlaytest && directLocal;
    const premiumEnabled=purchaseEnabled && !!store.housingPremiumPlaytest;
    if (path === "/api/properties" && req.method === "GET") {
      const regionId=url.searchParams.get("regionId") ?? "vice-key-1";
      if (!Object.hasOwn(REGIONS_BY_ID,regionId)) return fail("UNKNOWN_REGION",404);
      const map=readMap(regionId);
      const definitions=listProperties(map,regionId);
      const {money,heat,deeds,canPlaytestPremium,storyPlacementId} = await readHousingAccount(store.sql,user.id);
      // Historic story completers may first reopen Homes from another island.
      // Reconcile only earned, missing deeds; normal reads never award HEAT.
      if (purchaseEnabled && storyPlacementId && !deeds.some(d=>d.source==="story")) {
        const storyDefs=regionId==="vice-key-1" ? definitions : listProperties(readMap("vice-key-1"),"vice-key-1");
        const reward=storyDefs.find(p=>p.storyOnly && p.placementId===storyPlacementId);
        if (reward) {
          const grant=await grantStoryProperty(store.sql,user.id,reward);
          if (grant.ok) deeds.push(grant.deed);
        }
      }
      const byId=new Map(deeds.map(d=>[d.propertyId,d]));
      const properties=definitions.map(p=>{
        const deed=byId.get(p.id);
        return { id:p.id,regionId:p.regionId,placementId:p.placementId,modelId:p.modelId,name:p.name,
          cashPrice:p.cashPrice,heatPrice:p.heatPrice,capacity:deed?.capacity ?? p.capacity,garageId:p.garageId,
          x:p.garagePoint.x,z:p.garagePoint.z,storyOnly:!!p.storyOnly,owned:!!deed,used:deed?.used ?? 0,quoteVersion:propertyQuote(p) };
      });
      const scoped=new Map(properties.map(p=>[p.id,p]));
      const publicCapacity=publicSlots(regionId,map);
      return json({purchaseEnabled,premiumEnabled:premiumEnabled && canPlaytestPremium,money,heat,publicCapacity,
        totalCapacity:publicCapacity+deeds.reduce((sum,d)=>sum+d.capacity,0),
        properties,deeds:deeds.map(d=>({...d,name:scoped.get(d.propertyId)?.name ?? d.name,modelId:scoped.get(d.propertyId)?.modelId ?? d.modelId}))},200,headers);
    }
    if (path !== "/api/properties/buy" || req.method !== "POST") return fail("METHOD_NOT_ALLOWED",405);
    if (!purchaseEnabled) return fail("PURCHASES_DISABLED",403);
    const {value:body,bad}=await readJson(req);
    if (bad || typeof body.regionId !== "string" || !Object.hasOwn(REGIONS_BY_ID,body.regionId) || typeof body.propertyId !== "string") return fail("BAD_REQUEST");
    const def=getProperty(readMap(body.regionId),body.regionId,body.propertyId);
    if (!def) return fail("UNKNOWN_PROPERTY",404);
    if (def.heatPrice && !premiumEnabled) return fail("PREMIUM_DISABLED",403);
    const result=await buyProperty(store.sql,user.id,def,body);
    if (!result.ok) return fail(result.error,statuses[result.error] ?? 400);
    await syncMoney?.(user.id); // reloads committed SQL balance, including on retry
    return json(result,200,headers);
  };
}
