import { expect, test } from "bun:test";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { loadRegionMap } from "../world/map-loader.js";
import { buildIslandStaticLayout, getAssetApproxSize } from "../../shared/island-layout.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { npcPropertyForAssetType } from "../../buildings3d/recipes.js";
import { validateIslandMap } from "../../shared/island-map-schema.js";
import { resolveMapGround } from "../../shared/ground-resolver.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import { DOCKSIDE_CAR_ID, DOCKSIDE_MISSION, DOCKSIDE_OFFER, DOCKSIDE_REGION, docksideLocations } from "../../shared/dockside-playtest.js";
import {
  WAKE_UP_BROKE, WAKE_DEBT, WAKE_STEPS, WAKE_TRAILER_ID, WAKE_HOME_ID, WAKE_HOME_ASSET, WAKE_HOME_ROAD_ID, WAKE_CAR_ID, WAKE_CAR_PAINT, WAKE_VERSION, wakeUpBrokeLocations,
} from "../../shared/wake-up-broke.js";

function receive(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener("message", read);
      reject(new Error("Timed out waiting for Wake Up Broke state"));
    }, 4500);
    function read(event) {
      const value = JSON.parse(event.data);
      if (!predicate(value)) return;
      clearTimeout(timer);
      socket.removeEventListener("message", read);
      resolve(value);
    }
    socket.addEventListener("message", read);
  });
}

test("Wake Up Broke cast and signature car fit Jake’s blue stilt house and Redban Marina", () => {
  const map = loadRegionMap(DOCKSIDE_REGION);
  const { buildingAnchors, colliders } = buildIslandStaticLayout({ map });
  const home = buildingAnchors.find(({ id }) => id === WAKE_HOME_ID);
  expect(home?.category).toBe("stilt");
  expect(getAssetApproxSize(WAKE_HOME_ASSET, 606).platform?.stairs).toHaveLength(2);
  expect(map.roads.paths.find(({ id }) => id === WAKE_HOME_ROAD_ID)?.type).toBe("dirt");
  const placed = map.objects.filter((entry) => npcPropertyForAssetType(entry.assetType));
  expect(placed.map(({ id }) => id)).toEqual([WAKE_HOME_ID]);
  expect(npcPropertyForAssetType(WAKE_HOME_ASSET).ownerIds).toEqual(["jake-duval", "luana-caminos"]);
  expect(npcPropertyForAssetType("house:jake_blue_stilt")).toEqual(npcPropertyForAssetType(WAKE_HOME_ASSET));
  expect(npcPropertyForAssetType("house:detailed_coastal_stilt")).toBe(null);
  expect(validateIslandMap(map).ok).toBe(true);
  expect(validateIslandMap({...map, objects: [...map.objects, {...placed[0]}]}).ok).toBe(false);
  expect(validateIslandMap({...map, objects: [...map.objects, {...placed[0], id: "duplicate", assetType: "house:jake_blue_stilt", roadGen: "lane|residential"}]}).ok).toBe(false);
  expect(buildingAnchors.some(({ archetype }) => archetype === "redbanMarina")).toBe(true);
  const loc = wakeUpBrokeLocations(map);
  expect(Object.keys(loc.positions).sort()).toEqual(["bob-mechanic", "jake-duval", "luana-caminos", "redban", "travis-philips"]);
  const trailer = map.objects.find(({id}) => id === WAKE_TRAILER_ID);
  expect(trailer.name).toContain("Travis");
  expect(Math.hypot(loc.spawn.x-trailer.pos[0], loc.spawn.z-trailer.pos[2])).toBeLessThan(8);
  expect(loc.signatureCar).toMatchObject({ modelId: WAKE_CAR_ID, color: WAKE_CAR_PAINT });
  const { x, z, heading } = loc.signatureCar;
  const c = Math.cos(heading), s = Math.sin(heading);
  const ground = resolveMapGround(map);
  const fences = [...ground.fences, ...ground.authoredFences.flatMap((fence) => fence.segments)];
  const crossesParking = fences.some(({ a, b }) => {
    const count = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 10));
    for (let i = 0; i <= count; i++) {
      const dx = a[0] + (b[0] - a[0]) * i / count - x;
      const dz = a[1] + (b[1] - a[1]) * i / count - z;
      if (Math.abs(dx * c - dz * s) < 1.4 && Math.abs(dx * s + dz * c) < 2.6) return true;
    }
    return false;
  });
  expect(crossesParking).toBe(false);
  for (const [name, {x,z}] of Object.entries({ spawn: loc.spawn, signatureCar: loc.signatureCar, ...loc.positions })) {
    expect(isOnLandOrBridge(x, z, 1.6, map), name).toBe(true);
    expect(colliders.filter((c) =>
      Math.abs(x-c.x) <= c.halfW + 0.4 && Math.abs(z-c.z) <= c.halfD + 0.4), name).toEqual([]);
  }
});

