import { expect, test } from "bun:test";
import {clearRoadApproach} from "./map-reachability.js";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { loadRegionMap } from "../world/map-loader.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { roadFurnitureColliders } from "../../shared/road-furniture.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import {
  DOCKSIDE_REGION, DOCKSIDE_MISSION, DOCKSIDE_OFFER, DOCKSIDE_CAR_NAME, DOCKSIDE_CAR_ID,
  docksideLocations, soleDocksideMarina, docksideMarinaPoint,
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
  const map = loadRegionMap(DOCKSIDE_REGION);
  const saved = soleDocksideMarina(map);
  expect(saved).toMatchObject({ assetType:"house:redban" });
  const loc = docksideLocations(map);
  const { colliders, buildingAnchors } = buildIslandStaticLayout({ map });
  expect(buildingAnchors.find(({ id }) => id === saved.id)).toMatchObject({ archetype: "redbanMarina", signText: "REDBAN" });
  expect(loc.MARINA.radius).toBe(3.5);
  expect(loc.BAIT_SHOP.radius).toBe(3.5);
  const radius = getVehicleSpec(DOCKSIDE_CAR_ID).radius;
  expect(clearRoadApproach(map,[loc.BAIT_SHOP.x,loc.BAIT_SHOP.z],colliders.concat(roadFurnitureColliders(map)),radius)).not.toBeNull();
  for (const [name, { x, z }] of Object.entries(loc)) {
    expect(isOnLandOrBridge(x, z, 1.6, map), name).toBe(true);
    expect(colliders.filter((c) =>
      Math.abs(x - c.x) <= c.halfW + 0.4 && Math.abs(z - c.z) <= c.halfD + 0.4), name).toEqual([]);
  }
});


test("Dockside respects a relocated marina or explicit pins, never the old synthetic lot", () => {
  const base = loadRegionMap(DOCKSIDE_REGION);
  const old = soleDocksideMarina(base);
  const moved = { ...old, id: "placed-by-editor", pos: [-23, 0, -37], rotY: -Math.PI / 2 };
  const others = base.objects.filter(({ id }) => id !== old.id);
  const movedOnly = { ...base, objects: [...others, moved] };
  const resolved = docksideMarinaPoint(movedOnly, "wake.redban", 6.2, 0.2);
  expect(resolved.x).toBeCloseTo(-23.2);
  expect(resolved.z).toBeCloseTo(-30.8);
  expect(movedOnly.objects.filter(({ assetType }) => assetType === "house:redban").map(({ id }) => id)).toEqual(["placed-by-editor"]);

  const missing = { ...base, objects: others };
  const duplicate = { ...base, objects: [...others, old, moved] };
  expect(() => docksideLocations(missing)).toThrow("saved pin or exactly one Redban Marina");
  expect(() => docksideLocations(duplicate)).toThrow("saved pin or exactly one Redban Marina");
  const partial = { ...duplicate, storyAnchors: { "wake.redban": { x: -25, z: -33 } } };
  expect(docksideLocations(partial, { allowUnplaced: true }).meet).toEqual({ x: -25, z: -33 });
  expect(docksideLocations(partial, { allowUnplaced: true }).car).toBeUndefined();

  const pins = { "wake.redban": { x: -25, z: -33 }, "dockside.car": { x: -26, z: -32, heading: .4 },
    "dockside.pickup": { x: -25, z: -30 }, "dockside.spawn": { x: -27, z: -32, heading: .5 },
    "dockside.drop": { x: -29, z: -28 } };
  for (const map of [movedOnly, duplicate, missing]) {
    const playtest = docksideLocations({ ...map, storyAnchors: pins });
    expect(playtest.meet).toEqual(pins["wake.redban"]);
    expect(playtest.car).toMatchObject(pins["dockside.car"]);
    expect(playtest.spawn).toEqual(pins["dockside.spawn"]);
    expect(playtest.MARINA).toMatchObject(pins["dockside.pickup"]);
    expect(playtest.BAIT_SHOP).toMatchObject(pins["dockside.drop"]);
  }
});

