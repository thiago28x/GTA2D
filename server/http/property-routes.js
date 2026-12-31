import { hashToken } from "../auth/auth-service.js";
import { dailyHeat } from "../db/heat.js";
import { getProperty, listProperties } from "../../shared/property-catalog.js";
import { REGIONS_BY_ID } from "../../shared/regions.js";
import { normalizeGarageConfig } from "../../shared/vehicle-ownership.js";
import { buyProperty, grantStoryProperty, readHousingAccount } from "../db/properties.js";
import { housingListing } from "../../shared/session-housing.js";
import { bearer, err, json, readJson } from "./util.js";

// Normal dev servers can purchase houses without a separate launch flag.
// A published release or production process stays closed until separately approved.
export function housingPlaytestFlags(config, store, env = process.env, version = {}) {
  const purchaseEnabled = !!(config.devMode === true && env.NODE_ENV !== "production"
    && !version.release && (store.sql || (store.mode==="memory" && store.sessionHousing)));
  const stripeKey = env.STRIPE_SECRET_KEY;
  return { purchaseEnabled, premiumEnabled:purchaseEnabled && (!stripeKey || stripeKey.startsWith("sk_test_")) };
}

export function createPropertyRoutes({ auth, store, readMap, syncMoney }) {
  const readPropertyMap=id=>{
    try{return {map:readMap(id)};}
    catch(error){
      if(error?.code==="MAP_UNAVAILABLE"&&error.regionId===id)return {error};
      throw error;
    }
  };
  function publicSlots(selectedRegion,selectedMap) {
    const publicGarages=new Map();
    for (const id of Object.keys(REGIONS_BY_ID)) {
      const source=id===selectedRegion?{map:selectedMap}:readPropertyMap(id);
      // The requested island's quotes are still authoritative. Do not show
      // a partial account-wide total as if invalid islands have zero bays.
      if(source.error)return null;
      const map=source.map;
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
  return async function propertyRoutes(req,url,cors) {
    const path = url.pathname;
    if (path !== "/api/properties" && path !== "/api/properties/buy") return null;
    const headers = {...cors,"Cache-Control":"private, no-store"};
    const fail = (code,status=400) => err(status,code,code,headers);
    const user = await auth.authenticate(bearer(req));
    if (!user) return fail("UNAUTHORIZED",401);
    // Admin-issued play-as tokens participate in normal dev game purchases,
    // as they already do for cars. Production purchase and paid HEAT
    // safeguards remain server-side and cannot be bypassed by the client.
    const purchaseEnabled=!!store.housingPlaytest;
    const premiumEnabled=purchaseEnabled && !!store.housingPremiumPlaytest;
    if (path === "/api/properties" && req.method === "GET") {
      const regionId=url.searchParams.get("regionId") ?? "vice-key-1";
      if (!Object.hasOwn(REGIONS_BY_ID,regionId)) return fail("UNKNOWN_REGION",404);
      const {map,error}=readPropertyMap(regionId);
      if(error)return err(503,error.code,error.message,headers);
      const definitions=listProperties(map,regionId);
      const account=store.sql ? await readHousingAccount(store.sql,user.id) :
        purchaseEnabled ? store.sessionHousing.read(user.id) : {money:null,heat:null,deeds:[],canPlaytestPremium:false};
      const {deeds,canPlaytestPremium,storyPlacementId}=account;
      // Historic story completers may first reopen Homes from another island.
      // Reconcile only earned, missing deeds; normal reads never award HEAT.
      if (purchaseEnabled && storyPlacementId && !deeds.some(d=>d.source==="story")) {
        const storyMap=regionId==="vice-key-1"?null:readPropertyMap("vice-key-1").map;
        const storyDefs=regionId==="vice-key-1"?definitions:storyMap?listProperties(storyMap,"vice-key-1"):[];
        const reward=storyDefs.find(p=>p.storyOnly && p.placementId===storyPlacementId);
        if (reward) {
          const grant=await grantStoryProperty(store.sql,user.id,reward);
          if (grant.ok) deeds.push(grant.deed);
        }
      }
      return json(housingListing(definitions,account,publicSlots(regionId,map),purchaseEnabled,premiumEnabled && canPlaytestPremium),200,headers);
    }
    if (path !== "/api/properties/buy" || req.method !== "POST") return fail("METHOD_NOT_ALLOWED",405);
    if (!purchaseEnabled) return fail("PURCHASES_DISABLED",403);
    const {value:body,bad}=await readJson(req);
    if (bad || typeof body.regionId !== "string" || !Object.hasOwn(REGIONS_BY_ID,body.regionId) || typeof body.propertyId !== "string") return fail("BAD_REQUEST");
    const {map,error}=readPropertyMap(body.regionId);
    if(error)return err(503,error.code,error.message,headers);
    const def=getProperty(map,body.regionId,body.propertyId);
    if (!def) return fail("UNKNOWN_PROPERTY",404);
    if (def.heatPrice && !premiumEnabled) return fail("PREMIUM_DISABLED",403);
    if (store.sql && def.heatPrice && !user.isImpersonation && !await dailyHeat(store.sql,user.id,{tokenHash:await hashToken(bearer(req))})) return fail("UNAUTHORIZED",401);
    const result=store.sql ? await buyProperty(store.sql,user.id,def,body) : store.sessionHousing.buy(user.id,def,body);
    if (!result.ok) return fail(result.error,statuses[result.error] ?? 400);
    await syncMoney?.(user.id,def); // reloads committed SQL balance, including on retry
    return json(result,200,headers);
  };
}
