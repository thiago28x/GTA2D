import { expect, it } from "bun:test";
import { replayDriving } from "../../game3d/vehicle-prediction.js";
import { NetClient, NET_STATE } from "../../game3d/net.js";
import { createTouchPedals, sampleTouchStick, touchDriveInput } from "../../game3d/touch-joystick.js";
import { dispatchActiveRoomAction } from "../realtime/active-room-actions.js";
import { sanitizeInput } from "../../shared/protocol.js";
import { stepPlayerOnFoot, vehicleObstacle } from "../../shared/player-physics.js";
import { DEFAULT_VEHICLE_SPEC, stepVehicle } from "../../shared/vehicle-physics.js";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";

async function setup() {
  const store = await createStore({ memory: true });
  const room = new GameRoom({ store, trafficCount: 0 });
  const { player } = await room.addPlayer({ id: "local", username: "local" });
  player.x = player.z = 0;
  const client = new NetClient();
  client.state = NET_STATE.ONLINE;
  client.ws = {
    readyState: WebSocket.OPEN,
    send(raw) { dispatchActiveRoomAction(room, player.id, JSON.parse(raw), false); },
  };
  return { room, player, client };
}

for (const fps of [8, 14, 40, 60, 144]) {
  it(`keeps predicted motion aligned at ${fps} FPS with 20 Hz ticks`, async () => {
    const { room, player, client } = await setup();
    const local = { ...player };
    let tick = 0;
    for (let frame = 1; frame <= fps * 3; frame++) {
      while ((tick + 1) / 20 <= frame / fps) {
        room.step(0.05);
        tick++;
      }
      const input = frame <= fps ? { right: true, sprint: true } : frame <= 2 * fps ? { up: true } : {};
      client.recordInput(input, 0, 1 / fps);
      for (let left = 1 / fps; left > 1e-9; left -= 0.05) {
        stepPlayerOnFoot(local, input, Math.min(left, 0.05), { azimuth: 0 });
      }
      const { self } = room.buildSnapshotFor(player.id).snapshot;
      client.acknowledge(self.lastSeq);
      const replay = { ...self, animPhase: 0 };
      for (const cmd of client.predictedInputs()) {
        stepPlayerOnFoot(replay, cmd, cmd.dt, { azimuth: cmd.azimuth });
      }
      expect(Math.hypot(replay.x - local.x, replay.z - local.z)).toBeLessThan(0.01);
    }
    room.step(0.05);
    expect(player.lastSeq).toBe(60);
    expect(player.x).toBeCloseTo(local.x, 6);
    expect(player.z).toBeCloseTo(local.z, 6);
  });
}

it("a stalled uplink cannot keep the player running through old steps after release", async () => {
  const {room, player, client} = await setup();
  for (let i = 0; i < 25; i++) room.step(.05);
  for (let i = 0; i < 25; i++) client.sendInput({moveX:1, moveY:0, sprint:true}, .05);
  for (let i = 0; i < 8; i++) {
    client.sendInput({}, .05);
    room.step(.05);
  }
  expect(player.lastSeq).toBe(client.seq);
  expect(player.speed).toBe(0);
  expect(player.x).toBeLessThan(2);
});

it("delayed foot and vehicle snapshots cannot undo newer enter, exit or re-entry requests", async () => {
  const {room, player, client} = await setup();
  const car = room.vehicles.spawnVehicle({modelId:"redHatchback", x:3, z:0});
  const self = () => room.buildSnapshotFor(player.id).snapshot.self;
  const walking = self();
  client.sendVehicleEnter(car.netId);
  for (let i = 0; i < 50; i++) room.step(.05);
  const seated = self();
  expect(seated.vehicleId).toBe(car.netId);
  expect(client.acceptMovement(walking)).toBe(false);
  expect(client.acceptMovement(seated)).toBe(true);
  client.sendVehicleExit();
  const outside = self();
  expect(outside.vehicleId).toBeNull();
  expect(client.acceptMovement(seated)).toBe(false);
  client.sendVehicleEnter(car.netId);
  expect(client.acceptMovement(outside)).toBe(false);
  expect(client.acceptMovement(seated)).toBe(false);
  expect(client.acceptMovement(self())).toBe(true);
  expect(self().vehicleId).toBe(car.netId);
});

