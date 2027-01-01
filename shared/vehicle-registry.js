import { resetHandbrakeDrift } from "./handbrake-drift.js";
import { isHolidayCar } from "./holiday-car-models.js";
import { SpatialGrid } from "./spatial-grid.js";
import { AmbientBoatTraffic } from "./boat-traffic.js";
import { boatSize, parkingFootprintsOverlap } from "./pier-parking.js";
import { trafficPopulation } from "./traffic-settings.js";
import {
  canMoveTo,
  isTwoWheeler,
  isVehicleInWater,
  resolveVehiclePairCollision,
  stepVehicle,
  VEHICLE_SINK_DURATION,
} from "./vehicle-physics.js";
import { isPlaneVehicle, isWaterCapableVehicle, SEAPLANE_RESPAWN_DELAY } from "./seaplane-physics.js";
import { beginAircraftFall, DEFAULT_PLAYER_SPEC, findSafeVehicleExitPoint, isPlayerInWater, vehicleObstacle } from "./player-physics.js";
import { getVehicleSpec } from "./vehicle-catalog.js";
import { AFTERHOURS_UPGRADE_BY_ID, extractGaragesFromMap } from "./vehicle-ownership.js";
import { listProperties } from "./property-catalog.js";
import { resolveBuildingParkingBays } from "./building-parking.js";

// Only cash performance slots affect simulation. Keep street tiers compatible
// with the original garage. These factors are shared by server and prediction.
function applyCustomParts(base, parts) {
  const tier = {stock:0, street:1, sport:2, race:3};
  const engine=tier[parts.engine], turbo=tier[parts.turbo], gear=tier[parts.gearbox];
  const armor=tier[parts.armor], brakes=tier[parts.brakes];
  const [launch,corner,stop]={
    stock:[1,1,1], sport:[1.12,1.08,1.12], track:[1.15,1.21,1.19],
    drag:[1.31,.91,1.01], drift:[.76,.75,.76], white:[.97,.96,.99],
  }[parts.tires];
  const wing={stock:1,duck:1.035,gt:1.095,twin:1.15}[parts.wing];
  const aero={stock:1,street:1.018,wide:1.045,track:1.09}[parts.kit];
  const suspension={stock:1,sport:1.05,track:1.11,slam:.91,lift:.96}[parts.suspension];
  const camber={stock:1,sport:1.03,track:1.035,show:.86}[parts.camber];
  const mass=base.mass+[0,.07,.155,.285][armor]+(parts.diameter==="plus4"?.025:0);
  const weight=base.mass/mass;
  return {
    ...base,mass,maxHp:Math.round(base.maxHp*[1,1.25,1.55,2][armor]),
    accel:base.accel*[1,1.12,1.26,1.44][engine]*[1,1.18,1.29,1.44][turbo]*[1,1.14,1.10,.99][gear]*launch*weight,
    maxSpeed:base.maxSpeed*[1,1.08,1.10,1.12][engine]*[1,1.12,1.15,1.18][turbo]*[1,.961,1.01,1.065][gear]
      *(1-.105*(wing-1))*(1-.036*(aero-1)),
    turnRate:base.turnRate*corner*suspension*camber*wing*aero*Math.sqrt(weight),
    brakeDecel:base.brakeDecel*[1,1.2,1.29,1.48][brakes]*stop*Math.sqrt(weight)*(parts.camber==="show"?.94:1),
  };
}

export function applyUpgradesToSpec(baseSpec, upgrades) {
  if (!upgrades || typeof upgrades !== "object") return baseSpec;
  if (upgrades.build?.options) return applyCustomParts(baseSpec,upgrades.build.options);
  let accelMult = 1;
  let maxSpeedMult = 1;
  let brakeMult = 1;
  for (const upgradeId of Object.values(upgrades)) {
    const def = AFTERHOURS_UPGRADE_BY_ID[upgradeId];
    if (!def?.perf) continue;
    if (def.perf.accelMult) accelMult *= def.perf.accelMult;
    if (def.perf.maxSpeedMult) maxSpeedMult *= def.perf.maxSpeedMult;
    if (def.perf.brakeMult) brakeMult *= def.perf.brakeMult;
  }
  if (accelMult === 1 && maxSpeedMult === 1 && brakeMult === 1) return baseSpec;
  return {
    ...baseSpec,
    accel: (baseSpec.accel || 18) * accelMult,
    maxSpeed: (baseSpec.maxSpeed || 26) * maxSpeedMult,
    brakeDecel: (baseSpec.brakeDecel || 32) * brakeMult,
  };
}
import {
  applyDirectDamage,
  applyImpactDamage,
  createDamageState,
  getDamageSpeedMultiplier,
  stepDamageAndExplosions,
} from "./vehicle-damage.js";
import {
  buildRoadLaneGraph, resetTrafficRoute, spawnTrafficFleet, stepTraffic, trafficFromAbandonedCar,
} from "./traffic-ai.js";
import { NET_DEFAULTS, PLAYER_MODE, VEHICLE_STATE, wireNumber } from "./protocol.js";

const IDLE_INPUT = Object.freeze({ up: false, down: false, left: false, right: false, brake: true });
const WATER_VEHICLE_ENTER_RADIUS = 5.5;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Server-authoritative registry of all world vehicles (parked, ambient traffic,
 * player-driven, coasting, and wrecked) with an explicit VehicleState lifecycle.
 */
