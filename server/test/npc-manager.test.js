import { describe, expect, test } from "bun:test";
import {
  NpcManager,
  ROUTINE_REGISTRY,
  createPedestrianNetwork,
  registerRoutine,
} from "../../shared/npc-manager.js";
import { getMainRoadZ } from "../../shared/island-math.js";

describe("NPC Manager & Phase 1 Routines", () => {
  test("builds a connected sidewalk and crosswalk pedestrian network", () => {
    const net = createPedestrianNetwork();
    expect(net.nodes.length).toBeGreaterThan(40);
    const hasCrosswalk = net.nodes.some((n) =>
      net.getNeighbors(n.id).some((e) => e.kind === "crosswalk")
    );
    expect(hasCrosswalk).toBe(true);
  });

  test("stroll NPC advances along sidewalks and stays on land", () => {
    const manager = new NpcManager({ seed: 101 });
    const startZ = getMainRoadZ(-10) + 5.3;
    const npc = manager.spawnNpc({
      presetId: "jason_coastal",
      routineId: "stroll",
      x: -10,
      z: startZ,
    });
    const x0 = npc.x;
    const z0 = npc.z;

    for (let i = 0; i < 60; i++) {
      manager.update(0.05);
    }

    const moved = Math.hypot(npc.x - x0, npc.z - z0);
    expect(moved).toBeGreaterThan(2.5);
    expect(npc.pose).toBe("walk");
  });

  test("two strolling NPCs pair up for a street chat when passing close", () => {
    const manager = new NpcManager({ seed: 202 });
    const z = getMainRoadZ(0) + 5.3;
    const a = manager.spawnNpc({ presetId: "lucia_casual", routineId: "stroll", x: 0, z });
    const b = manager.spawnNpc({ presetId: "heavy_tourist", routineId: "stroll", x: 1.2, z });
    a.routineState.chatCooldown = 0;
    b.routineState.chatCooldown = 0;

    manager.update(0.05);
    expect(a.routineState.phase).toBe("chat");
    expect(b.routineState.phase).toBe("chat");
    expect(a.routineState.chatPartnerId).toBe(b.id);
    expect(b.routineState.chatPartnerId).toBe(a.id);
  });

  test("police patrol stays along the main boulevard corridor", () => {
    const manager = new NpcManager({ seed: 303 });
    const officer = manager.spawnNpc({
      presetId: "police_officer",
      routineId: "police_patrol",
      x: -14,
      z: getMainRoadZ(-14) + 5.3,
    });

    for (let i = 0; i < 120; i++) {
      manager.update(0.05);
    }

    expect(Math.abs(officer.z - getMainRoadZ(officer.x))).toBeLessThan(8.5);
  });

  test("drive_to_store claims a parked car, drives to a store, parks, and enters buying phase", () => {
    const parkedCar = {
      id: "parked_1_sedan",
      x: -40,
      z: getMainRoadZ(-40) + 6.5,
      heading: Math.PI * 0.5,
      speed: 0,
      syncTransform() {},
    };
    const storePoi = {
      id: "poi_store_1",
      kind: "store",
      x: 20,
      z: getMainRoadZ(20) + 12,
      doorX: 20,
      doorZ: getMainRoadZ(20) + 8.5,
      curbX: 20,
      curbZ: getMainRoadZ(20) + 4.3,
      parkX: 20,
      parkZ: getMainRoadZ(20) + 6.0,
      parkHeading: 0,
    };

    const manager = new NpcManager({
      pois: [storePoi],
      drivableVehicles: [parkedCar],
      seed: 404,
    });

    const shopper = manager.spawnNpc({
      presetId: "resort_sunhat",
      routineId: "drive_to_store",
      x: parkedCar.x - 1.5,
      z: parkedCar.z,
    });

    let sawDriving = false;
    let sawBuying = false;
    for (let i = 0; i < 600; i++) {
      manager.update(0.05);
      if (shopper.inVehicle && shopper.routineState.phase === "drive") {
        sawDriving = true;
      }
      if (!shopper.inVehicle && shopper.routineState.phase === "buying") {
        sawBuying = true;
        break;
      }
    }

    expect(sawDriving).toBe(true);
    expect(sawBuying).toBe(true);
    expect(Math.hypot(shopper.x - storePoi.doorX, shopper.z - storePoi.doorZ)).toBeLessThan(2.0);
  });

  function approach(roll, speed = 3) {
    const z = getMainRoadZ(0);
    const car = { id: "player_car", x: -6, z, heading: Math.PI / 2, speed };
    const manager = new NpcManager({ drivableVehicles: [car] });
    const npc = manager.spawnNpc({ x: 0, z, routineId: "idle" });
    manager.rng = () => roll;
    return { manager, car, npc };
  }

  test("a pedestrian only dodges after a close approach and reaction delay", () => {
    const { manager, car, npc } = approach(0.1);
    for (let i = 0; i < 10; i++) manager.update(0.05);
    expect(npc.reaction).toBeNull();
    car.x = -4.9;
    for (let i = 0; i < 6; i++) {
      manager.update(0.05);
      car.x += car.speed * 0.05;
      expect(npc.reaction).toBeNull();
    }
    manager.update(0.05);
    expect(npc.pose).toBe("dodge");
  });

  test("a missed dodge roll stays missed until the next approach", () => {
    const { manager, car, npc } = approach(0.9);
    car.x = -4;
    manager.update(0.05);
    manager.rng = () => 0;
    for (let i = 0; i < 12; i++) manager.update(0.05);
    expect(npc.reaction).toBeNull();
    car.x = -7;
    manager.update(0.05);
    car.x = -4;
    for (let i = 0; i < 8; i++) manager.update(0.05);
    expect(npc.pose).toBe("dodge");
  });

  test("a fast car reaches a pedestrian before even a successful dodge can start", () => {
    const { manager, car, npc } = approach(0, 12);
    for (let i = 0; i < 12 && !npc.dead; i++) {
      manager.update(0.05);
      car.x += car.speed * 0.05;
    }
    expect(npc.dead).toBe(true);
    expect(npc.x).toBeGreaterThan(0);
  });

  test("a low-speed player impact still damages and pushes a pedestrian", () => {
    const { manager, car, npc } = approach(0, 4);
    car.x = -1;
    manager.update(0.05);
    expect(npc.hp).toBe(55);
    expect(npc.x).toBeGreaterThan(0);
    expect(npc.reaction?.type).toBe("panic");
  });

  test("stealing an NPC car ejects the owner into panic and falls back to stroll", () => {
    const car = {
      id: "parked_2_coupe",
      x: -20,
      z: getMainRoadZ(-20) + 6.0,
      heading: 0,
      speed: 0,
      syncTransform() {},
    };
    const storePoi = {
      id: "poi_store_2",
      kind: "store",
      x: 35,
      z: getMainRoadZ(35) + 12,
      doorX: 35,
      doorZ: getMainRoadZ(35) + 8.5,
      parkX: 35,
      parkZ: getMainRoadZ(35) + 6.0,
    };

    const manager = new NpcManager({ pois: [storePoi], drivableVehicles: [car], seed: 606 });
    const owner = manager.spawnNpc({
      presetId: "downtown_exec",
      routineId: "drive_to_store",
      x: car.x - 0.5,
      z: car.z,
    });

    // Advance until NPC boards the car
    for (let i = 0; i < 40; i++) {
      manager.update(0.05);
      if (owner.inVehicle) break;
    }
    expect(owner.inVehicle).toBe(true);

    const reacted = manager.notifyVehicleStolen(car.id, { x: car.x, z: car.z });
    expect(reacted?.id).toBe(owner.id);
    expect(owner.inVehicle).toBe(false);
    expect(owner.reaction?.type).toBe("panic");
    expect(owner.routineId).toBe("stroll");
    expect(manager.isVehicleControlledByNpc(car.id)).toBe(false);
  });

  test("supports registering custom routines externally", () => {
    registerRoutine({
      id: "test_custom_idle",
      create(npc) {
        npc.routineState = { ticks: 0 };
      },
      step(npc) {
        npc.routineState.ticks += 1;
        npc.pose = "idle";
      },
    });

    expect(ROUTINE_REGISTRY.has("test_custom_idle")).toBe(true);
    const manager = new NpcManager();
    const npc = manager.spawnNpc({ routineId: "test_custom_idle", x: 0, z: 0 });
    manager.update(0.05);
    expect(npc.routineState.ticks).toBe(1);
    ROUTINE_REGISTRY.delete("test_custom_idle");
  });

  test("ignores small post/pole colliders so NPCs do not get stuck on sidewalks", () => {
    const z = getMainRoadZ(0) + 5.3;
    const poleCollider = { x: 1.5, z, halfW: 0.28, halfD: 0.28 };
    const manager = new NpcManager({ colliders: [poleCollider], seed: 707 });
    const npc = manager.spawnNpc({
      presetId: "jason_coastal",
      routineId: "stroll",
      x: 0,
      z,
    });
    // Force target straight across the pole at x = 1.5
    const targetNode = manager.network.nodes.find((n) => n.key.startsWith("main_S_") && n.x > 4);
    npc.routineState.targetNodeId = targetNode.id;
    npc.routineState.lateralOffset = 0;

    for (let i = 0; i < 60; i++) {
      manager.update(0.05);
    }

    expect(npc.x).toBeGreaterThan(3.0);
  });

  test("moving vehicle colliding with an on-foot NPC runs them over and kills at high speed", () => {
    const z = getMainRoadZ(0);
    const fastCar = {
      id: "player_car",
      x: 0,
      z,
      heading: Math.PI * 0.5, // +X
      speed: 12,
      spec: { width: 1.9, length: 4.0, radius: 2.0 },
    };
    const manager = new NpcManager({ drivableVehicles: [fastCar], seed: 808 });
    const npc = manager.spawnNpc({
      presetId: "jason_coastal",
      routineId: "stroll",
      x: 0.5,
      z,
    });

    let hitEvent = null;
    manager.update(0.05, {
      onNpcHit: (evt) => {
        hitEvent = evt;
      },
    });

    expect(hitEvent).not.toBeNull();
    expect(hitEvent.killed).toBe(true);
    expect(npc.dead).toBe(true);
    expect(npc.hp).toBe(0);
    expect(npc.respawnTimer).toBe(15);
  });

  test("syncDrivers mounts traffic_driver NPCs on traffic bikes and recovers stale ownerEjected", () => {
    const z = getMainRoadZ(0);
    const harley = {
      id: "veh_10",
      carId: "harleyCruiser",
      category: "motorcycle",
      netState: "traffic",
      x: 10,
      z,
      heading: Math.PI * 0.5,
      speed: 10,
      driverNetId: 0,
      spec: { id: "harleyCruiser", category: "motorcycle" },
    };
    const dirt = {
      id: "veh_11",
      carId: "dirtBike",
      category: "motorcycle",
      netState: "traffic",
      x: 25,
      z,
      heading: Math.PI * 0.5,
      speed: 12,
      driverNetId: 0,
      spec: { id: "dirtBike", category: "motorcycle" },
    };

    const manager = new NpcManager({ drivableVehicles: [harley, dirt], seed: 909 });
    manager.syncDrivers(null, false);

    const harleyDriver = manager.trafficDrivers.get("veh_10");
    const dirtDriver = manager.trafficDrivers.get("veh_11");
    expect(harleyDriver).toBeDefined();
    expect(harleyDriver.inVehicle).toBe(true);
    expect(harleyDriver.vehicleId).toBe("veh_10");
    expect(dirtDriver).toBeDefined();
    expect(dirtDriver.inVehicle).toBe(true);
    expect(dirtDriver.vehicleId).toBe("veh_11");

    // Simulate a failed hijack leaving stale ownerEjected on a moving traffic bike
    manager.notifyVehicleStolen("veh_10", { x: 8, z });
    expect(harley.ownerEjected).toBe(true);
    expect(manager.trafficDrivers.has("veh_10")).toBe(false);

    harley.ownerEjectedAt = Date.now() - 2000;
    manager.syncDrivers(null, false);
    const recoveredDriver = manager.trafficDrivers.get("veh_10");
    expect(harley.ownerEjected).toBe(false);
    expect(recoveredDriver).toBeDefined();
    expect(recoveredDriver.inVehicle).toBe(true);
    expect(recoveredDriver.vehicleId).toBe("veh_10");
  });

  test("never mounts a driver on a fallen bike and garbage-collects dead NPCs after delay", () => {
    const mgr = new NpcManager({ seed: 77, colliders: [] });
    const fallenBike = {
      id: "fallen_bike",
      carId: "dirtBike",
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      netState: "traffic",
      fallAngle: 1.45,
      spec: { category: "motorcycle" },
    };
    mgr.drivableVehicles = [fallenBike];
    mgr.syncDrivers(null);
    expect(mgr.trafficDrivers.has("fallen_bike")).toBe(false);

    const npc = mgr.spawnNpc({ routineId: "stroll", x: 5, z: 5 });
    npc.dead = true;
    npc.hp = 0;

    // While player is close, dead NPC stays for 15s (under max 28s)
    const player = { x: 8, z: 5 };
    for (let i = 0; i < 150; i++) mgr.update(0.1, { player });
    expect(mgr.npcById.has(npc.id)).toBe(true);

    // Once player moves far (> 48m), dead NPC is deleted cleanly
    player.x = 120;
    mgr.update(0.1, { player });
    expect(mgr.npcById.has(npc.id)).toBe(false);
    expect(mgr.npcs.includes(npc)).toBe(false);
  });
});
