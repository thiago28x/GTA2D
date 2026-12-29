import { expect, test } from "bun:test";
import { VEHICLE_STATE } from "../../shared/protocol.js";
import { resolveVehiclePairCollision } from "../../shared/vehicle-physics.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";

const spec = { category: "economy", radius: 1.32, mass: 1 };
const car = (props = {}) => ({ x: 0, z: 0, heading: 0, speed: 14, spec, ...props });
const driver = (props = {}) => car({ state: VEHICLE_STATE.DRIVEN, ...props });
const npc = (props = {}) => car({ z: 2.2, speed: 6, state: VEHICLE_STATE.TRAFFIC, ...props });
const contact = (a, b, walls = [], others = []) =>
  resolveVehiclePairCollision(a, b, null, walls, {}, [a, b, ...others]);

test("rear bumper pushes only the moving NPC aside, retaining both cars' speeds", () => {
  const a = driver({ bumpVx: 0.05 });
  const b = npc();
  const before = { ...a };
  expect(contact(a, b)).toMatchObject({ collided: true, impactSpeed: 0, trafficRearBump: true });
  expect(a).toEqual(before);
  expect(Math.abs(b.x)).toBeGreaterThan(1);
  expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan((spec.radius * 2) * 0.88);
  expect(b.speed).toBe(6);
});

test("rear shove uses the free side and falls back to ordinary impact if both sides are blocked", () => {
  const right = { x: 1.86, z: 2.45, halfW: 0.44, halfD: 1 };
  const left = { ...right, x: -right.x };
  const b = npc();
  expect(contact(driver(), b, [right]).trafficRearBump).toBe(true);
  expect(b.x).toBeLessThan(0);
  const a = driver();
  expect(contact(a, npc(), [right, left]).trafficRearBump).toBeUndefined();
  expect(a.speed).toBeLessThan(14);

  const obstacles = [car({ x: 2.73, z: 2.2 }), car({ x: -2.73, z: 2.2 })];
  expect(contact(driver(), npc(), [], obstacles).trafficRearBump).toBeUndefined();
});

test("other player cars, stationary cars, bikes, reverse, head-on and side impacts stay normal", () => {
  const cases = [
    [driver(), npc({ state: VEHICLE_STATE.PARKED, speed: 0 })],
    [driver(), npc({ speed: 0 })],
    [driver(), npc({ state: VEHICLE_STATE.DRIVEN, driverId: "other" })],
    [driver(), npc({ x: 2, z: 0.3 })],
    [driver(), npc({ heading: Math.PI })],
    [driver({ speed: -6 }), npc({ z: -2.2 })],
    [driver(), npc({ spec: { ...spec, category: "motorcycle" } })],
  ];
  for (const [a, b] of cases) {
    const result = contact(a, b);
    expect(result.collided).toBe(true);
    expect(result.trafficRearBump).toBeUndefined();
  }
});

test("authoritative vehicle registry keeps NPC lane offset and player health after a rear shove", () => {
  const registry = new VehicleRegistry({ trafficCount: 0 });
  const a = registry.spawnVehicle({
    modelId: "redHatchback", x: 0, z: 0, speed: 16, state: VEHICLE_STATE.DRIVEN,
  });
  a.driverId = "player";
  const b = registry.spawnVehicle({
    modelId: "redHatchback", x: 0, z: 2.1, speed: 6, state: VEHICLE_STATE.TRAFFIC,
    trafficData: { x: 0, z: 2.1, speed: 6, knockbackX: 0, knockbackZ: 0, knockbackVx: 0, knockbackVz: 0 },
  });
  const hp = a.damage.hp;
  registry.resolveDrivenContacts(a, 123, [], { up: true });
  expect([a.x, a.z, a.heading, a.speed, a.damage.hp]).toEqual([0, 0, 0, 16, hp]);
  expect(b.trafficData.knockbackX).toBe(b.x);
  expect(Math.abs(b.x)).toBeGreaterThan(1);
  expect(b.trafficData.x).toBe(b.x);
  expect(b.dirtyTick).toBe(123);
  expect(b.trafficData.yieldTime).toBeGreaterThan(0);
  expect(b.trafficData.tailSwing * b.x).toBeLessThan(0);
  expect(registry.serializeHot(b).rb * b.x).toBeGreaterThan(0);
});

test("moving traffic yields progressively, gives one bump and lets the player through", () => {
  for (const fps of [20, 60, 120]) {
    for (const speed of [13, 20, 32]) {
      const a = driver({ speed }), b = npc({ z: 7 });
      let warnings = 0, bumps = 0, lastX = 0;
      for (let i = 0; i < fps * 3 && a.z < b.z + 5; i++) {
        a.z += a.speed / fps;
        b.z += b.speed / fps;
        const hit = contact(a, b);
        if (hit.yielding) {
          expect(hit.collided).toBe(false);
          expect(b.x).toBeGreaterThan(lastX);
          warnings++;
        }
        if (hit.firstRearBump) bumps++;
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThanOrEqual(2 * spec.radius * 0.88);
        lastX = b.x;
      }
      expect(warnings).toBeGreaterThan(0);
      expect(bumps).toBe(1);
      expect(a.z).toBeGreaterThan(b.z);
      expect(a.speed).toBe(speed);
      expect(b.x).toBeLessThan(2.8);
    }
  }
});

test("yielding avoids a wall, respects an open passing line and ignores oncoming traffic", () => {
  const right = { x: 1.86, z: 3, halfW: 0.44, halfD: 1 };
  const b = npc({ z: 3 });
  expect(contact(driver(), b, [right]).yielding).toBe(true);
  expect(b.x).toBeLessThan(0);
  for (const other of [npc({ z: 3, heading: Math.PI }), npc({ z: 3, x: 3 }), npc({ z: 3, speed: 0 })]) {
    const before = { ...other };
    expect(contact(driver(), other).yielding).toBeFalsy();
    expect(other).toEqual(before);
  }
});