export class VehicleRegistry {
  constructor({ colliderGrid, parkedVehicles = [], trafficCount = 32, seed = 2027, map = null } = {}) {
    this.colliderGrid = colliderGrid;
    this.map = map;
    this.vehicles = new Map(); // netId -> Vehicle
    this.grid = new SpatialGrid(NET_DEFAULTS.CELL_SIZE);
    this.nextNetId = 1;
    this.rng = makeRng(seed);
    this.trafficGraph = trafficCount > 0 ? buildRoadLaneGraph(map, colliderGrid?.all) : null;
    this.trafficCount = trafficCount;
    this.pendingRespawns = [];
    this.pierSupply=[];
    this.pierSupplyClock=0;
    this.protectedGarageZones = this._buildProtectedGarageZones(map);

    for (let i = 0; i < parkedVehicles.length; i++) {
      const p = parkedVehicles[i];
      if (isHolidayCar(p.modelId)) continue;
      const stock=this.spawnVehicle({
        modelId: p.modelId,
        colorHex: p.colorHex ?? null,
        x: p.x,
        z: p.z,
        heading: p.heading,
        state: VEHICLE_STATE.PARKED,
        respawnDelay: p.pierSupplyId ? 0 : p.respawnDelay ?? (p.modelId === "seaplane" ? SEAPLANE_RESPAWN_DELAY : 0),
      });
      if(p.pierSupplyId){stock.pierSupplyId=p.pierSupplyId;this.pierSupply.push({...p,id:stock.netId});}
    }

    if (trafficCount > 0 && this.trafficGraph) {
      const target = map?.traffic
        ? trafficPopulation(this.trafficGraph.lanes, map.traffic, map.roads?.paths, trafficCount)
        : null;
      const fleetCount = target ? target.population : trafficCount;
      const fleet = spawnTrafficFleet(fleetCount, this.trafficGraph, this.rng, parkedVehicles, target?.settings);
      for (let i = 0; i < fleet.length; i++) {
        const tv = fleet[i];
        this.spawnVehicle({
          modelId: tv.carId,
          colorHex: tv.colorHex ?? null,
          x: tv.x,
          z: tv.z,
          heading: tv.heading,
          speed: tv.speed,
          state: VEHICLE_STATE.TRAFFIC,
          trafficData: tv,
        });
      }
    }
    this.boatTraffic = new AmbientBoatTraffic(this, {
      map, parkedVehicles, colliders: colliderGrid?.all || [],
      seed, enabled: trafficCount > 0,
    });
  }

  spawnVehicle({
    modelId,
    colorHex = null,
    x,
    z,
    heading = 0,
    speed = 0,
    state = VEHICLE_STATE.PARKED,
    trafficData = null,
    tick = 0,
    respawnDelay = 0,
    engineLocked = false,
    ownedVehicleId = null,
    ownerId = null,
    upgrades = null,
  }) {
    const netId = this.nextNetId++;
    const baseSpec = getVehicleSpec(modelId);
    const spec = applyUpgradesToSpec(baseSpec, upgrades);
    const isNpcTraffic = state === VEHICLE_STATE.TRAFFIC;
    const v = {
      netId,
      modelId: baseSpec.id || modelId,
      colorHex,
      spec,
      ownedVehicleId,
      ownerId,
      upgrades: upgrades && typeof upgrades === "object" ? { ...upgrades } : null,
      state,
      driverId: null,
      driverNetId: 0,
      x,
      z,
      heading,
      turretHeading: heading,
      crushed: false,
      speed,
      altitude: 0,
      flightPhase: "water",
      bumpVx: 0,
      bumpVz: 0,
      fallAngle: 0,
      fallTarget: 0,
      spinVel: 0,
      bounceY: 0,
      bounceVy: 0,
      idleTimer: 0,
      gcTimer: 0,
      dirtyTick: tick,
      trafficData,
      damage: createDamageState(
        isNpcTraffic ? (spec.npcMaxHp ?? spec.maxHp ?? 480) : (spec.maxHp ?? 800),
        { isNpc: isNpcTraffic, graceHits: isNpcTraffic ? 0 : 4 }
      ),
      speedMultiplier: 1,
      engineLocked,
      originalTraffic: trafficData,
      parkingSpot: state === VEHICLE_STATE.PARKED ? { x, z, heading } : null,
      respawnDelay: Number(respawnDelay) || 0,
      abandoned: false,
      garageProtected: false,
      sinking: state === VEHICLE_STATE.SINKING,
      sinkTimer: 0,
    };
    this.vehicles.set(netId, v);
    this.grid.upsert(netId, x, z);
    return v;
  }

  clearReservedVehicle(spec) {
    const matches = (v) => !v.ownedVehicleId && v.modelId === spec.modelId && v.colorHex === spec.colorHex;
    const existing = [...this.vehicles.values()].filter(matches);
    // Never move a vehicle with a live driver.
    if (existing.some((v) => v.driverId)) return false;
    this.pendingRespawns = this.pendingRespawns.filter((entry) => !matches(entry));
    for (const v of existing) this.removeVehicle(v.netId);
    return true;
  }

  /** Restore a reserved, stationary car to its bay for an isolated playtest. */
  resetParkedVehicle(spec, tick = 0, resumePose = null) {
    if (!this.clearReservedVehicle(spec)) return false;
    const spawned = this.spawnVehicle({ ...spec, ...(resumePose ?? {}), state: VEHICLE_STATE.PARKED, tick });
    // After damage or sinking, recovery always uses the authored bay,
    // not a spot where a cross-room reload happened to resume the car.
    spawned.parkingSpot = { x: spec.x, z: spec.z, heading: spec.heading };
    return spawned;
  }

  // A mission takes ownership of this car, including its cleanup. Refill
  // the original bay independently once the car has actually left it.
  detachParkingSpot(v) {
    if (v.parkingSpot && v.respawnDelay > 0) {
      this.pendingRespawns.push({
        ...v.parkingSpot, modelId: v.modelId, colorHex: v.colorHex,
        respawnDelay: v.respawnDelay, timer: v.respawnDelay,
      });
    }
    v.parkingSpot = null;
    v.respawnDelay = 0;
  }

  removeVehicle(netId) {
    const id = Number(netId);
    const v = this.vehicles.get(id);
    if (!v) return false;
    this.vehicles.delete(id);
    this.grid.remove(id);
    this.onRemoved?.(v);
    return true;
  }

