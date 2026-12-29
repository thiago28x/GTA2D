import { expect, test } from "bun:test";
import { RemoteVehicleClock, updateRemoteVehiclePose } from "../../game3d/remote-vehicle-motion.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";

const makeCar = (extra = {}) => ({
  netState: VEHICLE_STATE.TRAFFIC, x: 0, z: 0, targetX: 0, targetZ: 0,
  heading: 0, targetHeading: 0, speed: 12, targetSpeed: 12, ...extra,
});

test("aligns 20 Hz snapshot ticks to monotonic time without following delivery jitter", () => {
  const clock = new RemoteVehicleClock();
  expect(clock.observe(100, 5500)).toBe(5500);
  // A tick that arrives 30 ms later than expected remains ~29 ms old.
  expect(clock.observe(101, 5580)).toBeCloseTo(5551.2, 5);
  expect(clock.observe(102, 5600)).toBe(5600);
  expect(clock.observe(null, 5615)).toBe(5615);
  // A resumed tab/new stream anchors at its first fresh sample.
  expect(clock.observe(103, 6400)).toBe(6400);
  expect(clock.observe(1, 6450)).toBe(6450);
  clock.reset(40);
  expect(clock.observe(20, 7000)).toBe(7000);
  expect(clock.observe(22, 7050)).toBe(7050);
});

test("extrapolation is bounded and leaves replay's authoritative target unchanged", () => {
  const car = makeCar({ targetZ: 5, motionSampleAt: 100 });
  updateRemoteVehiclePose(car, null, 1, 149);
  expect(car.z).toBeCloseTo(5 + 12 * 0.049, 5);
  expect(car.targetZ).toBe(5);
  updateRemoteVehiclePose(car, null, 1, 300);
  expect(car.z).toBeCloseTo(6.2, 6);
  // The new presentation clock doesn't override a predicted contact.
  updateRemoteVehiclePose(car, { x: 0, z: 4, speed: 1 }, 1, 320);
  expect(car.z).toBe(4);
  expect(car.speed).toBe(1);
});

test("parked, damaged, airborne, and sinking vehicles do not coast visually from stale motion", () => {
  for (const extra of [
    { netState: VEHICLE_STATE.PARKED },
    { netState: VEHICLE_STATE.COASTING },
    { damage: { exploded: true } },
    { altitude: 1 },
    { sinking: true },
    { targetBumpX: 2 },
  ]) {
    const car = makeCar({ targetZ: 5, motionSampleAt: 100, ...extra });
    updateRemoteVehiclePose(car, null, 1, 180);
    expect(car.z).toBe(5);
  }
  const car = makeCar({ targetZ: 30, targetHeading: Math.PI / 2, motionSampleAt: 100 });
  updateRemoteVehiclePose(car, null, 0.01, 100);
  expect(car.z).toBe(30); // Existing large-position snap.
  expect(car.heading).toBe(Math.PI / 2);
});

// Controlled straight road at 12 m/s. Physics publishes integer 20 Hz ticks
// every 67 ms. Compare against the prior arrival-time/frame-stepped target.
function speedErrorP95(fps, jitter, skipPackets, tickAware) {
  const clock = new RemoteVehicleClock();
  const vehicle = makeCar();
  const snapshots = [];
  for (let i = 0; i < 120; i++) {
    if (skipPackets && i % 18 === 8) continue;
    const sent = i * 67 + 12;
    snapshots.push({ tick: Math.floor(sent / 50), arrival: sent + 36 + jitter[i % jitter.length] });
  }
  const errors = [];
  let next = 0;
  let age = 0;
  let previousFrame = 0;
  for (let now = 0; now <= 8000; now += 1000 / fps) {
    const dt = (now - previousFrame) / 1000;
    previousFrame = now;
    while (next < snapshots.length && snapshots[next].arrival <= now) {
      const { tick, arrival } = snapshots[next++];
      vehicle.targetZ = 12 * tick * 0.05;
      vehicle.motionSampleAt = clock.observe(tick, arrival);
      age = 0;
    }
    if (!next) continue;
    const previousZ = vehicle.z;
    const alpha = 1 - Math.exp(-14 * dt);
    if (tickAware) {
      updateRemoteVehiclePose(vehicle, null, alpha, now);
    } else {
      age = Math.min(0.1, age + dt);
      vehicle.z += (vehicle.targetZ + 12 * age - vehicle.z) * alpha;
    }
    if (now >= 1000) errors.push(Math.abs((vehicle.z - previousZ) / dt - 12));
  }
  errors.sort((a, b) => a - b);
  return errors[Math.floor(errors.length * 0.95)];
}

