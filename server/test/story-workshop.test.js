import { expect, test } from "bun:test";
import { mkdtemp, readFile, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import catalogSeed from "../../data/missions/story-workshop.json" with { type: "json" };
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import { DOCKSIDE_CAR_ID, DOCKSIDE_MISSION, DOCKSIDE_OFFER } from "../../shared/dockside-playtest.js";
import { WAKE_STEPS, WAKE_UP_BROKE, WAKE_VERSION } from "../../shared/wake-up-broke.js";
import { materializeWorkshop, missionOfferId, validateWorkshop, workshopMeta } from "../../shared/story-workshop.js";
import { studioVehicles } from "../services/studio-vehicles.js";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import { MissionService } from "../services/mission-service.js";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { loadRegionMap } from "../world/map-loader.js";
import { martaLocations } from "../../shared/marta-locations.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { getRoadLayout, roadFurnitureColliders } from "../../shared/road-furniture.js";
import { MissionNav } from "../../game3d/mission-nav.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";
import { interiorRoom } from "../../shared/interiors.js";

const MARTA = "martas_check_in";
const OFFER = missionOfferId(materializeWorkshop(catalogSeed).find(({ id }) => id === MARTA));
const findMarta = (catalog) => catalog.missions.find(({ id }) => id === MARTA);
const copy = () => structuredClone(catalogSeed);
const localDev = (storyWorkshopPath) => ({
  docksidePlaytest: true,
  wakeUpBroke: true,
  storyWorkshopPath,
  checkout: { branch: "test" },
  reload: { inject: (html) => html },
});

function send(socket, message) {
  socket.send(JSON.stringify(message));
}

function receive(socket, match, name, ms = 4500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener("message", read);
      reject(new Error("Timed out waiting for " + name));
    }, ms);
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

async function waitUntil(condition, name) {
  for (let i = 0; i < 100; i++) {
    if (condition()) return;
    await Bun.sleep(20);
  }
  throw new Error("Timed out waiting for " + name);
}

async function withCatalog(check) {
  const dir = await mkdtemp(join(tmpdir(), "gta2d-story-workshop-"));
  const path = join(dir, "catalog.json");
  try {
    await writeFile(path, JSON.stringify(catalogSeed));
    await check(path);
  } finally {
    await unlink(path);
    await rmdir(dir);
  }
}

function boot(options = {}) {
  return createGameServer({
    host: "127.0.0.1", port: 0, store: createStore(), maxPlayers: 1, trafficCount: 0,
    devMode: true, trustProxy: false, serveStatic: true,
    // A busy development PC must not turn a mechanics test into a capacity test.
    cpuSoftCapPct: 101, cpuHardCapPct: 101,
    ...options,
  });
}

function readWorkshop(server) {
  return fetch(server.url + "/__story-workshop");
}

function putWorkshop(server, revision, catalog, origin = server.url) {
  return fetch(server.url + "/__story-workshop", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ revision, catalog }),
  });
}

test("studio vehicle requirements and copy follow the catalog without inventing a player car", () => {
  const step = { id: "drive", mode: "vehicle", vehicleKind: "roadCar", label: "Drive ${car}" };
  const job = { id: "drive_job", steps: [step], reward: { cash: 0 }, preview: "${car}", briefing: "${car}" };
  expect(studioVehicles([job]).jobs[job.id].steps.drive[0].id).toBeNull();
  for (const id of ["redHatchback", "classicMuscle"]) {
    step.vehicleModel = id;
    step.vehiclePaint = "#aa0033";
    const { models, jobs } = studioVehicles([job]);
    expect(jobs[job.id].steps.drive[0]).toMatchObject({ id, paints: [step.vehiclePaint] });
    expect(models[id].maxHp).toBe(VEHICLE_SPECS[id].maxHp);
    const [resolved] = materializeWorkshop({ missions: [job] });
    expect(resolved.steps[0].label).toBe("Drive " + VEHICLE_SPECS[id].name);
    expect(resolved.preview).toBe(jobs[job.id].car);
  }
  const draft = copy();
  const dockside = draft.missions.find(m => m.id === DOCKSIDE_MISSION);
  dockside.docksideDialogue = { intro: "Take the ${car}." };
  const run = materializeWorkshop(validateWorkshop(draft)).find(m => m.id === DOCKSIDE_MISSION);
  expect(run.docksideDialogue.intro).toBe("Take the " + VEHICLE_SPECS[DOCKSIDE_CAR_ID].name + ".");
});

