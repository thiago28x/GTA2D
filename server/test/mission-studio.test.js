import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import { storyCatalog } from "../../game3d/editor-story-routes.js";

const boot = studio => createGameServer({
  host: "127.0.0.1", port: 0, store: createStore(), databaseUrl: "", maxPlayers: 1, trafficCount: 0,
  devMode: true, trustProxy: false, serveStatic: true, cpuSoftCapPct: 101, cpuHardCapPct: 101,
  enabledRegions: { "vice-key-1": true },
  localDev: { missionStudio: studio, docksidePlaytest: studio, wakeUpBroke: studio,
    ...(studio ? { storyWorkshopPath: resolve(import.meta.dir, "../../data/missions/story-workshop.json") } : {}),
    checkout: { branch: "test" }, reload: { inject: html => html } },
});

async function join(server, profile) {
  const socket = new WebSocket(server.wsUrl + "?token=" + profile.token);
  const welcome = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Mission Studio room did not join")), 5000);
    socket.addEventListener("open", () => socket.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION })));
    socket.addEventListener("error", reject, { once: true });
    socket.addEventListener("message", event => {
      const msg = JSON.parse(event.data);
      if (![S2C.WELCOME, S2C.ERROR].includes(msg.type)) return;
      clearTimeout(timeout);
      if (msg.type === S2C.ERROR) reject(new Error(JSON.stringify(msg)));
      else resolve(msg);
    });
  });
  await welcome;
  return socket;
}

test("normal local dev serves only a launcher hint, not the Studio authority", async () => {
  const server = await boot(false);
  try {
    const response = await fetch(server.url + "/missions.html");
    expect(response.ok).toBe(true);
    expect(await response.text()).not.toContain('"missionStudio":true');
    expect((await fetch(server.url + "/__mission-studio/catalog")).status).toBe(404);
  } finally { await server.stop(); }
}, 15000);