test("relocated marina defaults to a dry Dockside pickup, without rewriting an authored pin", () => {
  const base = loadRegionMap(DOCKSIDE_REGION);
  const marina = soleDocksideMarina(base);
  const map = {
    ...base,
    objects: base.objects.map((entry) => entry === marina
      ? { ...entry, id: "placed-by-editor", pos: [-23, 0, -37], rotY: -2.77 }
      : entry),
  };
  const wet = { x: -40.7984, z: -40.2599 };
  expect(isOnLandOrBridge(wet.x, wet.z, 0, map)).toBe(false);
  const fallback = docksideLocations(map).MARINA;
  expect(isOnLandOrBridge(fallback.x, fallback.z, 0, map)).toBe(true);
  expect(Math.hypot(fallback.x + 205, fallback.z + 49)).toBeGreaterThan(50);
  const explicit = docksideLocations({ ...map, storyAnchors: { "dockside.pickup": wet } }).MARINA;
  expect(explicit).toMatchObject(wet);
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

    async function join(token = profile.token) {
      const socket = new WebSocket(server.wsUrl + "?token=" + token);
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

    let { socket, welcome } = await join();
    expect(welcome.missions.offer).toEqual({ id: DOCKSIDE_OFFER, missionId: DOCKSIDE_MISSION });
    expect(welcome.missions.catalog).toHaveLength(1);
    // Copy is authored and may change; the offer must identify the actual job and reward.
    expect(welcome.missions.catalog[0].briefing).toContain("Redban Marina");
    expect(welcome.missions.catalog[0].briefing).toContain("$750");
    expect(welcome.missions.catalog[0].giver.portrait).toContain("redban");
    expect(welcome.vehicles).toHaveLength(1);
    const loc = docksideLocations(loadRegionMap(DOCKSIDE_REGION));
    expect(welcome.self.x).toBeCloseTo(loc.spawn.x);
    expect(welcome.self.z).toBeCloseTo(loc.spawn.z);
    let player = server.room.players.get(welcome.playerId);
    send(socket, { type: C2S.MISSION_ACTION, action: "accept_offer", missionId: "wrong-offer" });
    const accepted = await accept(socket);
    expect(accepted.run.remainingSec).toBeNull();
    expect(accepted.run.objective.label).toContain("Talk to Redban");
    expect(accepted.run.objective.kind).toBe("talk");
    const car = server.room.vehicles.get(welcome.vehicles[0].n);
    expect(car.modelId).toBe("cargoVan");
    const runState = () => player.missions.runner.run;
    async function meetRedban() {
      Object.assign(player, { x: loc.REDBAN_MEET.x, z: loc.REDBAN_MEET.z });
      for (let i = 0; i < 8 && runState().stepIndex === 0; i++) {
        server.room.step(0.05);
        if (runState().dockside) runState().dockside.phaseStartedAt -= 10000;
      }
      expect(runState().stepIndex).toBe(1);
    }
    let limit;
    async function loadVan() {
      await seat(socket, welcome.vehicles[0].n);
      server.room.step(0.05);
      expect(runState().stepIndex).toBe(2);
      Object.assign(car, { ...loc.MARINA_LOAD, speed: 0 });
      for (let i = 0; i < 14; i++) server.room.step(0.05);
      expect(runState().dockside.phase).toBe("loading");
      runState().dockside.phaseStartedAt -= 20000;
      const nextState = next(socket, "active", 3);
      server.room.step(0.05);
      limit = (await nextState).run.remainingSec;
      expect(limit).toBe(runState().mission.steps[3].modifiers.timeLimitSec);
    }
    await meetRedban();
    await loadVan();
    let nextState;
    // A plain reload during delivery keeps the same run, keeps ticking,
    // and never relocates an in-use Gulf to the marina.
    car.x += 1.25;
    const deliveryCarX = car.x;
    socket.close();
    await Bun.sleep(1150);
    const midRun = await join();
    socket = midRun.socket;
    player = server.room.players.get(welcome.playerId);
    expect(midRun.welcome.missions.run).toMatchObject({ status: "active", stepIndex: 3 });
    expect(midRun.welcome.missions.run.remainingSec).toBeLessThan(limit);
    expect(midRun.welcome.vehicles[0].n).toBe(welcome.vehicles[0].n);
    expect(midRun.welcome.vehicles[0].x).toBeCloseTo(deliveryCarX);
    nextState = next(socket, "failed");
    player.missions.runner.run.elapsed = limit;
    expect((await nextState).money).toBe(welcome.money);

    await accept(socket);
    await meetRedban();
    Object.assign(player, { x: car.x, z: car.z + 1 });
    await loadVan();
    nextState = next(socket, "succeeded");
    // Reaching the bay with an active ambush cannot award the job.
    Object.assign(car, { ...loc.BAIT_SHOP, speed: 0 });
    server.room.step(.05);
    expect(runState().dockside.phase).toBe("waiting");
    const chase = runState().docksideChase;
    expect(chase.phase).toBe("chasing");
    for (let i=0;i<100 && !chase.kills;i++) server.room.step(.05);
    expect(chase.travisShots).toBeGreaterThan(0);
    expect(chase.kills).toBeGreaterThan(0);
    expect(chase.cargo).toBeLessThan(100);
    expect(car.damage.hp).toBeLessThan(car.damage.maxHp);
    // Resume the resolved checkpoint to isolate unloading and first-clear receipts.
    chase.phase = "cleared";
    chase.bikers.length = 0;
    server.room.step(0.05);
    runState().dockside.phaseStartedAt -= 5000;
    server.room.step(0.05);
    expect((await nextState).money).toBe(welcome.money + 750);
    socket.close();
    expect((await reget()).user.id).toBe(profile.user.id);
    const reload = await join();
    expect(reload.welcome.missions).toMatchObject({ offer: null, money: welcome.money + 750, run: { status: "succeeded" } });
    expect(reload.welcome.vehicles).toHaveLength(1);
    expect(reload.welcome.vehicles[0].x).toBeCloseTo(loc.car.x);
    expect(reload.welcome.vehicles[0].z).toBeCloseTo(loc.car.z);
    expect(reload.welcome.self.x).toBeCloseTo(loc.spawn.x);
    expect(reload.welcome.self.z).toBeCloseTo(loc.spawn.z);
    send(reload.socket, { type: C2S.MISSION_ACTION, action: "accept_offer", missionId: DOCKSIDE_OFFER });
    await Bun.sleep(80);
    expect(store.ledger.size).toBe(1);
    expect(server.room.players.get(profile.user.id).missions.runner.run.status).toBe("succeeded");

    // A fresh tab gets a private run even if the completed profile is still open.
    const response = await fetch(endpoint, { method: "POST" });
    const replay = await response.json();
    expect(replay.user.id).not.toBe(profile.user.id);
    const another = await join(replay.token);
    expect(another.welcome.missions).toMatchObject({ offer: { id: DOCKSIDE_OFFER }, run: null, money: welcome.money });
    expect(another.welcome.vehicles).toHaveLength(1);
    expect(another.welcome.vehicles[0].x).toBeCloseTo(loc.car.x);
    expect(another.welcome.vehicles[0].z).toBeCloseTo(loc.car.z);
    expect(store.ledger.size).toBe(1);

    // If a different attempt has queued a respawn, resetting the parking
    // space cancels the old timer so it cannot create a duplicate later.
    const carSpec = loc.car;
    const restored = server.room.vehicles.get(reload.welcome.vehicles[0].n);
    server.room.vehicles.destroyVehicle(restored, 1, server.room.players);
    expect(server.room.vehicles.pendingRespawns).toHaveLength(1);
    const recovering = await join();
    expect(recovering.welcome.vehicles).toHaveLength(1);
    expect(server.room.vehicles.pendingRespawns).toHaveLength(0);
    expect(recovering.welcome.vehicles[0].x).toBeCloseTo(carSpec.x);
    expect(store.ledger.size).toBe(1);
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
