import { describe, expect, test } from "bun:test";
import { Combat } from "../../shared/combat.js";
import { Police, RESPONSE } from "../../shared/police.js";
import { applyDirectDamage, createDamageState } from "../../shared/vehicle-damage.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";

function combatSetup() {
  const tank = {
    netId: 1, modelId: "tank", x: 0, z: 0, heading: 0, turretHeading: 0, speed: 0,
    state: "driven", driverId: "p1", driverNetId: 1,
    spec: VEHICLE_SPECS.tank, damage: createDamageState(3200),
  };
  const car = {
    netId: 2, modelId: "redHatchback", x: 0, z: 20, heading: 0, speed: 0,
    state: "parked", driverNetId: 0,
    spec: VEHICLE_SPECS.redHatchback, damage: createDamageState(800),
  };
  const police = {
    units: [], people: { npcs: [] }, reports: [], maxReports: 0,
    report(p, points) { this.reports.push(points); },
    reportMax() { this.maxReports += 1; },
  };
  const player = { id: "p1", x: 0, z: 0, heading: 0, vehicleId: 1, mode: "vehicle" };
  const room = {
    tickCount: 1, colliders: [], police,
    players: new Map([["p1", player]]),
    vehicles: {
      vehicles: new Map([[1, tank], [2, car]]),
      get: (id) => (id === 1 ? tank : id === 2 ? car : null),
    },
  };
  return { tank, car, police, player, combat: new Combat(room) };
}

describe("tank core kit", () => {
  test("cannon validates driver, enforces reload, splash one-shots a car, max wanted", () => {
    const { car, police, player, combat } = combatSetup();
    expect(combat.attack(player, { weaponId: "tankCannon", heading: 0 })).toBe(true);
    expect(police.maxReports).toBe(1);
    // Reload: immediate second shot rejected, allowed after 2s.
    expect(combat.attack(player, { weaponId: "tankCannon", heading: 0 })).toBe(false);
    for (let i = 0; i < 40 && car.damage.stage !== "burning"; i++) combat.step(0.05);
    expect(car.damage.stage).toBe("burning");
    expect(car.damage.hp).toBe(0);
    combat.time += 2000;
    expect(combat.attack(player, { weaponId: "tankCannon", heading: 0 })).toBe(true);
  });

  test("cannon rejected on foot and in a normal car", () => {
    const { tank, player, combat } = combatSetup();
    player.vehicleId = null;
    player.mode = "foot";
    expect(combat.attack(player, { weaponId: "tankCannon", heading: 0 })).toBe(false);
    player.vehicleId = 2;
    player.mode = "vehicle";
    expect(combat.attack(player, { weaponId: "tankCannon", heading: 0 })).toBe(false);
    expect(tank.damage.hp).toBe(3200);
  });

  test("armor: bullets chip, explosions bite at half", () => {
    const tank = { modelId: "tank", damage: createDamageState(3200) };
    expect(applyDirectDamage(tank, 100).hpLost).toBe(5);
    expect(applyDirectDamage(tank, 1000, { isBlast: true }).hpLost).toBe(625);
    const car = { modelId: "redHatchback", damage: createDamageState(800) };
    expect(applyDirectDamage(car, 100).hpLost).toBe(100);
  });

  test("tracks pivot in place and roll over small props", () => {
    const s = { x: 0, z: 0, heading: 0, speed: 0, bumpVx: 0, bumpVz: 0 };
    for (let i = 0; i < 60; i++) stepVehicle(s, { left: true }, 1 / 60, [], VEHICLE_SPECS.tank);
    expect(s.heading).toBeGreaterThan(0.6);
    expect(s.heading).toBeLessThan(0.8);
    expect(Math.abs(s.x)).toBeLessThan(0.01);

    const pole = [{ x: 0, z: 6, halfW: 0.4, halfD: 0.4 }];
    const t = { x: 0, z: 0, heading: 0, speed: 10, bumpVx: 0, bumpVz: 0 };
    for (let i = 0; i < 90; i++) stepVehicle(t, { up: true }, 1 / 60, pole, VEHICLE_SPECS.tank);
    expect(t.z).toBeGreaterThan(8); // drove straight through the pole
  });

  test("crush wrecks a car and barely slows the tank", () => {
    const registry = new VehicleRegistry({
      colliderGrid: { all: [], query: () => [] }, trafficCount: 0, map: null,
    });
    const tank = registry.spawnVehicle({ modelId: "tank", x: 0, z: 0, heading: 0, state: VEHICLE_STATE.DRIVEN });
    const car = registry.spawnVehicle({ modelId: "redHatchback", x: 0, z: 3, heading: 0, state: VEHICLE_STATE.PARKED });
    tank.speed = 8;
    tank.driverId = "p1";
    registry.resolveDrivenContacts(tank, 1, [], null);
    expect(car.crushed).toBe(true);
    expect(car.damage.stage).toBe("burning");
    expect(tank.speed).toBeGreaterThan(6);
    expect(registry.serializeHot(tank).th).toBe(0);
    expect(registry.serializeHot(car).cr).toBe(1);
  });

  test("stealing a tank is five stars, driving your own is not", () => {
    const police = Object.create(Police.prototype);
    police.room = {};
    const mkPlayer = () => ({
      id: "p1", x: 0, z: 0, heading: 0, speed: 0,
      law: { points: 0, stars: 0, unseen: 0, notice: 0, noise: 0 },
    });
    const thief = mkPlayer();
    police.onVehicleEnter(thief, { modelId: "tank", ownerId: null }, null, false);
    expect(thief.law.points).toBe(RESPONSE.at(-1)[0]);
    expect(thief.law.stars).toBe(5);

    const owner = mkPlayer();
    police.onVehicleEnter(owner, { modelId: "tank", ownerId: "p1" }, null, false);
    expect(owner.law.points).toBe(0);
    expect(owner.law.stars).toBe(0);
  });
});