it("the final partial walk reaches the door before the range check, using only earned time", async () => {
  for (const paid of [true, false]) {
    const {room, player, client} = await setup();
    const car = room.vehicles.spawnVehicle({modelId:"redHatchback", x:6.61, z:0});
    if (paid) room.step(.05);
    client.recordInput({moveX:1, moveY:0}, 0, .04);
    client.sendVehicleEnter(car.netId);
    const self = () => room.buildSnapshotFor(player.id).snapshot.self;
    if (!paid) {
      expect(player.x).toBe(0);
      expect(client.acceptMovement(self())).toBe(false);
      room.step(.05);
    }
    expect(player.vehicleId).toBe(car.netId);
    expect(client.acceptMovement(self())).toBe(true);
    expect(client.unsentInput).toBeNull();
  }
});

it("rechecks occupancy after the approach, honours cancellation and accepts genuine denials", async () => {
  for (const cancel of [true, false]) {
    const {room, player, client} = await setup();
    const car = room.vehicles.spawnVehicle({modelId:"redHatchback", x:6.61, z:0});
    client.sendInput({right:true}, .05);
    client.sendVehicleEnter(car.netId);
    if (cancel) client.sendVehicleExit();
    else {
      const {player: other} = await room.addPlayer({id:"other",username:"other"});
      other.x = car.x;
      other.z = car.z;
      expect(room.handleVehicleEnter(other.id, car.netId).ok).toBe(true);
    }
    room.step(.05);
    expect(player.vehicleId).toBeNull();
    expect(client.acceptMovement(room.buildSnapshotFor(player.id).snapshot.self)).toBe(true);
  }
});

it("discards poses with incomplete history and applies only the newest walking pose per frame", async () => {
  const {room, player, client} = await setup();
  const self = () => room.buildSnapshotFor(player.id).snapshot.self;
  const old = self();
  for (let i=0; i<90; i++) {
    client.sendInput({right:true}, .05);
    room.step(.05);
  }
  expect(client.acceptMovement(old)).toBe(false);
  expect(client.takeFootPose()).toBeNull();
  expect(client.acceptMovement(self())).toBe(true);
  client.sendInput({}, .05);
  room.step(.05);
  const newest = self();
  client.acknowledge(newest.lastSeq);
  expect(client.acceptMovement(newest)).toBe(true);
  expect(client.takeFootPose()).toBe(newest);
  expect(client.takeFootPose()).toBeNull();
});

it("waits for a whole command and never spends the same time twice", async () => {
  const { room, player, client } = await setup();
  client.sendInput({ right: true }, 0.05);
  client.sendInput({ right: true }, 0.05);
  room.step(0.05);
  expect(player.lastSeq).toBe(1);
  room.step(0.025);
  expect(player.lastSeq).toBe(1);
  room.step(0.025);
  expect(player.lastSeq).toBe(2);
  expect(player.vx).toBeCloseTo(2.8);
  for (let i = 0; i < 10; i++) room.step(0.05);
  expect(player.vx).toBe(0);
});

it("accepts car entry inside the doubled radius and rejects it outside", async () => {
  const { room, player } = await setup();
  const car = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0 });
  player.x = 6.61;
  expect(room.handleVehicleEnter(player.id, car.netId).code).toBe("TOO_FAR");

  player.x = 6.59;
  expect(room.handleVehicleEnter(player.id, car.netId).ok).toBe(true);
  expect(player.vehicleId).toBe(car.netId);
});

it("publishes the driver's vehicle model and clears it after exiting", async () => {
  const { room, player } = await setup();
  const taxi = room.vehicles.spawnVehicle({ modelId: "yellowTaxiCab", x: 0, z: 0 });
  expect(room.handleVehicleEnter(player.id, taxi.netId).ok).toBe(true);

  room.step(0.05);
  expect(player.vehicleModel).toBe("yellowTaxiCab");

  expect(room.handleVehicleExit(player.id).ok).toBe(true);
  room.step(0.05);
  expect(player.vehicleModel).toBeNull();
});

it("isolates driving from queued walking and preserves batched throttle across jitter", async () => {
  const { room, player, client } = await setup();
  const car = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0 });
  client.sendInput({ down: true }, 0.05);
  expect(room.handleVehicleEnter(player.id, car.netId).ok).toBe(true);
  const expected = { ...car };
  for (let i = 0; i < 5; i++) {
    room.step(0.05);
    for (let j = 0; j < 2; j++) {
      client.sendInput({ up: true }, 0.05);
      stepVehicle(expected, { up: true }, 0.05, [], car.spec);
    }
    room.step(0.05);
    expect(car.speed).toBeCloseTo(expected.speed, 6);
    expect(car.z).toBeCloseTo(expected.z, 6);
  }
  client.sendInput({ up: true }, 0.05);
  expect(room.handleVehicleExit(player.id).ok).toBe(true);
  const spot = [player.x, player.z];
  room.step(0.05);
  expect([player.x, player.z]).toEqual(spot);
  expect(vehicleObstacle({ ...car, halfW: 30 })).toEqual(vehicleObstacle(car));
});

