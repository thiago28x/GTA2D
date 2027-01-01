import { describe, expect, test } from "bun:test";
import {
  applyDirectDamage,
  applyImpactDamage,
  createDamageState,
  getDamageSpeedMultiplier,
  stepDamageAndExplosions,
} from "../../shared/vehicle-damage.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";
import { Combat } from "../../shared/combat.js";
import { createLoadout } from "../../shared/weapons.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";
import {
  resolveVehiclePairCollision,
  stepVehicle,
} from "../../shared/vehicle-physics.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";

describe("Vehicle damage, fire & chain-reaction explosions", () => {
  test("a direct RPG hit detonates a full-health car on the next tick while tanks and splash retain normal damage", () => {
    const car = { id: "car", x: 0, z: 0, damage: createDamageState(3000) };
    const tank = { modelId: "tank", damage: createDamageState(3000) };
    const nearby = { damage: createDamageState(3000) };
    const direct = { isBlast: true, directRpg: true };
    applyDirectDamage(car, 160, direct);
    applyDirectDamage(tank, 160, direct);
    applyDirectDamage(nearby, 160, { isBlast: true });
    expect(stepDamageAndExplosions([car], 1 / 60)).toHaveLength(1);
    expect(car.damage.exploded).toBe(true);
    expect(tank.damage.hp).toBeGreaterThan(nearby.damage.hp);
    expect(nearby.damage.hp).toBeGreaterThan(0);
  });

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

  test("cars colliding with non-player bikes tip bikes onto their side with reduced (10%) jump and bump", () => {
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
      state: VEHICLE_STATE.TRAFFIC,
      trafficData: { x: 1.5, z: 0.2, heading: 0, speed: 0 },
      x: 1.5,
      z: 0.2,
      heading: 0,
      speed: 0,
      knockbackVx: 0,
      knockbackVz: 0,
      spec: getVehicleSpec("bicycle"),
    };

    const pair = resolveVehiclePairCollision(car, bike);
    expect(pair.collided).toBe(true);
    // Reduced 10% jump & bump (capped at 2.6 m/s horizontal, <= 1.06 m/s vertical)
    expect(Math.abs(bike.bumpVx)).toBeGreaterThan(0.5);
    expect(Math.abs(bike.bumpVx)).toBeLessThanOrEqual(2.6);
    expect(Math.abs(bike.knockbackVx)).toBeLessThanOrEqual(2.6);
    expect(Math.abs(bike.fallTarget)).toBeGreaterThan(1.2);
    expect(bike.bounceVy).toBeGreaterThan(0.2);
    expect(bike.bounceVy).toBeLessThanOrEqual(1.06);

    // Even if trafficData is detached (next tick coasting) and car hits again, jump & bump stay capped at 10%
    bike.trafficData = null;
    bike.state = VEHICLE_STATE.COASTING;
    let peakBounceY = 0;
    for (let i = 0; i < 60; i++) {
      stepVehicle(car, { up: true }, 1 / 30, [], car.spec);
      stepVehicle(bike, {}, 1 / 30, [], bike.spec);
      resolveVehiclePairCollision(car, bike);
      if (bike.bounceY > peakBounceY) peakBounceY = bike.bounceY;
    }

    expect(peakBounceY).toBeLessThan(0.1);
    expect(bike.bounceY).toBe(0);
    expect(Math.abs(bike.fallAngle)).toBeGreaterThan(1.3);
  });

  test("players on bikes have bounce and jump fully disabled while keeping clean non-stuck separation", () => {
    const car = {
      id: "car1",
      x: 0,
      z: 0,
      heading: Math.PI * 0.5,
      speed: 14,
      spec: getVehicleSpec("blueSportGT"),
    };
    const playerBike = {
      id: "playerBike",
      state: VEHICLE_STATE.DRIVEN,
      driverId: "p1",
      driverNetId: 7,
      x: 1.5,
      z: 0.2,
      heading: 0,
      speed: 6,
      bumpVx: 0,
      bumpVz: 0,
      bounceY: 0,
      bounceVy: 0,
      fallAngle: 0,
      fallTarget: 0,
      spinVel: 0,
      spec: getVehicleSpec("dirtBike"),
    };

    const pair = resolveVehiclePairCollision(car, playerBike);
    expect(pair.collided).toBe(true);
    expect(playerBike.bounceVy).toBe(0);
    expect(playerBike.bounceY).toBe(0);
    expect(playerBike.fallTarget).toBe(0);
    expect(playerBike.fallAngle).toBe(0);
    expect(playerBike.spinVel).toBe(0);
    // Keeps gentle horizontal separation velocity (not zero) so bike never staggers/sticks
    expect(Math.abs(playerBike.bumpVx)).toBeGreaterThan(1);
    expect(Math.abs(playerBike.bumpVx)).toBeLessThan(12);

    // Symmetrically when the player on a bike is vehicle A hitting another vehicle B
    const playerBikeA = {
      ...playerBike,
      x: 0,
      z: 0,
      heading: Math.PI * 0.5,
      speed: 12,
      bumpVx: 0,
      bumpVz: 0,
    };
    const otherCar = {
      id: "car2",
      x: 1.5,
      z: 0.1,
      heading: 0,
      speed: 0,
      spec: getVehicleSpec("blueSportGT"),
    };
    const pairA = resolveVehiclePairCollision(playerBikeA, otherCar);
    expect(pairA.collided).toBe(true);
    expect(playerBikeA.bounceVy).toBe(0);
    expect(playerBikeA.bounceY).toBe(0);
    expect(playerBikeA.fallTarget).toBe(0);
    expect(playerBikeA.fallAngle).toBe(0);
    expect(playerBikeA.spinVel).toBe(0);
  });

  test("a distant RPG hit wrecks only the struck traffic car and replicates launch and landing", () => {
    const map = { terrain: { polygon: [[-60,-20],[60,-20],[60,180],[-60,180]] } };
    const vehicles = new VehicleRegistry({ trafficCount: 0, map });
    const spawn = x => vehicles.spawnVehicle({ modelId: "redHatchback", x, z: 80, heading: 0,
      speed: 9, state: VEHICLE_STATE.TRAFFIC, trafficData: { x, z: 80, speed: 9, heading: 0 } });
    const other = spawn(30), car = spawn(0);
    const events = [];
    const p = { id: "p", x: 0, z: 0, vehicleId: null, loadout: createLoadout({ selected: "rpg" }),
      sendFn: raw => events.push(JSON.parse(raw)) };
    const players = new Map([[p.id, p]]);
    const combat = new Combat({ map, vehicles, players, colliders: [],
      police: { units: [], people: { npcs: [] }, report() {} } });
    expect(combat.attack(p, { weaponId: "rpg", heading: 0, shotId: 7 })).toBe(true);
    const heights = [];
    for (let tick = 0; tick < 110; tick++) {
      if (car.trafficData) car.z += car.speed * 0.05;
      vehicles.step(0.05, tick, players);
      combat.step(0.05);
      heights.push(vehicles.serializeHot(car).by ?? 0);
    }
    expect(events).toContainEqual(expect.objectContaining({ event: "rocketImpact", wreck: car.netId }));
    expect(other.state).toBe(VEHICLE_STATE.TRAFFIC);
    expect(car.state).toBe(VEHICLE_STATE.WRECKED);
    expect(car.trafficData).toBeNull();
    expect(car.riderDead).toBe(true);
    expect(car.speed).toBe(0);
    expect(Math.max(...heights)).toBeGreaterThan(1);
    expect(heights.at(-1)).toBe(0);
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
