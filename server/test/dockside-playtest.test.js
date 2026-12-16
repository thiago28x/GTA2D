import { expect, test } from "bun:test";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { loadRegionMap } from "../world/map-loader.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import {
  DOCKSIDE_REGION, DOCKSIDE_MISSION, DOCKSIDE_OFFER, DOCKSIDE_MARINA_ID, DOCKSIDE_CAR_NAME,
  docksideLocations, withDocksideMarina,
} from "../../shared/dockside-playtest.js";

function receive(socket, match) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener("message", read);
      reject(new Error("Timed out waiting for Dockside game state"));
    }, 2500);
    function read({ data }) {
      const packet = JSON.parse(data);
      if (!match(packet)) return;
      clearTimeout(timer);
      socket.removeEventListener("message", read);
      resolve(packet);
    }
    socket.addEventListener("message", read);
  });
}

test("saved Vice Key landmarks give valid, dry Dockside playtest stops", () => {
  const source = loadRegionMap(DOCKSIDE_REGION);
  const map = withDocksideMarina(source);
  expect(source.objects.some(({ id }) => id === DOCKSIDE_MARINA_ID)).toBe(false);
  expect(map.objects.find(({ id }) => id === DOCKSIDE_MARINA_ID)).toMatchObject({ assetType: "house:redban" });
  const loc = docksideLocations(map);
  const { colliders, buildingAnchors } = buildIslandStaticLayout({ map });
  expect(buildingAnchors.find(({ id }) => id === DOCKSIDE_MARINA_ID)).toMatchObject({ archetype: "redbanMarina", signText: "REDBAN" });
  expect(loc.MARINA.radius).toBe(3.5);
  expect(loc.BAIT_SHOP.radius).toBe(3.5);
  for (const [name, { x, z }] of Object.entries(loc)) {
    expect(isOnLandOrBridge(x, z, 1.6, map), name).toBe(true);
    expect(colliders.filter((c) =>
      Math.abs(x - c.x) <= c.halfW + 0.4 && Math.abs(z - c.z) <= c.halfD + 0.4), name).toEqual([]);
  }
});

test("local playtest accepts Redban's text, retries a timeout, and pays once across reload", async () => {
  const store = createStore();
  const localDev = { docksidePlaytest: true, checkout: { branch: "test" }, reload: { inject: (html) => html } };
  const server = await createGameServer({ port: 0, host: "127.0.0.1", store, maxPlayers: 1, trafficCount: 0, localDev });
  const sockets = [];
  try {
    const endpoint = server.url + "/__dockside-playtest";
    const forbidden = await fetch(endpoint, { method: "POST", headers: { Origin: "https://example.com" } });
    expect(forbidden.status).toBe(404);
    const newProfile = await fetch(endpoint, { method: "POST" });
    expect(newProfile.status).toBe(200);
    const profile = await newProfile.json();
    expect(profile.user).toMatchObject({ isTest: true, onboarded: true });
    const reget = async () => (await fetch(endpoint, { method: "POST", headers: { Authorization: "Bearer " + profile.token } })).json();

    async function join() {
      const socket = new WebSocket(server.wsUrl + "?token=" + profile.token);
      sockets.push(socket);
      await new Promise((resolve) => socket.addEventListener("open", resolve, { once: true }));
      const welcome = receive(socket, (m) => m.type === S2C.WELCOME);
      send(socket, { type: C2S.JOIN, protocol: PROTOCOL_VERSION });
      return { socket, welcome: await welcome };
    }
    function send(socket, packet) { socket.send(JSON.stringify(packet)); }
    function next(socket, status, step) {
      return receive(socket, (m) => m.type === S2C.MISSION_STATE && m.run?.status === status
        && (step === undefined || m.run.stepIndex === step));
    }
    function accept(socket) {
      const got = next(socket, "active", 0);
      send(socket, { type: C2S.MISSION_ACTION, action: "accept_offer", missionId: DOCKSIDE_OFFER });
      return got;
    }
    async function seat(socket, vehicleId) {
      const entered = receive(socket, (m) => m.type === S2C.SNAPSHOT && m.self.vehicleId === vehicleId);
      send(socket, { type: C2S.VEHICLE_ENTER, vehicleId });
      await entered;
    }

    const { socket, welcome } = await join();
    expect(welcome.missions.offer).toEqual({ id: DOCKSIDE_OFFER, missionId: DOCKSIDE_MISSION });
    expect(welcome.missions.catalog).toHaveLength(1);
    expect(welcome.missions.catalog[0].briefing).toContain(DOCKSIDE_CAR_NAME);
    expect(welcome.missions.catalog[0].giver.portrait).toContain("redban");
    expect(welcome.vehicles).toHaveLength(1);
    const loc = docksideLocations(loadRegionMap(DOCKSIDE_REGION));
    expect(welcome.self.x).toBeCloseTo(loc.spawn.x);
    expect(welcome.self.z).toBeCloseTo(loc.spawn.z);
    const player = server.room.players.get(welcome.playerId);
    send(socket, { type: C2S.MISSION_ACTION, action: "accept_offer", missionId: "wrong-offer" });
    const accepted = await accept(socket);
    expect(accepted.run.remainingSec).toBeNull();
    expect(accepted.run.objective.label).toContain(DOCKSIDE_CAR_NAME);
    expect(accepted.run.objective.radius).toBe(3.5);
    await seat(socket, welcome.vehicles[0].n);
    const car = server.room.vehicles.get(welcome.vehicles[0].n);
    let nextState = next(socket, "active", 1);
    Object.assign(car, loc.MARINA);
    expect((await nextState).run.remainingSec).toBe(45);
    nextState = next(socket, "failed");
    player.missions.runner.run.elapsed = 45;
    expect((await nextState).money).toBe(welcome.money);

    const left = receive(socket, (m) => m.type === S2C.SNAPSHOT && !m.self.vehicleId);
    send(socket, { type: C2S.VEHICLE_EXIT });
    await left;
    await accept(socket);
    Object.assign(player, { x: car.x, z: car.z + 1 });
    await seat(socket, welcome.vehicles[0].n);
    nextState = next(socket, "active", 1);
    Object.assign(car, loc.MARINA);
    await nextState;
    nextState = next(socket, "succeeded");
    Object.assign(car, loc.BAIT_SHOP);
    expect((await nextState).money).toBe(welcome.money + 750);
    socket.close();
    expect((await reget()).user.id).toBe(profile.user.id);
    const reload = await join();
    expect(reload.welcome.missions).toMatchObject({ offer: null, money: welcome.money + 750, run: { status: "succeeded" } });
    send(reload.socket, { type: C2S.MISSION_ACTION, action: "accept_offer", missionId: DOCKSIDE_OFFER });
    await Bun.sleep(80);
    expect(store.ledger.size).toBe(1);
    expect(server.room.players.get(profile.user.id).missions.runner.run.status).toBe("succeeded");
  } finally {
    for (const socket of sockets) socket.close();
    await server.stop();
  }
}, 10000);

test("normal localhost server does not expose the isolated playtest bootstrap", async () => {
  const server = await createGameServer({ port: 0, host: "127.0.0.1", store: createStore(), trafficCount: 0 });
  try {
    const response = await fetch(server.url + "/__dockside-playtest", { method: "POST" });
    expect(response.status).toBe(404);
  } finally {
    await server.stop();
  }
});
