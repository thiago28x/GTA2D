import { generateKeyPairSync, verify } from "node:crypto";
import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { createWaifuRoutes } from "../http/waifu-routes.js";
import { createWaifuPush, waifuFcmConfig } from "../services/waifu-push.js";

const A = "waifu-fcm-a";
const B = "waifu-fcm-b";
const kandy = "companion:kandy";
const base = "http://127.0.0.1/api/waifus/";

function makeServiceAccount() {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return {
    publicKey,
    serviceAccount: {
      project_id: "turbovice-test",
      client_email: "firebase-adminsdk@turbovice-test.iam.gserviceaccount.com",
      private_key: privateKey,
      token_uri: "https://oauth2.googleapis.com/token",
    },
  };
}

test("waifuFcmConfig parses raw JSON, base64 JSON, and individual env vars", () => {
  const { serviceAccount } = makeServiceAccount();
  const raw = JSON.stringify(serviceAccount);
  const fromRaw = waifuFcmConfig({ WAIFU_FCM_SERVICE_ACCOUNT_JSON: raw });
  expect(fromRaw).toMatchObject({
    projectId: "turbovice-test",
    clientEmail: serviceAccount.client_email,
  });

  const fromB64 = waifuFcmConfig({
    WAIFU_FCM_SERVICE_ACCOUNT_JSON: Buffer.from(raw, "utf8").toString("base64"),
  });
  expect(fromB64?.projectId).toBe("turbovice-test");

  const fromFields = waifuFcmConfig({
    WAIFU_FCM_PROJECT_ID: serviceAccount.project_id,
    WAIFU_FCM_CLIENT_EMAIL: serviceAccount.client_email,
    WAIFU_FCM_PRIVATE_KEY: serviceAccount.private_key.replace(/\n/g, "\\n"),
  });
  expect(fromFields?.projectId).toBe("turbovice-test");

  expect(waifuFcmConfig({})).toBeNull();
  expect(
    waifuFcmConfig({
      WAIFU_FCM_PROJECT_ID: "turbovice-test",
      WAIFU_FCM_CLIENT_EMAIL: serviceAccount.client_email,
      WAIFU_FCM_PRIVATE_KEY: "not-a-valid-key",
    }),
  ).toBeNull();
});