test("mission catalog composes and validates reusable steps separately from categories", () => {
  const catalog = copy();
  const card = findMarta(catalog);
  expect(validateWorkshop(catalog)).toBe(catalog);
  expect(Object.keys(workshopMeta().categories)).toEqual(expect.arrayContaining([
    "composite", "fetch", "passenger", "drive_car", "drive_boat", "drive_plane", "combat",
  ]));
  expect(card.steps.map(({ type, role }) => [type, role])).toEqual([
    ["reach_zone", undefined], ["reach_zone", "pickup"], ["reach_zone", "dropoff"],
  ]);

  card.category = "composite";
  card.reward.cash = 412;
  card.steps[0].label = "Catalog reward: ${cash}";
  expect(validateWorkshop(catalog)).toBe(catalog);
  const mission = materializeWorkshop(catalog).find(({ id }) => id === MARTA);
  expect(missionOfferId(mission)).toBe(OFFER);
  expect(mission).toMatchObject({ category: "composite", trigger: { type: "sms" }, reward: { cash: 412 } });
  expect(mission.briefing).toContain("$412");
  expect(mission.steps[0].label).toBe("Catalog reward: $412");
  expect(card.steps[0].label).toBe("Catalog reward: ${cash}");

  const bad = [
    (draft) => { findMarta(draft).category = "unclassified"; },
    (draft) => { findMarta(draft).requires = [MARTA]; },
    (draft) => { findMarta(draft).steps[0].anchor = "missing-map-marker"; },
    (draft) => { findMarta(draft).steps[0].type = "shoot_enemies"; },
    (draft) => { findMarta(draft).steps[1].id = findMarta(draft).steps[0].id; },
    (draft) => { findMarta(draft).steps.reverse(); },
    (draft) => { findMarta(draft).steps[2].modifiers.latePayoutPercent = 101; },
    (draft) => { findMarta(draft).briefing = "A fake token: ${unavailable}"; },
    (draft) => { draft.wake.copy["wake.nonexistent"] = "Ghost text"; },
  ];
  for (const invalid of bad) {
    const draft = copy();
    invalid(draft);
    expect(() => validateWorkshop(draft)).toThrow();
  }
});

test("Marta's default hotel checkpoint permits the actual road car collider", () => {
  const map = loadRegionMap("vice-key-1");
  const hotel = martaLocations(map).MARTA_HOTEL;
  const collisions = buildIslandStaticLayout({ map }).colliders.concat(roadFurnitureColliders(map));
  const radius = getVehicleSpec(DOCKSIDE_CAR_ID).radius;
  expect(canMoveTo(hotel.x, hotel.z, collisions, radius, 1.5, map)).toBe(true);
  const explicit = { x: 121.715, z: -12.595 };
  expect(martaLocations({ ...map, storyAnchors: { "marta.hotel": explicit } }).MARTA_HOTEL).toMatchObject(explicit);
});

test("only the local workshop can save; revisions reject stale and invalid edits", async () => {
  await withCatalog(async (path) => {
    const preview = await boot({ localDev: localDev(path) });
    try {
      const first = await readWorkshop(preview);
      expect(first.status).toBe(200);
      const { revision, catalog, meta } = await first.json();
      expect(revision).toBeTruthy();
      expect(meta.anchors).toHaveProperty("MARTA_TRAILER");
      expect(meta.wake.id).toBe(WAKE_UP_BROKE);
      expect(meta.wake.english["wake.title"]).toBeTruthy();
      const diskBefore = await readFile(path, "utf8");

      const invalid = structuredClone(catalog);
      findMarta(invalid).reward.cash = -1;
      expect((await putWorkshop(preview, revision, invalid)).status).toBe(400);
      expect(await readFile(path, "utf8")).toBe(diskBefore);
      expect((await putWorkshop(preview, revision, catalog, "https://example.com")).ok).toBe(false);
      expect(await readFile(path, "utf8")).toBe(diskBefore);

      findMarta(catalog).reward.cash = 412;
      findMarta(catalog).steps[2].modifiers.timeLimitSec = 135;
      catalog.wake.copy["wake.title"] = "My edited opening title";
      const response = await putWorkshop(preview, revision, catalog);
      expect(response.status).toBe(200);
      const saved = await response.json();
      expect(saved.revision).not.toBe(revision);
      expect(saved.catalog).toEqual(catalog);
      expect((await (await readWorkshop(preview)).json()).catalog).toEqual(catalog);
      expect(JSON.parse(await readFile(path, "utf8"))).toEqual(catalog);
      expect((await putWorkshop(preview, revision, copy())).status).toBe(409);
      expect(JSON.parse(await readFile(path, "utf8"))).toEqual(catalog);
    } finally {
      await preview.stop();
    }

    const normal = await boot();
    try {
      expect((await readWorkshop(normal)).ok).toBe(false);
      expect((await putWorkshop(normal, "stale", copy())).ok).toBe(false);
      expect((await fetch(normal.url + "/mission-dashboard.html")).ok).toBe(false);
      expect(findMarta(JSON.parse(await readFile(path, "utf8"))).reward.cash).toBe(412);
    } finally {
      await normal.stop();
    }
  });
}, 20000);

