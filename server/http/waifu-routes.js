import { bearer, err, json, readJson, readTextBounded } from "./util.js";
import { createRateLimiter } from "../realtime/rate-limiter.js";
import { createWaifuChat } from "../services/waifu-chat.js";
import { openRouterConfig } from "../services/waifu-ai.js";
import { createWaifuBilling, waifuBillingConfig } from "../services/waifu-billing.js";
import { createWaifuPush, waifuFcmConfig, waifuPushConfig } from "../services/waifu-push.js";

const PREFIX="/api/waifus/";
const STATUS={
  WAIFU_CONTACT_LOCKED:403, WAIFU_CONSENT_REQUIRED:403, WAIFU_PAID_REQUIRED:403,
  WAIFU_DEMO_USED:402, WAIFU_USE_PORTAL:409, WAIFU_RATE_LIMIT:429, WAIFU_PENDING:409, WAIFU_RETRY:409,
  WAIFU_UNAVAILABLE:503, WAIFU_BILLING_UNAVAILABLE:503, WAIFU_PUSH_UNAVAILABLE:503,
};

export function createWaifuRoutes({auth,store,env=process.env,overrides={},isInGame=()=>false}) {
  const sql=store.sql, enabled=env.WAIFU_ENABLED==="1" && Boolean(sql);
  const unlocked=enabled && env.WAIFU_UNLOCKED==="1";
  const ai=enabled ? (overrides.ai ?? openRouterConfig(env)) : null;
  const billingConfig=enabled ? (overrides.billing ?? waifuBillingConfig(env)) : null;
  const pushConfig=enabled ? (overrides.push ?? waifuPushConfig(env)) : null;
  const fcmConfig=enabled ? (overrides.fcm ?? waifuFcmConfig(env)) : null;
  const push=createWaifuPush({sql,config:pushConfig,fcmConfig,deliver:overrides.deliver,deliverFcm:overrides.deliverFcm});
  const chat=createWaifuChat({sql,ai,unlocked,notify:(player,npc,locale)=>{
    if (!isInGame(player)) return push.notify(player,npc,locale);
  },generate:overrides.generate});
  const billing=createWaifuBilling({sql,config:billingConfig});
  const readLimiter=createRateLimiter({max:90,windowMs:60000});
  const billingLimiter=createRateLimiter({max:6,windowMs:60000});
  const writeLimiter=createRateLimiter({max:30,windowMs:60000});
  let checking=false;
  const timer=ai && billingConfig ? setInterval(async()=>{
    if (checking) return;
    checking=true;
    try { await chat.checkins(); }
    catch { /* Next sweep recovers; no provider or database contents in logs. */ }
    finally { checking=false; }
  },60000) : null;
  timer?.unref?.();
  async function handle(req,url,cors) {
    if (!url.pathname.startsWith(PREFIX)) return null;
    const action=url.pathname.slice(PREFIX.length);
    const headers={...cors,"Cache-Control":"private, no-store"};
    const fail=(code,status=STATUS[code]??400)=>err(status,code,code,headers);
    if (!enabled) return action==="status" && req.method==="GET"
      ? json({enabled:false},200,headers) : fail("WAIFU_UNAVAILABLE");
    if (action==="webhook") {
      if (req.method!=="POST") return fail("METHOD_NOT_ALLOWED",405);
      if (!req.headers.get("stripe-signature") || Number(req.headers.get("content-length"))>1048576)
        return fail("WAIFU_BAD_SIGNATURE");
      try {
        const {text:body,bad}=await readTextBounded(req,1048576);
        if (bad) return fail("WAIFU_BAD_SIGNATURE");
        const result=await billing.webhook(body,req.headers.get("stripe-signature"));
        return result.error ? fail(result.error) : json(result,200,headers);
      } catch { return fail("WAIFU_BILLING_UNAVAILABLE"); }
    }
    const user=await auth.authenticate(bearer(req));
    if (!user || user.isBanned) return fail("UNAUTHORIZED",401);
    const accountOwner=!user.isImpersonation;
    if (!accountOwner && ["checkout","portal","push/on","push/off","push/fcm-subscribe","push/fcm-unsubscribe"].includes(action))
      return fail("IMPERSONATION_FORBIDDEN",403);
    if (!unlocked && billingConfig?.live && user.isTest) return fail("WAIFU_UNAVAILABLE");
    const player=user.id;
    try {
      let result;
      if (req.method==="GET") {
        if (!unlocked && !readLimiter.check(player)) return fail("WAIFU_RATE_LIMIT");
        if (action==="status") {
          if (accountOwner && url.searchParams.get("billing")==="1") await billing.refresh(player).catch(()=>{});
          result={enabled:true,billingReady:accountOwner && Boolean(billingConfig),pushKey:accountOwner ? pushConfig?.publicKey??null : null,
            fcmPushReady:accountOwner && Boolean(fcmConfig),
            ...await chat.inbox(player)};
        } else if (action==="history") result=await chat.history(player,url.searchParams.get("npc"),url.searchParams.get("before"));
        else return fail("NOT_FOUND",404);
      } else if (req.method==="POST") {
        if (!unlocked && !writeLimiter.check(player)) return fail("WAIFU_RATE_LIMIT");
        const {value:body,bad}=await readJson(req);
        if (bad) return fail("WAIFU_BAD_REQUEST");
        if (action==="send") result=await chat.send(player,body.npc,body.id,body.text,body.locale);
        else if (action==="thread") result=await chat.threadAction(player,body.npc,body);
        else if (action==="settings") result=await chat.preferences(player,body);
        else if (action==="active") result=await chat.heartbeat(player);
        else if (action==="push/on") result=await push.subscribe(player,body);
        else if (action==="push/off") result=await push.unsubscribe(player,body);
        else if (action==="push/fcm-subscribe") result=await push.subscribeFcm(player,body);
        else if (action==="push/fcm-unsubscribe") result=await push.unsubscribeFcm(player,body);
        else if (["checkout","portal"].includes(action)) {
          if (action==="checkout" && !ai) return fail("WAIFU_UNAVAILABLE");
          if (!billingLimiter.check(player)) return fail("WAIFU_RATE_LIMIT");
          try { result=await billing[action](player); }
          catch { return fail("WAIFU_BILLING_UNAVAILABLE"); }
        } else return fail("NOT_FOUND",404);
      } else return fail("METHOD_NOT_ALLOWED",405);
      return result.error ? fail(result.error) : json(result,200,headers);
    } catch { return fail("WAIFU_UNAVAILABLE"); }
  }
  return {handle,stop:()=>clearInterval(timer)};
}