for (const fps of [15, 30, 60]) {
  test(`reduces visible speed pulsation at ${fps} FPS for steady delivery, jitter, and missing snapshots`, () => {
    for (const [jitter, skip] of [
      [[0], false],
      [[0, 16, 4, 11, 20, 2, 40, 5], false],
      [[0, 16, 4, 11, 20, 2, 40, 5], true],
    ]) {
      const previous = speedErrorP95(fps, jitter, skip, false);
      const candidate = speedErrorP95(fps, jitter, skip, true);
      expect(candidate).toBeLessThan(previous * 0.65);
    }
  });
}

test("remains smooth through a steady turn with uneven frame times", () => {
  // Radius 12 m, one radian/s, sampled at the room's 20 Hz simulation.
  const snapshots = Array.from({ length: 140 }, (_, i) => {
    const sent = i * 67 + 12;
    const tick = Math.floor(sent / 50);
    const heading = tick * 0.05;
    return {
      tick, received: sent + 36 + [0, 16, 4, 11, 20, 2, 40, 5][i % 8],
      x: 12 * (1 - Math.cos(heading)), z: 12 * Math.sin(heading), heading,
    };
  });
  function p95(tickAware) {
    const clock = new RemoteVehicleClock();
    const car = makeCar();
    const errors = [];
    let next = 0;
    let age = 0;
    let now = 0;
    for (let frame = 0; now < 8000; frame++) {
      const dt = [0.016, 0.050, 0.033, 0.100, 0.027][frame % 5];
      now += dt * 1000;
      while (snapshots[next]?.received <= now) {
        const packet = snapshots[next++];
        Object.assign(car, {
          targetX: packet.x, targetZ: packet.z, targetHeading: packet.heading,
          motionSampleAt: clock.observe(packet.tick, packet.received),
        });
        age = 0;
      }
      if (!next) continue;
      const { x, z } = car;
      const alpha = 1 - Math.exp(-14 * dt);
      if (tickAware) {
        updateRemoteVehiclePose(car, null, alpha, now);
      } else {
        age = Math.min(0.1, age + dt);
        car.x += (car.targetX + 12 * Math.sin(car.targetHeading) * age - car.x) * alpha;
        car.z += (car.targetZ + 12 * Math.cos(car.targetHeading) * age - car.z) * alpha;
      }
      if (now > 1000) errors.push(Math.abs(Math.hypot(car.x - x, car.z - z) / dt - 12));
    }
    errors.sort((a, b) => a - b);
    return errors[Math.floor(errors.length * 0.95)];
  }
  expect(p95(true)).toBeLessThan(p95(false) * 0.65);
});

test("a remote slide carries the car along its velocity while the nose turns", () => {
  const car = makeCar({
    netState: VEHICLE_STATE.DRIVEN, targetHeading: Math.PI / 4,
    driftFactor: 1, velHeading: 0, motionSampleAt: 100,
  });
  updateRemoteVehiclePose(car, null, 1, 150);
  expect(car.heading).toBeCloseTo(Math.PI / 4, 5);
  expect(car.x).toBeCloseTo(0, 5);
  expect(car.z).toBeCloseTo(0.6, 5);
});