async function runMarta({ late }) {
  await withCatalog(async (path) => {
    const store = createStore();
    const server = await boot({ store, localDev: localDev(path) });
    const sockets = [];
    const accept = (socket, missionId) => send(socket, { type: C2S.MISSION_ACTION, action: "accept_offer", missionId });
    const next = (socket, name, match) => receive(socket, (packet) => packet.type === S2C.MISSION_STATE && match(packet), name);

    try {
      // Save via exactly the dashboard's endpoint before entering the room.
      const { revision, catalog } = await (await readWorkshop(server)).json();
      const authored = findMarta(catalog);
      authored.briefing = "My dashboard changed this. Pays ${cash}.";
      authored.reward.cash = 412;
      authored.steps[2].label = "Take Marta to the edited hotel objective.";
      const saved = await putWorkshop(server, revision, catalog);
      expect(saved.status).toBe(200);

      const endpoint = server.url + "/__dockside-playtest";
      const profile = await (await fetch(endpoint, { method: "POST" })).json();

      async function connect() {
        const socket = new WebSocket(server.wsUrl + "?token=" + profile.token);
        sockets.push(socket);
        await new Promise((resolve, reject) => {
          socket.addEventListener("open", resolve, { once: true });
          socket.addEventListener("error", reject, { once: true });
        });
        const ready = receive(socket, (packet) => packet.type === S2C.WELCOME || packet.type === S2C.ERROR, "room welcome");
        send(socket, { type: C2S.JOIN, protocol: PROTOCOL_VERSION });
        const welcome = await ready;
        if (welcome.type === S2C.ERROR) throw new Error("Test room admission failed: " + JSON.stringify(welcome));
        return { socket, welcome };
      }

      const getPlayer = () => server.room.players.get(profile.user.id);
      const restart = async (socket) => {
        socket.close();
        await waitUntil(() => !getPlayer(), "the playtest to detach");
        return connect();
      };
      const seat = async (socket, vehicle) => {
        Object.assign(getPlayer(), { x: vehicle.x, z: vehicle.z + 1.1 });
        const entered = receive(socket, (packet) => packet.type === S2C.SNAPSHOT && packet.self.vehicleId === vehicle.netId, "driving a road car");
        send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: vehicle.netId });
        await entered;
      };

      // Existing Wake + Dockside tests exercise those complete flows. Seed only
      // the completed opening; make Dockside unlock Marta through a real payout.
      await store.saveMissionProgress(profile.user.id, WAKE_UP_BROKE, "succeeded", {
        version: WAKE_VERSION, stepIndex: WAKE_STEPS.length,
      });
      await store.saveMissionProgress(profile.user.id, "get_travis_a_car", "succeeded", { version: 1, cash: 0 });
      let { socket, welcome } = await connect();
      expect(welcome.missions.offer.id).toBe(DOCKSIDE_OFFER);
      accept(socket, OFFER);
      await Bun.sleep(75);
      expect(getPlayer().missions.runner.run).toMatchObject({ mission: { id: "get_travis_a_car" }, status: "succeeded" });

      let got = next(socket, "active Dockside", ({ run }) => run?.missionId === DOCKSIDE_MISSION && run.status === "active");
      accept(socket, DOCKSIDE_OFFER);
      await got;
      const gulfInfo = server.room.vehicles.getAllMeta().find(({ model }) => model === DOCKSIDE_CAR_ID);
      let gulf = server.room.vehicles.get(gulfInfo.n);
      const docksideRun = () => getPlayer().missions.runner.run;
      // Meet Redban on foot and fast-forward his introduction.
      Object.assign(getPlayer(), { ...server.room.docksidePlaytest.REDBAN_MEET });
      for (let i = 0; i < 8 && docksideRun().stepIndex === 0; i++) {
        server.room.step(0.05);
        if (docksideRun().dockside) docksideRun().dockside.phaseStartedAt -= 10000;
      }
      expect(docksideRun().stepIndex).toBe(1);
      await seat(socket, gulf);
      server.room.step(0.05);
      expect(docksideRun().stepIndex).toBe(2);
      Object.assign(gulf, { ...server.room.docksidePlaytest.MARINA_LOAD, speed: 0 });
      for (let i = 0; i < 14; i++) server.room.step(0.05);
      expect(docksideRun().dockside.phase).toBe("loading");
      docksideRun().dockside.phaseStartedAt -= 20000;
      got = next(socket, "Dockside delivery", ({ run }) => run?.missionId === DOCKSIDE_MISSION && run.stepIndex === 3);
      server.room.step(0.05);
      await got;
      got = next(socket, "Dockside payout and Marta offer", ({ offer, money }) => money === 750 && offer?.id === OFFER);
      docksideRun().docksideChase.phase = "cleared";
      Object.assign(gulf, { ...server.room.docksidePlaytest.BAIT_SHOP, speed: 0 });
      server.room.step(0.05);
      docksideRun().dockside.phaseStartedAt -= 5000;
      server.room.step(0.05);
      const offer = await got;
      expect(offer.catalog.find(({ id }) => id === MARTA)).toMatchObject({
        briefing: "My dashboard changed this. Pays $412.", rewardCash: 412,
      });

      const left = receive(socket, (packet) => packet.type === S2C.SNAPSHOT && !packet.self.vehicleId, "leaving the Gulf");
      send(socket, { type: C2S.VEHICLE_EXIT });
      await left;
      got = next(socket, "Marta depot objective", ({ run }) => run?.missionId === MARTA && run.status === "active" && run.stepIndex === 0);
      accept(socket, OFFER);
      const depot = (await got).run;
      expect(depot.objective).toMatchObject({ vehicleModel: "yellowTaxiCab" });
      const depotCab = () => [...server.room.vehicles.vehicles.values()].find(v => v.depotCabOwner === profile.user.id);
      await waitUntil(depotCab, "reserved taxi");
      let cab = depotCab();
      got = next(socket, "Marta pickup objective", ({ run }) => run?.missionId === MARTA && run.stepIndex === 1);
      await seat(socket, cab);
      const pickup = (await got).run;
      expect(pickup.objective).toMatchObject({ role: "pickup", passenger: { npcId: "marta" } });

      got = next(socket, "Marta aboard", ({ run }) => run?.missionId === MARTA && run.stepIndex === 2);
      Object.assign(cab, { x: pickup.objective.x, z: pickup.objective.z });
      const drop = (await got).run;
      expect(drop.objective).toMatchObject({
        role: "dropoff", passenger: { npcId: "marta" }, label: authored.steps[2].label,
      });
      expect(drop.remainingSec).toBe(120);
      if (!late) {
        // A dashboard save is applied to future attempts, not the trip that
        // accepted a specific route and payout, even across a page refresh.
        const newer = await (await readWorkshop(server)).json();
        findMarta(newer.catalog).reward.cash = 999;
        findMarta(newer.catalog).steps[2].label = "A future trip's objective.";
        expect((await putWorkshop(server, newer.revision, newer.catalog)).status).toBe(200);
      }
      await Bun.sleep(1100);
      ({ socket, welcome } = await restart(socket));
      const resumed = welcome.missions.run;
      expect(resumed).toMatchObject({ missionId: MARTA, status: "active", stepIndex: 2 });
      expect(resumed.remainingSec).toBeLessThan(120);
      expect(resumed.objective.label).toBe(authored.steps[2].label);
      expect(welcome.missions.catalog.find(({ id }) => id === MARTA)?.rewardCash).toBe(412);
      expect(welcome.missions.offer).toBeNull();

      await waitUntil(depotCab, "restored reserved taxi");
      cab = depotCab();
      if (!getPlayer().vehicleId) await seat(socket, cab);
      if (late) {
        getPlayer().missions.runner.run.elapsed = 121;
        await Bun.sleep(100);
        expect(getPlayer().missions.runner.run.status).toBe("active");
      }

      const expectedCash = late ? 206 : 412;
      got = next(socket, "Marta payout", ({ run, money }) => run?.missionId === MARTA && run.status === "succeeded" && money === 750 + expectedCash);
      Object.assign(cab, { x: drop.objective.x, z: drop.objective.z });
      await got;
      expect(store.ledger.get("mission:" + MARTA + ":" + profile.user.id)).toMatchObject({ deltaMoney: expectedCash });

      ({ socket, welcome } = await restart(socket));
      expect(welcome.money).toBe(750 + expectedCash);
      expect(welcome.missions.offer?.missionId).toBe("bob_fixes_it");
      expect(welcome.missions.catalog.some(({ id }) => id === "rosas_diner_run" || id === "rays_beach_rescue")).toBe(false);
      accept(socket, OFFER);
      await Bun.sleep(100);
      expect(store.ledger.size).toBe(2);
      expect((await store.getMissionProgress(profile.user.id)).find(({ missionId }) => missionId === MARTA)).toMatchObject({
        status: "succeeded", progress: { cash: expectedCash },
      });
    } finally {
      for (const socket of sockets) socket.close();
      await server.stop();
    }
  });
}