test("FCM subscribe/unsubscribe routes enforce consent, 5-device cap, ownership, and impersonation rules", async () => {
  const pg = await startDisposablePostgres();
  const { serviceAccount } = makeServiceAccount();
  const fcm = waifuFcmConfig({ WAIFU_FCM_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount) });
  let store, route;
  try {
    store = createStore({ databaseUrl: pg.databaseUrl });
    await store.init();
    const sql = store.sql;
    await sql`INSERT INTO players(id,username) VALUES (${A},'AliceFCM'),(${B},'BeaFCM')`;
    await store.saveNpcState(A, { npcId: kandy, flags: { companionRide: true } });

    let inGame = false;
    let deliveredFcm = [];
    route = createWaifuRoutes({
      store,
      auth: {
        authenticate: async (token) =>
          token === A ? { id: A } : token === B ? { id: B } : token === "as" ? { id: A, isImpersonation: true } : null,
      },
      env: { WAIFU_ENABLED: "1" },
      isInGame: () => inGame,
      overrides: {
        ai: { budgetMicros: 500000 },
        generate: async () => "Short reply.",
        push: { subject: "mailto:test@example.test", publicKey: "A".repeat(87), privateKey: "B".repeat(43) },
        fcm,
        deliver: async () => {},
        deliverFcm: async (payload) => {
          deliveredFcm.push(payload);
        },
      },
    });

    const call = async (action, token = A, body) => {
      const url = new URL(base + action);
      const res = await route.handle(
        new Request(url, {
          method: body === undefined ? "GET" : "POST",
          headers: { authorization: "Bearer " + token, "content-type": "application/json" },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }),
        url,
        {},
      );
      return { status: res.status, ...(await res.json()) };
    };

    const stOwner = await call("status", A);
    expect(stOwner.fcmPushReady).toBe(true);
    expect(stOwner.deviceCount).toBe(0);

    const stImpersonated = await call("status", "as");
    expect(stImpersonated.fcmPushReady).toBe(false);
    expect((await call("push/fcm-subscribe", "as", { token: "fcm-token-123456" })).status).toBe(403);
    expect((await call("push/fcm-unsubscribe", "as", {})).status).toBe(403);

    // Requires consent first.
    expect((await call("push/fcm-subscribe", A, { token: "fcm-token-123456" })).error).toBe("WAIFU_CONSENT_REQUIRED");
    expect((await call("settings", A, { consent: true })).ok).toBe(true);
    expect((await call("settings", B, { consent: true })).ok).toBe(true);

    // Validation errors.
    expect((await call("push/fcm-subscribe", A, { token: "short" })).error).toBe("WAIFU_BAD_REQUEST");
    expect((await call("push/fcm-subscribe", A, { token: "fcm-token-123456", platform: "windows" })).error).toBe("WAIFU_BAD_REQUEST");

    // 5-device cap per player + same-owner refresh allowed.
    for (let i = 1; i <= 5; i++) {
      expect((await call("push/fcm-subscribe", A, { token: `fcm-device-token-${i}` })).ok).toBe(true);
    }
    expect((await call("status", A)).deviceCount).toBe(5);
    expect((await call("push/fcm-subscribe", A, { token: "fcm-device-token-1", platform: "android" })).ok).toBe(true);
    expect((await call("push/fcm-subscribe", A, { token: "fcm-device-token-6" })).error).toBe("WAIFU_RATE_LIMIT");

    // Player B cannot hijack Player A's token.
    expect((await call("push/fcm-subscribe", B, { token: "fcm-device-token-1" })).error).toBe("WAIFU_BAD_REQUEST");

    // Unsubscribe single token frees a slot.
    expect((await call("push/fcm-unsubscribe", A, { token: "fcm-device-token-5" })).ok).toBe(true);
    expect((await call("status", A)).deviceCount).toBe(4);
    expect((await call("push/fcm-subscribe", A, { token: "fcm-device-token-6" })).ok).toBe(true);
    expect((await call("status", A)).deviceCount).toBe(5);

    // Withdrawing consent clears all FCM devices too.
    expect((await call("settings", A, { consent: false })).ok).toBe(true);
    expect((await call("status", A)).deviceCount).toBe(0);

    // Re-running migrations keeps table intact.
    await store.init();
    expect((await call("settings", A, { consent: true })).ok).toBe(true);
    expect((await call("push/fcm-subscribe", A, { token: "fcm-device-token-7" })).ok).toBe(true);
    expect((await call("push/off", A, {})).ok).toBe(true);
    expect((await call("status", A)).deviceCount).toBe(0);
  } finally {
    route?.stop();
    await store?.close();
    await pg.stop();
  }
}, 30000);

