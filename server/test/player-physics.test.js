import { describe, expect, test } from "bun:test";
import { PRESETS } from "../../buildings3d/recipes.js";
import { getApproxBuildingSize } from "../../shared/island-layout.js";
import { getIslandBoundsZ, getMainRoadZ } from "../../shared/island-math.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import {
  DEFAULT_PLAYER_SPEC,
  canPlayerMoveTo,
  findSafeVehicleExitPoint,
  getCameraRelativeMoveDir,
  stepPlayerOnFoot,
  vehicleObstacle,
} from "../../shared/player-physics.js";

describe("On-foot player physics", () => {
  test("walk across the helipad beside parked skids and under a departing helicopter", () => {
    const heli = { x: -6, z: getMainRoadZ(-6), heading: Math.PI / 2, spec: getVehicleSpec("helicopter") };
    const cross = (side, altitude) => {
      const state = { x: heli.x - 3.5, z: heli.z + side, vx: 0, vz: 0, heading: 0, speed: 0, animPhase: 0 };
      const vehicleObstacles = [vehicleObstacle({ ...heli, altitude })];
      for (let i = 0; i < 32; i++) stepPlayerOnFoot(state, { right: true }, .05, { azimuth: 0, vehicleObstacles });
      return state.x - heli.x;
    };
    expect(cross(1.2, 0)).toBeGreaterThan(3);
    expect(cross(-1.2, 0)).toBeGreaterThan(3);
    expect(cross(0, 0)).toBeLessThan(-2);
    expect(cross(0, 5)).toBeGreaterThan(3);
    const parked = [vehicleObstacle(heli)];
    const walk = (forward, side) => canPlayerMoveTo(heli.x + forward, heli.z + side, [], parked);
    expect(walk(0, 0)).toBe(false);
    expect(walk(.5, .55)).toBe(false);
    expect(walk(2, 0)).toBe(true);
  });

  test("getCameraRelativeMoveDir maps WASD intuitively for isometric and cardinal camera azimuths", () => {
    const north = getCameraRelativeMoveDir({ up: true }, 0);
    expect(north.moving).toBe(true);
    expect(north.x).toBeCloseTo(0, 5);
    expect(north.z).toBeCloseTo(-1, 5);

    const east = getCameraRelativeMoveDir({ right: true }, 0);
    expect(east.x).toBeCloseTo(1, 5);
    expect(east.z).toBeCloseTo(0, 5);

    const isoUp = getCameraRelativeMoveDir({ up: true }, Math.PI * 0.25);
    expect(Math.hypot(isoUp.x, isoUp.z)).toBeCloseTo(1, 5);
    expect(isoUp.x).toBeLessThan(0);
    expect(isoUp.z).toBeLessThan(0);

    const idle = getCameraRelativeMoveDir({}, Math.PI * 0.25);
    expect(idle.moving).toBe(false);
  });

  test("stepPlayerOnFoot walks, sprints, rotates smoothly, and returns to idle", () => {
    const state = {
      x: -6,
      z: getMainRoadZ(-6),
      vx: 0,
      vz: 0,
      heading: 0,
      speed: 0,
      animState: "idle",
      animPhase: 0,
    };

    for (let i = 0; i < 20; i++) {
      stepPlayerOnFoot(state, { up: true }, 0.05, { azimuth: 0 });
    }
    expect(state.z).toBeLessThan(getMainRoadZ(-6) - 2);
    expect(state.animState).toBe("walk");
    expect(state.speed).toBeGreaterThan(DEFAULT_PLAYER_SPEC.walkSpeed * 0.9);
    expect(state.animPhase).toBeGreaterThan(0);

    const walkSpeed = state.speed;
    for (let i = 0; i < 20; i++) {
      stepPlayerOnFoot(state, { up: true, sprint: true }, 0.05, { azimuth: 0 });
    }
    expect(state.animState).toBe("run");
    expect(state.speed).toBeGreaterThan(walkSpeed + 2);

    for (let i = 0; i < 25; i++) {
      stepPlayerOnFoot(state, {}, 0.05, { azimuth: 0 });
    }
    expect(state.animState).toBe("idle");
    expect(state.speed).toBe(0);
  });

  test("stepPlayerOnFoot respects building AABBs and oriented parked vehicle obstacles", () => {
    const baseZ = getMainRoadZ(-6);
    const vehicle = { x: -6, z: baseZ + 2.2, heading: Math.PI * 0.5, halfW: 0.82, halfD: 1.62 };
    const building = { x: -6, z: baseZ - 4, halfW: 2, halfD: 1 };

    // Inside parked vehicle should be blocked
    expect(canPlayerMoveTo(vehicle.x, vehicle.z, [], [vehicle])).toBe(false);
    // Beside parked vehicle should be clear
    expect(canPlayerMoveTo(vehicle.x, vehicle.z - 1.65, [], [vehicle])).toBe(true);
    // Inside building should be blocked
    expect(canPlayerMoveTo(building.x, building.z, [building], [])).toBe(false);

    const state = {
      x: -6,
      z: baseZ - 2.2,
      vx: 0,
      vz: 0,
      heading: Math.PI,
      speed: 0,
      animState: "idle",
      animPhase: 0,
    };
    let hitBuilding = false;
    for (let i = 0; i < 20; i++) {
      const res = stepPlayerOnFoot(state, { up: true }, 0.05, {
        azimuth: 0,
        colliders: [building],
      });
      if (res.collided) hitBuilding = true;
    }
    expect(hitBuilding).toBe(true);
    expect(state.z).toBeGreaterThanOrEqual(building.z + building.halfD + DEFAULT_PLAYER_SPEC.radius - 0.05);
  });

  test("findSafeVehicleExitPoint places player beside door and avoids blocked side", () => {
    const vehicle = { x: -6, z: getMainRoadZ(-6) + 2.2, heading: Math.PI * 0.5, halfW: 0.82, halfD: 1.62 };
    const openExit = findSafeVehicleExitPoint(vehicle, []);
    expect(canPlayerMoveTo(openExit.x, openExit.z, [], [vehicle])).toBe(true);
    expect(Math.hypot(openExit.x - vehicle.x, openExit.z - vehicle.z)).toBeGreaterThan(1.4);

    // Block driver side (north of east-facing car) with a wall collider -> should pick passenger side (south)
    const northBlocker = { x: vehicle.x, z: vehicle.z - 1.65, halfW: 2.5, halfD: 0.8 };
    const altExit = findSafeVehicleExitPoint(vehicle, [northBlocker]);
    expect(canPlayerMoveTo(altExit.x, altExit.z, [northBlocker], [vehicle])).toBe(true);
    expect(altExit.z).toBeGreaterThan(vehicle.z);

    // Block driver side with another parked car -> should also pick a clear side
    const neighborCar = { x: vehicle.x, z: vehicle.z - 1.9, heading: Math.PI * 0.5, halfW: 0.82, halfD: 1.62 };
    const crowdExit = findSafeVehicleExitPoint(vehicle, [], DEFAULT_PLAYER_SPEC, [vehicle, neighborCar]);
    expect(canPlayerMoveTo(crowdExit.x, crowdExit.z, [], [vehicle, neighborCar])).toBe(true);
    expect(crowdExit.z).toBeGreaterThan(vehicle.z);
  });

  test("swimming transitions seamlessly between land, water, and piers at sprint speed", () => {
    const southShoreZ = getIslandBoundsZ(0).southZ;
    const state = {
      mode: "foot",
      x: 0,
      z: southShoreZ - 3.0,
      vx: 0,
      vz: 0,
      heading: 0,
      speed: 0,
      animState: "idle",
      animPhase: 0,
    };

    // Walk south (+Z, azimuth 0 -> down) off the south shore into water
    for (let i = 0; i < 40; i++) {
      stepPlayerOnFoot(state, { down: true }, 0.05, { azimuth: 0 });
    }
    expect(state.mode).toBe("swim");
    expect(state.animState).toBe("swim");
    expect(state.speed).toBeCloseTo(DEFAULT_PLAYER_SPEC.runSpeed, 1);

    // Stop moving in water -> treading water
    for (let i = 0; i < 20; i++) {
      stepPlayerOnFoot(state, {}, 0.05, { azimuth: 0 });
    }
    expect(state.mode).toBe("swim");
    expect(state.animState).toBe("swim_idle");

    // Swim north (-Z, azimuth 0 -> up) back onto land
    for (let i = 0; i < 40; i++) {
      stepPlayerOnFoot(state, { up: true }, 0.05, { azimuth: 0 });
    }
    expect(state.mode).toBe("foot");

    // Swim onto a south pier (x = 6) from the side
    const pier6ShoreZ = getIslandBoundsZ(6).southZ;
    const pierWaterState = {
      mode: "swim",
      x: 9.0,
      z: pier6ShoreZ + 4.0,
      vx: 0,
      vz: 0,
      heading: 0,
      speed: 0,
      animState: "swim_idle",
      animPhase: 0,
    };
    for (let i = 0; i < 20; i++) {
      stepPlayerOnFoot(pierWaterState, { left: true }, 0.05, { azimuth: 0 });
      if (pierWaterState.mode === "foot") break;
    }
    expect(pierWaterState.mode).toBe("foot");
  });

  test("stilt house stairs and wider decks are walkable for all 3 variants with railing containment", () => {
    const makeCollider = (recipe, x = 0, z = 0, rotY = 0, scale = 1.0) => {
      const sz = getApproxBuildingSize(recipe, scale);
      return { x, z, rotY, body: sz.body, platform: sz.platform, halfW: sz.radiusX, halfD: sz.radiusZ };
    };
    const walkDir = (state, input, steps, colliders, azimuth = 0) => {
      for (let i = 0; i < steps; i++) {
        stepPlayerOnFoot(state, input, 0.05, { azimuth, colliders });
      }
    };

    // 1. bayouCabin (ref3): climb right stairs (-X), walk across front veranda, turn onto left veranda, and return down stairs
    const bayou = makeCollider(PRESETS.ref3, 0, 0, 0, 1.0);
    const bStair = bayou.platform.stairs[0];
    const p1 = {
      mode: "foot",
      x: bStair.rampEnd + 0.4,
      z: (bStair.minZ + bStair.maxZ) * 0.5,
      elevY: 0,
      vx: 0, vz: 0, heading: 0, speed: 0, animState: "idle", animPhase: 0,
    };
    // Walk west (-X -> left at azimuth 0) up the stairs onto the deck
    walkDir(p1, { left: true }, 24, [bayou]);
    expect(p1.elevY).toBeCloseTo(bayou.platform.floorY, 2);

    // Try walking south (+Z -> down) through the front railing: should stay contained on the deck
    walkDir(p1, { down: true }, 16, [bayou]);
    expect(p1.elevY).toBeCloseTo(bayou.platform.floorY, 2);
    expect(p1.z).toBeLessThan(bayou.platform.deck.maxZ);

    // Walk all the way across the front veranda to the left wrap-around corner
    walkDir(p1, { left: true }, 36, [bayou]);
    expect(p1.elevY).toBeCloseTo(bayou.platform.floorY, 2);
    expect(p1.x).toBeLessThan(-PRESETS.ref3.stilt.width * 0.5 - 0.5);

    // Walk north (-Z -> up) along the wider left veranda
    walkDir(p1, { up: true }, 26, [bayou]);
    expect(p1.elevY).toBeCloseTo(bayou.platform.floorY, 2);
    expect(p1.z).toBeLessThan(0.5);

    // 2. coastalHip (ref2) rotated 180 deg: climb front-right stairs, walk along right veranda, descend back to ground
    const coastal = makeCollider(PRESETS.ref2, 10, 10, Math.PI, 1.0);
    const cStair = coastal.platform.stairs[0];
    // At rotY = PI, local (lx, lz) -> world (10 - lx, 10 - lz)
    const p2 = {
      mode: "foot",
      x: 10 - (cStair.minX + cStair.maxX) * 0.5,
      z: 10 - (cStair.rampEnd + 0.4),
      elevY: 0,
      vx: 0, vz: 0, heading: 0, speed: 0, animState: "idle", animPhase: 0,
    };
    // Local -Z (up the stairs) is world +Z (down at azimuth 0)
    walkDir(p2, { down: true }, 24, [coastal]);
    expect(p2.elevY).toBeCloseTo(coastal.platform.floorY, 2);

    // Walk back down the stairs (world -Z -> up at azimuth 0) to ground
    walkDir(p2, { up: true }, 30, [coastal]);
    expect(p2.elevY).toBe(0);

    // 3. jakeBlue (jake_blue_stilt): climb front stairs, walk around right side to back deck, descend back stairs
    const jake = makeCollider(PRESETS.jake_blue_stilt, 0, 0, 0, 1.0);
    const jFront = jake.platform.stairs[0];
    const p3 = {
      mode: "foot",
      x: jFront.rampEnd - 0.4,
      z: (jFront.minZ + jFront.maxZ) / 2,
      elevY: 0,
      vx: 0, vz: 0, heading: 0, speed: 0, animState: "idle", animPhase: 0,
    };
    const frontTurnX = (jFront.landing.minX + jFront.landing.maxX) / 2;
    for (let i = 0; i < 40 && p3.x < frontTurnX; i++) {
      walkDir(p3, { right: true }, 1, [jake]);
    }
    expect(p3.elevY).toBeCloseTo(jake.platform.floorY, 2);
    p3.vx = 0;
    walkDir(p3, { up: true }, 9, [jake]);
    expect(p3.z).toBeLessThan(jake.platform.deck.maxZ);
    expect(p3.elevY).toBeCloseTo(jake.platform.floorY, 2);
    // Walk to the widened right veranda (+X -> right), then north (-Z -> up) to the back deck
    walkDir(p3, { right: true }, 24, [jake]);
    expect(p3.x).toBeGreaterThan(PRESETS.jake_blue_stilt.stilt.width * 0.5 + 0.4);
    walkDir(p3, { up: true }, 36, [jake]);
    expect(p3.elevY).toBeCloseTo(jake.platform.floorY, 2);
    expect(p3.z).toBeLessThan(-PRESETS.jake_blue_stilt.stilt.depth * 0.5 - 0.5);

    // Exit onto the level rear landing and turn along the deck to descend.
    const rear = jake.platform.stairs[1];
    const turn = { ...p3, x: (rear.minX + rear.rampStart) / 2,
      z: jake.platform.deck.minZ + 0.45, vx: 0, vz: 0 };
    for (let i = 0; i < 20 && turn.z > (rear.minZ + rear.maxZ) / 2; i++) {
      walkDir(turn, { up: true }, 1, [jake]);
    }
    expect(turn.z).toBeLessThan(rear.maxZ);
    expect(turn.elevY).toBeCloseTo(jake.platform.floorY, 2);
    turn.vz = 0;
    walkDir(turn, { right: true }, 9, [jake]);
    expect(turn.elevY).toBeGreaterThan(0);
    expect(turn.elevY).toBeLessThan(jake.platform.floorY);
    walkDir(turn, { right: true }, 24, [jake]);
    expect(turn.elevY).toBeCloseTo(0, 2);

    // 4. Walking under the deck from ground level never teleports the player onto the elevated deck
    const pGround = {
      mode: "foot",
      x: -PRESETS.ref3.stilt.width * 0.5 - 1.0,
      z: PRESETS.ref3.stilt.depth * 0.5 + 2.5,
      elevY: 0,
      vx: 0, vz: 0, heading: 0, speed: 0, animState: "idle", animPhase: 0,
    };
    walkDir(pGround, { up: true }, 15, [bayou]);
    expect(pGround.elevY).toBe(0);

    // 5. Spawning/reloading inside stairs or approaching from the side/behind self-corrects onto stairs
    //    and allows walking both up onto the deck and down to the ground
    const coastalFlat = makeCollider(PRESETS.ref2, 0, 0, 0, 1.0);
    const cfStair = coastalFlat.platform.stairs[0];
    const midZ = (cfStair.rampMinZ + cfStair.rampMaxZ) * 0.5;
    const midX = (cfStair.minX + cfStair.maxX) * 0.5;

    // Reloaded in the middle of stairs with elevY = 0 -> walk UP onto deck
    const pStuckUp = {
      mode: "foot",
      x: midX,
      z: midZ,
      elevY: 0,
      vx: 0, vz: 0, heading: 0, speed: 0, animState: "idle", animPhase: 0,
    };
    walkDir(pStuckUp, { up: true }, 16, [coastalFlat]);
    expect(pStuckUp.elevY).toBeCloseTo(coastalFlat.platform.floorY, 2);

    // Reloaded in the middle of stairs with elevY = 0 -> walk DOWN to ground
    const pStuckDown = {
      mode: "foot",
      x: midX,
      z: midZ,
      elevY: 0,
      vx: 0, vz: 0, heading: 0, speed: 0, animState: "idle", animPhase: 0,
    };
    walkDir(pStuckDown, { down: true }, 20, [coastalFlat]);
    expect(pStuckDown.elevY).toBe(0);
    expect(pStuckDown.z).toBeGreaterThan(cfStair.rampMaxZ);

    // Approaching from the side/behind ("wrong way") -> snaps onto stairs and climbs to deck
    const pSide = {
      mode: "foot",
      x: cfStair.minX - 0.5,
      z: midZ,
      elevY: 0,
      vx: 0, vz: 0, heading: 0, speed: 0, animState: "idle", animPhase: 0,
    };
    walkDir(pSide, { right: true }, 6, [coastalFlat]);
    expect(pSide.elevY).toBeGreaterThan(0.5);
    walkDir(pSide, { up: true }, 16, [coastalFlat]);
    expect(pSide.elevY).toBeCloseTo(coastalFlat.platform.floorY, 2);
  });
});