test("edited Marta mission unlocks, survives reconnect, and pays full reward once", () => runMarta({ late: false }), 16000);
test("late Marta completion is still playable and awards only half once", () => runMarta({ late: true }), 16000);


test("retired missions cannot resume or start, and Bob follows a saved Marta completion", async () => {
  const bob = catalogSeed.missions.find(m => m.id === "bob_fixes_it");
  const retired = catalogSeed.missions.filter(m => m.id === "rosas_diner_run" || m.id === "rays_beach_rescue");
  const spot = { x: 0, z: 0, radius: 5 };
  const workshopAnchors = Object.fromEntries(bob.steps.map(step => [step.anchor, spot]));
  const store = createStore();
  const player = await store.loadOrCreatePlayer({ id: "retired-jobs", username: "RetiredJobs", spawn: spot });
  for (const id of ["get_travis_a_car", DOCKSIDE_MISSION, MARTA]) {
    await store.saveMissionProgress(player.id, id, "succeeded", { cash: 0, version: 2 });
  }
  // A pre-update checkpoint for Ray and a completed Rosa payout interrupted by restart.
  await store.saveMissionProgress(player.id, "vice_key_story_checkpoint", "active",
    { missionId: retired[1].id, version: retired[1].version, stepIndex: 0, elapsed: 0, leftAt: Date.now() });
  await store.saveMissionProgress(player.id, retired[0].id, "reward_pending", { cash: retired[0].reward.cash, version: retired[0].version });
  const svc = new MissionService(store, "vice-key-1", {
    live: true, workshop: { snapshot: () => catalogSeed }, workshopAnchors,
  });
  svc.publish = () => {};
  await svc.attach(player);
  expect(store.ledger.get("mission:" + retired[0].id + ":" + player.id)?.deltaMoney).toBe(retired[0].reward.cash);
  expect(svc.view(player).offer?.missionId).toBe(bob.id);
  for (const { id } of retired) {
    expect(svc.view(player).catalog.some(card => card.id === id)).toBe(false);
    svc.action(player, { action: "start", missionId: id });
    expect(player.missions.runner.run?.mission.id).not.toBe(id);
  }
  const offer = svc.offerFor(player);
  svc.action(player, { action: "accept_offer", missionId: offer.id });
  expect(svc.view(player).run).toMatchObject({ missionId: bob.id, status: "active" });
});