it("replays a collision without jumping through the parked car", async () => {
  const { room, player, client } = await setup();
  const driver = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0, speed: 14 });
  const parked = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 3 });
  room.handleVehicleEnter(player.id, driver.netId);
  const start = room.vehicles.serializeHot(driver);
  const obstacle = {
    spec: parked.spec, netState: parked.state, targetX: parked.x, targetZ: parked.z,
    targetSpeed: 0, targetHeading: 0,
  };
  for (let i = 0; i < 4; i++) {
    client.sendInput({ up: true }, 0.05);
    room.step(0.05);
  }
  const replay = replayDriving(driver, start, client.predictedInputs(), [driver, obstacle], [], null);
  expect(parked.state).toBe("coasting");
  expect(parked.z).toBeGreaterThan(3);
  expect(obstacle.targetZ).toBe(3);
  expect(obstacle.contactTarget.z).toBeCloseTo(parked.z, 5);
  expect(replay.z).toBeCloseTo(driver.z, 5);
  expect(replay.speed).toBeCloseTo(driver.speed, 5);
  expect(replay.bumpVz).toBeCloseTo(driver.bumpVz, 5);
});

it("keeps a partial-frame key release in order", async () => {
  const { client } = await setup();
  client.recordInput({ up: true }, 0.5, 0.018);
  client.recordInput({ up: false }, 0.7, 0.01);
  expect(client.pendingInputs).toHaveLength(1);
  expect(client.pendingInputs[0]).toMatchObject({ up: true, azimuth: 0.5, dt: 0.018 });
  client.acknowledge(1);
  expect(client.predictedInputs()).toEqual([{ up: false, azimuth: 0.7, dt: 0.01 }]);
});

it("bounds both driving axes and falls back to direction keys for incomplete or invalid pairs", () => {
  expect(sanitizeInput({ throttle: 10, steer: -2 })).toMatchObject({ throttle: 1, steer: -1 });
  for (const steer of [undefined, null, NaN, Infinity, "1"]) {
    const input = sanitizeInput({ up: true, throttle: 0.25, steer });
    expect(input.up).toBe(true);
    expect(input.throttle).toBeUndefined();
    expect(input.steer).toBeUndefined();
  }
});

it("holds partial forward and reverse speeds and coasts when easing off", () => {
  const car = { x: 0, z: 0, heading: 0, speed: 0 };
  const spec = DEFAULT_VEHICLE_SPEC;
  for (const throttle of [0.3, 1, -0.4, -1]) {
    for (let i = 0; i < 100; i++) stepVehicle(car, { throttle, steer: 0 }, 0.05);
    const limit = throttle > 0 ? spec.maxSpeed : spec.reverseMax;
    expect(car.speed).toBeCloseTo(limit * Math.abs(throttle));
    const coast = { ...car };
    stepVehicle(coast, {}, 0.05);
    stepVehicle(car, { throttle: throttle / 2, steer: 0 }, 0.05);
    expect(car.speed).toBeCloseTo(coast.speed);
  }
});

it("softens analog turns at speed and preserves keyboard and handbrake turns", () => {
  function turn(speed, input) {
    const car = { x: 0, z: 0, heading: 0, speed };
    stepVehicle(car, input, 0.05);
    return car.heading;
  }
  const gentle = { throttle: 0, steer: 0.3 };
  expect(turn(25, gentle)).toBeLessThan(turn(6, gentle));
  expect(turn(6, gentle)).toBeCloseTo(turn(6, { left: true }) * 0.3);
  expect(turn(25, { left: true })).toBeCloseTo(turn(6, { left: true }));
  expect(turn(25, { ...gentle, steer: 1, brake: true })).toBeCloseTo(turn(25, { left: true, brake: true }));
});

