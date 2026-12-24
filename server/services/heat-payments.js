import Stripe from "stripe";
import { wallet, postHeat } from "../db/heat.js";

export const packs = [
  { heat: 200, cents: 199 },
  { heat: 500, cents: 499 },
  { heat: 1200, cents: 999 },
  { heat: 2800, cents: 1999 },
];

export function paymentProvider(env = process.env) {
  const { STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: secret, HEAT_PUBLIC_ORIGIN: origin } = env;
  if (!key || !secret || !origin) return null;
  const url = new URL(origin);
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname) &&
      key.startsWith("sk_test_")
    )
  )
    throw Error("Heat checkout requires HTTPS");
  return { stripe: new Stripe(key, { timeout: 10000 }), secret, origin: url.origin };
}

export async function checkout(sql, provider, player, heat, key, expectedCents) {
  const pack = packs.find((p) => p.heat === heat);
  if (!pack) return { error: "INVALID_PACK" };
  // Older clients may omit the quote. A current client must not open a
  // different-price checkout than the pack price the player confirmed.
  if (expectedCents!==undefined && (!Number.isSafeInteger(expectedCents) || expectedCents!==pack.cents))
    return {error:"PRICE_CHANGED"};
  const [order] = await sql`INSERT INTO payment_orders(player_id,client_key,heat,cents)
    VALUES (${player},${key},${heat},${pack.cents})
    ON CONFLICT (player_id,client_key) DO UPDATE SET client_key=EXCLUDED.client_key
    RETURNING *, created_at < now()-interval '23 hours' AS stale`;
  if (order.heat !== heat || order.cents !== pack.cents) return { error: "IDEMPOTENCY_CONFLICT" };
  if (order.stale || order.paid_at) return { error: "ORDER_CLOSED" };
  const metadata = { heat_order: order.id };
  const returnUrl = provider.origin + "/payments.html?order=" + order.id;
  const createSession = (idempotencyKey) =>
    provider.stripe.checkout.sessions.create(
      {
        mode: "payment",
        allowed_payment_method_types: ["card"],
        metadata,
        payment_intent_data: { metadata },
        success_url: returnUrl,
        cancel_url: returnUrl + "&back=1",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: pack.cents,
              product_data: { name: heat + " Heat · Turbo Vice" },
            },
          },
        ],
      },
      { idempotencyKey },
    );
  let session;
  try {
    session = await createSession("heat:" + order.id);
  } catch (error) {
    // Orders first attempted before the allowed_payment_method_types fix
    // poisoned their Stripe idempotency key with the old parameters, and
    // Stripe rejects the same key with different parameters forever.
    // Retry those once under a versioned key; the order row still dedupes.
    if (error?.type !== "StripeIdempotencyError" && error?.rawType !== "idempotency_error")
      throw error;
    session = await createSession("heat:v2:" + order.id);
  }
  await sql`UPDATE payment_orders SET session_id=${session.id},
    expires_at=to_timestamp(${session.expires_at ?? null}), live_mode=${session.livemode ?? null} WHERE id=${order.id}`;
  return { url: session.url, orderId: order.id };
}

// Only a verified paid Checkout event mints Heat. Earlier reversals are
// recorded against the order and deducted when that event arrives.
export async function reconcile(sql, orderId, eventId, change) {
  return sql.begin(async (tx) => {
    const [order] = await tx`SELECT * FROM payment_orders WHERE id=${orderId} FOR UPDATE`;
    if (!order) return;
    const [fresh] = await tx`INSERT INTO heat_payment_events(event_id,order_id)
      VALUES (${eventId},${orderId}) ON CONFLICT DO NOTHING RETURNING event_id`;
    if (!fresh) return;
    if (order.payment_intent && order.payment_intent !== change.intent) throw Error("Payment mismatch");
    if (change.session) {
      const s = change.session;
      if (
        order.session_id !== s.id ||
        s.amount_total !== order.cents ||
        s.currency !== order.currency ||
        s.mode !== "payment" ||
        s.payment_status !== "paid" ||
        !s.payment_intent
      )
        throw Error("Unmatched checkout");
      if (order.paid_at) return;
      const account = await wallet(tx, order.player_id);
      await postHeat(tx, account, "heat:pack:" + order.id, order.heat, "stripe_pack");
      if (order.reversed)
        await postHeat(tx, account, "heat:early:" + order.id, -order.reversed, "stripe_reversal");
      await tx`UPDATE payment_orders SET paid_at=now(), live_mode=${s.livemode ?? null}, payment_intent=${s.payment_intent}, recovered=reversed WHERE id=${order.id}`;
      return;
    }

    // Refund amounts are cumulative. Process disputes at loss, so a successful
    // defense never needs a compensating credit.
    const reversed = Math.max(
      order.reversed,
      Math.min(order.heat, Math.round((order.heat * change.cents) / order.cents)),
    );
    let recovered = 0;
    if (order.paid_at && reversed > order.reversed) {
      const account = await wallet(tx, order.player_id);
      // TODO: revisit forgiven shortfalls as the player base grows.
      recovered = Math.min(account.balance, reversed - order.reversed);
      await postHeat(tx, account, "heat:reverse:" + eventId, -recovered, "stripe_reversal");
    }
    await tx`UPDATE payment_orders SET payment_intent=${change.intent}, reversed=${reversed},
      reversal_kind=CASE WHEN ${change.cents} > coalesce(reversed_cents,0) THEN ${change.kind} ELSE reversal_kind END,
      reversed_cents=least(cents,greatest(coalesce(reversed_cents,0),${change.cents}::int)),
      recovered=recovered+${recovered} WHERE id=${order.id}`;
  });
}

export async function processEvent(sql, stripe, event) {
  const obj = event.data.object;
  if (
    event.type === "checkout.session.completed" &&
    obj.payment_status === "paid" &&
    obj.metadata?.heat_order
  ) {
    await reconcile(sql, obj.metadata.heat_order, event.id, { session: obj, intent: obj.payment_intent });
  } else if (
    event.type === "charge.refunded" ||
    (event.type === "charge.dispute.closed" && obj.status === "lost")
  ) {
    if (!obj.payment_intent) return;
    const intent = await stripe.paymentIntents.retrieve(obj.payment_intent);
    if (!intent.metadata?.heat_order) return;
    const cents = event.type === "charge.refunded" ? obj.amount_refunded : obj.amount;
    await reconcile(sql, intent.metadata.heat_order, event.id, { intent: intent.id, cents, kind: event.type === "charge.refunded" ? "refund" : "dispute" });
  }
}