// This integration sweep uses real WebSocket offers, vehicle joins, objectives,
// and settlement. Test-controlled vehicle positions avoid eleven manual drives.
async function sweepChapter({ live = false, deliveryOption = "skim" } = {}) {
  await withCatalog(async (path) => {
    const store = createStore();
    const server = await boot(live ? { store, devMode: false, databaseUrl: "", liveViceKeyStory: true,
      regionStatusPath: null, enabledRegions: { "vice-key-1": true, "mangrove-bay-2": true } }
      : { store, localDev: localDev(path) });
    let socket;
    try {
      const profile = live ? await (async () => {
        const signup = await fetch(server.url + "/auth/signup", { method: "POST",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({
            email: "story-release@example.test", username: "StoryRelease", password: "disposable123",
          }) });
        expect(signup.status).toBe(200);
        const result = await signup.json();
        const setup = await fetch(server.url + "/me/setup", { method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + result.token },
          body: JSON.stringify({ playerMesh: result.user.playerMesh }) });
        expect(setup.status).toBe(200);
        return result;
      })() : await (await fetch(server.url + "/__dockside-playtest", { method: "POST" })).json();
      socket = new WebSocket(server.wsUrl + "?token=" + profile.token);
      await new Promise((resolve, reject) => {
        socket.addEventListener("open", resolve, { once: true });
        socket.addEventListener("error", reject, { once: true });
      });
      const welcomed = receive(socket, (p) => p.type === S2C.WELCOME || p.type === S2C.ERROR, "chapter welcome");
      send(socket, { type: C2S.JOIN, protocol: PROTOCOL_VERSION });
      const welcome = await welcomed;
      expect(welcome.type).toBe(S2C.WELCOME);
      expect(welcome.missions.run).toMatchObject({ missionId: WAKE_UP_BROKE, stepIndex: 0, status: "active" });

      const player = server.room.players.get(profile.user.id);
      const source = copy();
      const cards = materializeWorkshop(source, { enabledOnly: true });
      expect(cards.map(({ id }) => id)).toEqual(source.missions.filter(m => m.enabled !== false).map(({ id }) => id));
      expect(cards[0].id).toBe("get_travis_a_car");
      expect(cards.every((card, i) => card.requires.includes(cards[i - 1]?.id ?? WAKE_UP_BROKE))).toBe(true);
      const action = (verb, missionId, options = {}) => send(socket, { type: C2S.MISSION_ACTION, action: verb, missionId, ...options });
      const next = (name, match, ms) => receive(socket, (p) => p.type === S2C.MISSION_STATE && match(p), name, ms);
      const paidKeys = [];
      // Real private-room entry/exit and explicit protocol actions. Moving
      // the test fixture to the target is not a substitute for walking QA;
      // reachability and actual movement are covered by separate tests.
      const exitVenue = async () => {
        if (!player.interior) return;
        const { visitId, type } = player.interior;
        Object.assign(player.interior.position, interiorRoom(type).exit, {elevY:0});
        const exited = receive(socket, p=>p.type===S2C.INTERIOR_STATE&&!p.inside,"exit mission venue");
        send(socket,{type:C2S.INTERIOR_EXIT,visitId}); await exited;
      };
      const approachAction = async (objective, card) => {
        if (player.vehicleId) {
          const exited=receive(socket,p=>p.type===S2C.SNAPSHOT&&!p.self.vehicleId,card.id+" exit to interact");
          send(socket,{type:C2S.VEHICLE_EXIT}); await exited;
        }
        const venue=objective.venue;
        if(player.interior?.doorId!==venue?.doorId || !venue) await exitVenue();
        if(!venue) {
          Object.assign(player,{x:objective.x,z:objective.z});
          return {};
        }
        if(!player.interior){
          const door=server.room.doorsById.get(venue.doorId);
          expect(door?.type).toBe(venue.type);
          Object.assign(player,{x:door.x,z:door.z,elevY:door.elevY??0});
          const entered=receive(socket,p=>p.type===S2C.INTERIOR_STATE&&p.inside&&p.doorId===door.doorId,"enter "+venue.type);
          send(socket,{type:C2S.INTERIOR_ENTER,doorId:door.doorId});
          await entered;
        }
        expect(player.interior.type).toBe(venue.type);
        Object.assign(player.interior.position,{x:venue.x,z:venue.z,elevY:venue.elevY??0});
        return {visitId:player.interior.visitId};
      };
      // The normal room loads real ambient parking, unlike the Workshop.
      const nav = new MissionNav();
      nav.setMap(server.room.map, getRoadLayout(server.room.map).sampledRoads, server.room.colliders);
      if (live) {
        const depot = server.room.missions.taxiDepot;
        const depotLot = server.room.map.objects.find((o) => o.id === depot.buildingId);
        expect(depotLot?.parkingSpots?.length).toBeGreaterThan(0);
        expect(depot.stalls).toHaveLength(depotLot.parkingSpots.length);
        // Authored depot cabs are now intentionally parked and claimable by the mission.
        const parkedAtDepot = [...server.room.vehicles.vehicles.values()].filter(v =>
          depot.stalls.some(stall => Math.hypot(v.x - stall.x, v.z - stall.z) < 0.1));
        expect(parkedAtDepot.every(v => v.modelId === "yellowTaxiCab")).toBe(true);
      }
      let activation = next("automatic first job", ({ run }) => run?.missionId === cards[0].id && run.status === "active");
      action("finish_intro", WAKE_UP_BROKE);

      for (const [i, card] of cards.entries()) {
        if (i > 0) {
          await exitVenue();
          expect(server.room.missions.offerFor(player)).toMatchObject({ id: missionOfferId(card), missionId: card.id });
          if (player.vehicleId) {
            const exited = receive(socket, (p) => p.type === S2C.SNAPSHOT && !p.self.vehicleId, "leave car");
            send(socket, { type: C2S.VEHICLE_EXIT });
            await exited;
          }
          activation = next(card.id + " active", ({ run }) => run?.missionId === card.id && run.status === "active");
          action("accept_offer", missionOfferId(card));
        }

        let { run } = await activation;
        const leadModel = i === 0 ? card.steps[0].vehicleModel : DOCKSIDE_CAR_ID;
        for (const [index, step] of card.steps.entries()) {
          expect(run.stepIndex).toBe(index);
          expect(run.objective.label).toBe(step.label);
          const { x, z, radius } = run.objective;
          expect([x, z, radius].every(Number.isFinite)).toBe(true);
          const last = index === card.steps.length - 1;
          const advanced = next(card.id + "/" + step.id, (state) => state.run?.missionId === card.id &&
            (last ? state.run.status === "succeeded" && state.offer?.missionId === cards[i + 1]?.id : state.run.stepIndex === index + 1),
          i === 0 ? 18000 : step.modifiers?.curbsideHandoff ? 9500 : 6500);
          if (i === 0 && step.id === "handoff") {
            // The server owns the player dismount, Travis's driveoff and
            // delayed Redban offer. No player action may skip these stages.
            ({ run } = await advanced);
            continue;
          }
          if (step.modifiers?.docksideStage) {
            const stage = step.modifiers.docksideStage;
            const runState = () => player.missions.runner.run;
            if (stage === "meet") {
              if (player.vehicleId) {
                const exited = receive(socket, (p) => p.type === S2C.SNAPSHOT && !p.self.vehicleId, card.id + " exit to meet");
                send(socket, { type: C2S.VEHICLE_EXIT });
                await exited;
              }
              Object.assign(player, { x, z });
              for (let i = 0; i < 8 && runState().stepIndex === index; i++) {
                server.room.step(0.05);
                if (runState().dockside) runState().dockside.phaseStartedAt -= 10000;
              }
            } else {
              const vanInfo = server.room.vehicles.getAllMeta().find(({ model }) => model === DOCKSIDE_CAR_ID);
              const van = server.room.vehicles.get(vanInfo.n);
              if (player.vehicleId !== van.netId) {
                if (player.vehicleId) {
                  const exited = receive(socket, (p) => p.type === S2C.SNAPSHOT && !p.self.vehicleId, card.id + " exit for van");
                  send(socket, { type: C2S.VEHICLE_EXIT });
                  await exited;
                }
                Object.assign(player, { x: van.x, z: van.z + 1 });
                const entered = receive(socket, (p) => p.type === S2C.SNAPSHOT && p.self.vehicleId === van.netId, card.id + " van");
                send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: van.netId });
                await entered;
              }
              if (stage === "van") server.room.step(0.05);
              if (stage === "load" || stage === "delivery") {
                if (stage === "delivery") runState().docksideChase.phase = "cleared";
                Object.assign(van, { x, z, speed: 0 });
                for (let i = 0; i < 14; i++) server.room.step(0.05);
                if (runState().dockside) runState().dockside.phaseStartedAt -= 20000;
                server.room.step(0.05);
              }
            }
            ({ run } = await advanced);
            continue;
          }
          if (step.type === "choice" || step.type === "interaction") {
            const heat = step.modifiers?.startWantedStars ?? (card.id==="pay_redban" && step.id==="delivery" && deliveryOption==="skim" ? 2 : 0);
            if(heat){
              await exitVenue();
              await waitUntil(()=>player.law.stars>=heat,card.id+" scripted pursuit");
              expect(player.missions.runner.run.stepIndex).toBe(index);
              server.room.police.clear(player,"ESCAPED");
            }
            const visit = await approachAction(run.objective,card);
            if(step.type==="choice"){
              const optionId=step.id==="delivery_choice"?deliveryOption:step.options[0].id;
              action("choose",card.id,{stepId:step.id,optionId,...visit});
            } else action("interact",card.id,{stepId:step.id,...visit});
            ({ run }=await advanced);
            continue;
          }
          await exitVenue();
          const repairedCar = step.modifiers?.repairedEscortCar && server.room.vehicles.get(player.missions.runner.run.escort?.netId);
          const depotCab = () => [...server.room.vehicles.vehicles.values()].find(v => v.depotCabOwner === player.id);
          if (card.steps[0].modifiers?.depotCab) await waitUntil(depotCab, "chapter tour taxi");
          const missionCar = repairedCar || (card.steps[0].modifiers?.depotCab && depotCab());
          const ownedLead = live && [...server.room.vehicles.vehicles.values()].find(v =>
            v.storyVehicleOwner === player.id && v.modelId === leadModel && (v.storyLoaner || v.travisOpeningCar));
          const chosen = missionCar || ownedLead;
          const vehicle = chosen ? { n: chosen.netId } : server.room.vehicles.getAllMeta().find(({ model }) => model === leadModel);
          expect(vehicle).toBeTruthy();
          const car = server.room.vehicles.get(vehicle.n);
          if (player.vehicleId !== vehicle.n) {
            if (player.vehicleId) {
              const exited = receive(socket, (p) => p.type === S2C.SNAPSHOT && !p.self.vehicleId, card.id + " change cars");
              send(socket, { type: C2S.VEHICLE_EXIT });
              await exited;
            }
            Object.assign(player, { x: car.x, z: car.z + 1 });
            const entered = receive(socket, (p) => p.type === S2C.SNAPSHOT && p.self.vehicleId === vehicle.n, card.id + " vehicle");
            send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: vehicle.n });
            await entered;
          }
          if (step.modifiers?.escort) {
            for (let attempt = 0; attempt < 35 && !player.missions.runner.run.escort; attempt++) await Bun.sleep(15);
            const escort = player.missions.runner.run.escort;
            const follower = server.room.vehicles.get(escort?.netId);
            expect(follower).toMatchObject({ modelId: "corsaWind", missionEscortLocked: true });
            Object.assign(car, { x, z });
            await Bun.sleep(90);
            expect(player.missions.runner.run.stepIndex).toBe(index);
            // Fixture positioning covers the authoritative arrival/repair
            // hook; physical following and obstacles have their own suite.
            Object.assign(follower, { x, z });
            server.room.vehicles.grid.upsert(follower.netId, x, z);
            Object.assign(escort.state, { x, z, traveled: 10, trail: [], sampledLeader: { x, z } });
          }
          if (live && step.anchor === "BAIT_SHOP" && (card.id !== "pay_redban" || deliveryOption === "clean")) {
            const path = nav.route(car, run.objective, { connectDestination: true });
            const [reachableX, reachableZ] = path.at(-1);
            expect(Math.hypot(reachableX - x, reachableZ - z)).toBeLessThan(radius);
            expect(canMoveTo(reachableX, reachableZ, server.room.colliders, getVehicleSpec(car.modelId).radius,
              0.15, server.room.map)).toBe(true);
            Object.assign(car, { x: reachableX, z: reachableZ, speed: 0 });
          } else Object.assign(car, { x, z, speed: 0 });
          if (i === 0 && step.id === "spray") {
            const quote = receive(socket, p => p.type === S2C.RESPRAY_RESULT && p.phase === "quote", "story respray quote");
            send(socket, { type: C2S.RESPRAY_QUOTE });
            const { quoteId } = await quote;
            const confirm = receive(socket, p => p.type === S2C.RESPRAY_RESULT && p.phase === "confirm", "story respray receipt");
            send(socket, { type: C2S.RESPRAY_CONFIRM, quoteId, paintId: "green" });
            expect(await confirm).toMatchObject({ ok: true, story: true, price: 0 });
          }
          const expectedHeat = step.modifiers?.startWantedStars ?? (card.id === "pay_redban" && step.id === "delivery" && deliveryOption === "skim" ? 2 : 0);
          if (expectedHeat) {
            for (let attempt = 0; attempt < 30 && player.law.stars < expectedHeat; attempt++) {
              await Bun.sleep(15);
            }
            expect(player.law.stars).toBeGreaterThanOrEqual(expectedHeat);
            expect(player.missions.runner.run.stepIndex).toBe(index);
            server.room.police.clear(player, "ESCAPED");
          }
          ({ run } = await advanced);
        }

        const progress = (await store.getMissionProgress(profile.user.id)).find(({ missionId }) => missionId === card.id);
        const grossCash = card.reward.cash + (card.id === "pay_redban" && deliveryOption === "skim" ? 500 : 0);
        expect(progress).toMatchObject({ status: "succeeded", progress: { cash: grossCash } });
        if (card.id === "pay_redban") {
          expect(progress.progress).toMatchObject({ debtCash: 2500, homeId: "vk-lot-15", choices: { delivery_choice: deliveryOption } });
          expect(server.room.missions.view(player).chapter).toMatchObject({ debtDue: 0, trailer: { id: "vk-lot-15" } });
        }
        const key = "mission:" + card.id + ":" + profile.user.id;
        if (grossCash > 0) {
          expect(store.ledger.get(key)).toMatchObject({ deltaMoney: grossCash - (card.reward.debtCash ?? 0) });
          paidKeys.push(key);
        } else {
          expect(store.ledger.has(key)).toBe(false);
        }
      }
      expect(server.room.missions.offerFor(player)).toBeNull();
      if (live) {
        const admission = await fetch(server.url + "/lobby/join", { method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + profile.token },
          body: JSON.stringify({ regionId: "mangrove-bay-2" }) });
        expect(admission.status).toBe(200);
      }
      expect([...store.ledger.keys()].filter((key) => key.startsWith("mission:"))).toEqual(paidKeys);
    } finally {
      socket?.close();
      await server.stop();
    }
  });
}

test("Vice Key chapter unlocks every authored mission in order and settles each exactly once", () => sweepChapter(), 90000);
test("a fresh normal account completes Vice Key with ambient parking and crosses to Mangrove Bay",
  () => sweepChapter({ live: true, deliveryOption: "clean" }), 90000);