  startSinking(v, tick, playersMap = null) {
    if (!v || isWaterCapableVehicle(v.spec)) return false;
    if (v.state === VEHICLE_STATE.SINKING || v.sinking) return false;

    let ejectedDriver = null;
    if (v.driverId !== null && playersMap) {
      const driver = playersMap.get(v.driverId);
      if (driver) {
        this.exitVehicle(driver, tick, { preferWater: true });
        ejectedDriver = driver;
      }
    }

    v.state = VEHICLE_STATE.SINKING;
    v.sinking = true;
    v.sinkTimer = 0;
    v.driverId = null;
    v.driverNetId = 0;
    v.trafficData = null;
    v.abandoned = false;
    v.idleTimer = 0;
    v.dirtyTick = tick;
    this.grid.upsert(v.netId, v.x, v.z);
    return ejectedDriver || true;
  }

  destroyVehicle(v, tick, playersMap = null) {
    if (!v || v.state === VEHICLE_STATE.WRECKED) return false;

    if (v.driverId !== null && playersMap) {
      const driver = playersMap.get(v.driverId);
      if (driver) {
        this.exitVehicle(driver, tick, { preferWater: isVehicleInWater(v.x, v.z, this.map) });
      }
    }

    v.state = VEHICLE_STATE.WRECKED;
    if (v.trafficData) {
      v.riderDead = true;
      v.riderHp = 0;
    }
    v.honk = 0;
    if (v.damage?.exploded && !v.crushed && !isTwoWheeler(v) &&
        !isWaterCapableVehicle(v.spec) && v.spec.category !== "aircraft") {
      v.bounceVy = 12;
      v.bounceY = 0;
      v.spinVel = v.netId % 2 ? 1 : -1;
    }
    if (v.modelId === "helicopter") {
      v.fallAngle = 1.28;
      v.dropSpeed = 0;
    }
    v.speed = 0;
    v.altitude = 0;
    v.flightPhase = "water";
    v.bumpVx = 0;
    v.bumpVz = 0;
    v.driverId = null;
    v.driverNetId = 0;
    v.trafficData = null;
    v.abandoned = false;
    v.gcTimer = 0;
    v.speedMultiplier = 0;
    v.damage = { ...(v.damage || {}), exploded: true, stage: "wrecked", hp: 0 };
    v.dirtyTick = tick;
    this.grid.upsert(v.netId, v.x, v.z);

    if (v.respawnDelay > 0 && v.parkingSpot) {
      const alreadyQueued = this.pendingRespawns.some((r) => r.replaceNetId === v.netId);
      if (!alreadyQueued) {
        this.pendingRespawns.push({
          modelId: v.modelId,
          colorHex: v.colorHex ?? null,
          x: v.parkingSpot.x,
          z: v.parkingSpot.z,
          heading: v.parkingSpot.heading,
          respawnDelay: v.respawnDelay,
          timer: v.respawnDelay,
          replaceNetId: v.netId,
        });
      }
    }

    return true;
  }

  get(netId) {
    return this.vehicles.get(netId) || null;
  }

