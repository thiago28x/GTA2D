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
