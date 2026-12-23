import Stripe from "stripe";
import { waifuPaid } from "./waifu-chat.js";

const PRODUCT="turbovice_waifu";
const EVENTS=new Set([
  "checkout.session.completed","checkout.session.expired",
  "customer.subscription.created","customer.subscription.updated","customer.subscription.deleted",
  "invoice.paid","invoice.payment_failed","invoice.payment_action_required",
]);
const idOf=value=>typeof value==="string" ? value : value?.id;

export function waifuBillingConfig(env=process.env) {
  const {WAIFU_STRIPE_KEY:key,WAIFU_STRIPE_WEBHOOK_SECRET:secret,WAIFU_STRIPE_PRICE_ID:price,
    WAIFU_STRIPE_PORTAL_CONFIG:portalConfig,WAIFU_PUBLIC_ORIGIN:origin}=env;
  const live=env.WAIFU_STRIPE_LIVE==="1";
  if (!key || !secret || !/^price_[a-z0-9]+$/i.test(price ?? "") ||
      !/^bpc_[a-z0-9]+$/i.test(portalConfig ?? "") || !origin ||
      !key.startsWith(live?"sk_live_":"sk_test_")) return null;
  try {
    const url=new URL(origin);
    if (url.protocol!=="https:" && !(url.protocol==="http:" && !live &&
        ["localhost","127.0.0.1"].includes(url.hostname))) return null;
    if (url.origin!==origin.replace(/\/$/,"")) return null;
    return {stripe:new Stripe(key,{timeout:8000,maxNetworkRetries:0}),
      secret,origin:url.origin,price,portalConfig,live};
  } catch { return null; }
}

const returnUrl=billing=>billing.origin+"/lobby.html?waifu=1";
export async function reconcileWaifu(tx,billing,row) {
  if (!row?.stripe_customer) return row;
  let active=null, latest=null;
  for await (const sub of billing.stripe.subscriptions.list({
    customer:row.stripe_customer,status:"all",limit:30,expand:["data.latest_invoice"],
  })) {
    if (sub.livemode!==billing.live || idOf(sub.customer)!==row.stripe_customer ||
        sub.metadata?.product!==PRODUCT || sub.metadata?.player!==row.player_id) continue;
    const item=sub.items?.data?.find(i=>i.price?.id===billing.price && i.quantity===1);
    if (!item || sub.items.data.length!==1) continue;
    latest ??= sub;
    const end=item.current_period_end;
    const paid=sub.status==="active" && sub.latest_invoice?.status==="paid" &&
      Number.isFinite(end) && end*1000>Date.now();
    if (paid && (!active || end>active.end)) active={sub,end};
  }
  const sub=active?.sub ?? latest;
  const [saved]=await tx`UPDATE waifu_accounts SET stripe_subscription=${sub?.id ?? null},
    paid_until=to_timestamp(${active?.end ?? null}),billing_status=${active ? "active" : sub?.status==="active" ? "unpaid" : sub?.status ?? null},
    billing_checked_at=now() WHERE player_id=${row.player_id} RETURNING *`;
  return saved;
}

