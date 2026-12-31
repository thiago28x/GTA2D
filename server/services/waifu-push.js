import { createPrivateKey, createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import webpush from "web-push";

const PUSH_HOSTS=new Set([
  "fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com",
  "push.services.mozilla.com",
]);
const copy={
  en:"New message in Turbo Vice", "pt-BR":"Nova mensagem no Turbo Vice",
  es:"Nuevo mensaje en Turbo Vice", it:"Nuovo messaggio in Turbo Vice",
};
const base64url=/^[A-Za-z0-9_-]+$/;
const FCM_PLATFORMS=new Set(["android","ios"]);
const FCM_TOKEN_RE=/^[A-Za-z0-9._:-]{10,1024}$/;
const FCM_SCOPE="https://www.googleapis.com/auth/firebase.messaging";
const DEFAULT_TOKEN_URI="https://oauth2.googleapis.com/token";
const DEFAULT_FCM_ORIGIN="https://fcm.googleapis.com";

export function waifuPushConfig(env=process.env) {
  const {WAIFU_VAPID_SUBJECT:subject,WAIFU_VAPID_PUBLIC_KEY:publicKey,WAIFU_VAPID_PRIVATE_KEY:privateKey}=env;
  if (!/^mailto:[^\s@]+@[^\s@]+$/i.test(subject??"") ||
      publicKey?.length!==87 || privateKey?.length!==43 ||
      !base64url.test(publicKey) || !base64url.test(privateKey)) return null;
  return {subject,publicKey,privateKey};
}

function parseServiceAccountJson(raw) {
  if (typeof raw!=="string" || !raw.trim()) return null;
  const trimmed=raw.trim();
  try {
    if (trimmed.startsWith("{")) return JSON.parse(trimmed);
    return JSON.parse(Buffer.from(trimmed,"base64").toString("utf8"));
  } catch {
    return null;
  }
}

/**
 * Parses Firebase service account credentials for FCM HTTP v1 delivery.
 * Accepts WAIFU_FCM_SERVICE_ACCOUNT_JSON (raw or base64),
 * WAIFU_FCM_SERVICE_ACCOUNT_FILE, or individual WAIFU_FCM_* variables.
 */
export function waifuFcmConfig(env=process.env) {
  let serviceAccount=parseServiceAccountJson(env.WAIFU_FCM_SERVICE_ACCOUNT_JSON);
  if (!serviceAccount && typeof env.WAIFU_FCM_SERVICE_ACCOUNT_FILE==="string" && env.WAIFU_FCM_SERVICE_ACCOUNT_FILE.trim()) {
    try {
      serviceAccount=parseServiceAccountJson(readFileSync(env.WAIFU_FCM_SERVICE_ACCOUNT_FILE.trim(),"utf8"));
    } catch {
      serviceAccount=null;
    }
  }
  const projectId=String(env.WAIFU_FCM_PROJECT_ID || serviceAccount?.project_id || "").trim();
  const clientEmail=String(env.WAIFU_FCM_CLIENT_EMAIL || serviceAccount?.client_email || "").trim();
  const privateKey=String(env.WAIFU_FCM_PRIVATE_KEY || serviceAccount?.private_key || "").replace(/\\n/g,"\n").trim();
  const tokenUri=String(env.WAIFU_FCM_TOKEN_URI || serviceAccount?.token_uri || DEFAULT_TOKEN_URI).trim();
  const endpointOrigin=String(env.WAIFU_FCM_ENDPOINT_ORIGIN || DEFAULT_FCM_ORIGIN).trim().replace(/\/+$/,"");
  if (!/^[a-z0-9-]+$/i.test(projectId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail) ||
      !privateKey.includes("-----BEGIN") || !privateKey.includes("PRIVATE KEY")) return null;
  try {
    createPrivateKey(privateKey);
  } catch {
    return null;
  }
  return {projectId,clientEmail,privateKey,tokenUri,endpointOrigin};
}

export function safePushEndpoint(raw) {
  if (typeof raw!=="string" || raw.length>1024) return null;
  try {
    const endpoint=new URL(raw), host=endpoint.hostname;
    if (endpoint.protocol!=="https:" || endpoint.username || endpoint.password || endpoint.port || endpoint.hash ||
        !(PUSH_HOSTS.has(host) || host.endsWith(".notify.windows.com") || host.endsWith(".push.apple.com"))) return null;
    return endpoint.href;
  } catch { return null; }
}

export function safeFcmToken(raw) {
  return typeof raw==="string" && FCM_TOKEN_RE.test(raw) ? raw : null;
}

export function safeFcmPlatform(raw) {
  if (raw===undefined) return "android";
  return typeof raw==="string" && FCM_PLATFORMS.has(raw) ? raw : null;
}

export function isUnregisteredFcmError(error) {
  return error?.fcmErrorCode==="UNREGISTERED" || error?.code==="UNREGISTERED" ||
    error?.statusCode===404 || error?.fcmStatus==="NOT_FOUND";
}

function createFcmTokenProvider(fcmConfig, fetchImpl=fetch) {
  let cached=null;
  let pending=null;
  return async function getAccessToken() {
    const now=Date.now();
    if (cached && cached.expiresAtMs > now) return cached.token;
    if (pending) return pending;
    pending=(async()=>{
      const iat=Math.floor(Date.now()/1000);
      const header=Buffer.from(JSON.stringify({alg:"RS256",typ:"JWT"})).toString("base64url");
      const claims=Buffer.from(JSON.stringify({
        iss:fcmConfig.clientEmail,
        scope:FCM_SCOPE,
        aud:fcmConfig.tokenUri || DEFAULT_TOKEN_URI,
        iat,
        exp:iat+3600,
      })).toString("base64url");
      const signingInput=`${header}.${claims}`;
      const signer=createSign("RSA-SHA256");
      signer.update(signingInput);
      signer.end();
      const assertion=`${signingInput}.${signer.sign(fcmConfig.privateKey).toString("base64url")}`;
      const res=await fetchImpl(fcmConfig.tokenUri || DEFAULT_TOKEN_URI,{
        method:"POST",
        headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body:new URLSearchParams({
          grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion,
        }).toString(),
        signal:AbortSignal.timeout(6000),
      });
      let data=null;
      try { data=await res.json(); } catch {}
      if (!res.ok || typeof data?.access_token!=="string" || !data.access_token) {
        const error=new Error("FCM_OAUTH_FAILED");
        error.statusCode=res.status;
        throw error;
      }
      const ttlSec=Math.max(60,Number(data.expires_in || 3600)-60);
      cached={token:data.access_token,expiresAtMs:Date.now()+ttlSec*1000};
      return cached.token;
    })();
    try { return await pending; }
    finally { pending=null; }
  };
}

async function sendFcmHttpV1(fcmConfig, getAccessToken, {token,platform,title,npc}, fetchImpl=fetch) {
  const accessToken=await getAccessToken();
  const origin=fcmConfig.endpointOrigin || DEFAULT_FCM_ORIGIN;
  const url=`${origin}/v1/projects/${encodeURIComponent(fcmConfig.projectId)}/messages:send`;
  const message={
    token,
    notification:{title,body:"Turbo Vice"},
    data:{type:"turbovice-waifu-open",npc},
    android:{
      ttl:"300s",
      priority:"normal",
      collapse_key:"turbovice-waifu",
      notification:{
        tag:"turbovice-waifu",
        visibility:"PRIVATE",
        channel_id:"turbovice_waifu",
      },
    },
  };
  if (platform==="ios") {
    message.apns={
      headers:{
        "apns-expiration":String(Math.floor(Date.now()/1000)+300),
        "apns-priority":"5",
        "apns-collapse-id":"turbovice-waifu",
      },
    };
  }
  const res=await fetchImpl(url,{
    method:"POST",
    headers:{
      Authorization:`Bearer ${accessToken}`,
      "Content-Type":"application/json",
    },
    body:JSON.stringify({message}),
    signal:AbortSignal.timeout(6000),
  });
  if (res.ok) return;
  let data=null;
  try { data=await res.json(); } catch {}
  const fcmErrorCode=data?.error?.details?.find(d=>typeof d?.errorCode==="string")?.errorCode ?? null;
  const error=new Error(fcmErrorCode || data?.error?.status || `FCM_HTTP_${res.status}`);
  error.statusCode=res.status;
  error.fcmErrorCode=fcmErrorCode;
  error.fcmStatus=data?.error?.status ?? null;
  throw error;
}

async function deliverBatch(rows, isValid, sendRow, removeInvalidRow) {
  await Promise.all(rows.map(async row=>{
    if (!isValid(row)) return;
    try {
      await sendRow(row);
    } catch (error) {
      await removeInvalidRow(row,error);
    }
  }));
}

export function createWaifuPush({
  sql,
  config,
  fcmConfig=null,
  deliver=webpush.sendNotification,
  deliverFcm=null,
  fetchImpl=fetch,
}) {
  const getAccessToken=fcmConfig ? createFcmTokenProvider(fcmConfig,fetchImpl) : null;
  const fcmSender=deliverFcm ?? (fcmConfig
    ? payload => sendFcmHttpV1(fcmConfig,getAccessToken,payload,fetchImpl)
    : null);

  async function subscribe(player,body) {
    const endpoint=safePushEndpoint(body.endpoint), p256dh=body.keys?.p256dh, auth=body.keys?.auth;
    if (!endpoint || typeof p256dh!=="string" || typeof auth!=="string" || p256dh.length!==87 || auth.length!==22 ||
        !base64url.test(p256dh) || !base64url.test(auth)) return {error:"WAIFU_BAD_REQUEST"};
    if (!config) return {error:"WAIFU_PUSH_UNAVAILABLE"};
    return sql.begin(async tx=>{
      const [row]=await tx`SELECT consent_at FROM waifu_accounts WHERE player_id=${player} FOR UPDATE`;
      if (!row?.consent_at) return {error:"WAIFU_CONSENT_REQUIRED"};
      const [count]=await tx`SELECT count(*)::int AS n FROM waifu_push_devices
        WHERE player_id=${player} AND endpoint<>${endpoint}`;
      if (count.n>=5) return {error:"WAIFU_RATE_LIMIT"};
      // An account switch in the same browser may rebind its own
      // subscription, but knowing an endpoint alone must not steal another
      // player's device. Possession of both original keys proves the client
      // has the existing subscription; the current owner may refresh keys.
      const [saved]=await tx`INSERT INTO waifu_push_devices(endpoint,player_id,p256dh,auth) VALUES(${endpoint},${player},${p256dh},${auth})
        ON CONFLICT(endpoint) DO UPDATE SET player_id=EXCLUDED.player_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth
        WHERE waifu_push_devices.player_id=EXCLUDED.player_id OR
          (waifu_push_devices.p256dh=EXCLUDED.p256dh AND waifu_push_devices.auth=EXCLUDED.auth)
        RETURNING endpoint`;
      return saved?{ok:true}:{error:"WAIFU_BAD_REQUEST"};
    });
  }

  async function unsubscribe(player,body) {
    const endpoint=safePushEndpoint(body.endpoint);
    if (body.endpoint!==undefined && endpoint===null) return {error:"WAIFU_BAD_REQUEST"};
    if (endpoint===null) {
      await sql`DELETE FROM waifu_push_devices WHERE player_id=${player}`;
      await sql`DELETE FROM waifu_push_fcm_devices WHERE player_id=${player}`;
    } else {
      await sql`DELETE FROM waifu_push_devices WHERE player_id=${player} AND endpoint=${endpoint}`;
    }
    return {ok:true};
  }

  async function subscribeFcm(player,body) {
    const token=safeFcmToken(body?.token), platform=safeFcmPlatform(body?.platform);
    if (!token || !platform) return {error:"WAIFU_BAD_REQUEST"};
    if (!fcmConfig) return {error:"WAIFU_PUSH_UNAVAILABLE"};
    return sql.begin(async tx=>{
      const [row]=await tx`SELECT consent_at FROM waifu_accounts WHERE player_id=${player} FOR UPDATE`;
      if (!row?.consent_at) return {error:"WAIFU_CONSENT_REQUIRED"};
      const [count]=await tx`SELECT count(*)::int AS n FROM waifu_push_fcm_devices
        WHERE player_id=${player} AND token<>${token}`;
      if (count.n>=5) return {error:"WAIFU_RATE_LIMIT"};
      const [saved]=await tx`INSERT INTO waifu_push_fcm_devices(token,player_id,platform,updated_at)
        VALUES(${token},${player},${platform},now())
        ON CONFLICT(token) DO UPDATE SET player_id=EXCLUDED.player_id,platform=EXCLUDED.platform,updated_at=now()
        WHERE waifu_push_fcm_devices.player_id=EXCLUDED.player_id
        RETURNING token`;
      return saved?{ok:true}:{error:"WAIFU_BAD_REQUEST"};
    });
  }

  async function unsubscribeFcm(player,body) {
    const token=body?.token===undefined ? null : safeFcmToken(body.token);
    if (body?.token!==undefined && token===null) return {error:"WAIFU_BAD_REQUEST"};
    if (token===null) await sql`DELETE FROM waifu_push_fcm_devices WHERE player_id=${player}`;
    else await sql`DELETE FROM waifu_push_fcm_devices WHERE player_id=${player} AND token=${token}`;
    return {ok:true};
  }

  async function notify(player,npc,locale) {
    if (!config && !fcmSender) return;
    const [eligible]=await sql`SELECT 1 FROM waifu_accounts a
      JOIN players p ON p.id=a.player_id AND NOT p.banned
      JOIN waifu_threads t ON t.player_id=a.player_id AND t.npc_id=${npc}
      WHERE a.player_id=${player} AND a.consent_at IS NOT NULL AND a.proactive
      AND NOT a.muted_alerts AND NOT t.muted
      AND a.billing_status='active' AND a.paid_until>now()
      AND (a.active_until IS NULL OR a.active_until<=now())`;
    if (!eligible) return;

    const title=copy[locale]??copy.en;
    const [webDevices, fcmDevices]=await Promise.all([
      config ? sql`SELECT * FROM waifu_push_devices WHERE player_id=${player}` : Promise.resolve([]),
      fcmSender ? sql`SELECT *, updated_at::text AS updated_at_key FROM waifu_push_fcm_devices WHERE player_id=${player}` : Promise.resolve([]),
    ]);

    await Promise.all([
      config ? deliverBatch(
        webDevices,
        row=>Boolean(safePushEndpoint(row.endpoint)),
        row=>deliver(
          {endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth}},
          JSON.stringify({title,npc}),
          {vapidDetails:config,TTL:300,topic:"turbovice-waifu",urgency:"low",timeout:6000},
        ),
        async(row,error)=>{
          if ([404,410].includes(error?.statusCode)) {
            await sql`DELETE FROM waifu_push_devices
              WHERE endpoint=${row.endpoint} AND player_id=${player} AND p256dh=${row.p256dh} AND auth=${row.auth}`;
          }
        },
      ) : Promise.resolve(),
      fcmSender ? deliverBatch(
        fcmDevices,
        row=>Boolean(safeFcmToken(row.token)),
        row=>fcmSender({token:row.token,platform:row.platform,title,npc,config:fcmConfig}),
        async(row,error)=>{
          if (isUnregisteredFcmError(error)) {
            await sql`DELETE FROM waifu_push_fcm_devices
              WHERE token=${row.token} AND player_id=${player} AND updated_at::text=${row.updated_at_key}`;
          }
        },
      ) : Promise.resolve(),
    ]);
  }

  return {subscribe,unsubscribe,subscribeFcm,unsubscribeFcm,notify};
}
