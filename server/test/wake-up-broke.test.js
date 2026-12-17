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

test("Wake Up Broke requires the real Caminbro theft and marina handoff before paid Dockside", async () => {
  const store = createStore();
  const server = await createGameServer({
    port: 0, host: "127.0.0.1", store, maxPlayers: 1, trafficCount: 0,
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
      await new Promise((resolve) => socket.addEventListener("open", resolve, { once: true }));
      const ready = receive(socket, (m) => m.type === S2C.WELCOME);
      send(socket, { type: C2S.JOIN, protocol: PROTOCOL_VERSION });
      return { socket, welcome: await ready };
    }
    let { socket, welcome } = await join();
    const story = server.room.docksidePlaytest.wakeUpBroke;
    expect(welcome.self.x).toBeCloseTo(story.spawn.x);
    expect(welcome.self.z).toBeCloseTo(story.spawn.z, 1);
    expect(welcome.vehicles).toHaveLength(1);
    const signature = welcome.vehicles[0];

    expect(signature).toMatchObject({ model: WAKE_CAR_ID, color: WAKE_CAR_PAINT });
    expect(signature.engineLocked).toBeUndefined();
    expect(welcome.missions).toMatchObject({ money: 0, offer: null, run: {
      missionId: WAKE_UP_BROKE, status: "active", stepIndex: 0, stepCount: 3, remainingSec: null,
      objective: { kind: "take_car" },
    } });
    const me = () => server.room.players.get(profile.user.id);
    const callNpc = (npcId) => send(socket, { type: C2S.NPC_ACTION, action: "talk", npcId });
    send(socket, { type: C2S.MISSION_ACTION, action: "accept_offer", missionId: DOCKSIDE_OFFER });
    send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: signature.n });
    await Bun.sleep(100);
    expect(me().missions.wake.index).toBe(0);
    expect(me().missions.runner.run).toBeNull();
    const sig = server.room.vehicles.get(signature.n);
    Object.assign(me(), { x: sig.x, z: sig.z + 1 });
    const gettingIn = receive(socket, (m) => m.type === S2C.SNAPSHOT && m.self.vehicleId === signature.n);
    const stolen = receive(socket, (m) => m.type === S2C.MISSION_STATE && m.wakeUpBroke?.index === 1);
    send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: signature.n });
    await gettingIn;
    expect((await stolen).run.objective.npcId).toBe("redban");
    const gettingOut = receive(socket, (m) => m.type === S2C.SNAPSHOT && !m.self.vehicleId);
    send(socket, { type: C2S.VEHICLE_EXIT });
    await gettingOut;
    socket.close();

    ({ socket, welcome } = await join());
    expect(welcome.missions).toMatchObject({ money: 0, wakeUpBroke: { index: 1, completed: false }, run: {
      stepIndex: 1, objective: { npcId: "redban" },
    } });
    expect(welcome.vehicles.some((vehicle) => vehicle.model === DOCKSIDE_CAR_ID)).toBe(false);
    Object.assign(me(), story.positions.redban);
    const rejected = receive(socket, (m) => m.type === S2C.NPC_STATE && m.talk?.story && m.talk.npcId === "redban");
    callNpc("redban");
    expect((await rejected).talk.line).toContain("Where's the Caminbro");
    expect(me().missions.wake.index).toBe(1);
    const parked = [...server.room.vehicles.vehicles.values()].find((v) => v.modelId === WAKE_CAR_ID);
    Object.assign(parked, { x: story.positions.redban.x - 3, z: story.positions.redban.z + .4 });
    async function talk(index) {
      const npcId = WAKE_STEPS[index].npcId;
      const speech = receive(socket, (m) => m.type === S2C.NPC_STATE && m.talk?.story && m.talk.npcId === npcId && !m.talk.line.includes("Where's"));
      const progress = receive(socket, (m) => m.type === S2C.MISSION_STATE && m.wakeUpBroke?.index === index + 1);
      callNpc(npcId);
      return { talk: (await speech).talk, state: await progress };
    }
    const redban = await talk(1);
    expect(redban.talk.line).toContain("$2,500");
    expect(redban.state.wakeUpBroke).toMatchObject({ debtDue: WAKE_DEBT, completed: false });
    expect(redban.state.money).toBe(0);
    expect(redban.state.offer).toBeNull();
    Object.assign(me(), story.positions["bob-mechanic"]);
    const bob = await talk(2);
    expect(bob.talk.line).toContain("write-off");
    expect(bob.state).toMatchObject({
      money: 0, wakeUpBroke: { index: 3, completed: true, debtDue: WAKE_DEBT },
      run: { missionId: WAKE_UP_BROKE, status: "succeeded" },
      offer: { id: DOCKSIDE_OFFER, missionId: DOCKSIDE_MISSION },
    });
    expect(await store.getMissionProgress(profile.user.id)).toEqual([
      { missionId: WAKE_UP_BROKE, status: "succeeded", progress: { version: WAKE_VERSION, stepIndex: 3 } },
    ]);
    expect(me().crime.points).toBe(0);
    expect(store.ledger.size).toBe(0);
    expect(server.room.vehicles.getAllMeta().map((vehicle) => vehicle.model).sort()).toEqual([WAKE_CAR_ID, DOCKSIDE_CAR_ID].sort());
    const dockside = receive(socket, (m) => m.type === S2C.MISSION_STATE && m.run?.missionId === DOCKSIDE_MISSION);
    send(socket, { type: C2S.MISSION_ACTION, action: "accept_offer", missionId: DOCKSIDE_OFFER });
    expect((await dockside).run).toMatchObject({ status: "active", stepIndex: 0, remainingSec: null });
    const vehicle = server.room.vehicles.getAllMeta().find((info) => info.model === DOCKSIDE_CAR_ID);
    const car = server.room.vehicles.get(vehicle.n);
    Object.assign(me(), { x: car.x, z: car.z + 1 });
    const entered = receive(socket, (m) => m.type === S2C.SNAPSHOT && m.self.vehicleId === vehicle.n);
    send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: vehicle.n });
    await entered;
    const delivery = receive(socket, (m) => m.type === S2C.MISSION_STATE && m.run?.stepIndex === 1);
    Object.assign(car, server.room.docksidePlaytest.MARINA);
    expect((await delivery).run.remainingSec).toBe(45);
    const payout = receive(socket, (m) => m.type === S2C.MISSION_STATE && m.run?.status === "succeeded");
    Object.assign(car, server.room.docksidePlaytest.BAIT_SHOP);
    expect((await payout).money).toBe(750);
    expect(store.ledger.size).toBe(1);

    // A new profile reusing the vacated room needs a fresh theft, not the
    // Caminbro left at Redban Marina by the previous profile.
    socket.close();
    await Bun.sleep(130);
    const fresh = await (await fetch(endpoint, { method: "POST" })).json();
    expect(fresh.user.id).not.toBe(profile.user.id);
    const replay = await join(fresh.token);
    expect(replay.welcome.missions.run.objective.kind).toBe("take_car");
    expect(replay.welcome.vehicles).toHaveLength(1);
    expect(replay.welcome.vehicles[0]).toMatchObject({ model: WAKE_CAR_ID, color: WAKE_CAR_PAINT });
    expect(replay.welcome.vehicles[0].x).toBeCloseTo(story.signatureCar.x);
    expect(replay.welcome.vehicles[0].z).toBeCloseTo(story.signatureCar.z);
  } finally {
    for (const socket of sockets) socket.close();
    await server.stop();
  }
}, 14000);
