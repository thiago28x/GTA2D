import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";

test("T dev spawn: random car with player inside, again swaps and deletes last", async () => {
  const store = await createStore({ memory: true });
  const room = new GameRoom({ store, trafficCount: 0 });
  const { player } = await room.addPlayer({ id: "dev", username: "dev" });
  player.x = 10; player.z = 20; player.heading = 1.2;

  const first = room.handleDevSpawnCar(player.id);
  expect(first.ok).toBe(true);
  expect(player.vehicleId).toBe(first.vehicle.netId);
  expect(player.mode).toBe("vehicle");
  expect(first.vehicle.x).toBe(10);
  expect(first.vehicle.z).toBe(20);
  expect(first.vehicle.spec.pools).not.toContain("emergency");

  // Swap while "driving": position/heading/speed carry over, old car deleted.
  player.speed = 9;
  const second = room.handleDevSpawnCar(player.id);
  expect(second.ok).toBe(true);
  expect(second.vehicle.netId).not.toBe(first.vehicle.netId);
  expect(second.vehicle.modelId).not.toBe(first.vehicle.modelId);
  expect(room.vehicles.get(first.vehicle.netId)).toBeFalsy();
  expect(player.vehicleId).toBe(second.vehicle.netId);
  expect(player.speed).toBe(9);
  expect(second.vehicle.x).toBe(10);

  // Third press keeps swapping, never stacks cars.
  const before = room.vehicles.vehicles.size;
  const third = room.handleDevSpawnCar(player.id);
  expect(third.ok).toBe(true);
  expect(room.vehicles.vehicles.size).toBe(before);
  expect(room.vehicles.get(second.vehicle.netId)).toBeFalsy();
});
