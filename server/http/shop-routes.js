import { hashToken } from "../auth/auth-service.js";
import { paymentHistory, paymentReport } from "../db/payment-history.js";
import { garageMessage } from "../../shared/garage-messages.js";
import { heatCatalog } from "../services/heat-catalog.js";
import { bearer, err, json, readJson, readTextBounded, privateHeaders } from "./util.js";
import { wallet, buyHeatItem, dailyHeat, grantHeat, DAILY_LOGIN_HEAT } from "../db/heat.js";
import { checkout, packs, paymentProvider, processEvent } from "../services/heat-payments.js";
import { buildShowroomCatalog } from "../services/showroom-catalog.js";
import { createRateLimiter } from "../realtime/rate-limiter.js";
import { publicSeasonalCars,publicShowroomCars } from "../services/seasonal-cars.js";
import { buySeasonalCar, claimSeasonalCar, readSeasonalCars, readSeasonalTestWallet } from "../db/seasonal-cars.js";

export function createShopRoutes({ auth, store, provider = paymentProvider(), readMap, seasonalClock }) {
  const sql = store.sql;
  const limiter = createRateLimiter({ max: 12, windowMs: 60000 });
  const seasonalLimiter = createRateLimiter({ max: 30, windowMs: 60000 });
  const offerOptions=()=>({now:seasonalClock?seasonalClock():Date.now(),storageReady:!!sql});
  const seasonalOffers=()=>publicSeasonalCars(offerOptions());
  const showroomOffers=()=>publicShowroomCars(offerOptions());
  const seasonalStatus=code=>({
    INSUFFICIENT_HEAT:402,UNAUTHORIZED:401,POSTGRES_REQUIRED:503,PLAYER_NOT_FOUND:404,
    VEHICLE_NOT_FOUND:404,GARAGE_NOT_FOUND:404,GARAGE_NOT_OWNED:403,RATE_LIMITED:429,IMPERSONATION_FORBIDDEN:403,
    SEASON_ENDED:409,SEASON_NOT_STARTED:409,SALES_PAUSED:409,VEHICLE_UNAVAILABLE:409,
    PRICE_CHANGED:409,IDEMPOTENCY_CONFLICT:409,GARAGE_FULL:409,WRONG_GARAGE:409,VEHICLE_IN_USE:409,
  })[code]??400;
  return async (req, url, cors, local, verifiedAdmin = null) => {
    // Public, read-only showcase. No account, wallet minting, or checkout.
    if (url.pathname === "/api/shop/showroom") {
      if (req.method !== "GET") return err(405, "METHOD_NOT_ALLOWED", "Method not allowed.", cors);
      return json(buildShowroomCatalog({
        map: readMap?.("vice-key-1"), packs, dailyHeat: DAILY_LOGIN_HEAT,
        checkoutEnabled: Boolean(sql && provider), commerceReady:!!sql, housingEnabled: store.housingPlaytest,
        premiumEnabled: store.housingPremiumPlaytest, seasonalCars:seasonalOffers(),showroomCars:showroomOffers(),
      }), 200, {...cors, "Cache-Control": "no-store"});
    }
    if (url.pathname === "/api/shop/seasonal") {
      if(req.method!=="GET")return err(405,"METHOD_NOT_ALLOWED","Method not allowed.",cors);
      return json({seasonalCars:seasonalOffers()},200,{...cors,"Cache-Control":"no-store"});
    }
    if (!url.pathname.startsWith("/api/shop/")) return null;
    cors=privateHeaders(cors);
    const action = url.pathname.slice(10);
    const fail = (code, status = 400) => err(status, code, garageMessage(code), action.startsWith("seasonal/")?{...cors,"Cache-Control":"private, no-store"}:cors);
    if (!sql) return fail("POSTGRES_REQUIRED", 503);
    if (action === "return")
      return new Response(null, { status: 303, headers: { ...cors,Location: "/payments.html" } });
    if (action === "webhook" && req.method === "POST") {
      if (!provider) return fail("CHECKOUT_DISABLED", 503);
      let event;
      try {
        const signature=req.headers.get("stripe-signature");
        if(!signature)return fail("INVALID_SIGNATURE");
        const {text,bad}=await readTextBounded(req,1048576);
        if(bad)return fail("INVALID_SIGNATURE");
        event = await provider.stripe.webhooks.constructEventAsync(
          text,
          signature,
          provider.secret,
        );
      } catch {
        return fail("INVALID_SIGNATURE");
      }
      await processEvent(sql, provider.stripe, event);
      return json({ received: true }, 200, cors);
    }
    const reportRequest = action === "report" && req.method === "GET";
    const grantRequest = action === "grant" && req.method === "POST";
    const remoteOperator = !local && (reportRequest || grantRequest) ? verifiedAdmin : null;
    // The separate Google console session is not a player session. No wallet,
    // checkout, purchase, receipt, or webhook route accepts it as a bearer.
    const user = remoteOperator || await auth.authenticate(bearer(req));
    if (!user) return fail("UNAUTHORIZED", 401);
    // Only explicitly flagged test profiles on an existing nonproduction,
    // no-live-Stripe playtest server may use admin Play-as for seasonal QA.
    // Even they cannot use card checkout, generic paid items, or daily grants.
    const stripeKey=process.env.STRIPE_SECRET_KEY;
    const seasonalTest=!!(user.isImpersonation && user.isTest && store.housingPremiumPlaytest &&
      (!stripeKey||stripeKey.startsWith("sk_test_")) &&
      (action.startsWith("seasonal/")||(action==="wallet"&&req.method==="GET")));
    if (user.isImpersonation&&!seasonalTest) return fail("IMPERSONATION_FORBIDDEN", 403);
    const player = user.id;
    const ensureDailyHeat = async () => dailyHeat(sql, player, { tokenHash: await hashToken(bearer(req)) });
    const adminOperation = Boolean(remoteOperator || (local && user.role === "admin"));
    if (action.startsWith("seasonal/")) {
      const headers={...cors,"Cache-Control":"private, no-store"};
      let result;
      const method=action==="seasonal/owned"?"GET":"POST";
      if(!["seasonal/owned","seasonal/buy","seasonal/claim"].includes(action))return err(404,"NOT_FOUND","Not found.",headers);
      if(req.method!==method)return err(405,"METHOD_NOT_ALLOWED","Method not allowed.",headers);
      const map=readMap?.("vice-key-1");
      if(req.method==="GET")result=await readSeasonalCars(sql,player,map,{testOnly:seasonalTest});
      else {
        if(!seasonalLimiter.check(player))return err(429,"RATE_LIMITED",garageMessage("RATE_LIMITED"),headers);
        const {value:body,bad}=await readJson(req);
        if(bad)return err(400,"BAD_REQUEST","Invalid purchase request.",headers);
        if (action==="seasonal/buy" && !seasonalTest && !await ensureDailyHeat()) return fail("UNAUTHORIZED",401);
        result=action==="seasonal/buy"
          ? await buySeasonalCar(sql,player,map,body,{clock:seasonalClock,testOnly:seasonalTest})
          : await claimSeasonalCar(sql,player,map,body,{testOnly:seasonalTest});
      }
      return result.error?err(seasonalStatus(result.error),result.error,garageMessage(result.error),headers):json(result,200,headers);
    }
    if (reportRequest || grantRequest) cors = { ...cors, "Cache-Control": "private, no-store" };
    if (req.method === "GET" && (action === "payments" || action === "report")) {
      const params = url.searchParams;
      const page = Number(params.get("page"));
      const headers = { ...cors, "Cache-Control": "private, no-store" };
      if (!Number.isSafeInteger(page) || page < 0 || page > 1000000) return fail("BAD_REQUEST");
      if (action === "report") {
        if (!adminOperation) return fail("FORBIDDEN", 403);
        const days = Number(params.get("days"));
        const mode = params.get("mode") || "live";
        if (![0,7,30,90].includes(days) || !["live","test","legacy"].includes(mode)) return fail("BAD_REQUEST");
        const search = (params.get("q") || "").trim();
        if (search.length > 100) return fail("BAD_REQUEST");
        const report = await paymentReport(sql, days, mode, page, params.get("view") === "orders", search);
        return json(report, 200, headers);
      }
      const id = params.get("order");
      if (id !== null && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) return fail("BAD_REQUEST");
      return json(await paymentHistory(sql, player, id, id ? 0 : page), 200, headers);
    }
    if (action === "wallet" && req.method === "GET") {
      if(seasonalTest){
        const state=await readSeasonalTestWallet(sql,player);
        const headers={...cors,"Cache-Control":"private, no-store"};
        if(state.error)return err(403,state.error,garageMessage(state.error),headers);
        return json({...state,dailyReward:null,prices:Object.fromEntries(heatCatalog),packs,checkoutEnabled:false},200,headers);
      }
      const dailyReward = await ensureDailyHeat();
      if (!dailyReward) return fail("UNAUTHORIZED",401);
      const state = await sql.begin(async (tx) => {
        const account = await wallet(tx, player);
        const [row] = await tx`SELECT money FROM players WHERE id=${player}`;
        const items = await tx`SELECT item_id FROM player_entitlements WHERE player_id=${player}`;
        return { cash: Number(row.money), balance: account.balance, owned: items.map((i) => i.item_id) };
      });
      return json(
        { ...state, dailyReward, prices: Object.fromEntries(heatCatalog), packs, checkoutEnabled: !!provider },
        200,
        cors,
      );
    }
    if (req.method !== "POST") return fail("METHOD_NOT_ALLOWED", 405);
    const { value: body, bad } = await readJson(req);
    if (bad) return fail("BAD_REQUEST");
    const key = body.idempotencyKey;
    let result;
    if (action === "buy") {
      if (!await ensureDailyHeat()) return fail("UNAUTHORIZED",401);
      result = await buyHeatItem(sql, player, body.itemId,body.expectedHeat);
    } else if (typeof key !== "string" || !/^[\w-]{8,100}$/.test(key)) {
      return fail("IDEMPOTENCY_KEY_REQUIRED");
    } else if (action === "grant") {
      if (!adminOperation) return fail("FORBIDDEN", 403);
      if (
        typeof body.playerId !== "string" ||
        !Number.isInteger(body.amount) ||
        body.amount < 1 ||
        body.amount > 100000
      )
        return fail("INVALID_GRANT");
      result = await grantHeat(sql, player, body.playerId, body.amount, key,
        remoteOperator ? { verifiedPrincipal: remoteOperator.id } : undefined);
    } else if (action === "checkout") {
      if (!provider) return fail("CHECKOUT_DISABLED", 503);
      if (!limiter.check(player)) return fail("RATE_LIMITED", 429);
      result = await checkout(sql, provider, player, body.heat, key, body.expectedCents);
    } else return fail("NOT_FOUND", 404);
    return result.error ? fail(result.error,result.error==="PRICE_CHANGED"?409:400) : json(result, 200, cors);
  };
}
