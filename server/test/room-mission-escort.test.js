import { expect, test } from "bun:test";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";
import { createRoomMissionEscort, ESCORT_CAR_MODEL, ESCORT_CAR_PAINT } from "../../shared/room-mission-escort.js";

function roomStub(workshop = true) {
  const colliderGrid = { query: () => [] };
  const vehicles = new VehicleRegistry({ colliderGrid, trafficCount: 0 });
  const player = { id: "driver", vehicleId: null };
  const leader = vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0, heading: Math.PI / 2 });
  leader.driverId = player.id;
  player.vehicleId = leader.netId;
  const room = { vehicles, colliderGrid, tickCount: 0, docksidePlaytest: workshop ? { workshop: {} } : null };
  const adapter = createRoomMissionEscort(room);
  const move = (x, z = 0) => {
    leader.x = x;
    leader.z = z;
    vehicles.grid.upsert(leader.netId, x, z);
    room.tickCount++;
  };
  return { room, vehicles, player, adapter, move };
}
const target = { x: 22, z: 0, radius: 4.5 };

test("Bob escort spawns a real second visible car, which must arrive to become repaired and enterable", () => {
  const { room, vehicles, player, adapter, move } = roomStub();
  const run = {};
  expect(adapter.step(player, run, target, .05)).toEqual({ arrived: false });
  const car = vehicles.get(run.escort.netId);
  expect(car).toMatchObject({
    modelId: ESCORT_CAR_MODEL, colorHex: ESCORT_CAR_PAINT, missionEscortLocked: true,
  });
  expect(car.damage.stage).toBe("smoke");
  expect(car.x).toBeLessThan(-3);

  for (let i = 1; i <= 44; i++) {
    move(i * .5);
    expect(adapter.step(player, run, target, .05)).toEqual({ arrived: false });
  }
  expect(car.x).toBeLessThan(target.x - target.radius);
  expect(car.dirtyTick).toBe(room.tickCount);
  expect(vehicles.grid.queryRadius(car.x, car.z, 1)).toContain(car.netId);
  expect(vehicles.serializeHot(car).x).toBeCloseTo(car.x, 2);

  // The leader is already at the garage; only the Corsa's continued motion
  // can close the objective and repair this exact registry vehicle.
  let verdict;
  for (let i = 0; i < 40 && !verdict?.arrived; i++) {
    move(target.x);
    verdict = adapter.step(player, run, target, .05);
  }
  expect(verdict).toEqual({ arrived: true });
  expect(car.missionEscortLocked).toBe(false);
  expect(car.damage.stage).toBe("intact");
  expect(car.damage.hp).toBe(car.damage.maxHp);
  expect(car.speed).toBe(0);
  adapter.cleanup(player, run);
  expect(vehicles.get(car.netId)).toBe(car);

  const rejoined = roomStub();
  const restoredRun = JSON.parse(JSON.stringify(run));
  const restored = rejoined.adapter.restore(rejoined.player, restoredRun);
  expect(restored).toMatchObject({ x: car.x, z: car.z, missionEscortLocked: false, modelId: ESCORT_CAR_MODEL });
  expect(restored.damage.stage).toBe("intact");
  expect(restoredRun.escort.netId).toBe(restored.netId);
});

test("abandon removes only the unfinished escort; retry starts a fresh, independently tracked car", () => {
  const { vehicles, player, adapter } = roomStub();
  const run = {};
  adapter.step(player, run, target, .05);
  const firstId = run.escort.netId;
  adapter.cleanup(player, run);
  expect(vehicles.get(firstId)).toBeNull();
  const retry = {};
  adapter.step(player, retry, target, .05);
  expect(retry.escort.netId).not.toBe(firstId);
  expect(retry.escort.state.traveled).toBe(0);
  expect(vehicles.vehicles.size).toBe(2);
});

test("follower removal fails in the same room and the regular game never spawns an escort", () => {
  const { vehicles, player, adapter } = roomStub();
  const run = {};
  adapter.step(player, run, target, .05);
  vehicles.removeVehicle(run.escort.netId);
  expect(adapter.step(player, run, target, .05)).toEqual({ arrived: false, failure: "escort_lost" });
  expect(vehicles.vehicles.size).toBe(1);

  const normal = roomStub(false);
  const ordinaryRun = {};
  expect(normal.adapter.step(normal.player, ordinaryRun, target, .05)).toEqual({ arrived: false });
  expect(ordinaryRun.escort).toBeUndefined();
  expect(normal.vehicles.vehicles.size).toBe(1);
});

test("explicit restart retires a previously repaired mission car without removing it under the driver",()=>{
  const {vehicles,player,adapter}=roomStub();
  const run={};adapter.step(player,run,target,.05);
  const car=vehicles.get(run.escort.netId);
  run.escort.repaired=true;car.missionEscortLocked=false;
  adapter.cleanup(player,run,{restart:true});
  expect(vehicles.get(car.netId)).toBeNull();
  const next={};adapter.step(player,next,target,.05);
  const driven=vehicles.get(next.escort.netId);
  next.escort.repaired=true;driven.driverId=player.id;
  adapter.cleanup(player,next,{restart:true});
  expect(vehicles.get(driven.netId)).toBe(driven);
  expect(driven.retireMissionEscort).toBe(true);
});