test("saved story editor markers drive Wake NPCs and Dockside objectives", () => {
  const base = loadRegionMap(DOCKSIDE_REGION);
  const markers = {
    "wake.jake": { x: -210.83, z: -58.5 },
    "wake.crash": { x: -209.1, z: -28.3 },
    "wake.car": { x: -210.2, z: -64.9, heading: .6 },
    "wake.redban": { x: -205.5, z: -43.1 },
    "dockside.pickup": { x: -214.9, z: -33.5 },
    "dockside.drop": { x: -91.2, z: 10.3 },
  };
  const edited = validateIslandMap({ ...base, storyAnchors: markers });
  expect(edited.ok).toBe(true);
  expect(edited.map.storyAnchors).toEqual(markers);
  const wake = wakeUpBrokeLocations(edited.map);
  const dock = docksideLocations(edited.map);
  expect(wake.positions["jake-duval"]).toEqual(markers["wake.jake"]);
  expect(wake.crash).toEqual(markers["wake.crash"]);
  expect(wake.positions.redban).toEqual(markers["wake.redban"]);
  expect(wake.signatureCar).toMatchObject(markers["wake.car"]);
  expect(dock.MARINA).toMatchObject({ ...markers["dockside.pickup"], radius: 3.5 });
  expect(dock.BAIT_SHOP).toMatchObject({ ...markers["dockside.drop"], radius: 3.5 });
  expect(validateIslandMap({ ...base, storyAnchors: { "not_a_marker": { x: 0, z: 0 } } }).ok).toBe(false);
});