export function createWaifuBilling({sql,config}) {
  async function refresh(player) {
    if (!config) return;
    return sql.begin(async tx=>{
      const [row]=await tx`SELECT * FROM waifu_accounts WHERE player_id=${player} AND stripe_customer IS NOT NULL
        AND (billing_checked_at IS NULL OR billing_checked_at<now()-INTERVAL '2 minutes') FOR UPDATE`;
      if (row) await reconcileWaifu(tx,config,row);
    });
  }

  async function checkout(player) {
    if (!config) return {error:"WAIFU_BILLING_UNAVAILABLE"};
    return sql.begin(async tx=>{
      await tx`INSERT INTO waifu_accounts(player_id) VALUES(${player}) ON CONFLICT DO NOTHING`;
      let [row]=await tx`SELECT * FROM waifu_accounts WHERE player_id=${player} FOR UPDATE`;
      if (!row.consent_at) return {error:"WAIFU_CONSENT_REQUIRED"};
      const [earned]=await tx`SELECT 1 FROM npc_relationships WHERE player_id=${player}
        AND npc_relationship_state_object(state)->'flags'->'companionRide'='true'::jsonb LIMIT 1`;
      if (!earned) return {error:"WAIFU_CONTACT_LOCKED"};
      const {stripe,price}=config;
      const details=await stripe.prices.retrieve(price);
      if (!details.active || details.livemode!==config.live || details.currency!=="usd" ||
          details.unit_amount!==399 || details.recurring?.interval!=="month" ||
          details.recurring?.interval_count!==1 || details.billing_scheme!=="per_unit" ||
          details.recurring.usage_type!=="licensed") return {error:"WAIFU_BILLING_UNAVAILABLE"};
      if (!row.stripe_customer) {
        const customer=await stripe.customers.create({metadata:{product:PRODUCT,player}},
          {idempotencyKey:"waifu-customer:"+player});
        [row]=await tx`UPDATE waifu_accounts SET stripe_customer=${customer.id}
          WHERE player_id=${player} RETURNING *`;
      } else row=await reconcileWaifu(tx,config,row);
      // An unpaid/past-due existing subscription is managed in the portal,
      // not replaced by accidentally creating a second recurring charge.
      if (waifuPaid(row) || (row.stripe_subscription &&
          !["canceled","incomplete_expired"].includes(row.billing_status))) return {error:"WAIFU_USE_PORTAL"};
      if (row.checkout_id) {
        const existing=await stripe.checkout.sessions.retrieve(row.checkout_id);
        if (idOf(existing.customer)!==row.stripe_customer) return {error:"WAIFU_BILLING_UNAVAILABLE"};
        if (existing.status==="open" && existing.url) return {url:existing.url};
        if (existing.status==="complete" && existing.subscription &&
            ["unpaid",null].includes(row.billing_status)) return {error:"WAIFU_USE_PORTAL"};
      }
      // Reuse a prior session after a DB/process failure during creation.
      const open=await stripe.checkout.sessions.list({customer:row.stripe_customer,status:"open",limit:20});
      let session=open.data.find(s=>s.mode==="subscription" && s.metadata?.product===PRODUCT && s.url);
      if (!session) session=await stripe.checkout.sessions.create({
        customer:row.stripe_customer,mode:"subscription",allowed_payment_method_types:["card"],
        line_items:[{price,quantity:1}],metadata:{product:PRODUCT},
        subscription_data:{metadata:{product:PRODUCT,player}},
        success_url:returnUrl(config),cancel_url:returnUrl(config),
      });
      if (!session.url) return {error:"WAIFU_BILLING_UNAVAILABLE"};
      await tx`UPDATE waifu_accounts SET checkout_id=${session.id} WHERE player_id=${player}`;
      return {url:session.url};
    });
  }
  async function portal(player) {
    if (!config) return {error:"WAIFU_BILLING_UNAVAILABLE"};
    const [row]=await sql`SELECT stripe_customer FROM waifu_accounts WHERE player_id=${player}`;
    if (!row?.stripe_customer) return {error:"WAIFU_BILLING_UNAVAILABLE"};
    const session=await config.stripe.billingPortal.sessions.create({
      customer:row.stripe_customer,configuration:config.portalConfig,return_url:returnUrl(config),
    });
    return {url:session.url};
  }
  async function webhook(body,signature) {
    if (!config) return {error:"WAIFU_BILLING_UNAVAILABLE"};
    let event;
    try { event=await config.stripe.webhooks.constructEventAsync(body,signature,config.secret); }
    catch { return {error:"WAIFU_BAD_SIGNATURE"}; }
    if (!EVENTS.has(event.type) || event.livemode!==config.live) return {ok:true};
    const customer=idOf(event.data?.object?.customer);
    if (!customer) return {ok:true};
    return sql.begin(async tx=>{
      const [row]=await tx`SELECT * FROM waifu_accounts WHERE stripe_customer=${customer} FOR UPDATE`;
      if (row) {
        const [receipt]=await tx`INSERT INTO waifu_billing_events(id) VALUES(${event.id})
          ON CONFLICT DO NOTHING RETURNING id`;
        if (receipt) await reconcileWaifu(tx,config,row);
      }
      return {ok:true};
    });
  }
  return {refresh,checkout,portal,webhook};
}
