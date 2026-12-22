import { expect, test } from "bun:test";
import { GameRoom } from "../../shared/room.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { createStore } from "../db/store.js";

const user = { id: "walker", username: "Walker" };
const origin = { x: 0, z: 0, heading: 0 };
const building = {
  x: 0, z: 0, halfW: 6, halfD: 6, rotY: Math.PI / 4,
  body: { halfW: 4, halfD: 3, offsetZ: 0 },
};

function makeRoom(colliders = [], store = createStore()) {
  return new GameRoom({ store, trafficCount: 0, colliders });
}

function car(room, x, z, heading = 0) {
  return room.vehicles.spawnVehicle({ modelId: "redHatchback", x, z, heading });
}

function clear(room, p) {
  return canPlayerMoveTo(p.x, p.z, room.colliderGrid.query(p.x, p.z, 8),
    room.vehicles.getNearbyObstacles(p.x, p.z, 12));
}

function step(room, player, input) {
  room.enqueueInput(player.id, { seq: player.lastReceivedSeq + 1, dt: 0.05, ...input });
  room.step(0.05);
}

test("a moved building repairs the checkpoint before welcome and saves the new position", async () => {
  const oldRoom = makeRoom();
  await oldRoom.addPlayer({ ...user, spawnOverride: origin });
  await oldRoom.removePlayer(user.id);
  const room = makeRoom([building], oldRoom.store);
  const { player, welcomePayload } = await room.addPlayer(user);
  expect(clear(room, welcomePayload.self)).toBe(true);
  expect(Math.hypot(player.x, player.z)).toBeLessThan(4);
  expect(player.heading).toBe(0);
  expect(room.grid.queryRadius(player.x, player.z, 0.01)).toContain(player.id);
  await room.checkpointAll();
  const saved = await room.store.loadOrCreatePlayer({ ...user, spawn: origin });
  expect(saved).toMatchObject({ x: player.x, z: player.z });
});

test("a jump frees a player embedded inside a building and leaves ordinary movement alone", async () => {
  const room = makeRoom([building]);
  const { player } = await room.addPlayer(user);
  Object.assign(player, origin);
  step(room, player, { up: true });
  expect(player).toMatchObject({ x: 0, z: 0 });
  step(room, player, { jump: true });
  expect(clear(room, player)).toBe(true);
  expect(player.speed).toBe(0);
  expect(room.buildSnapshotFor(player.id).snapshot.self.x).toBeCloseTo(player.x, 2);
  // A second obstruction during the same jump must wait for a new jump.
  Object.assign(player, origin);
  step(room, player, { jump: true });
  expect(player).toMatchObject(origin);
  step(room, player, {});
  step(room, player, { jump: true });
  expect(clear(room, player)).toBe(true);
});

test("a clear gap boxed in by cars is fixed on join and on jump without crossing another wall", async () => {
  const room = makeRoom([{ x: 0, z: 0.8, halfW: 10, halfD: 0.1 }]);
  car(room, -1.6, 0);
  car(room, 1.6, 0);
  car(room, 0, -1.7, Math.PI / 2);
  expect(clear(room, origin)).toBe(true);
  const { player } = await room.addPlayer({ ...user, spawnOverride: origin });
  expect(clear(room, player)).toBe(true);
  expect(Math.hypot(player.x, player.z)).toBeGreaterThan(1.3);
  Object.assign(player, origin);
  step(room, player, { jump: true, down: true });
  expect(clear(room, player)).toBe(true);
  expect(player.z).toBeLessThan(0.3);
  expect(Math.hypot(player.x, player.z)).toBeGreaterThan(2);
});

test("a jump along an open gap or against a wall cannot skip the obstacle", async () => {
  const room = makeRoom([{ x: 0, z: -0.55, halfW: 10, halfD: 0.1 }]);
  car(room, -1.6, 0);
  car(room, 1.6, 0);
  const { player } = await room.addPlayer({ ...user, spawnOverride: origin });
  expect(player).toMatchObject(origin);
  step(room, player, { jump: true, up: true });
  expect(player.x).toBe(0);
  expect(player.z).toBeGreaterThan(-0.04);
});

test("a car overlapping the player can be escaped in the requested direction", async () => {
  const room = makeRoom();
  const { player } = await room.addPlayer({ ...user, spawnOverride: origin });
  car(room, 0, 0);
  step(room, player, { jump: true, left: true });
  expect(clear(room, player)).toBe(true);
  expect(player.x).toBeLessThan(-1.37);
  expect(player.z).toBeCloseTo(0);
});

test("a jump clears a wider car pocket instead of moving within it", async () => {
  const room = makeRoom();
  const { player } = await room.addPlayer({ ...user, spawnOverride: origin });
  for (const side of [-1, 1]) {
    car(room, side * 2.6, 0);
    car(room, 0, side * 2.6, Math.PI / 2);
  }
  step(room, player, { jump: true });
  expect(clear(room, player)).toBe(true);
  expect(Math.max(Math.abs(player.x), Math.abs(player.z))).toBeGreaterThan(2.4);
});

test("a distant sidewalk is a join fallback only, never a jump destination", async () => {
  const map = {
    terrain: { polygon: [[-60,-60],[60,-60],[60,60],[-60,60]] },
    roads: { paths: [{ id: "street", type: "suburb", sidewalk: "standard", points: [[-40,30],[40,30]] }] },
  };
  const room = new GameRoom({
    map, store: createStore(), trafficCount: 0,
    colliders: [{ x: 0, z: 0, halfW: 20, halfD: 20 }],
  });
  const { player } = await room.addPlayer({ ...user, spawnOverride: origin });
  expect(player.z).toBeGreaterThan(20);
  expect(player.z).toBeLessThan(30);
  Object.assign(player, origin);
  step(room, player, { jump: true });
  expect(player).toMatchObject(origin);
});
