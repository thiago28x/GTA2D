import { paymentHistory, paymentReport } from "../db/payment-history.js";
import { garageMessage } from "../../shared/garage-messages.js";
import { heatCatalog } from "../services/heat-catalog.js";
import { bearer, err, json, readJson } from "./util.js";
import { wallet, buyHeatItem, dailyHeat, grantHeat, DAILY_LOGIN_HEAT } from "../db/heat.js";
import { checkout, packs, paymentProvider, processEvent } from "../services/heat-payments.js";
import { buildShowroomCatalog } from "../services/showroom-catalog.js";
import { createRateLimiter } from "../realtime/rate-limiter.js";

export function createShopRoutes({ auth, store, provider = paymentProvider(), readMap }) {
  const sql = store.sql;
  const limiter = createRateLimiter({ max: 12, windowMs: 60000 });
  return async (req, url, cors, local, verifiedAdmin = null) => {
    // Public, read-only showcase. No account, wallet minting, or checkout.
    if (url.pathname === "/api/shop/showroom") {
      if (req.method !== "GET") return err(405, "METHOD_NOT_ALLOWED", "Method not allowed.", cors);
      return json(buildShowroomCatalog({
        map: readMap?.("vice-key-1"), packs, dailyHeat: DAILY_LOGIN_HEAT,
        checkoutEnabled: Boolean(sql && provider), housingEnabled: store.housingPlaytest,
        premiumEnabled: store.housingPremiumPlaytest,
      }), 200, {...cors, "Cache-Control": "no-store"});
    }
    if (!url.pathname.startsWith("/api/shop/")) return null;
    const action = url.pathname.slice(10);
    const fail = (code, status = 400) => err(status, code, garageMessage(code), cors);
    if (!sql) return fail("POSTGRES_REQUIRED", 503);
    if (action === "return")
      return new Response(null, { status: 303, headers: { Location: "/payments.html" } });
    if (action === "webhook" && req.method === "POST") {
      if (!provider) return fail("CHECKOUT_DISABLED", 503);
      let event;
      try {
        event = await provider.stripe.webhooks.constructEventAsync(
          await req.text(),
          req.headers.get("stripe-signature"),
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
    if (user.isImpersonation) return fail("IMPERSONATION_FORBIDDEN", 403);
    const player = user.id;
    const adminOperation = Boolean(remoteOperator || (local && user.role === "admin"));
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
      const dailyReward = await dailyHeat(sql, player);
      const state = await sql.begin(async (tx) => {
        const account = await wallet(tx, player);
        const [row] = await tx`SELECT money FROM players WHERE id=${player}`;
        const items = await tx`SELECT item_id FROM player_entitlements WHERE player_id=${player}`;
        return { cash: Number(row.money), balance: account.balance, owned: items.map((i) => i.item_id) };
      });
      return json(
        { ...state, dailyReward, prices: Object.fromEntries(heatCatalog), packs, checkoutEnabled: !!provider },
        200,
        { ...cors, "Cache-Control": "no-store" },
      );
    }
    if (req.method !== "POST") return fail("METHOD_NOT_ALLOWED", 405);
    const { value: body, bad } = await readJson(req);
    if (bad) return fail("BAD_REQUEST");
    const key = body.idempotencyKey;
    let result;
    if (action === "buy") {
      result = await buyHeatItem(sql, player, body.itemId);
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
      result = await checkout(sql, provider, player, body.heat, key);
    } else return fail("NOT_FOUND", 404);
    return result.error ? fail(result.error) : json(result, 200, cors);
  };
}
