import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { onCustomLand } from "../../shared/island-math.js";

test("first visit spawns on a small island and each island retains its own checkpoint", async () => {
  const store = createStore();
  const user = { id: "traveler", username: "Traveler" };
  const home = new GameRoom({ store, trafficCount: 0 });
  const map = { terrain: { polygon: [[800,800],[820,800],[820,820],[800,820]] }, roads: { paths: [] } };
  const away = new GameRoom({ store, regionId: "sunset-blvd-7", map, trafficCount: 0 });
  const original = { x: 42, z: 3, heading: 1 };
  Object.assign((await home.addPlayer(user)).player, original);
  await home.removePlayer(user.id);
  const { player } = await away.addPlayer(user);
  expect(onCustomLand(player.x, player.z, 0, map.terrain)).toBe(true);
  const destination = { x: 811, z: 812, heading: 2 };
  Object.assign(player, destination, { dirtyCheckpoint: true });
  await away.checkpointAll();
  expect((await home.addPlayer(user)).player).toMatchObject(original);
  const other = new GameRoom({ store, regionId: away.regionId, roomId: "other", map, trafficCount: 0 });
  expect((await other.addPlayer(user)).player).toMatchObject(destination);
});

test("a saved position in water relocates to a street on map load, land saves stay", async () => {
  const { isOnLandOrBridge } = await import("../../shared/island-math.js");
  const store = createStore();
  const user = { id: "swimmer", username: "Swimmer" };
  const room = new GameRoom({ store, trafficCount: 0 });
  const first = (await room.addPlayer(user)).player;
  // Strand the save in open water, as an edited map / old save would.
  Object.assign(first, { x: 0, z: -300, heading: 0, dirtyCheckpoint: true });
  await room.checkpointAll();
  await room.removePlayer(user.id);

  const { player } = await room.addPlayer(user);
  expect(isOnLandOrBridge(player.x, player.z, 0.4)).toBe(true);
  expect(player.z).not.toBe(-300);

  // A dry saved spot is still honored exactly.
  const dry = { x: 10, z: 0, heading: 1 };
  Object.assign(player, dry, { dirtyCheckpoint: true });
  await room.checkpointAll();
  await room.removePlayer(user.id);
  expect((await room.addPlayer(user)).player).toMatchObject(dry);
});

test("ambient NPCs never spawn in water", async () => {
  const { NpcManager } = await import("../../shared/npc-manager.js");
  const { isOnLandOrBridge } = await import("../../shared/island-math.js");
  const manager = new NpcManager({});
  const npc = manager.spawnNpc({ x: 0, z: -300 });
  expect(isOnLandOrBridge(npc.x, npc.z, 0.4)).toBe(true);
  const dry = manager.spawnNpc({ x: 10, z: 0 });
  expect([dry.x, dry.z]).toEqual([10, 0]);
});