it("weights analog samples by time, splitting a long frame and preserving release order", async () => {
  const { client } = await setup();
  const forward = { up: true, left: true, throttle: 0.25, steer: 0.1 };
  client.recordInput(forward, 0, 0.02);
  client.recordInput({ ...forward, throttle: 0.75, steer: 0.6 }, 0, 0.07);
  const [first, rest] = client.predictedInputs();
  expect(first.dt).toBeCloseTo(0.05);
  expect(first.throttle).toBeCloseTo(0.55);
  expect(first.steer).toBeCloseTo(0.4);
  expect(rest.dt).toBeCloseTo(0.04);
  expect(rest.throttle).toBe(0.75);
  client.recordInput({}, 0, 0.01);
  expect(client.pendingInputs).toHaveLength(2);
  expect(client.unsentInput.throttle).toBeUndefined();
});

it("replays changing touch pressure at 20 Hz without sending every render frame", async () => {
  const { room, player, client } = await setup();
  const car = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0 });
  room.handleVehicleEnter(player.id, car.netId);
  const start = room.vehicles.serializeHot(car);
  const local = { ...car };
  const pedals = { ...createTouchPedals(), gas: true };
  for (let frame = 0; frame < 120; frame++) {
    const stick = sampleTouchStick(8 + frame / 12, 0, 40, true);
    const input = touchDriveInput({}, stick, pedals, local.speed, 1 / 120);
    client.recordInput(input, 0, 1 / 120);
    stepVehicle(local, input, 1 / 120, [], car.spec);
    if (frame % 6 === 5) room.step(0.05);
  }
  expect(client.pendingInputs).toHaveLength(20);
  expect(car.speed).toBeGreaterThan(0);
  expect(car.heading).toBeLessThan(0);
  const replay = replayDriving(car, start, client.predictedInputs(), [], [], null);
  expect(replay.speed).toBeCloseTo(car.speed, 6);
  expect(replay.heading).toBeCloseTo(car.heading, 6);
  expect(Math.hypot(local.x - car.x, local.z - car.z)).toBeLessThan(0.03);
});

it("keeps a one-second accelerating turn within 3 cm of the room at different frame rates", async () => {
  const { room, player, client } = await setup();
  const car = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0 });
  room.handleVehicleEnter(player.id, car.netId);
  const start = { ...car };
  const input = { up: true, left: true };
  for (let i = 0; i < 20; i++) {
    client.sendInput(input, 0.05);
    room.step(0.05);
  }
  for (const fps of [14, 40, 60, 144]) {
    const local = { ...start };
    for (let i = 0; i < fps; i++) {
      for (let left = 1 / fps; left > 1e-9; left -= 0.05) {
        stepVehicle(local, input, Math.min(left, 0.05), [], car.spec);
      }
    }
    expect(Math.hypot(local.x - car.x, local.z - car.z)).toBeLessThan(0.03);
  }
});

it("refreshes a parked car that moved while out of view, then lets it sleep", async () => {
  const { room, player } = await setup();
  const parked = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 5, z: 0 });
  const snapshot = () => room.buildSnapshotFor(player.id).snapshot.vehicles;
  expect(snapshot()).toHaveLength(1);
  expect(snapshot()).toHaveLength(0);
  player.x = 100;
  room.step(0.05);
  parked.x = 7;
  parked.dirtyTick = room.tickCount;
  room.vehicles.grid.upsert(parked.netId, parked.x, parked.z);
  expect(snapshot()).toHaveLength(0);
  player.x = 0;
  room.step(0.05);
  expect(snapshot()[0].x).toBe(7);
  expect(snapshot()).toHaveLength(0);
});

it("retires out-of-range cars once and wakes even unchanged parked cars on return", async () => {
  const { room, player } = await setup();
  const car = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 5, z: 0 });
  const snapshot = () => room.buildSnapshotFor(player.id).snapshot;
  expect(snapshot().vehicles[0].n).toBe(car.netId);
  expect(snapshot().removedVehicles).toBeUndefined();
  player.x = 100;
  expect(snapshot().removedVehicles).toEqual([car.netId]);
  expect(snapshot().removedVehicles).toBeUndefined();
  player.x = 0;
  expect(snapshot().vehicles[0].n).toBe(car.netId);
  expect(snapshot().vehicles).toHaveLength(0);
});

it("synchronizes both drivers after a collision in the same server tick", async () => {
  const { room, player } = await setup();
  const { player: second } = await room.addPlayer({ id: "second", username: "second" });
  second.x = 0;
  second.z = -3;
  const a = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0 });
  const b = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: -3, speed: 18 });
  room.handleVehicleEnter(player.id, a.netId);
  room.handleVehicleEnter(second.id, b.netId);
  room.enqueueInput(second.id, { seq: 1, up: true, dt: 0.05 });
  room.step(0.05);
  expect(a.z).toBeGreaterThan(0);
  expect(player.z).toBe(a.z);
  expect(second.z).toBe(b.z);
});

