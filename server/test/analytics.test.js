import { describe, expect, test } from "bun:test";
import { createGameServer } from "../index.js";
import { cleanAttribution } from "../db/analytics-store.js";
import { MissionService } from "../services/mission-service.js";
import { createMissionRunner } from "../../shared/missions.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import { gameplayProfile } from "../../shared/gameplay-profile.js";

const ADMIN = "analytics-boss@test.dev";
const post = (srv, path, body, token, headers = {}) =>
  fetch(`${srv.url}${path}`, {
    method: "POST",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: JSON.stringify(body || {}),
  });
const get = (srv, path, token, headers = {}) =>
  fetch(`${srv.url}${path}`, { headers: { Authorization: `Bearer ${token}`, ...headers } });

async function joinWorld(srv, token) {
  const ws = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(token)}`);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  const welcome = new Promise((resolve) => {
    ws.addEventListener("message", (e) => {
      const packet = JSON.parse(e.data);
      if (packet.type === S2C.WELCOME) resolve(packet);
    });
  });
  ws.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION }));
  return { ws, welcome: await welcome };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe("lean ads funnel analytics", () => {
  test("cleanAttribution sanitizes untrusted landing input", () => {
    const a = cleanAttribution({
      utm_source: " facebook ", utm_campaign: "launch_br", utm_content: "creative_a",
      fbclid: "x".repeat(400), referrer_domain: "https://l.facebook.com/l.php?u=1",
      deviceType: "mobile", countryCode: "br",
    });
    expect(a.utmSource).toBe("facebook");
    expect(a.fbclid.length).toBe(255);
    expect(a.referrerDomain).toBe("l.facebook.com");
    expect(a.countryCode).toBe("BR");
    expect(cleanAttribution({ deviceType: "spaceship", countryCode: "BRA" }))
      .toMatchObject({ deviceType: null, countryCode: null });
    expect(cleanAttribution(null).utmCampaign).toBeNull();
  });

  test("signup attribution -> setup -> first play -> admin funnel, test/admin excluded", async () => {
    const srv = await createGameServer({ port: 0, databaseUrl: "", adminEmails: [ADMIN] });
    try {
      const admin = await (await post(srv, "/auth/signup",
        { email: ADMIN, password: "password123" })).json();

      const signup = await post(srv, "/auth/signup", {
        email: "adplayer@test.dev", password: "password123", username: "AdPlayer",
        attribution: {
          utm_source: "facebook", utm_medium: "cpc",
          utm_campaign: "launch_br", utm_content: "creative_a", fbclid: "abc123",
        },
      }, null, { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)", "cf-ipcountry": "BR" });
      expect(signup.status).toBe(200);
      const { token, user } = await signup.json();
      expect(user).toMatchObject({
        utmSource: "facebook", utmCampaign: "launch_br", utmContent: "creative_a",
        deviceType: "mobile", countryCode: "BR", signupMethod: "email", isTest: false,
      });

      // Test accounts are flagged and never counted.
      const testUser = await (await post(srv, "/auth/signup", {
        email: "test_xyz@test.local", password: "password123", username: "Test_xyz",
      })).json();
      expect(testUser.user.isTest).toBe(true);
      expect(testUser.user.signupMethod).toBe("test");

      await post(srv, "/me/setup", { playerMesh: "beach_surfer" }, token);
      const { ws } = await joinWorld(srv, token);
      await sleep(50);
      ws.close();
      await sleep(150);

      const me = await (await get(srv, "/me", token)).json();
      expect(me.user.setupCompletedAt).toBeTruthy();
      expect(me.user.firstPlayAt).toBeTruthy();
      expect(me.user.sessionCount).toBe(1);

      const events = srv.store.analyticsEvents.map((e) => e.eventName);
      expect(events).toContain("setup_completed");
      expect(events).toContain("first_play");
      const sessions = [...srv.store.playSessions.values()];
      expect(sessions).toHaveLength(1);
      expect(sessions[0].endedAt).toBeTruthy();
      expect(sessions[0].durationSeconds).toBeGreaterThanOrEqual(0);

      expect((await get(srv, "/admin/analytics", token)).status).toBe(200);
      expect((await get(srv, "/admin/analytics", admin.token, {
        "X-Forwarded-For": "203.0.113.5",
      })).status).toBe(403);
      const summary = await (await get(srv, "/admin/analytics?days=30", admin.token)).json();
      expect(summary.totals).toMatchObject({
        signups: 1, setupDone: 1, played: 1, activated: 0, sessions: 1,
      });
      expect(summary.rows[0]).toMatchObject({
        utmSource: "facebook", utmCampaign: "launch_br", utmContent: "creative_a",
      });
    } finally {
      await srv.stop();
    }
  });

  test("login-as play does not count as the player's first play or session", async () => {
    const srv = await createGameServer({ port: 0, databaseUrl: "", adminEmails: [ADMIN] });
    try {
      const admin = await (await post(srv, "/auth/signup",
        { email: ADMIN, password: "password123" })).json();
      const target = await (await post(srv, "/auth/signup",
        { email: "quiet@test.dev", password: "password123" })).json();
      const as = await (await post(srv,
        `/admin/users/${target.user.id}/login-as`, {}, admin.token)).json();
      expect(as.user.isImpersonation).toBe(true);
      const profile=async token=>gameplayProfile((await (await get(srv,"/me",token)).json()).user);
      expect(await profile(as.token)).toEqual(await profile(target.token));

      const { ws } = await joinWorld(srv, as.token);
      const actor=srv.room.players.get(target.user.id);
      expect(actor.id).toBe(target.user.id);
      expect(actor).not.toHaveProperty("isImpersonation");
      srv.room.missions.recordOutcome(actor,{id:"dockside_drop"},"succeeded");
      await actor.analyticsPending;
      expect(srv.store.analyticsEvents.find(e=>e.eventName==="mission_completed")).toMatchObject({
        playerId:target.user.id,isImpersonation:true,
      });
      await sleep(50);
      ws.close();
      await sleep(150);

      const me = await (await get(srv, "/me", target.token)).json();
      expect(me.user.activatedAt).toBeNull();
      expect(me.user.firstPlayAt).toBeNull();
      expect(me.user.sessionCount).toBe(0);
      const summary = await (await get(srv, "/admin/analytics?days=30", admin.token)).json();
      expect(summary.totals).toMatchObject({ signups: 1, played: 0, sessions: 0 });
    } finally {
      await srv.stop();
    }
  });

  test("mission completion activates once; failure is recorded", async () => {
    const srv = await createGameServer({ port: 0, databaseUrl: "", adminEmails: [ADMIN] });
    try {
      const { token, user } = await (await post(srv, "/auth/signup",
        { email: "driver@test.dev", password: "password123" })).json();
      const service = new MissionService(srv.store, "vice-key-1");
      // Gameplay stage timing has separate integration coverage. Supply
      // the current four-stage authority rather than the obsolete two-zone
      // Dockside contract; this test is about recording settlement events.
      const stages = [];
      service.stepsAuthority = {stepDockside: (_,__,stage)=>{stages.push(stage);return {complete:true};}};
      const { REDBAN_MEET: origin } = createMissionRunner("vice-key-1").anchors;
      const player = {
        id: user.id, username: user.username, money: 500, vehicleModel: "yellowTaxiCab",
        x: origin.x, z: origin.z, mode: "vehicle", isTest: false, isImpersonation: false,
        sendFn: () => {},
      };
      await service.attach(player);

      service.action(player, { action: "start", missionId: "dockside_drop" });
      for (let i=0;i<4;i++) service.step(player, 0.05);
      expect(stages).toEqual(["meet","van","load","delivery"]);
      await player.analyticsPending;
      await service.detach(player);

      const me = await (await get(srv, "/me", token)).json();
      expect(me.user.activatedAt).toBeTruthy();
      expect(srv.store.analyticsEvents.map((e) => e.eventName))
        .toContain("mission_completed");

      // Unknown events are rejected by the allowlist.
      expect(await srv.store.recordAnalyticsEvent({
        playerId: user.id, eventName: "player_moved",
      })).toBe(false);
    } finally {
      await srv.stop();
    }
  });
});
