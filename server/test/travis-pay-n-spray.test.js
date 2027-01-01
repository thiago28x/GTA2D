import { expect, test } from "bun:test";
import { mkdtemp, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import catalog from "../../data/missions/story-workshop.json" with { type: "json" };
import { C2S, PROTOCOL_VERSION, S2C } from "../../shared/protocol.js";
import {
  DOCKSIDE_CAR_ID, DOCKSIDE_MISSION, DOCKSIDE_OFFER, DOCKSIDE_REGION,
} from "../../shared/dockside-playtest.js";
import {
  TRAVIS_CAR_MISSION, WAKE_CAR_ID, WAKE_CAR_PAINT, WAKE_TRAILER_ID, WAKE_UP_BROKE, wakeUpBrokeLocations,
} from "../../shared/wake-up-broke.js";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { loadRegionMap } from "../world/map-loader.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { roadFurnitureColliders } from "../../shared/road-furniture.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";
import {
  PAY_N_SPRAY_ID, TRAVIS_MOTORHOME_ASSET, REDBAN_HANDOFF_DELAY_MS,
  withTravisOpeningAssets, travisOpeningLocations,
} from "../../shared/travis-opening-layout.js";

const CHOSEN = "#f063b8";
const send = (socket, packet) => socket.send(JSON.stringify(packet));

function receive(socket, match, label, ms = 6500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener("message", listener);
      reject(new Error("Timed out waiting for " + label));
    }, ms);
    function listener({ data }) {
      const packet = JSON.parse(data);
      if (!match(packet)) return;
      clearTimeout(timer);
      socket.removeEventListener("message", listener);
      resolve(packet);
    }
    socket.addEventListener("message", listener);
  });
}

async function until(match, label, ms = 6500) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const found = match();
    if (found) return found;
    await Bun.sleep(25);
  }
  throw new Error("Timed out waiting for " + label);
}

test("the remote garage has a clear road approach and can physically accept the full Caminbro", () => {
  const base = loadRegionMap(DOCKSIDE_REGION);
  const originalObjects = JSON.stringify(base.objects);
  const snapshot = withTravisOpeningAssets(base);
  const props = travisOpeningLocations(snapshot);
  const wake = wakeUpBrokeLocations(snapshot);
  const roads = buildIslandStaticLayout({ map: snapshot }).colliders.concat(roadFurnitureColliders(snapshot));
  const truckRadius = getVehicleSpec(WAKE_CAR_ID).radius;
  const legal = ({ x, z }) => canMoveTo(x, z, roads, truckRadius, 1.5, snapshot);
  expect(JSON.stringify(base.objects)).toBe(originalObjects);
  expect(snapshot.objects.find(({ id }) => id === WAKE_TRAILER_ID)?.assetType).toBe(TRAVIS_MOTORHOME_ASSET);
  expect(snapshot.objects.filter(({ id }) => id === PAY_N_SPRAY_ID)).toHaveLength(1);
  expect(withTravisOpeningAssets(snapshot).objects.filter(({ id }) => id === PAY_N_SPRAY_ID)).toHaveLength(1);
  expect(Math.hypot(props.PAY_N_SPRAY.x - wake.returnCar.x, props.PAY_N_SPRAY.z - wake.returnCar.z)).toBeGreaterThan(40);
  expect(legal(props.PAY_N_SPRAY)).toBe(true);
  expect(legal(wake.returnCar)).toBe(true);
  expect(props.escape.length).toBeGreaterThan(1);
  expect(props.escape.every(legal)).toBe(true);
  const { apron, bay } = props.garage;
  for (let i = 0; i <= 15; i++) {
    const t = i / 15;
    expect(legal({ x: apron.x + (bay.x - apron.x) * t, z: apron.z + (bay.z - apron.z) * t })).toBe(true);
  }
});

