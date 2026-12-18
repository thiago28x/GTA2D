import { expect, test } from "bun:test";
import { mkdtemp, readFile, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { C2S, PROTOCOL_VERSION, S2C } from "../../shared/protocol.js";
import { REGIONS } from "../../shared/regions.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { loadRegionMap } from "../world/map-loader.js";

const VICE = "vice-key-1";
const ARRIVAL = "mangrove-bay-2";
const DEPARTURE = "leave_vice_key";

test("the paid story finale opens a real Mangrove room for only that isolated profile", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gta2d-mangrove-crossing-"));
  const path = join(dir, "catalog.json");
  const sockets = [];
  const store = createStore();
  let workshop, ordinary;
  try {
    await writeFile(path, await readFile(new URL("../../data/missions/story-workshop.json", import.meta.url)));
    const options = {
      port: 0, host: "127.0.0.1", store, maxPlayers: 1, trafficCount: 0,
      devMode: true, trustProxy: false, serveStatic: true, cpuSoftCapPct: 101, cpuHardCapPct: 101,
      enabledRegions: Object.fromEntries(REGIONS.map(({ id }) => [id, id === VICE || id === ARRIVAL])),
    };
    workshop = await createGameServer({
      ...options,
      localDev: { docksidePlaytest: true, wakeUpBroke: true, storyWorkshopPath: path, checkout: { branch: "test" }, reload: { inject: (html) => html } },
    });
    const profile = async (token = "") => {
      const res = await fetch(workshop.url + "/__dockside-playtest", {
        method: "POST", headers: token ? { Authorization: "Bearer " + token } : {},
      });
      expect(res.status).toBe(200);
      return res.json();
    };
    async function enter(server, token, { regionId = ARRIVAL, ticket } = {}) {
      const url = new URL(server.wsUrl);
      url.searchParams.set("token", token);
      url.searchParams.set("regionId", regionId);
      if (ticket) url.searchParams.set("ticket", ticket);
      const socket = new WebSocket(url);
      sockets.push(socket);
      const result = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("No crossing admission response")), 4500);
        socket.addEventListener("open", () => socket.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION })), { once: true });
        socket.addEventListener("error", (event) => { clearTimeout(timer); reject(event.error ?? new Error("Could not open test socket")); }, { once: true });
        socket.addEventListener("message", ({ data }) => {
          const reply = JSON.parse(data);
          if (reply.type !== S2C.ERROR && reply.type !== S2C.WELCOME) return;
          clearTimeout(timer);
          resolve(reply);
        });
      });
      return { socket, result };
    }

    const first = await profile();
    expect(first).toMatchObject({ user: { level: 1, isTest: true }, crossingRegionId: null });
    expect((await enter(workshop, first.token)).result).toMatchObject({ type: S2C.ERROR, code: "LEVEL_LOCKED" });
    const lobby = await fetch(workshop.url + "/lobby/join", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + first.token },
      body: JSON.stringify({ regionId: ARRIVAL }),
    });
    expect(lobby.status).toBe(403);
    expect((await lobby.json()).error).toBe("STORY_CROSSING_ONLY");
    const arrivalRoom = workshop.roomRegistry.createRoom(ARRIVAL).room;
    const ticket = workshop.roomRegistry.issueTicket({ playerId: first.user.id, roomId: arrivalRoom.roomId, regionId: ARRIVAL });
    expect((await enter(workshop, first.token, { ticket: ticket.ticketId })).result).toMatchObject({
      type: S2C.ERROR, code: "LEVEL_LOCKED",
    });
    expect(arrivalRoom.players.size).toBe(0);

    // Only settled progress is authority, never a client flag, pending reward,
    // level inflation, a prior user's record, or a pre-issued room ticket.
    await store.saveMissionProgress(first.user.id, DEPARTURE, "reward_pending", { version: 1, cash: 750 });
    expect((await profile(first.token)).crossingRegionId).toBeNull();
    expect((await enter(workshop, first.token)).result).toMatchObject({ type: S2C.ERROR, code: "LEVEL_LOCKED" });
    await store.saveMissionProgress(first.user.id, DEPARTURE, "succeeded", { version: 2, cash: 1000 });
    expect((await profile(first.token)).crossingRegionId).toBeNull();
    expect((await enter(workshop, first.token)).result).toMatchObject({ type: S2C.ERROR, code: "LEVEL_LOCKED" });
    const receipt = { version: 2, cash: 1500, debtCash: 2500, homeId: "vk-lot-15" };
    await store.saveMissionProgress(first.user.id, "pay_redban", "reward_pending", receipt);
    expect((await profile(first.token)).crossingRegionId).toBeNull();
    await store.saveMissionProgress(first.user.id, "pay_redban", "succeeded", { ...receipt, debtCash: 0 });
    expect((await profile(first.token)).crossingRegionId).toBeNull();
    await store.saveMissionProgress(first.user.id, "pay_redban", "succeeded", receipt);
    expect(await profile(first.token)).toMatchObject({ user: { id: first.user.id, level: 1 }, crossingRegionId: ARRIVAL });

    const crossing = await enter(workshop, first.token);
    expect(crossing.result).toMatchObject({ type: S2C.WELCOME, regionId: ARRIVAL, playerId: first.user.id, level: 1 });
    const { x, z } = crossing.result.self;
    expect(isOnLandOrBridge(x, z, 0.7, loadRegionMap(ARRIVAL))).toBe(true);
    expect(arrivalRoom.players.has(first.user.id)).toBe(true);
    expect(workshop.room.players.has(first.user.id)).toBe(false);
    expect(crossing.result.missions.wakeUpBroke).toBeUndefined();

    const second = await profile();
    expect(second.user.id).not.toBe(first.user.id);
    expect(second.crossingRegionId).toBeNull();
    expect((await enter(workshop, second.token)).result).toMatchObject({ type: S2C.ERROR, code: "LEVEL_LOCKED" });
    expect((await enter(workshop, first.token, { regionId: "rust-harbor-3" })).result).toMatchObject({
      type: S2C.ERROR, code: "REGION_DISABLED",
    });

    ordinary = await createGameServer({ ...options, liveViceKeyStory: false });
    expect((await enter(ordinary, first.token)).result).toMatchObject({
      type: S2C.ERROR, code: "LEVEL_LOCKED", message: "Mangrove Bay unlocks at Level 3.",
    });
    expect(store.ledger.size).toBe(0);
  } finally {
    for (const socket of sockets) socket.close();
    if (ordinary) await ordinary.stop();
    if (workshop) await workshop.stop();
    await unlink(path).catch(() => {});
    await rmdir(dir);
  }
}, 20000);
