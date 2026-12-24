import { expect, test } from "bun:test";
import { mkdtemp, readFile, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { C2S, PROTOCOL_VERSION, S2C } from "../../shared/protocol.js";
import { DOCKSIDE_CAR_ID } from "../../shared/dockside-playtest.js";
import { WAKE_STEPS, WAKE_UP_BROKE, WAKE_VERSION } from "../../shared/wake-up-broke.js";
import { loadRegionMap } from "../world/map-loader.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { interiorRoom } from "../../shared/interiors.js";

const PAY = "pay_redban", LEAVE = "leave_vice_key", VICE = "vice-key-1", MANGROVE = "mangrove-bay-2";
const send = (socket, packet) => socket.send(JSON.stringify(packet));

function receive(socket, test, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener("message", handle);
      reject(new Error("Timed out waiting for " + label));
    }, 4500);
    function handle({ data }) {
      const packet = JSON.parse(data);
      if (!test(packet)) return;
      clearTimeout(timer);
      socket.removeEventListener("message", handle);
      resolve(packet);
    }
    socket.addEventListener("message", handle);
  });
}

async function until(test, label) {
  for (let i = 0; i < 110; i++) {
    if (test()) return;
    await Bun.sleep(25);
  }
  throw new Error("Timed out waiting for " + label);
}

