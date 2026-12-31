import { expect, test } from "bun:test";
import { PLAYER_MODE } from "../../shared/protocol.js";
import { GameRoom } from "../world/room.js";
import { createStore } from "../db/store.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";
import { replayDriving } from "../../game3d/vehicle-prediction.js";

const map = {
  terrain: { polygon: [[-20,-20], [20,-20], [20,20], [-20,20]] },
  roads: { paths: [] }, objects: [],
};

async function bailOut(modelId, z) {
  const room = new GameRoom({ store: createStore(), trafficCount: 0, map });
  const { player } = await room.addPlayer({ playerId: "pilot", username: "Pilot", sendFn() {} });
  const v = room.vehicles.spawnVehicle({ modelId, x: 0, z });
  Object.assign(player, { x: 0, z });
  expect(room.handleVehicleEnter(player.id, v.netId).ok).toBe(true);
  Object.assign(v, { altitude: 10.5, speed: modelId === "helicopter" ? 0 : 28,
    flightPhase: modelId === "helicopter" ? "airborne" : "cruise" });
  expect(room.handleVehicleExit(player.id).ok).toBe(true);
  room.step(.05);
  const { self } = room.buildSnapshotFor(player.id).snapshot;
  expect(self.animState).toBe("falling");
  expect(self.elevY).toBeGreaterThan(0);
  expect(self.elevY).toBeLessThan(10.5);
  expect(room.handleVehicleEnter(player.id, v.netId).ok).toBe(false);
  return { room, player, v };
}

test("seaplane settles, accepts a swimmer and requires a fresh takeoff", async () => {
  const { room, player, v } = await bailOut("seaplane", 70);
  for (let i=0; i<70; i++) room.step(.05);
  expect(player.mode).toBe(PLAYER_MODE.SWIMMING);
  expect(v.altitude).toBe(0);
  Object.assign(player, { x: v.x, z: v.z });
  expect(room.handleVehicleEnter(player.id, v.netId).ok).toBe(true);
  const stale = { ...v, flightPhase: "cruise" };
  stepVehicle(stale, {}, .05, [], v.spec, map);
  expect(stale.altitude).toBe(0);
  const sim = replayDriving({ ...v, flightPhase: "cruise" }, room.vehicles.serializeHot(v),
    [{ dt: .05, up: true }], [], [], map);
  expect(sim.altitude).toBe(0);
  for (let i=0; i<100 && !sim.altitude; i++) stepVehicle(sim, { up:true }, .05, [], v.spec, map);
  expect(sim.altitude).toBeGreaterThan(0);
  expect(sim.altitude).toBeLessThan(1);
});

test("an abandoned hover banks, drops and wrecks on land", async () => {
  const { room, player, v } = await bailOut("helicopter", 0);
  expect(v.altitude).toBeLessThan(10.5);
  expect(v.altitude).toBeGreaterThan(0);
  expect(v.fallAngle).toBeGreaterThan(0);
  for (let i=0; i<40; i++) room.step(.05);
  expect(v.state).toBe("wrecked");
  expect(player.elevY).toBe(0);
  expect(player.animState).toBe("idle");
});

test("abandoned wheeled planes and helicopters sink on water contact", async () => {
  for (const id of ["skyhawk", "helicopter"]) {
    const { room, player, v } = await bailOut(id, 70);
    for (let i=0; i<80 && !v.sinking; i++) room.step(.05);
    expect(v.state).toBe("sinking");
    expect(player.mode).toBe(PLAYER_MODE.SWIMMING);
  }
});

test("fast abandoned planes spiral down nearby and crash on land", async () => {
  for (const id of ["skyhawk", "seaplane"]) {
    const { room, v } = await bailOut(id, 0);
    expect(v.fallAngle).toBeGreaterThan(0);
    for (let i = 0; i < 80 && v.state !== "wrecked"; i++) room.step(.05);
    expect(v.state).toBe("wrecked");
    expect(Math.hypot(v.x, v.z)).toBeLessThan(12);
  }
});