test("the dedicated Studio serves real game checkpoints on a disposable player", async () => {
  const server = await boot(true);
  let socket;
  const request = (path, options) => fetch(server.url + path, options);
  try {
    const html = await (await request("/missions.html")).text();
    expect(html).toContain('"missionStudio":true');
    expect(html).toContain('id="missionStudioGame"');
    expect((await request("/mission-studio.js")).ok).toBe(true);
    expect((await request("/game.html")).ok).toBe(true);
    expect((await request("/__mission-studio/catalog", { headers: { Origin: "https://example.com" } })).status).toBe(404);
    expect((await request("/__mission-studio/state")).status).toBe(401);
    expect((await request("/__save-map/vice-key-1", { method: "PUT" })).status).toBe(404);

    const catalog = await (await request("/__mission-studio/catalog")).json();
    expect(catalog.missions.map(m => m.id)).toContain("wake_up_broke");
    expect(catalog.missions.map(m => m.id)).toContain("taxi_diner_shift");
    // Do not let the checkpoint loop silently skip newly broken live cards.
    const liveIds = new Set([...storyCatalog().map(m => m.id), "taxi_diner_shift"]);
    expect([...liveIds].filter(id => !catalog.missions.some(m => m.id === id))).toEqual([]);
    expect(catalog.missions.filter(m => liveIds.has(m.id) && m.blocked).map(m => [m.id, m.blocked])).toEqual([]);
    const normalProgress = await server.store.getMissionProgress("real-profile-fixture");
    const { token, user } = await (await request("/__dockside-playtest", { method: "POST" })).json();
    socket = await join(server, { token });
    const headers = { authorization: "Bearer " + token, "content-type": "application/json" };
    const control = async body => {
      const response = await request("/__mission-studio/control", { method: "POST", headers, body: JSON.stringify(body) });
      return { status: response.status, ...await response.json() };
    };
    const jump = (missionId, stepId, choices) => control({ action: "jump", missionId, stepId, choices });
    const room = server.room;
    const player = room.players.get(user.id);
    expect(player).toBeTruthy();
    const failures = [];
    let visited = 0, venueVisits = 0, curbsideVisits = 0;
    for (const card of catalog.missions.filter(m => !m.blocked)) {
      for (const beat of card.steps) {
        const result = await jump(card.id, beat.id);
        if (!result.ok) failures.push([card.id, beat.id, result.code, result.detail]);
        else {
          visited++;
          expect(result.state.run.missionId).toBe(card.id);
          expect(result.state.run.status).toBe("active");
          if (beat.type !== "intro") expect(result.state.step.id).toBe(beat.id);
          expect(Number.isFinite(result.state.player.x)).toBe(true);
          expect(Number.isFinite(result.state.player.z)).toBe(true);
          const venue = result.state.run.objective?.venue;
          if (result.state.run.objective?.curbside) {
            curbsideVisits++;
            expect(result.state.player.mode).toBe("vehicle");
            expect(result.state.phase).toBe("waiting");
            room.missions.step(player, .05);
            expect(player.missions.runner.run.mission.steps[player.missions.runner.run.stepIndex].id).toBe(beat.id);
          }
          if (venue) {
            // The real entrance, not a synthetic indoor teleport. All such
            // checkpoints start outside and stay active until their action.
            venueVisits++;
            expect(player.interior).toBeNull();
            expect(result.state.player.mode).toBe("foot");
            const door = room.doorsById.get(venue.doorId);
            expect(door).toMatchObject({ type: venue.type });
            expect(room.handleInteriorEnter(player.id, door.doorId)).toMatchObject({ ok: true, doorId: venue.doorId });
            expect(player.interior).toMatchObject({ type: venue.type, doorId: venue.doorId });
            room.missions.step(player, .05);
            expect(player.missions.runner.run.status).toBe("active");
            expect(player.missions.runner.run.mission.steps[player.missions.runner.run.stepIndex].id).toBe(beat.id);
          }
        }
      }
    }
    expect(visited).toBeGreaterThan(25);
    expect(failures).toEqual([]);
    expect(venueVisits).toBeGreaterThan(0);
    expect(curbsideVisits).toBeGreaterThan(0);

    const delivery = catalog.missions.find(m => m.id === "pay_redban");
    const choices = delivery.steps.find(s => s.id === "delivery_choice").options;
    const cleanAnchor = choices.find(c => c.id === "clean").route?.anchor ?? delivery.steps.find(s => s.id === "delivery").anchor;
    const skimAnchor = choices.find(c => c.id === "skim").route.anchor;
    const clean = await jump("pay_redban", "delivery", { delivery_choice: "clean" });
    const skim = await jump("pay_redban", "delivery", { delivery_choice: "skim" });
    expect(clean.state.step.anchor).toBe(cleanAnchor);
    expect(skim.state.step).toMatchObject({ anchor: skimAnchor, rewardBonus: 500,
      modifiers: { startWantedStars: 2, requireWantedClear: true } });
    const invalid = await jump("pay_redban", "delivery", { delivery_choice: "invalid" });
    expect(invalid).toMatchObject({ ok: false, code: "invalid_choice" });
    expect(player.missions.runner.run.choiceRoute.anchor).toBe(skimAnchor);

    const timed = await jump("dockside_drop", "delivery");
    expect(timed.state.run.remainingSec).toBeGreaterThan(45);
    expect(timed.state.player.mode).toBe("vehicle");
    expect((await control({ action: "expire" })).ok).toBe(true);
    room.missions.step(player, .05);
    expect(player.missions.runner.run).toMatchObject({ status: "failed", failureReason: "timeout" });
    expect((await jump("dockside_drop", "delivery")).state.run.remainingSec).toBeGreaterThan(45);

    const ride = await jump("luanas_getaway_test", "street_3");
    expect(player.missions.runner.run.ride.vehicleId).toBe(player.vehicleId);
    expect(ride.state.actions.lose).toBe(true);
    expect((await control({ action: "lose" })).ok).toBe(true);
    room.missions.step(player, .05);
    expect(player.missions.runner.run).toMatchObject({ status: "failed", failureReason: "passenger_car_lost" });

    expect((await control({ action: "scenario", cash: 1200, hp: 37, wanted: 3, time: 22 })).state.player).toMatchObject({
      money: 1200, hp: 37, wanted: 3,
    });
    expect(room.getWorldTime()).toBe(22 / 24);
    expect((await jump("luanas_getaway_test", "street_3")).state.player).toMatchObject({
      money: 500, hp: 100, wanted: 0,
    });
    expect(room.studioTime).toBeNull();
    expect(await server.store.getMissionProgress("real-profile-fixture")).toEqual(normalProgress);
    expect(await server.store.getMissionProgress(user.id)).toEqual([]);
  } finally {
    socket?.close();
    await server.stop();
  }
}, 25000);


test("production-mode static and control routes never expose Mission Studio", async () => {
  const server=await createGameServer({ host:"127.0.0.1",port:0,databaseUrl:"",
    devMode:false,trustProxy:false,serveStatic:true,trafficCount:0 });
  try {
    for (const path of ["/missions.html","/mission-studio.js","/mission-studio.css","/mission-studio-copy.js"])
      expect((await fetch(server.url+path)).status).toBe(403);
    expect((await fetch(server.url+"/__mission-studio/catalog")).status).toBe(404);
  } finally { await server.stop(); }
});