it("keeps the rear axle sliding through a room snapshot and pending steering inputs", async () => {
  const { room, player, client } = await setup();
  const car = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0 });
  expect(room.handleVehicleEnter(player.id, car.netId).ok).toBe(true);
  car.speed = 19;
  const input = { up: true, brake: true, left: true };
  for (let i = 0; i < 6; i++) {
    client.sendInput(input, 0.05);
    room.step(0.05);
  }
  expect(car.drifting).toBe(true);
  expect(car.speed).toBeGreaterThan(12);
  const snapshot = JSON.parse(JSON.stringify(room.vehicles.serializeHot(car)));
  const pending = [];
  for (let i = 0; i < 4; i++) {
    client.sendInput(input, 0.05);
    pending.push({ ...input, dt: 0.05 });
    room.step(0.05);
  }
  const replay = replayDriving(car, snapshot, pending, [], [], null);
  expect(replay.drifting).toBe(true);
  expect(Math.hypot(replay.x - car.x, replay.z - car.z)).toBeLessThan(0.02);
  expect(replay.slipAngle).toBeCloseTo(car.slipAngle, 2);
  for (let i = 0; i < 7; i++) {
    client.sendInput({ up: true }, 0.05);
    room.step(0.05);
  }
  expect(car.driftFactor).toBe(0);
  expect(car.slipAngle).toBe(0);
});

it("stops forward and reverse driving on the first map input and releases on close", async () => {
  const { room, player, client } = await setup();
  const car = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0 });
  expect(room.handleVehicleEnter(player.id, car.netId).ok).toBe(true);
  for (const speed of [18, -5]) {
    car.speed = speed;
    const { x, z } = car;
    client.sendInput({ mapStop: true }, 0.05);
    room.step(0.05);
    expect(car).toMatchObject({ x, z, speed: 0 });
    client.sendInput({ up: true }, 0.05);
    room.step(0.05);
    expect(car.speed).toBeGreaterThan(0);
  }
});

it("keeps service brakes, two-wheelers and unoccupied cars out of the handbrake slide", () => {
  for (const [category, driverNetId, serviceBrake] of [
    ["sports", 1, true], ["motorcycle", 1, false], ["bicycle", 1, false], ["sports", 0, false],
  ]) {
    const state = { x: 0, z: 0, speed: 18, heading: 0, driverNetId };
    const input = { left: true, serviceBrake, brake: !serviceBrake };
    for (let i = 0; i < 6; i++) stepVehicle(state, input, 0.05, [], { ...DEFAULT_VEHICLE_SPEC, category });
    expect(state.speed).toBeLessThan(10);
    expect(state.driftFactor || 0).toBe(0);
  }
});

it("replays an assisted bend at full throttle without braking or changing top speed", async () => {
  const { room, player, client } = await setup();
  const car = room.vehicles.spawnVehicle({ modelId: "redHatchback", x: 0, z: 0 });
  expect(room.handleVehicleEnter(player.id, car.netId).ok).toBe(true);
  car.speed = car.spec.maxSpeed;
  const pedals = { ...createTouchPedals(), gas: true, gasTime: 2 };
  const start = room.vehicles.serializeHot(car);
  const local = { ...car };
  for (let i = 0; i < 7; i++) {
    const assist = { blend: 1, steer: 0.55, thumbScale: 1 };
    const input = touchDriveInput({}, null, pedals, local.speed, 0.05, assist);
    client.recordInput(input, 0, 0.05);
    stepVehicle(local, input, 0.05, [], car.spec);
    room.step(0.05);
  }
  const replay = replayDriving(car, start, client.predictedInputs(), [], [], null);
  for (const v of [car, local, replay]) {
    expect(v.drifting).toBe(true);
    expect(v.speed).toBeCloseTo(car.spec.maxSpeed, 5);
    expect(v.heading).toBeCloseTo(car.heading, 5);
    expect(v.velHeading).toBeCloseTo(car.velHeading, 5);
    expect(Math.hypot(v.x - car.x, v.z - car.z)).toBeLessThan(0.01);
  }
  pedals.brake = true;
  const stop = touchDriveInput({}, null, pedals, car.speed, 0.05);
  client.recordInput(stop, 0, 0.05);
  room.step(0.05);
  expect(car.drifting).toBe(false);
  expect(car.speed).toBeLessThan(car.spec.maxSpeed);
});