test("read-only review serves its authored Vice Key to both the game and browser and cannot save maps", async () => {
  const base = loadRegionMap(DOCKSIDE_REGION);
  const authored = { ...base, storyAnchors: { "wake.redban": { x: -200, z: -42 }, "wake.bob": { x: -201, z: -43 } } };
  const server = await createGameServer({
    host: "127.0.0.1", port: 0, store: createStore(), trafficCount: 0,
    localDev: { docksidePlaytest: true, wakeUpBroke: true, readOnlyMap: authored },
  });
  try {
    const src = await fetch(server.url + "/data/island-maps/vice-key-1.json");
    expect(src.status).toBe(200);
    expect(src.headers.get("Cache-Control")).toBe("no-store");
    expect((await src.json()).storyAnchors).toEqual(authored.storyAnchors);
    expect(server.room.docksidePlaytest.wakeUpBroke.positions.redban).toEqual(authored.storyAnchors["wake.redban"]);
    expect(server.room.docksidePlaytest.wakeUpBroke.positions["bob-mechanic"]).toEqual(authored.storyAnchors["wake.bob"]);
    const save = await fetch(server.url + "/__save-map/vice-key-1", {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    expect(save.status).toBe(403);
    expect(await save.text()).toContain("read_only_map");
  } finally {
    await server.stop();
  }
});

test("Wake intro leads to stealing and returning Jake's Caminbro, then independent Dockside", async () => {
  const theftId = "get_travis_a_car";
  const store = createStore();
  const server = await createGameServer({
    port: 0, host: "127.0.0.1", store, maxPlayers: 1, trafficCount: 0,
    cpuSoftCapPct: 101, cpuHardCapPct: 101,
    localDev: { docksidePlaytest: true, wakeUpBroke: true, checkout: { branch: "test" }, reload: { inject: html => html } },
  });
  const sockets = [];
  const send = (socket, payload) => socket.send(JSON.stringify(payload));
  try {
    const endpoint = server.url + "/__dockside-playtest";
    const res = await fetch(endpoint, { method: "POST" });
    expect(res.status).toBe(200);
    const profile = await res.json();
    expect(profile.wakeUpBroke).toBe(true);
    expect(profile.user.money).toBe(0);
    async function join(token = profile.token) {
      const socket = new WebSocket(server.wsUrl + "?token=" + token);
      sockets.push(socket);
      await new Promise((resolve, reject) => {
        socket.addEventListener("open", resolve, { once: true });
        socket.addEventListener("error", reject, { once: true });
      });
      const ready = receive(socket, (m) => m.type === S2C.WELCOME || m.type === S2C.ERROR);
      send(socket, { type: C2S.JOIN, protocol: PROTOCOL_VERSION });
      const welcome = await ready;
      if (welcome.type === S2C.ERROR) throw new Error(JSON.stringify(welcome));
      return { socket, welcome };
    }
    const me = () => server.room.players.get(profile.user.id);
    async function closeAndWait(socket, id = profile.user.id) {
      socket.close();
      for (let i = 0; i < 100 && server.room.players.has(id); i++) await Bun.sleep(20);
      expect(server.room.players.has(id)).toBe(false);
    }
    const missionState = (socket, match) => receive(socket, (m) => m.type === S2C.MISSION_STATE && match(m));
    const doAction = (socket, action, missionId) => send(socket, { type: C2S.MISSION_ACTION, action, missionId });
    const seat = async (socket, vehicle) => {
      Object.assign(me(), { x: vehicle.x, z: vehicle.z + 1 });
      const entered = receive(socket, (m) => m.type === S2C.SNAPSHOT && m.self.vehicleId === vehicle.netId);
      send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: vehicle.netId });
      await entered;
    };

    let { socket, welcome } = await join();
    const story = server.room.docksidePlaytest.wakeUpBroke;
    expect(welcome.self.x).toBeCloseTo(story.spawn.x);
    expect(welcome.self.z).toBeCloseTo(story.spawn.z, 1);
    expect(welcome.vehicles).toHaveLength(1);
    const signature = welcome.vehicles[0];
    expect(signature).toMatchObject({ model: WAKE_CAR_ID, color: WAKE_CAR_PAINT });
    expect(signature.engineLocked).toBeUndefined();
    expect(welcome.missions).toMatchObject({ money: 0, offer: null, run: {
      missionId: WAKE_UP_BROKE, status: "active", stepIndex: 0, stepCount: 1, remainingSec: null,
    } });
    doAction(socket, "accept_offer", DOCKSIDE_OFFER);
    await Bun.sleep(80);
    expect(me().missions.wake.index).toBe(0);
    expect(me().missions.runner.run).toBeNull();

    let got = missionState(socket, ({ run }) => run?.missionId === theftId && run.status === "active" && run.stepIndex === 0);
    doAction(socket, "finish_intro", WAKE_UP_BROKE);
    const theft = await got;
    expect(theft.wakeUpBroke).toMatchObject({ index: 1, completed: true });
    expect(theft.offer).toBeNull();
    expect(theft.run.objective).toMatchObject({ x: story.signatureCar.x, z: story.signatureCar.z });
    expect(theft.run.stepCount).toBe(2);
    expect(theft.run.objective.label).toMatch(/Caminbro/i);

    const car = server.room.vehicles.get(signature.n);
    Object.assign(me(), { x: car.x, z: car.z + 1 });
    await Bun.sleep(100);
    expect(me().missions.runner.run.stepIndex).toBe(0);
    expect(server.room.vehicles.getAllMeta().some((v) => v.model === DOCKSIDE_CAR_ID)).toBe(false);

    got = missionState(socket, ({ run }) => run?.missionId === theftId && run.stepIndex === 1);
    await seat(socket, car);
    const returnTrip = await got;
    expect(returnTrip.run.objective).toMatchObject({ x: story.returnCar.x, z: story.returnCar.z });
    expect(returnTrip.run.objective.label).toMatch(/Travis|trailer/i);
    expect(returnTrip.run.objective.label).not.toMatch(/Redban|Bob|marina/i);
    expect(returnTrip.offer).toBeNull();

    await closeAndWait(socket);
    ({ socket, welcome } = await join());
    expect(welcome.missions).toMatchObject({ offer: null, run: {
      missionId: theftId, status: "active", stepIndex: 1, objective: { x: story.returnCar.x, z: story.returnCar.z },
    } });
    expect(welcome.vehicles.some((vehicle) => vehicle.model === DOCKSIDE_CAR_ID)).toBe(false);
    const sameCar = server.room.vehicles.get(signature.n);
    if (!me().vehicleId) await seat(socket, sameCar);
    got = missionState(socket, ({ run, offer }) =>
      run?.missionId === theftId && run.status === "succeeded" && offer?.id === DOCKSIDE_OFFER);
    Object.assign(sameCar, { x: story.returnCar.x, z: story.returnCar.z });
    const complete = await got;
    expect(complete).toMatchObject({ money: 0, offer: { id: DOCKSIDE_OFFER, missionId: DOCKSIDE_MISSION } });
    expect(store.ledger.size).toBe(0);
    expect(await store.getMissionProgress(profile.user.id)).toEqual(expect.arrayContaining([
      { missionId: WAKE_UP_BROKE, status: "succeeded", progress: { version: WAKE_VERSION, stepIndex: WAKE_STEPS.length } },
      expect.objectContaining({ missionId: theftId, status: "succeeded" }),
    ]));

    if (me().vehicleId) {
      const out = receive(socket, (m) => m.type === S2C.SNAPSHOT && !m.self.vehicleId);
      send(socket, { type: C2S.VEHICLE_EXIT });
      await out;
    }
    const beforeOffer = { x: me().x, z: me().z };
    got = missionState(socket, ({ run }) => run?.missionId === DOCKSIDE_MISSION && run.status === "active");
    doAction(socket, "accept_offer", DOCKSIDE_OFFER);
    expect((await got).run).toMatchObject({ status: "active", stepIndex: 0, remainingSec: null });
    expect(Math.hypot(me().x - beforeOffer.x, me().z - beforeOffer.z)).toBeLessThan(2);
    const gulf = server.room.vehicles.getAllMeta().find(({ model }) => model === DOCKSIDE_CAR_ID);
    const deliveryCar = server.room.vehicles.get(gulf.n);
    await seat(socket, deliveryCar);
    got = missionState(socket, ({ run }) => run?.missionId === DOCKSIDE_MISSION && run.stepIndex === 1);
    Object.assign(deliveryCar, server.room.docksidePlaytest.MARINA);
    expect((await got).run.remainingSec).toBe(45);
    got = missionState(socket, ({ run, money }) =>
      run?.missionId === DOCKSIDE_MISSION && run.status === "succeeded" && money === 750);
    Object.assign(deliveryCar, server.room.docksidePlaytest.BAIT_SHOP);
    await got;
    expect(store.ledger.size).toBe(1);

    // A fresh playtest can't inherit Jake's car parked at Travis's trailer.
    await closeAndWait(socket);
    const fresh = await (await fetch(endpoint, { method: "POST" })).json();
    expect(fresh.user.id).not.toBe(profile.user.id);
    const replay = await join(fresh.token);
    expect(replay.welcome.missions.run).toMatchObject({ missionId: WAKE_UP_BROKE, status: "active", stepIndex: 0 });
    expect(replay.welcome.vehicles).toHaveLength(1);
    expect(replay.welcome.vehicles[0]).toMatchObject({ model: WAKE_CAR_ID, color: WAKE_CAR_PAINT });
    expect(replay.welcome.vehicles[0].x).toBeCloseTo(story.signatureCar.x);
    expect(replay.welcome.vehicles[0].z).toBeCloseTo(story.signatureCar.z);
  } finally {
    for (const socket of sockets) socket.close();
    await server.stop();
  }
}, 14000);
