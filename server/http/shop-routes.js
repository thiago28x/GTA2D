import { garageMessage } from "../../shared/garage-messages.js";
import { heatCatalog } from "../services/heat-catalog.js";
import { bearer, err, json, readJson } from "./util.js";
import { wallet, buyHeatItem, dailyHeat, grantHeat } from "../db/heat.js";
import { checkout, packs, paymentProvider, processEvent } from "../services/heat-payments.js";
import { createRateLimiter } from "../realtime/rate-limiter.js";

export function createShopRoutes({ auth, store, provider = paymentProvider() }) {
  const sql = store.sql;
  const limiter = createRateLimiter({ max: 12, windowMs: 60000 });
  return async (req, url, cors, local) => {
    if (!url.pathname.startsWith("/api/shop/")) return null;
    const action = url.pathname.slice(10);
    const fail = (code, status = 400) => err(status, code, garageMessage(code), cors);
    if (!sql) return fail("POSTGRES_REQUIRED", 503);
    if (action === "return")
      return new Response(
        "Return to Afterhours Customs. Paid orders update automatically after Stripe confirms payment.",
      );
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
    const user = await auth.authenticate(bearer(req));
    if (!user) return fail("UNAUTHORIZED", 401);
    if (user.isImpersonation) return fail("IMPERSONATION_FORBIDDEN", 403);
    const player = user.id;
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
      if (!local || user.role !== "admin") return fail("FORBIDDEN", 403);
      if (
        typeof body.playerId !== "string" ||
        !Number.isInteger(body.amount) ||
        body.amount < 1 ||
        body.amount > 100000
      )
        return fail("INVALID_GRANT");
      result = await grantHeat(sql, player, body.playerId, body.amount, key);
    } else if (action === "checkout") {
      if (!provider) return fail("CHECKOUT_DISABLED", 503);
      if (!limiter.check(player)) return fail("RATE_LIMITED", 429);
      result = await checkout(sql, provider, player, body.heat, key);
    } else return fail("NOT_FOUND", 404);
    return result.error ? fail(result.error) : json(result, 200, cors);
  };
}
