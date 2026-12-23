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

export function waifuPushConfig(env=process.env) {
  const {WAIFU_VAPID_SUBJECT:subject,WAIFU_VAPID_PUBLIC_KEY:publicKey,WAIFU_VAPID_PRIVATE_KEY:privateKey}=env;
  if (!/^mailto:[^\s@]+@[^\s@]+$/i.test(subject??"") ||
      publicKey?.length!==87 || privateKey?.length!==43 ||
      !base64url.test(publicKey) || !base64url.test(privateKey)) return null;
  return {subject,publicKey,privateKey};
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

export function createWaifuPush({sql,config,deliver=webpush.sendNotification}) {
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
    if (endpoint===null) await sql`DELETE FROM waifu_push_devices WHERE player_id=${player}`;
    else await sql`DELETE FROM waifu_push_devices WHERE player_id=${player} AND endpoint=${endpoint}`;
    return {ok:true};
  }
  async function notify(player,npc,locale) {
    if (!config) return;
    const devices=await sql`SELECT d.* FROM waifu_push_devices d JOIN waifu_accounts a USING (player_id)
      JOIN players p ON p.id=d.player_id AND NOT p.banned
      JOIN waifu_threads t ON t.player_id=d.player_id AND t.npc_id=${npc}
      WHERE d.player_id=${player} AND a.consent_at IS NOT NULL AND a.proactive AND NOT a.muted_alerts AND NOT t.muted
      AND a.billing_status='active' AND a.paid_until>now() AND (a.active_until IS NULL OR a.active_until<=now())`;
    await Promise.all(devices.map(async row=>{
      if (!safePushEndpoint(row.endpoint)) return;
      try {
        await deliver({endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth}},
          JSON.stringify({title:copy[locale]??copy.en,npc}),
          {vapidDetails:config,TTL:300,topic:"turbovice-waifu",urgency:"low",timeout:6000});
      } catch (error) {
        if ([404,410].includes(error?.statusCode)) await sql`DELETE FROM waifu_push_devices
          WHERE endpoint=${row.endpoint} AND player_id=${player} AND p256dh=${row.p256dh} AND auth=${row.auth}`;
      }
    }));
  }
  return {subscribe,unsubscribe,notify};
}