test("Travis Workshop card describes the authoritative theft, respray, return and handoff order", () => {
  const carJob = catalog.missions.find(({ id }) => id === TRAVIS_CAR_MISSION);
  expect(carJob.version).toBe(2);
  expect(carJob.requires).toContain(WAKE_UP_BROKE);
  expect(carJob.reward.cash).toBe(0);
  expect(carJob.steps.map(({ id, anchor }) => [id, anchor])).toEqual([
    ["take", "JAKE_BLUE_STILT"], ["spray", "PAY_N_SPRAY"], ["return", "TRAVIS_TRAILER"], ["handoff", "TRAVIS_HANDOFF"],
  ]);
  expect(carJob.steps[0]).toMatchObject({ vehicleModel: WAKE_CAR_ID, vehiclePaint: WAKE_CAR_PAINT });
  expect(carJob.steps[2]).toMatchObject({ vehicleModel: WAKE_CAR_ID });
  expect(carJob.steps[2].vehiclePaint).toBeUndefined();
  expect(catalog.missions.find(({ id }) => id === DOCKSIDE_MISSION).requires).toContain(TRAVIS_CAR_MISSION);
});

// Route legs are placed by the fixture. Garage, paint, forced exit, actor
// departure, persistent delay and phone/settlement use the real server ticks.
test("only Jake's car can be repainted and handed off; Redban's offer survives the offline delay", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gta2d-travis-spray-"));
  const path = join(dir, "catalog.json");
  const store = createStore(), sockets = [], phases = [], paints = new Map();
  let server, socket;
  try {
    await writeFile(path, JSON.stringify(catalog));
    server = await createGameServer({
      host: "127.0.0.1", port: 0, store, devMode: true, trustProxy: false, trafficCount: 0, maxPlayers: 1,
      cpuSoftCapPct: 101, cpuHardCapPct: 101,
      localDev: { docksidePlaytest: true, wakeUpBroke: true, storyWorkshopPath: path, checkout: { branch: "test" }, reload: { inject: (html) => html } },
    });
    const profile = await (await fetch(server.url + "/__dockside-playtest", { method: "POST" })).json();
    const { room } = server, playerId = profile.user.id;
    const player = () => room.players.get(playerId);
    const state = () => room.missions.view(player());
    const vehicle = (model) => {
      const found = room.vehicles.getAllMeta().find(({ model: foundModel }) => foundModel === model);
      return found ? room.vehicles.get(found.n) : null;
    };
    const records = () => store.getMissionProgress(playerId);
    const unpaidOffer = () => state().offer == null;
    const watchedPhase = (phase) => phases.find((entry) => entry.phase === phase);
    const action = (action, missionId) => send(socket, { type: C2S.MISSION_ACTION, action, missionId });
    const setPose = (car, point) => Object.assign(car, { x: point.x, z: point.z, speed: 0,
      ...(Number.isFinite(point.heading) ? { heading: point.heading } : {}),
    });

    async function connect() {
      const newSocket = new WebSocket(server.wsUrl + "?token=" + profile.token);
      sockets.push(newSocket);
      newSocket.addEventListener("message", ({ data }) => {
        const packet = JSON.parse(data);
        if (packet.type === S2C.VEHICLE_META || packet.type === S2C.WELCOME) {
          for (const meta of packet.vehicles ?? []) paints.set(meta.n, meta.color);
        }
        const scene = packet.type === S2C.MISSION_STATE ? packet.travisScene : packet.missions?.travisScene;
        if (scene?.phase && phases.at(-1)?.phase !== scene.phase) phases.push(scene);
      });
      const welcome = receive(newSocket, (p) => p.type === S2C.WELCOME || p.type === S2C.ERROR, "playtest welcome");
      await new Promise((resolve, reject) => {
        newSocket.addEventListener("open", resolve, { once: true });
        newSocket.addEventListener("error", reject, { once: true });
      });
      send(newSocket, { type: C2S.JOIN, protocol: PROTOCOL_VERSION });
      socket = newSocket;
      const message = await welcome;
      expect(message.type).toBe(S2C.WELCOME);
      return message;
    }
    async function close() {
      socket.close();
      await until(() => !player(), "save and disconnect");
    }
    async function seat(car) {
      Object.assign(player(), { x: car.x, z: car.z + 1 });
      const sat = receive(socket, (p) => p.type === S2C.SNAPSHOT && p.self.vehicleId === car.netId, "enter car");
      send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: car.netId });
      await sat;
    }
    async function exit() {
      if (!player().vehicleId) return;
      const left = receive(socket, (p) => p.type === S2C.SNAPSHOT && !p.self.vehicleId, "leave car");
      send(socket, { type: C2S.VEHICLE_EXIT });
      await left;
    }
    const getStep = (index, missionId = TRAVIS_CAR_MISSION) => until(() => {
      const run = state().run;
      return run?.missionId === missionId && run.status === "active" && run.stepIndex === index ? run : null;
    }, missionId + " step " + index);

    const initial = await connect();
    expect(initial.missions.run).toMatchObject({ missionId: WAKE_UP_BROKE, status: "active" });
    expect(initial.missions.offer).toBeNull();
    action("finish_intro", WAKE_UP_BROKE);
    const take = (await getStep(0)).objective;
    expect(take).toMatchObject({ mode: "foot", kind: "reach_zone" });
    const yellow = vehicle(WAKE_CAR_ID);
    const id = yellow.netId;
    expect(yellow.colorHex).toBe(WAKE_CAR_PAINT);
    // Even a lookalike of the right model and paint is not Jake's leased car.
    const dummy = room.vehicles.spawnVehicle({ modelId: WAKE_CAR_ID, colorHex: WAKE_CAR_PAINT, x: take.x, z: take.z + 18, tick: room.tickCount });
    await seat(dummy);
    setPose(dummy, take);
    await Bun.sleep(120);
    expect(state().run.stepIndex).toBe(0);
    await exit();
    room.vehicles.removeVehicle(dummy.netId);

    await seat(yellow);
    const spray = (await getStep(1)).objective;
    const trailer = room.docksidePlaytest.wakeUpBroke.returnCar;
    expect(Math.hypot(spray.x - trailer.x, spray.z - trailer.z)).toBeGreaterThan(40);
    setPose(yellow, trailer);
    action("accept_offer", DOCKSIDE_OFFER);
    await Bun.sleep(120);
    expect(state().run.stepIndex).toBe(1);
    expect(unpaidOffer()).toBe(true);
    expect(yellow.colorHex).toBe(WAKE_CAR_PAINT);

    await exit();
    const pretendedBlue = room.vehicles.spawnVehicle({ modelId: WAKE_CAR_ID, colorHex: CHOSEN, x: spray.x, z: spray.z + 20, tick: room.tickCount });
    await seat(pretendedBlue);
    setPose(pretendedBlue, spray);
    await Bun.sleep(120);
    expect(state().run.stepIndex).toBe(1);
    expect(phases).toHaveLength(0);
    await exit();
    room.vehicles.removeVehicle(pretendedBlue.netId);
    await seat(yellow);

    setPose(yellow, spray);
    const quoted = receive(socket, p => p.type === S2C.RESPRAY_RESULT && p.phase === "quote", "story paint quote");
    send(socket, { type: C2S.RESPRAY_QUOTE });
    const { quoteId } = await quoted;
    expect(await quoted).toMatchObject({ ok: true, price: 0, story: true, vehicleId: id });
    expect(phases).toHaveLength(0);
    const confirmed = receive(socket, p => p.type === S2C.RESPRAY_RESULT && p.phase === "confirm", "story paint confirmation");
    send(socket, { type: C2S.RESPRAY_CONFIRM, quoteId, paintId: "pink" });
    const respray = await confirmed;
    expect(respray).toMatchObject({ ok: true, price: 0, color: CHOSEN, vehicleId: id,
      sms: { sender: "Travis", text: "this guy owes me a favor, paint job is already paid" } });
    expect(state().respraySms.id).toBe(respray.sms.id);
    await until(() => watchedPhase("spray_enter"), "garage door opens");
    await until(() => watchedPhase("spray_closed"), "garage door closes");
    await until(() => watchedPhase("spray_exit"), "garage door reopens");
    const back = (await getStep(2)).objective;
    expect(phases.slice(0, 3).map(({ phase }) => phase)).toEqual(["spray_enter", "spray_closed", "spray_exit"]);
    expect(room.vehicles.get(id)?.colorHex).toBe(CHOSEN);
    await until(() => paints.get(id) === CHOSEN, "selected paint metadata on the same network car");
    expect(player().vehicleId).toBe(id);
    expect(unpaidOffer()).toBe(true);
    expect(vehicle(DOCKSIDE_CAR_ID)).toBeNull();

    setPose(yellow, back);
    const speaking = await until(() => watchedPhase("travis_enter"), "Travis takes over after dismount");
    expect(speaking).toMatchObject({ vehicleId: id, speaker: { npcId: "travis-philips" } });
    expect(speaking.line).toMatch(/deliver(?:ing)? the stuff/i);
    expect(player().vehicleId).toBeNull();
    expect(room.vehicles.get(id)?.colorHex).toBe(CHOSEN);
    action("accept_offer", DOCKSIDE_OFFER);
    send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: id });
    const driveOff = await until(() => watchedPhase("travis_depart"), "Travis starts driving the car away");
    expect(driveOff.vehicleId).toBe(id);
    expect(room.vehicles.get(id).storyNpcDriver).toBe("travis-philips");
    expect(player().vehicleId).toBeNull();
    expect(unpaidOffer()).toBe(true);
    await until(() => state().catalog.some(({ id, completed }) => id === TRAVIS_CAR_MISSION && completed), "settled Travis handoff", 10000);
    expect(state().money).toBe(0);
    expect(store.ledger.size).toBe(0);
    expect(unpaidOffer()).toBe(true);
    expect(player().vehicleId).toBeNull();

    const reaction = state().storyReaction;
    expect(reaction).toMatchObject({ speaker: { npcId: "luana-caminos" } });
    const receipt = (await records()).find(({ missionId }) => missionId === TRAVIS_CAR_MISSION);
    expect(receipt).toMatchObject({ status: "succeeded", progress: { cash: 0 } });
    expect(receipt.progress.docksideAfter).toBeGreaterThan(Date.now());
    expect(receipt.progress.docksideAfter).toBeGreaterThanOrEqual(reaction.startedAt + reaction.durationMs);

    // Reconnect before and after the phone delay; never replay the handoff.
    await close();
    const early = await connect();
    expect(early.missions.offer).toBeNull();
    expect(early.missions.catalog.some(({ id, completed }) => id === TRAVIS_CAR_MISSION && completed)).toBe(true);
    await close();
    await Bun.sleep(REDBAN_HANDOFF_DELAY_MS + 200);
    const late = await connect();
    expect(late.missions.offer).toMatchObject({ id: DOCKSIDE_OFFER, missionId: DOCKSIDE_MISSION });
    expect(late.vehicles.some(({ n }) => n === id)).toBe(false);
    expect(late.missions.travisScene).toBeFalsy();
    expect((await records()).filter(({ missionId }) => missionId === TRAVIS_CAR_MISSION)).toHaveLength(1);
    action("finish_intro", WAKE_UP_BROKE);
    await Bun.sleep(80);
    expect(state().offer.id).toBe(DOCKSIDE_OFFER);

    action("accept_offer", DOCKSIDE_OFFER);
    const meet = (await getStep(0, DOCKSIDE_MISSION)).objective;
    Object.assign(player(), { x:meet.x, z:meet.z });
    for(let i=0;i<8&&player().missions.runner.run.stepIndex===0;i++){
      room.step(.05);
      if(player().missions.runner.run.dockside) player().missions.runner.run.dockside.phaseStartedAt -= 10000;
    }
    const pickup = (await getStep(1, DOCKSIDE_MISSION)).objective;
    const gulf = vehicle(DOCKSIDE_CAR_ID);
    await seat(gulf);
    setPose(gulf, pickup);
    const load = (await getStep(2, DOCKSIDE_MISSION)).objective;
    setPose(gulf,load);
    await until(()=>player().missions.runner.run.dockside?.phase==="loading", "load parcel");
    player().missions.runner.run.dockside.phaseStartedAt -= 20000;
    const delivery = (await getStep(3, DOCKSIDE_MISSION)).objective;
    player().missions.runner.run.docksideChase.phase = "cleared";
    setPose(gulf, delivery);
    await until(() => state().catalog.some(({ id, completed }) => id === DOCKSIDE_MISSION && completed), "separate Dockside payout");
    expect(state().money).toBe(750);
    expect(store.ledger.size).toBe(1);
    await close();
    await connect();
    action("accept_offer", DOCKSIDE_OFFER);
    await Bun.sleep(90);
    expect(state().money).toBe(750);
    expect(store.ledger.size).toBe(1);
  } finally {
    for (const open of sockets) open.close();
    if (server) await server.stop();
    await unlink(path).catch(() => {});
    await rmdir(dir);
  }
}, 34000);
