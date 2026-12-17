import { describe, expect, test } from "bun:test";
import {
  applyDirectDamage,
  applyImpactDamage,
  createDamageState,
  getDamageSpeedMultiplier,
  stepDamageAndExplosions,
} from "../../shared/vehicle-damage.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";
import {
  resolveVehiclePairCollision,
  stepVehicle,
} from "../../shared/vehicle-physics.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";

describe("Vehicle damage, fire & chain-reaction explosions", () => {
  test("first several player collisions are absorbed by forgiving bumper grace hits before damage starts", () => {
    const car = {
      id: "player_car",
      x: 0,
      z: 0,
      speed: 14,
      damage: createDamageState(100, { graceHits: 3, isNpc: false }),
    };

    // First 3 moderate wall bumps should just bump out without losing HP
    for (let i = 0; i < 3; i++) {
      const res = applyImpactDamage(car, 14, { ignoreCooldown: true });
      expect(res.damaged).toBe(false);
      expect(res.absorbed).toBe(true);
      expect(car.damage.hp).toBe(100);
    }

    // Subsequent hard impacts chew through HP and progress stages
    const hit4 = applyImpactDamage(car, 20, { ignoreCooldown: true });
    expect(hit4.damaged).toBe(true);
    expect(car.damage.hp).toBeLessThan(100);
  });

  test("damage stages slow vehicle down and transition burning -> wrecked detonation", () => {
    const car = {
      id: "v1",
      x: 0,
      z: 0,
      speed: 18,
      damage: createDamageState(100, { graceHits: 0, isNpc: false }),
    };

    // Below threshold does nothing
    expect(applyImpactDamage(car, 4.0, { ignoreCooldown: true }).damaged).toBe(false);

    // Drop into smoke (<= 55)
    applyDirectDamage(car, 50);
    expect(car.damage.stage).toBe("smoke");
    expect(car.speedMultiplier).toBeCloseTo(0.78, 2);

    // Drop into heavy_smoke (<= 25)
    applyDirectDamage(car, 30);
    expect(car.damage.stage).toBe("heavy_smoke");
    expect(car.speedMultiplier).toBeCloseTo(0.58, 2);

    // Drop to 0 -> burning with ~2.5s countdown
    applyDirectDamage(car, 25);
    expect(car.damage.stage).toBe("burning");
    expect(car.damage.exploded).toBe(false);
    expect(car.damage.burnTimer).toBeGreaterThan(2.0);

    // Step 2.6 seconds -> detonates into wrecked
    let events = [];
    for (let i = 0; i < 26; i++) {
      events.push(...stepDamageAndExplosions([car], 0.1));
    }
    expect(events.length).toBe(1);
    expect(events[0].type).toBe("exploded");
    expect(events[0].id).toBe("v1");
    expect(car.damage.stage).toBe("wrecked");
    expect(car.damage.exploded).toBe(true);
    expect(car.speed).toBe(0);
    expect(getDamageSpeedMultiplier("wrecked")).toBe(0);
  });

  test("NPC vehicles are easier to damage, burn faster, and trigger chain-reaction explosions", () => {
    const playerCar = {
      id: "p1",
      x: 0,
      z: 0,
      speed: 0,
      damage: createDamageState(100, { isNpc: false, graceHits: 0 }),
    };
    const npcCarA = {
      id: "npcA",
      x: 0,
      z: 0,
      speed: 0,
      isNpc: true,
      damage: createDamageState(58, { isNpc: true, graceHits: 0 }),
    };
    const npcCarB = {
      id: "npcB",
      x: 4.5,
      z: 0,
      speed: 0,
      isNpc: true,
      damage: createDamageState(58, { isNpc: true, graceHits: 0 }),
    };
    const farCar = {
      id: "far",
      x: 30,
      z: 0,
      speed: 0,
      isNpc: true,
      damage: createDamageState(58, { isNpc: true, graceHits: 0 }),
    };

    // Same impact hurts NPC noticeably more than player car
    const pHit = applyImpactDamage(playerCar, 15, { ignoreCooldown: true });
    const nHit = applyImpactDamage(npcCarA, 15, { ignoreCooldown: true });
    expect(nHit.hpLost).toBeGreaterThan(pHit.hpLost);

    // Ignite npcCarA and watch chain reaction detonate npcCarB while farCar stays intact
    applyDirectDamage(npcCarA, 80);
    expect(npcCarA.damage.stage).toBe("burning");
    expect(npcCarA.damage.burnTimer).toBeLessThan(2.0);

    const allEvents = [];
    for (let i = 0; i < 60; i++) {
      allEvents.push(...stepDamageAndExplosions([npcCarA, npcCarB, farCar], 0.1));
    }

    const explodedIds = allEvents.map((e) => e.id);
    expect(explodedIds).toContain("npcA");
    expect(explodedIds).toContain("npcB");
    expect(explodedIds).not.toContain("far");
    expect(farCar.damage.stage).toBe("intact");
  });

  test("anti-stuck wall push-out deflects cars away from obstacles and mass-weighted collisions favor heavy trucks", () => {
    // Wall right ahead of car driving east
    const wall = { x: 4, z: 2.2, halfW: 2.0, halfD: 4.0 };
    const car = { x: 0.5, z: 2.2, heading: Math.PI * 0.5, speed: 18 };
    const res = stepVehicle(car, { up: true }, 0.05, [wall], getVehicleSpec("blueSportGT"));
    expect(res.collided).toBe(true);
    expect(res.impactSpeed).toBeGreaterThan(10);
    // Car was pushed back cleanly to the west of the wall with outward bump impulse
    expect(car.x).toBeLessThan(wall.x - wall.halfW);
    expect(car.bumpVx).toBeLessThan(0);

    // Mass-weighted vehicle pair collision: Fire Truck vs Beach Buggy
    const fireTruck = {
      id: "ft",
      x: 0,
      z: 2.2,
      heading: Math.PI * 0.5,
      speed: 16,
      spec: getVehicleSpec("fireTruck"),
    };
    const buggy = {
      id: "bg",
      x: 2.2,
      z: 2.2,
      heading: Math.PI * 0.5,
      speed: 0,
      spec: getVehicleSpec("beachBuggy"),
    };
    const pair = resolveVehiclePairCollision(fireTruck, buggy);
    expect(pair.collided).toBe(true);
    // Light buggy gets shoved much harder than heavy fire truck!
    expect(Math.abs(buggy.bumpVx)).toBeGreaterThan(Math.abs(fireTruck.bumpVx) * 3);
  });

  test("cars colliding with bikes launch, spin, bounce, and tip bikes onto their side", () => {
    const car = {
      id: "car1",
      x: 0,
      z: 0,
      heading: Math.PI * 0.5,
      speed: 14,
      spec: getVehicleSpec("blueSportGT"),
    };
    const bike = {
      id: "bike1",
      x: 1.5,
      z: 0.2,
      heading: 0,
      speed: 0,
      spec: getVehicleSpec("bicycle"),
    };

    const pair = resolveVehiclePairCollision(car, bike);
    expect(pair.collided).toBe(true);
    expect(Math.abs(bike.bumpVx)).toBeGreaterThan(10);
    expect(Math.abs(bike.fallTarget)).toBeGreaterThan(1.2);
    expect(bike.bounceVy).toBeGreaterThan(1.5);
    expect(Math.abs(bike.spinVel)).toBeGreaterThan(1);

    const startX = bike.x;
    let peakBounceY = 0;
    for (let i = 0; i < 60; i++) {
      stepVehicle(bike, {}, 1 / 30, [], bike.spec);
      if (bike.bounceY > peakBounceY) peakBounceY = bike.bounceY;
    }

    // Bike should have slid several meters, bounced into the air, and settled on its side
    expect(bike.x - startX).toBeGreaterThan(3.5);
    expect(peakBounceY).toBeGreaterThan(0.3);
    expect(bike.bounceY).toBe(0);
    expect(Math.abs(bike.fallAngle)).toBeGreaterThan(1.3);
  });

  test("exploded vehicles stop immediately and are garbage-collected when players are far", () => {
    const reg = new VehicleRegistry({ parkedVehicles: [], trafficCount: 0 });
    const car = reg.spawnVehicle({
      modelId: "redHatchback",
      x: 0,
      z: 0,
      heading: 0,
      speed: 12,
      state: VEHICLE_STATE.TRAFFIC,
      trafficData: { x: 0, z: 0, heading: 0, speed: 12 },
    });
    const players = new Map([["p1", { id: "p1", x: 10, z: 0, heading: 0, speed: 0, mode: "on_foot" }]]);

    // Trigger explosion via burning countdown
    applyDirectDamage(car, car.damage.maxHp + 100);
    expect(car.damage.stage).toBe("burning");
    for (let i = 0; i < 60; i++) reg.step(0.1, i, players);

    // Must be wrecked, stationary, and detached from traffic AI
    expect(car.state).toBe(VEHICLE_STATE.WRECKED);
    expect(car.speed).toBe(0);
    expect(car.trafficData).toBeNull();
    expect(reg.get(car.netId)).not.toBeNull();

    // Still present while player is close (after 15s)
    for (let i = 0; i < 150; i++) reg.step(0.1, 100 + i, players);
    expect(reg.get(car.netId)).not.toBeNull();

    // Once player moves far away (> INTEREST_RADIUS), wreck is garbage-collected
    players.get("p1").x = 200;
    reg.step(0.1, 300, players);
    expect(reg.get(car.netId)).toBeNull();
  });

  test("fallen bikes do not re-enter traffic while visible to a player", () => {
    const reg = new VehicleRegistry({ parkedVehicles: [], trafficCount: 0 });
    const bike = reg.spawnVehicle({
      modelId: "bicycle",
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      state: VEHICLE_STATE.PARKED,
    });
    bike.abandoned = true;
    bike.fallAngle = 1.48;
    bike.fallTarget = 1.48;

    const nearObserver = [{ x: 20, z: 0 }];
    reg.recoverAbandoned(bike, 10, nearObserver);
    expect(bike.state).toBe(VEHICLE_STATE.PARKED);
    expect(bike.fallAngle).toBeCloseTo(1.48, 2);
  });
});