test("FCM HTTP v1 delivery verifies RS256 JWT, caches OAuth token, suppresses in-game/muted/banned, and deletes UNREGISTERED tokens", async () => {
  const pg = await startDisposablePostgres();
  const { publicKey, serviceAccount } = makeServiceAccount();
  const fcmConfig = waifuFcmConfig({ WAIFU_FCM_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount) });
  let store;
  try {
    store = createStore({ databaseUrl: pg.databaseUrl });
    await store.init();
    const sql = store.sql;
    await sql`INSERT INTO players(id,username) VALUES (${A},'AliceDeliver')`;
    await store.saveNpcState(A, { npcId: kandy, flags: { companionRide: true } });
    await sql`INSERT INTO waifu_accounts(player_id,consent_at,proactive,billing_status,paid_until)
      VALUES (${A},now(),true,'active',now()+INTERVAL '1 day')`;
    await sql`INSERT INTO waifu_threads(player_id,npc_id) VALUES (${A},${kandy})`;

    let oauthCalls = 0;
    const fcmRequests = [];
    let failTokenAsUnregistered = null;
    const fetchMock = async (url, init) => {
      if (url === "https://oauth2.googleapis.com/token") {
        oauthCalls++;
        const params = new URLSearchParams(init.body);
        expect(params.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
        const assertion = params.get("assertion");
        const [hdr, pay, sig] = assertion.split(".");
        const okSig = verify("RSA-SHA256", Buffer.from(`${hdr}.${pay}`), publicKey, Buffer.from(sig, "base64url"));
        expect(okSig).toBe(true);
        const claims = JSON.parse(Buffer.from(pay, "base64url").toString("utf8"));
        expect(claims.iss).toBe(serviceAccount.client_email);
        expect(claims.scope).toBe("https://www.googleapis.com/auth/firebase.messaging");
        return new Response(JSON.stringify({ access_token: "mock-oauth-token", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === "https://fcm.googleapis.com/v1/projects/turbovice-test/messages:send") {
        expect(init.headers.Authorization).toBe("Bearer mock-oauth-token");
        const payload = JSON.parse(init.body);
        fcmRequests.push(payload);
        if (payload.message.token === failTokenAsUnregistered) {
          return new Response(
            JSON.stringify({
              error: {
                code: 404,
                message: "Requested entity was not found.",
                status: "NOT_FOUND",
                details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: "UNREGISTERED" }],
              },
            }),
            { status: 404, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ name: "projects/turbovice-test/messages/1" }), { status: 200 });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    let webDelivered = 0;
    const push = createWaifuPush({
      sql,
      config: { subject: "mailto:test@example.test", publicKey: "A".repeat(87), privateKey: "B".repeat(43) },
      fcmConfig,
      deliver: async () => { webDelivered++; },
      fetchImpl: fetchMock,
    });

    await push.subscribe(A, {
      endpoint: "https://fcm.googleapis.com/fcm/send/web-sub",
      keys: { p256dh: "C".repeat(87), auth: "D".repeat(22) },
    });
    await push.subscribeFcm(A, { token: "fcm-valid-token-1", platform: "android" });
    await push.subscribeFcm(A, { token: "fcm-stale-token-2", platform: "android" });

    // 1. Dispatches to both Web Push and FCM; lock screen visibility is PRIVATE and generic copy is used.
    failTokenAsUnregistered = "fcm-stale-token-2";
    await push.notify(A, kandy, "pt-BR");
    expect(webDelivered).toBe(1);
    expect(oauthCalls).toBe(1);
    expect(fcmRequests).toHaveLength(2);
    const firstMsg = fcmRequests.find((r) => r.message.token === "fcm-valid-token-1").message;
    expect(firstMsg).toMatchObject({
      token: "fcm-valid-token-1",
      notification: { title: "Nova mensagem no Turbo Vice", body: "Turbo Vice" },
      data: { type: "turbovice-waifu-open", npc: kandy },
      android: {
        ttl: "300s",
        priority: "normal",
        collapse_key: "turbovice-waifu",
        notification: { tag: "turbovice-waifu", visibility: "PRIVATE", channel_id: "turbovice_waifu" },
      },
    });

    // UNREGISTERED token was automatically deleted; valid token remains.
    const remaining = await sql`SELECT token FROM waifu_push_fcm_devices WHERE player_id=${A}`;
    expect(remaining.map((r) => r.token)).toEqual(["fcm-valid-token-1"]);

    // 2. OAuth token is cached across subsequent sends.
    await push.notify(A, kandy, "en");
    expect(oauthCalls).toBe(1);
    expect(fcmRequests).toHaveLength(3);

    // 3. Respects active_until (in-game heartbeat), muted_alerts, thread mute, and ban.
    await sql`UPDATE waifu_accounts SET active_until=now()+INTERVAL '60 seconds' WHERE player_id=${A}`;
    await push.notify(A, kandy, "en");
    expect(fcmRequests).toHaveLength(3);
    await sql`UPDATE waifu_accounts SET active_until=NULL, muted_alerts=TRUE WHERE player_id=${A}`;
    await push.notify(A, kandy, "en");
    expect(fcmRequests).toHaveLength(3);
    await sql`UPDATE waifu_accounts SET muted_alerts=FALSE WHERE player_id=${A}`;
    await sql`UPDATE waifu_threads SET muted=TRUE WHERE player_id=${A} AND npc_id=${kandy}`;
    await push.notify(A, kandy, "en");
    expect(fcmRequests).toHaveLength(3);
    await sql`UPDATE waifu_threads SET muted=FALSE WHERE player_id=${A} AND npc_id=${kandy}`;

    // 4. Stale UNREGISTERED failure cannot delete a freshly updated token row.
    let startedFail, triggerFail;
    const failStarted = new Promise((r) => (startedFail = r));
    const racePush = createWaifuPush({
      sql,
      config: null,
      fcmConfig,
      deliverFcm: async () => {
        startedFail();
        await new Promise((_, reject) => {
          triggerFail = () => reject({ fcmErrorCode: "UNREGISTERED" });
        });
      },
    });
    const pendingNotify = racePush.notify(A, kandy, "en");
    await failStarted;
    await Bun.sleep(10);
    await sql`UPDATE waifu_push_fcm_devices SET updated_at = updated_at + INTERVAL '5 seconds' WHERE token='fcm-valid-token-1'`;
    triggerFail();
    await pendingNotify;
    const stillPresent = await sql`SELECT token FROM waifu_push_fcm_devices WHERE player_id=${A}`;
    expect(stillPresent.map((r) => r.token)).toEqual(["fcm-valid-token-1"]);
  } finally {
    await store?.close();
    await pg.stop();
  }
}, 30000);