  getNearbyObstacles(x, z, radius = 14, excludeNetId = 0) {
    const ids = this.grid.queryRadius(x, z, radius);
    const out = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (id === excludeNetId) continue;
      const v = this.vehicles.get(id);
      if (!v) continue;
      if (v.state === VEHICLE_STATE.TRAFFIC && v.trafficData?.collisionBypassTimer > 0) continue;
      out.push(vehicleObstacle(v));
    }
    return out;
  }

  // The client predicts this impulse immediately. Persist both sides so the
  // next snapshot doesn't drive through a car or restore its old parking spot.
  resolveDrivenContacts(driver, tick, colliders = [], input = null) {
    if ((driver.altitude || 0) > 3.5) return;
    const contactIds = this.grid.queryRadius(driver.x, driver.z, 10);
    const nearby = contactIds.map(id => this.get(id)).filter(v => v &&
      (!v.storyVehicleOwner || v.storyVehicleOwner === driver.driverId));
    for (const id of contactIds) {
      const other = this.get(id);
      if (!other || other === driver ||
          (other.storyVehicleOwner && other.storyVehicleOwner !== driver.driverId) ||
          (driver.storyVehicleOwner && other.driverId && driver.storyVehicleOwner !== other.driverId)) continue;
      if ((other.altitude || 0) > 3.5) continue;
      const traffic = other.trafficData;
      if (traffic) {
        if (traffic.collisionBypassTimer > 0) continue;
        other.knockbackVx = traffic.knockbackVx;
        other.knockbackVz = traffic.knockbackVz;
      }
      const hit = resolveVehiclePairCollision(driver, other, this.map, colliders, input, nearby);
      if (!hit.collided && !hit.yielding) continue;
      if (traffic && (hit.trafficRearBump || hit.yielding)) {
        traffic.yieldTime = hit.trafficRearBump ? 0.5 : 0.2;
        if (hit.firstRearBump) {
          // Kick the rear toward the free side, then let the lane follower settle it.
          traffic.bumpTip = hit.bumpSide * Math.min(1, hit.closingSpeed / 20);
          traffic.tailSwing = -hit.bumpSide * Math.min(0.25, 0.07 + hit.closingSpeed * 0.01);
        }
      }
      // Tank crush: driving over a non-tank vehicle wrecks it outright.
      if (driver.modelId === "tank" && other.modelId !== "tank" &&
          Math.abs(driver.speed) > 2 && other.damage &&
          other.damage.stage !== "burning" && !other.damage.exploded) {
        applyDirectDamage(other, 99999);
        other.crushed = true;
        other.speedMultiplier = getDamageSpeedMultiplier(other.damage.stage);
        other.bumpVx = (other.bumpVx || 0) + hit.nx * 7;
        other.bumpVz = (other.bumpVz || 0) + hit.nz * 7;
        driver.speed *= 0.92;
      }
      if (hit.impactSpeed > 3.2) {
        const massA = driver.spec?.mass ?? 1.2;
        const massB = other.spec?.mass ?? 1.2;
        if (driver.damage) {
          applyImpactDamage(driver, hit.impactSpeed * Math.min(1.35, massB / Math.max(0.5, massA)));
          driver.speedMultiplier = getDamageSpeedMultiplier(driver.damage.stage);
        }
        if (other.damage) {
          applyImpactDamage(other, hit.impactSpeed * Math.min(1.85, (massA / Math.max(0.5, massB)) * 1.25));
          other.speedMultiplier = getDamageSpeedMultiplier(other.damage.stage);
        }
      }
      if (traffic) {
        const bikeKnocked =
          isTwoWheeler(other) &&
          (hit.impactSpeed > 1.4 || Math.abs(other.fallTarget || 0) > 0.1 || Math.abs(other.fallAngle || 0) > 0.1);
        if (bikeKnocked) {
          // Detach knocked bike from traffic AI so it flies & tumbles freely!
          other.trafficData = null;
          other.state = VEHICLE_STATE.COASTING;
          other.abandoned = true;
          other.idleTimer = 0;
        } else {
          // Preserve the positional separation as well as the impulse. Otherwise
          // the lane follower immediately snaps back into the driver's bumper.
          traffic.knockbackX += other.x - traffic.x;
          traffic.knockbackZ += other.z - traffic.z;
          traffic.x = other.x;
          traffic.z = other.z;
          traffic.speed = other.speed;
          traffic.knockbackVx = other.knockbackVx;
          traffic.knockbackVz = other.knockbackVz;
          other.bumpVx = other.bumpVz = 0;
        }
      } else if (other.state === VEHICLE_STATE.PARKED) {
        other.state = VEHICLE_STATE.COASTING;
        if (!other.garageProtected && !this.isInProtectedGarageZone(other.x, other.z)) {
          other.abandoned = true;
        }
        other.idleTimer = 0;
      }
      if (!isWaterCapableVehicle(other.spec) && isVehicleInWater(other.x, other.z, this.map)) {
        this.startSinking(other, tick);
      }
      other.dirtyTick = tick;
      this.grid.upsert(id, other.x, other.z);
    }
  }

  enterVehicle(vehicleNetId, player, tick) {
    if (
      (player.mode !== PLAYER_MODE.ON_FOOT && player.mode !== PLAYER_MODE.SWIMMING) ||
      player.vehicleId !== null
    ) {
      return { ok: false, code: "ALREADY_IN_VEHICLE" };
    }
    const v = this.vehicles.get(wireNumber(vehicleNetId));
    if (!v) return { ok: false, code: "VEHICLE_NOT_FOUND" };
    if (v.state === VEHICLE_STATE.WRECKED) return { ok: false, code: "VEHICLE_WRECKED" };
    if (v.state === VEHICLE_STATE.SINKING || v.sinking) return { ok: false, code: "VEHICLE_SINKING" };
    if (v.returningToGarage || v.driverId !== null) return { ok: false, code: "VEHICLE_OCCUPIED" };

    const dist = Math.hypot(player.x - v.x, player.z - v.z);
    const enterRadius = isWaterCapableVehicle(v.spec) ? WATER_VEHICLE_ENTER_RADIUS : DEFAULT_PLAYER_SPEC.enterVehicleRadius;
    if (dist > enterRadius) {
      return { ok: false, code: "TOO_FAR" };
    }

    if (player.animState === "falling" || v.altitude > 0) return { ok: false, code: "TOO_FAR" };
    if (isPlaneVehicle(v.spec)) v.flightPhase = "water";
    // Transition: PARKED | TRAFFIC | COASTING -> DRIVEN
    v.state = VEHICLE_STATE.DRIVEN;
    v.driverId = player.id;
    v.driverNetId = player.netId;
    v.trafficData = null;
    v.abandoned = false;
    v.garageProtected = false;
    v.riderDead = false;
    v.idleTimer = 0;
    v.fallAngle = 0;
    v.fallTarget = 0;
    v.spinVel = 0;
    v.bounceY = 0;
    v.bounceVy = 0;
    v.dirtyTick = tick;

    player.mode = PLAYER_MODE.IN_VEHICLE;
    player.vehicleId = v.netId;
    player.vx = 0;
    player.vz = 0;
    player.x = v.x;
    player.z = v.z;
    player.heading = v.heading;
    player.speed = v.speed;
    player.animState = "idle";
    player.dirtyCheckpoint = true;

    return { ok: true, vehicle: v };
  }

  exitVehicle(player, tick, { preferWater = false } = {}) {
    if (player.mode !== PLAYER_MODE.IN_VEHICLE || player.vehicleId === null) {
      return { ok: false, code: "NOT_IN_VEHICLE" };
    }
    const v = this.vehicles.get(player.vehicleId);
    let spot = { x: player.x, z: player.z, heading: player.heading };

    if (v) {
      const colliders = this.colliderGrid ? this.colliderGrid.query(v.x, v.z, 8) : [];
      const inWaterExit = preferWater || (!isWaterCapableVehicle(v.spec) && isVehicleInWater(v.x, v.z, this.map));
      spot = findSafeVehicleExitPoint(
        v,
        colliders,
        undefined,
        this.getNearbyObstacles(v.x, v.z, 12, v.netId),
        this.map,
        { preferWater: inWaterExit }
      );

      if (v.driverId === player.id) {
        v.driverId = null;
        v.driverNetId = 0;
      }
      if (v.state === VEHICLE_STATE.DRIVEN) {
        if (v.driftFactor) resetHandbrakeDrift(v);
        const inGarageZone = this.isInProtectedGarageZone(v.x, v.z);
        if (inGarageZone) {
          // Anything the player parks inside a garage or home parking bay is sacred:
          // detach from ambient traffic / street-bay recycling so GC never wipes or moves it.
          v.garageProtected = true;
          v.abandoned = false;
          v.originalTraffic = null;
          if (v.parkingSpot && v.respawnDelay > 0) {
            this.detachParkingSpot(v);
          } else {
            v.parkingSpot = null;
            v.respawnDelay = 0;
          }
        } else {
          v.abandoned = true;
        }
        v.state = v.altitude > 0 || Math.abs(v.speed) > 0.35 ? VEHICLE_STATE.COASTING : VEHICLE_STATE.PARKED;
        v.idleTimer = 0;
        v.dirtyTick = tick;
      }
    }

    const inWater = preferWater || isPlayerInWater(spot.x, spot.z, undefined, this.map);
    player.mode = inWater ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
    player.vehicleId = null;
    player.x = spot.x;
    player.z = spot.z;
    player.heading = spot.heading;
    player.vx = 0;
    player.vz = 0;
    player.speed = 0;
    player.animState = inWater ? "swim_idle" : "idle";
    player.elevY = 0;
    beginAircraftFall(player, v);
    player.dirtyCheckpoint = true;

    return { ok: true, vehicle: v || null };
  }

  isSpawnPointClear(x, z, radius = 1.44, playersMap = null, enteringPlayerId = null) {
    const colliders = this.colliderGrid ? this.colliderGrid.query(x, z, radius + 12) : [];
    if (!canMoveTo(x, z, colliders, radius, 0.5, this.map)) return false;
    for (const id of this.grid.queryRadius(x, z, radius + 4.5)) {
      const other = this.vehicles.get(id);
      if (!other || other.state === VEHICLE_STATE.WRECKED) continue;
      const minGap = radius + (other.spec?.radius || 1.44) + 0.8;
      if (Math.hypot(other.x - x, other.z - z) < minGap) return false;
    }
    if (playersMap) {
      for (const p of playersMap.values()) {
        if (p.id === enteringPlayerId || p.interior || p.mode === PLAYER_MODE.IN_VEHICLE) continue;
        if (Math.hypot(p.x - x, p.z - z) < radius + 0.75) return false;
      }
    }
    return true;
  }

  _buildProtectedGarageZones(map) {
    if (!map) return [];
    const zones = [];
    const objById = new Map((map.objects || []).filter(o => o && !o.deleted && o.id).map(o => [o.id, o]));
    for (const p of listProperties(map)) {
      const entry = objById.get(p.placementId);
      const bays = entry ? resolveBuildingParkingBays(entry, { map, property: p }) : [];
      for (const bay of bays) {
        zones.push({
          x: bay.x,
          z: bay.z,
          halfW: bay.width * 0.5 + 1.5,
          halfL: bay.length * 0.5 + 1.5,
          heading: bay.heading || 0,
        });
      }
      if (p.garagePoint) {
        zones.push({ x: p.garagePoint.x, z: p.garagePoint.z, radius: 4.5 });
        zones.push({ x: p.garagePoint.spawnX, z: p.garagePoint.spawnZ, radius: 4.5 });
      }
    }
    for (const g of extractGaragesFromMap(map, { includeProperties: false })) {
      zones.push({ x: g.x, z: g.z, radius: 5.5 });
      if (Number.isFinite(g.spawnX) && Number.isFinite(g.spawnZ)) {
        zones.push({ x: g.spawnX, z: g.spawnZ, radius: 5.5 });
      }
    }
    return zones;
  }

  isInProtectedGarageZone(x, z) {
    if (!this.protectedGarageZones?.length || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    for (let i = 0; i < this.protectedGarageZones.length; i++) {
      const zone = this.protectedGarageZones[i];
      const dx = x - zone.x;
      const dz = z - zone.z;
      if (zone.radius != null) {
        if (dx * dx + dz * dz <= zone.radius * zone.radius) return true;
        continue;
      }
      const c = Math.cos(zone.heading);
      const s = Math.sin(zone.heading);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) <= zone.halfW && Math.abs(lz) <= zone.halfL) return true;
    }
    return false;
  }

  // Reuse the existing vehicle slot. A recent driver can always get back
  // in. Relocation is allowed only outside every player's interest area.
  recoverAbandoned(v, tick, observers) {
    if (v.pursuitCruiser || v.ownedVehicleId || v.garageProtected ||
        this.isInProtectedGarageZone(v.x, v.z) ||
        v.state === VEHICLE_STATE.WRECKED || v.damage?.exploded) return;
    const fallen = Math.abs(v.fallAngle || 0) > 0.1 || Math.abs(v.fallTarget || 0) > 0.1;
    const visible = point => observers.some(p =>
      Math.hypot(p.x - point.x, p.z - point.z) <= NET_DEFAULTS.INTEREST_RADIUS);
    if (visible(v)) {
      // Never stand a fallen bike back up or drive it away while a player can see it.
      if (fallen) return;
      if (observers.some(p => Math.hypot(p.x - v.x, p.z - v.z) < 10)) return;
      if (this.grid.queryRadius(v.x, v.z, 6).some(id => id !== v.netId)) return;
      const route = trafficFromAbandonedCar(v, this.trafficGraph);
      if (!route) return;
      v.state = VEHICLE_STATE.TRAFFIC;
      v.trafficData = route;
    } else if (v.originalTraffic) {
      const all = Array.from(this.vehicles.values());
      if (!resetTrafficRoute(v.originalTraffic, this.trafficGraph, all, observers, this.rng)) return;
      v.trafficData = v.originalTraffic;
      v.state = VEHICLE_STATE.TRAFFIC;
      const { x, z, heading, speed } = v.trafficData;
      Object.assign(v, { x, z, heading, speed });
    } else {
      const spot = v.parkingSpot;
      if (!spot || visible(spot)) return;
      if (this.grid.queryRadius(spot.x, spot.z, 3.8).some(id => id !== v.netId)) return;
      Object.assign(v, spot, { speed: 0 });
    }
    v.abandoned = false;
    v.riderDead = false;
    v.riderHp = 100;
    v.bumpVx = v.bumpVz = 0;
    v.fallAngle = 0;
    v.fallTarget = 0;
    v.spinVel = 0;
    v.bounceY = 0;
    v.bounceVy = 0;
    v.gcTimer = 0;
    v.dirtyTick = tick;
    this.grid.upsert(v.netId, v.x, v.z);
  }

  _resetVehicleHealth(v, isNpcTraffic = false) {
    const spec = v.spec || getVehicleSpec(v.modelId);
    v.damage = createDamageState(
      isNpcTraffic ? (spec.npcMaxHp ?? spec.maxHp ?? 480) : (spec.maxHp ?? 800),
      { isNpc: isNpcTraffic, graceHits: isNpcTraffic ? 0 : 4 }
    );
    v.speedMultiplier = 1;
    v.riderDead = false;
    v.riderHp = 100;
    v.fallAngle = 0;
    v.fallTarget = 0;
    v.spinVel = 0;
    v.bounceY = 0;
    v.bounceVy = 0;
    v.bumpVx = 0;
    v.bumpVz = 0;
    v.gcTimer = 0;
    v.idleTimer = 0;
    v.abandoned = false;
  }

  refillPierSupply(dt,tick,observers) {
    if(!this.pierSupply.length)return;
    this.pierSupplyClock+=dt;
    if(this.pierSupplyClock<1)return;
    this.pierSupplyClock=0;
    for(const berth of this.pierSupply){
      const current=this.get(berth.id),size=boatSize(getVehicleSpec(berth.modelId));
      const blocks=v=>v&&(v.altitude||0)<2.5&&parkingFootprintsOverlap(berth,size,v,boatSize(v.spec),.35);
      if(current&&!current.damage?.exploded&&!current.sinking&&blocks(current))continue;
      // A borrowed boat remains in the game. Replace only a cleared slip
      // outside viewers’ interest, avoiding overlap and visible pop-in.
      if(observers.some(p=>Math.hypot(p.x-berth.x,p.z-berth.z)<=NET_DEFAULTS.INTEREST_RADIUS))continue;
      if(this.grid.queryRadius(berth.x,berth.z,12).some(id=>blocks(this.get(id))))continue;
      const stock=this.spawnVehicle({modelId:berth.modelId,colorHex:berth.colorHex,x:berth.x,z:berth.z,
        heading:berth.heading,state:VEHICLE_STATE.PARKED,tick});
      stock.pierSupplyId=berth.pierSupplyId;
      berth.id=stock.netId;
    }
  }

  step(dt, tick, playersMap) {
    const observers = playersMap
      ? Array.from(playersMap.values(), p => ({
          x: p.x, z: p.z, heading: p.heading, speed: p.speed, radius: 0.5,
          observer: true, id:p.id, mode: p.mode, passive: p.mode !== PLAYER_MODE.ON_FOOT, interior: Boolean(p.interior),
          waterborne:this.boatTraffic.openSeaEnabled && (p.mode===PLAYER_MODE.SWIMMING ||
            (p.vehicleId!=null && this.get(p.vehicleId)?.spec?.category==="watercraft")),
        }))
      : [];
    const isVisible = (point) => observers.some(
      (p) => Math.hypot(p.x - point.x, p.z - point.z) <= NET_DEFAULTS.INTEREST_RADIUS
    );

    // 0. Step burning/explosion timers & chain reactions authoritatively so exploded
    // vehicles stop immediately and never keep driving around on the server.
    const allVehicles = Array.from(this.vehicles.values());
    const explosions = stepDamageAndExplosions(allVehicles, dt);
    for (let i = 0; i < explosions.length; i++) {
      const ev = explosions[i];
      const v = this.vehicles.get(ev.id);
      if (v) this.destroyVehicle(v, tick, playersMap);
    }

    if (this.trafficGraph) {
      const obstacles = observers.slice();
      const traffic = [];
      const owners = [];
      for (const v of this.vehicles.values()) {
        if (v.state === VEHICLE_STATE.WRECKED || v.damage?.exploded) {
          if (v.state !== VEHICLE_STATE.WRECKED) this.destroyVehicle(v, tick, playersMap);
          obstacles.push(v);
          continue;
        }
        if (v.abandoned && v.state === VEHICLE_STATE.PARKED && !isWaterCapableVehicle(v.spec)) {
          v.idleTimer += dt;
          const fallen = Math.abs(v.fallAngle || 0) > 0.1 || Math.abs(v.fallTarget || 0) > 0.1;
          const delay = fallen ? 15 : 8;
          if (v.idleTimer >= delay) {
            this.recoverAbandoned(v, tick, observers);
            v.idleTimer = v.abandoned ? delay - 1 : 0; // retry at most once per second
          }
        }
        if (v.state === VEHICLE_STATE.TRAFFIC && v.trafficData) {
          traffic.push(v.trafficData);
          owners.push(v);
        } else if (!isWaterCapableVehicle(v.spec)) {
          obstacles.push(v);
        }
      }

      stepTraffic(traffic, this.trafficGraph, dt, obstacles, this.rng, this.colliderGrid);
      for (const v of owners) {
        const td = v.trafficData;
        v.x = td.x;
        v.z = td.z;
        v.heading = td.heading;
        v.speed = td.speed;
        v.honk = td.honkTimer > 0 ? 1 : 0;
        this.grid.upsert(v.netId, v.x, v.z);
      }
    }

    this.refillPierSupply(dt,tick,observers);
    this.boatTraffic.step(this, dt, tick, observers);

    // 2. Step coasting, sinking, and garbage-collect wrecked vehicles when far from players
    const toRemove = [];
    for (const v of this.vehicles.values()) {
      if (v.storyScripted) continue;
      // Public boats taken by players (or left with a dead NPC) otherwise
      // accumulate forever because the road-only abandoned recovery excludes
      // watercraft. Never remove owned, driven, protected or current pier
      // stock; only retire an unattended ambient hull after it is out of sight.
      if(v.spec?.category==="watercraft"&&v.abandoned&&v.state===VEHICLE_STATE.PARKED&&
         !v.driverId&&!v.ownedVehicleId&&!v.garageProtected&&!v.engineLocked&&
         (v.ambientWaterTraffic || (v.pierSupplyId&&!this.pierSupply.some(b=>b.id===v.netId)))&&
         !this.isInProtectedGarageZone(v.x,v.z)){
        v.waterUnusedTime=isVisible(v)?0:(v.waterUnusedTime||0)+dt;
        if(v.waterUnusedTime>=30){toRemove.push(v.netId);continue;}
      }else if(v.waterUnusedTime){v.waterUnusedTime=0;}
      if (v.pursuitCruiser === "taken" && v.abandoned && !v.garageProtected &&
          !this.isInProtectedGarageZone(v.x, v.z) &&
          v.state === VEHICLE_STATE.PARKED && v.driverId == null && !isVisible(v)) {
        toRemove.push(v.netId);
        continue;
      }
      if (v.state === VEHICLE_STATE.WRECKED) {
        v.speed = 0;
        v.trafficData = null;
        // Use the existing replicated height and roll. Keep the wreck's road
        // footprint fixed so it cannot coast through walls or resume its route.
        if (v.bounceVy || v.bounceY) {
          v.bounceY += (v.bounceVy - 11 * dt) * dt;
          v.bounceVy -= 22 * dt;
          if (v.bounceY <= 0) {
            v.bounceY = 0;
            v.bounceVy = v.bounceVy < -4 ? -v.bounceVy * 0.38 : 0;
          }
          v.fallAngle = v.spinVel * Math.min(0.95, v.bounceY * 0.32);
          if (!v.bounceVy && !v.bounceY) v.spinVel = 0;
        }
        if (v.ownedVehicleId) continue; // The ownership lifecycle releases its record and entity together.
        v.gcTimer = (v.gcTimer || 0) + dt;
        const far = !isVisible(v);
        const hasPendingRespawn = v.respawnDelay > 0 && v.parkingSpot;
        if (!hasPendingRespawn && ((v.gcTimer >= 12 && far) || v.gcTimer >= 90)) {
          if (v.originalTraffic && this.trafficGraph && far) {
            const all = Array.from(this.vehicles.values());
            if (resetTrafficRoute(v.originalTraffic, this.trafficGraph, all, observers, this.rng)) {
              v.trafficData = v.originalTraffic;
              v.state = VEHICLE_STATE.TRAFFIC;
              const { x, z, heading, speed } = v.trafficData;
              Object.assign(v, { x, z, heading, speed });
              this._resetVehicleHealth(v, true);
              v.dirtyTick = tick;
              this.grid.upsert(v.netId, v.x, v.z);
              continue;
            }
          } else if (v.parkingSpot && far && !isVisible(v.parkingSpot) &&
                     !this.grid.queryRadius(v.parkingSpot.x, v.parkingSpot.z, 3.8).some(id => id !== v.netId)) {
            Object.assign(v, v.parkingSpot, { speed: 0, state: VEHICLE_STATE.PARKED });
            this._resetVehicleHealth(v, false);
            v.dirtyTick = tick;
            this.grid.upsert(v.netId, v.x, v.z);
            continue;
          } else if (far || v.gcTimer >= 90) {
            toRemove.push(v.netId);
          }
        }
        continue;
      }
      if (v.state !== VEHICLE_STATE.SINKING && (v.altitude || 0) <= 0 && !isWaterCapableVehicle(v.spec) && isVehicleInWater(v.x, v.z, this.map)) {
        this.startSinking(v, tick, playersMap);
      }

      if (v.state === VEHICLE_STATE.SINKING) {
        const colliders = this.colliderGrid ? this.colliderGrid.query(v.x, v.z, 8) : [];
        stepVehicle(v, IDLE_INPUT, dt, colliders, v.spec, this.map);
        v.sinkTimer = (v.sinkTimer || 0) + dt;
        v.dirtyTick = tick;
        this.grid.upsert(v.netId, v.x, v.z);
        if (v.sinkTimer >= VEHICLE_SINK_DURATION) {
          if (v.ownedVehicleId) this.destroyVehicle(v, tick, playersMap);
          else toRemove.push(v.netId);
        }
        continue;
      }

      if (v.state !== VEHICLE_STATE.COASTING) continue;
      const colliders = this.colliderGrid ? this.colliderGrid.query(v.x, v.z, 8) : [];
      const res = stepVehicle(v, IDLE_INPUT, dt, colliders, v.spec, this.map);
      if (res?.inWater && !isWaterCapableVehicle(v.spec)) {
        this.startSinking(v, tick, playersMap);
        continue;
      }
      if (res?.crashed) {
        this.destroyVehicle(v, tick, playersMap);
        continue;
      }
      this.grid.upsert(v.netId, v.x, v.z);
      v.dirtyTick = tick;

      const stillTumbling =
        (v.bounceY || 0) > 0.01 ||
        Math.abs(v.bounceVy || 0) > 0.1 ||
        Math.abs(v.spinVel || 0) > 0.05 ||
        Math.abs((v.fallTarget || 0) - (v.fallAngle || 0)) > 0.02;

      if (!stillTumbling && (v.altitude || 0) <= 0 && Math.abs(v.speed) < 0.15 && Math.hypot(v.bumpVx || 0, v.bumpVz || 0) < 0.1) {
        v.idleTimer += dt;
        if (v.idleTimer >= 1.5) {
          v.speed = 0;
          v.bumpVx = 0;
          v.bumpVz = 0;
          v.state = VEHICLE_STATE.PARKED;
          v.dirtyTick = tick;
        }
      } else {
        v.idleTimer = 0;
      }
    }

    for (let i = 0; i < toRemove.length; i++) {
      this.removeVehicle(toRemove[i]);
    }

    // 3. Step pending respawns (e.g., 20s delay for destroyed marina seaplane)
    if (this.pendingRespawns.length > 0) {
      for (let i = this.pendingRespawns.length - 1; i >= 0; i--) {
        const entry = this.pendingRespawns[i];
        entry.timer -= dt;
        if (entry.timer <= 0) {
          // Wait rather than spawning on top of another vehicle occupying the bay.
          const blocked = this.getNearbyObstacles(entry.x, entry.z, 3.2, entry.replaceNetId || 0)
            .some((obs) => {
              const dx = obs.x - entry.x, dz = obs.z - entry.z;
              if (Math.hypot(dx, dz) >= 3) return false;
              // Adjacent parallel stalls can be closer than the search radius.
              const lateral = Math.abs(dx * Math.cos(entry.heading) - dz * Math.sin(entry.heading));
              const angle = obs.heading - entry.heading;
              const extent = obs.halfW * Math.abs(Math.cos(angle)) + obs.halfD * Math.abs(Math.sin(angle));
              return lateral < getVehicleSpec(entry.modelId).radius * .72 + extent + .15;
            });
          if (blocked) {
            entry.timer = 2;
            continue;
          }
          this.pendingRespawns.splice(i, 1);
          if (entry.replaceNetId) {
            const existing = this.vehicles.get(entry.replaceNetId);
            if (existing && !existing.ownedVehicleId && !existing.garageProtected && !this.isInProtectedGarageZone(existing.x, existing.z)) {
              this.removeVehicle(entry.replaceNetId);
            }
          }
          this.spawnVehicle({
            modelId: entry.modelId,
            colorHex: entry.colorHex,
            x: entry.x,
            z: entry.z,
            heading: entry.heading,
            state: VEHICLE_STATE.PARKED,
            tick,
            respawnDelay: entry.respawnDelay,
          });
        }
      }
    }
  }

  serializeMeta(v) {
    return {
      n: v.netId,
      model: v.modelId,
      color: v.colorHex,
      ownedVehicleId: v.ownedVehicleId || undefined,
      upgrades: v.upgrades && Object.keys(v.upgrades).length ? v.upgrades : undefined,
      engineLocked: v.engineLocked || undefined,
      storyUnavailable: v.storyLocked || undefined,
      storyDriver: v.storyNpcDriver || undefined,
      x: round2(v.x),
      z: round2(v.z),
      h: round3(v.heading),
      s: round2(v.speed),
      y: v.altitude ? round2(v.altitude) : undefined,
      fa: v.fallAngle ? round2(v.fallAngle) : undefined,
      by: v.bounceY ? round2(v.bounceY) : undefined,
      st: v.state,
      rd: v.riderDead ? 1 : undefined,
      d: v.driverNetId || 0,
      honk: v.honk ? 1 : undefined,
    };
  }

  serializeHot(v) {
    return {
      n: v.netId,
      rv: v.repairVersion,
      wash: v.washLeft ? round2(v.washLeft) : undefined,
      sm: v.storyScripted || undefined,
      x: round2(v.x),
      z: round2(v.z),
      h: round3(v.heading),
      s: round2(v.speed),
      y: v.altitude ? round2(v.altitude) : undefined,
      fp: v.flightPhase !== "water" && isPlaneVehicle(v.spec) ? v.flightPhase : undefined,
      // The hot snapshot is the starting point for replaying unacknowledged inputs.
      df: v.driftFactor ? round3(v.driftFactor) : undefined,
      dl: v.driftFactor ? round3(v.heading - v.velHeading) : undefined,
      bx: v.bumpVx ? round2(v.bumpVx) : undefined,
      bz: v.bumpVz ? round2(v.bumpVz) : undefined,
      rb: Math.abs(v.trafficData?.tailSwing) > 0.025 ? round2(v.trafficData.bumpTip) : undefined,
      fa: v.fallAngle ? round2(v.fallAngle) : undefined,
      by: v.bounceY ? round2(v.bounceY) : undefined,
      st: v.state,
      rd: v.riderDead ? 1 : undefined,
      d: v.driverNetId || 0,
      honk: v.honk ? 1 : undefined,
      th: v.modelId === "tank" ? round3(v.turretHeading ?? v.heading) : undefined,
      cr: v.crushed ? 1 : undefined,
    };
  }

  getAllMeta(playerId) {
    const out = [];
    for (const v of this.vehicles.values()) {
      if (playerId === undefined || !v.storyVehicleOwner || v.storyVehicleOwner === playerId) out.push(this.serializeMeta(v));
    }
    return out;
  }

  getWelcomeMeta(player, radius) {
    const nearbyIds = new Set(this.grid.queryRadius(player.x, player.z, radius));
    const vehicles = [];
    let vehicleCount = 0;
    for (const vehicle of this.vehicles.values()) {
      if (vehicle.storyVehicleOwner && vehicle.storyVehicleOwner !== player.id) continue;
      vehicleCount++;
      // Only ordinary distant ambient vehicles are deferred. Preserve mission,
      // ownership and actively occupied entities, plus the player's current ride.
      const special = vehicle.ownedVehicleId || vehicle.ownerId || vehicle.driverId ||
        vehicle.storyVehicleOwner || vehicle.storyLoaner || vehicle.travisOpeningCar ||
        vehicle.storyScripted || vehicle.storyLocked || vehicle.storyNpcDriver ||
        vehicle.depotCabOwner || vehicle.missionEscortOwner || vehicle.missionEscortLocked ||
        vehicle.netId === player.vehicleId;
      if (special || nearbyIds.has(vehicle.netId)) vehicles.push(this.serializeMeta(vehicle));
    }
    return { vehicles, vehicleCount };
  }

  getStats() {
    let parked = 0;
    let traffic = 0;
    let driven = 0;
    for (const v of this.vehicles.values()) {
      if (v.state === VEHICLE_STATE.PARKED) parked++;
      else if (v.state === VEHICLE_STATE.TRAFFIC) traffic++;
      else if (v.state === VEHICLE_STATE.DRIVEN) driven++;
    }
    return { total: this.vehicles.size, parked, traffic, driven };
  }
}