test("Redban's real branch survives reconnect, settles $2500 once, and makes the finale crossable", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gta2d-debt-playthrough-"));
  const path = join(dir, "catalog.json");
  const store = createStore();
  const sockets = [];
  let server;
  try {
    const source = await readFile(new URL("../../data/missions/story-workshop.json", import.meta.url));
    const catalog = JSON.parse(source.toString("utf8"));
    await writeFile(path, source);
    server = await createGameServer({
      host: "127.0.0.1", port: 0, store, devMode: true, trustProxy: false, trafficCount: 0,
      maxPlayers: 1, cpuSoftCapPct: 101, cpuHardCapPct: 101, enabledRegions: { [VICE]: true, [MANGROVE]: true },
      localDev: { docksidePlaytest: true, wakeUpBroke: true, storyWorkshopPath: path, checkout: { branch: "test" }, reload: { inject: (html) => html } },
    });
    const endpoint = server.url + "/__dockside-playtest";
    const profile = await (await fetch(endpoint, { method: "POST" })).json();
    const playerId = profile.user.id;
    const player = () => server.room.players.get(playerId);
    const lastState = () => server.room.missions.view(player());
    const records = () => store.getMissionProgress(playerId);
    const payment = "mission:" + PAY + ":" + playerId;

    async function enter(regionId = VICE) {
      const url = new URL(server.wsUrl);
      url.searchParams.set("token", profile.token);
      url.searchParams.set("regionId", regionId);
      const socket = new WebSocket(url);
      sockets.push(socket);
      const answer = receive(socket, ({ type }) => type === S2C.WELCOME || type === S2C.ERROR, regionId + " admission");
      await new Promise((resolve, reject) => {
        socket.addEventListener("open", resolve, { once: true });
        socket.addEventListener("error", reject, { once: true });
      });
      send(socket, { type: C2S.JOIN, protocol: PROTOCOL_VERSION });
      return { socket, state: await answer };
    }
    let socket;
    const incoming = (label, match) => receive(socket, (p) => p.type === S2C.MISSION_STATE && match(p), label);
    const action = (verb, missionId, extra = {}) => send(socket, { type: C2S.MISSION_ACTION, action: verb, missionId, ...extra });
    const park = (car, { x, z }) => Object.assign(car, { x, z, speed: 0 });
    const gulf = () => {
      const info = server.room.vehicles.getAllMeta().find(({ model }) => model === DOCKSIDE_CAR_ID);
      return server.room.vehicles.get(info.n);
    };
    const seat = async (car) => {
      if (player().vehicleId === car.netId) return;
      Object.assign(player(), { x: car.x, z: car.z + 1 });
      const result = receive(socket, (p) => p.type === S2C.SNAPSHOT && p.self.vehicleId === car.netId, "enter Gulf");
      send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: car.netId });
      await result;
    };
    const exit = async () => {
      if (!player().vehicleId) return;
      const result = receive(socket, (p) => p.type === S2C.SNAPSHOT && !p.self.vehicleId, "exit Gulf");
      send(socket, { type: C2S.VEHICLE_EXIT });
      await result;
    };
    const exitVenue = async () => {
      if(!player().interior) return;
      const visit=player().interior;
      Object.assign(visit.position,interiorRoom(visit.type).exit,{elevY:0});
      const done=receive(socket,p=>p.type===S2C.INTERIOR_STATE&&!p.inside,"venue exit");
      send(socket,{type:C2S.INTERIOR_EXIT,visitId:visit.visitId});
      await done;
    };
    const approachVenue = async ({venue}) => {
      expect(venue).toBeTruthy();
      await exit();
      if(player().interior?.doorId!==venue.doorId){
        await exitVenue();
        const d=server.room.doorsById.get(venue.doorId);
        expect(d?.type).toBe(venue.type);
        Object.assign(player(),{x:d.x,z:d.z,elevY:d.elevY??0});
        const done=receive(socket,p=>p.type===S2C.INTERIOR_STATE&&p.inside&&p.doorId===d.doorId,"enter "+venue.type);
        send(socket,{type:C2S.INTERIOR_ENTER,doorId:d.doorId});
        await done;
      }
      const visit=player().interior;
      Object.assign(visit.position,{x:venue.x,z:venue.z,elevY:venue.elevY??0});
      return visit.visitId;
    };
    const rejoin = async () => {
      socket.close();
      await until(() => !player(), "checkpoint after disconnect");
      const reconnected = await enter();
      socket = reconnected.socket;
      expect(reconnected.state.type).toBe(S2C.WELCOME);
      return reconnected.state;
    };

    // Seed only preceding episodes, and leave the bank at $0 on purpose.
    await store.saveMissionProgress(playerId, WAKE_UP_BROKE, "succeeded", { version: WAKE_VERSION, stepIndex: WAKE_STEPS.length });
    for (const mission of catalog.missions) {
      if (mission.id === PAY) break;
      await store.saveMissionProgress(playerId, mission.id, "succeeded", { version: mission.version, cash: mission.reward.cash });
    }
    const first = await enter();
    socket = first.socket;
    expect(first.state.missions).toMatchObject({ offer: { missionId: PAY }, money: 0, chapter: { debtDue: 2500, trailer: null } });
    let next = incoming("Redban pickup", ({ run }) => run?.missionId === PAY && run.status === "active" && run.stepIndex === 0);
    action("accept_offer", first.state.missions.offer.id);
    const initial = (await next).run.objective;
    let car = gulf();
    // A packet at the outdoor door (or in a car) cannot collect an indoor
    // parcel. Nor can a valid visit ID from another room or stale visit.
    Object.assign(player(),{x:initial.x,z:initial.z});
    action("interact",PAY,{stepId:initial.stepId});
    await Bun.sleep(100);
    expect(lastState().run.stepIndex).toBe(0);
    const pickupVisit=await approachVenue(initial);
    action("interact",PAY,{stepId:initial.stepId,visitId:"stale"});
    await Bun.sleep(100);
    expect(lastState().run.stepIndex).toBe(0);
    next=incoming("Redban choice",({run})=>run?.missionId===PAY&&run.objective?.kind==="choice");
    action("interact",PAY,{stepId:initial.stepId,visitId:pickupVisit});
    const choice=(await next).run.objective;
    expect(choice.options.map(({id})=>id)).toEqual(["clean","skim"]);
    await exitVenue();
    await seat(car);
    action("choose",PAY,{stepId:choice.stepId,optionId:"skim",visitId:pickupVisit});
    await Bun.sleep(100);
    expect(lastState().run.stepIndex).toBe(1);
    const choiceVisit=await approachVenue(choice);
    next=incoming("hotel branch",({run})=>run?.missionId===PAY&&run.stepIndex===2);
    action("choose",PAY,{stepId:choice.stepId,optionId:"skim",visitId:choiceVisit});
    const route=(await next).run.objective;
    const hotel=player().missions.runner.anchors.VENUE_HOTEL;
    expect(route).toMatchObject({x:hotel.x,z:hotel.z,venue:hotel.venue});
    await exitVenue();
    await until(()=>player().law.stars===2,"skim pursuit");
    action("choose",PAY,{stepId:choice.stepId,optionId:"clean",visitId:choiceVisit});
    expect(player().missions.runner.run.choices).toMatchObject({delivery_choice:"skim"});

    let welcome=await rejoin();
    expect(welcome.missions.run).toMatchObject({missionId:PAY,status:"active",stepIndex:2,objective:{x:route.x,z:route.z}});
    expect(player().missions.runner.run.choices).toMatchObject({delivery_choice:"skim"});
    expect(player().missions.runner.run.rewardBonus).toBe(500);
    await until(()=>player().law.stars===2,"pursuit restored after reconnect");
    expect(lastState().run.stepIndex).toBe(2);
    server.room.police.clear(player(),"ESCAPED");
    const dropVisit=await approachVenue(route);
    next=incoming("route delivery",({run})=>run?.missionId===PAY&&run.stepIndex===3);
    action("interact",PAY,{stepId:route.stepId,visitId:dropVisit});
    const returnTo=(await next).run.objective;
    const returnVisit=await approachVenue(returnTo);
    next=incoming("debt shortfall",({run})=>run?.missionId===PAY&&run.settlementShortfall===500);
    action("interact",PAY,{stepId:returnTo.stepId,visitId:returnVisit});
    const short=await next;
    expect(short).toMatchObject({money:0,offer:null,chapter:{debtDue:2500,trailer:null},run:{status:"active"}});
    expect(store.ledger.has(payment)).toBe(false);
    expect((await enter(MANGROVE)).state).toMatchObject({type:S2C.ERROR,code:"LEVEL_LOCKED"});
    const added=await store.applyEconomyTx({playerId,idempotencyKey:"fixture-earnings-"+playerId,deltaMoney:600,reason:"test_earnings"});
    player().money=added.money;
    const paidResult=incoming("paid Redban and own trailer",({offer})=>offer?.missionId===LEAVE);
    action("interact",PAY,{stepId:returnTo.stepId,visitId:returnVisit});
    const paid=await paidResult;
    await exitVenue();
    expect(paid).toMatchObject({ money: 100, chapter: { debtDue: 0, trailer: { id: "vk-lot-15" } } });
    expect(store.ledger.get(payment)).toMatchObject({ deltaMoney: -500, reason: "mission_debt_settlement", meta: { gross: 2000, debt: 2500 } });
    expect((await records()).find(({ missionId }) => missionId === PAY)).toMatchObject({
      status: "succeeded", progress: { cash: 2000, debtCash: 2500, homeId: "vk-lot-15", choices: { delivery_choice: "skim" } },
    });

    welcome = await rejoin();
    expect(welcome.missions).toMatchObject({ money: 100, offer: { missionId: LEAVE }, chapter: { debtDue: 0, trailer: { id: "vk-lot-15" } } });
    expect(store.ledger.size).toBe(2);
    expect((await enter(MANGROVE)).state).toMatchObject({ type: S2C.ERROR, code: "LEVEL_LOCKED" });
    next = incoming("departure pickup", ({ run }) => run?.missionId === LEAVE && run.status === "active" && run.stepIndex === 0);
    action("accept_offer", welcome.missions.offer.id);
    const ride = (await next).run.objective;
    car = gulf();
    await seat(car);
    next = incoming("departure crossing", ({ run }) => run?.missionId === LEAVE && run.stepIndex === 1);
    park(car, ride);
    const crossing = (await next).run.objective;
    await until(() => player().law.stars === 2, "departure pursuit");
    park(car, crossing);
    expect(lastState().run.stepIndex).toBe(1);
    next = incoming("settled finale", ({ catalog: entries }) => entries?.some((entry) => entry.id === LEAVE && entry.completed));
    server.room.police.clear(player(), "ESCAPED");
    const done = await next;
    expect(done).toMatchObject({ money: 1100, run: { missionId: LEAVE, status: "succeeded" } });
    expect((await records()).find(({ missionId }) => missionId === LEAVE)).toMatchObject({ status: "succeeded" });
    const arrival = (await enter(MANGROVE)).state;
    expect(arrival).toMatchObject({ type: S2C.WELCOME, regionId: MANGROVE, playerId, level: 1, money: 1100 });
    expect(isOnLandOrBridge(arrival.self.x, arrival.self.z, 0.7, loadRegionMap(MANGROVE))).toBe(true);
    expect([...store.ledger.keys()].filter((key) => key === payment)).toHaveLength(1);
    expect(store.ledger.size).toBe(3);
  } finally {
    for (const socket of sockets) socket.close();
    if (server) await server.stop();
    await unlink(path).catch(() => {});
    await rmdir(dir);
  }
}, 22000);
