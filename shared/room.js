import { createVisit, moveInside, interactInside } from "./interior-service.js";
import { createRoomCompanions } from "./room-companions.js";
import { buyAtShop } from "./shop-service.js";
import { normalizePlayerMesh } from "../data/player-meshes.js";
import { TRAVIS_CAR_MISSION } from "./wake-up-broke.js";
import { createResprayCheckout } from "./respray-checkout.js";
import { createTravisCarRuntime } from "./travis-car-runtime.js";
import { createRoomTaxiDepot } from "./room-taxi-depot.js";
import { createRoomMissionEscort } from "./room-mission-escort.js";
import { createRoomDockside } from "./room-dockside.js";
import { Police, WANTED_POINTS, newCase } from "./police.js";
import { DOCKSIDE_MISSION } from "./dockside-playtest.js";
import { Combat } from "./combat.js";
import { createPlayerInteractions } from "./player-interactions.js";
import { SpatialGrid } from "./spatial-grid.js";
import { isVehicleInWater, stepVehicle } from "./vehicle-physics.js";
import { isWaterCapableVehicle } from "./seaplane-physics.js";
import { isPlayerInWater, stepPlayerOnFoot } from "./player-physics.js";
import { recoverPlayer } from "./player-recovery.js";
import { roadFurnitureColliders } from "./road-furniture.js";
import { StaticColliderGrid } from "./island-layout.js";
import { getPierDefs, getRandomRoadsideSpawn } from "./island-math.js";
import { REGIONS } from "./regions.js";
import {
  PROTOCOL_VERSION,
  NET_DEFAULTS,
  S2C,
  PLAYER_MODE,
  VEHICLE_STATE,
  sanitizeUsername,
  sanitizeInput,
  encodeMessage,
} from "./protocol.js";
import { VehicleRegistry, applyUpgradesToSpec } from "./vehicle-registry.js";
import { getVehicleSpec, pickWeightedVehicle } from "./vehicle-catalog.js";
import { grantWeapon, playerLoadout, WEAPONS_BY_ID } from "./weapons.js";
import {
  COLLECTIBLE_MILESTONES,
  COLLECTIBLE_REWARD,
  PICKUP_CLAIM_RADIUS,
  PICKUP_CLAIM_TOLERANCE,
  PICKUP_TYPES,
  POLICE_SIDEARM_DROP,
  deriveCollectibles,
  derivePickups,
} from "./pickups.js";
import {
  applyCrime,
  applyJob,
  bankSpree,
  createCrimeState,
  crimeSnapshot,
  levelFromPoints,
  loseHalfSpree,
  titleForLevel,
} from "./crime-levels.js";
import {
  INTERIOR_ENTER_RADIUS,
  INTERIOR_ENTER_TOLERANCE,
  INTERIOR_TYPES,
  interiorRoom,
  matchesInteriorDoorHeight,
  deriveDoors,
} from "./interiors.js";


function round2(n) {
  return Math.round(n * 100) / 100;
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

// Let a slow frame arrive in a burst without inserting extra idle physics.
// Only consume whole commands. Credit is earned exclusively from room ticks.
function advanceInputs(player, dt, simulate) {
  const queue = player.inputQueue;
  const limit = NET_DEFAULTS.MAX_CATCHUP_SECONDS;
  const credit = player.inputCredit + dt;
  player.inputCredit = Math.min(limit, credit);
  if (!queue.length && credit > limit + 1e-9) {
    simulate({}, Math.min(dt, credit - limit));
    return;
  }
  while (queue.length && queue[0].dt <= player.inputCredit + 1e-9) {
    const input = queue.shift();
    simulate(input, input.dt);
    player.inputCredit = Math.max(0, player.inputCredit - input.dt);
    player.lastSeq = input.seq;
  }
}

function resetMovement(player) {
  // Commands before the ordered enter/exit message belong to the old mode.
  player.inputQueue.length = 0;
  player.lastSeq = player.lastReceivedSeq;
  player.inputCredit = 0;
  player.jumpHeld = false;
}

export class GameRoom {
  constructor({
    roomId = "vice-key-1",
    regionId = "vice-key-1",
    maxPlayers = 30,
    tickRate = NET_DEFAULTS.TICK_RATE,
    snapshotRate = NET_DEFAULTS.SNAPSHOT_RATE,
    interestRadius = NET_DEFAULTS.INTEREST_RADIUS,
    checkpointIntervalMs = 30000,
    dayCycleSeconds = NET_DEFAULTS.DAY_CYCLE_SECONDS,
    worldClockOffsetSec = 0,
    store,
    missions = null,
    docksidePlaytest = null,
    npcs = null,
    colliders = [],
    buildingAnchors = [],
    parkedVehicles = [],
    trafficCount = 32,
    map = null,
  }) {
    this.roomId = roomId;
    this.regionId = regionId;
    this.maxPlayers = maxPlayers;
    this.tickRate = tickRate;
    this.snapshotRate = snapshotRate;
    this.interestRadius = interestRadius;
    this.checkpointIntervalMs = checkpointIntervalMs;
    this.dayCycleSeconds = dayCycleSeconds;
    this.worldClockOffsetSec = worldClockOffsetSec;
    this.store = store;
    this.missions = missions;
    this.docksidePlaytest = docksidePlaytest;
    this.npcs = npcs;
    this.map = map;

    this.colliders = colliders;
    this.buildingAnchors = buildingAnchors;
    this.doors = deriveDoors(buildingAnchors);
    this.doorsById = new Map(this.doors.map((d) => [d.doorId, d]));
    this.pickups = derivePickups(buildingAnchors);
    this.pickupsById = new Map(this.pickups.map((p) => [p.id, p]));
    // pickupId -> { respawnAt, epoch } (epoch makes money grants idempotent)
    this.pickupState = new Map();
    this.collectibles = deriveCollectibles(buildingAnchors, getPierDefs(map));
    this.collectiblesById = new Map(this.collectibles.map((c) => [c.id, c]));
    const obstacles = map ? colliders.concat(roadFurnitureColliders(map)) : colliders;
    this.colliderGrid = new StaticColliderGrid(obstacles, 24);
    this.vehicles = new VehicleRegistry({
      colliderGrid: this.colliderGrid,
      parkedVehicles,
      trafficCount,
      map: this.map,
    });
    this.ownedVehicleNetIds = new Map(); // ownedVehicleId -> netId



    this.players = new Map(); // playerId -> Player
    this.playersByNetId = new Map(); // netId -> Player
    this.nextPlayerNetId = 1;
    this.grid = new SpatialGrid(NET_DEFAULTS.CELL_SIZE);
    this.police = new Police(this);
    this.companions = createRoomCompanions(this);
    if (this.missions && this.docksidePlaytest?.workshop) {
      const escort = createRoomMissionEscort(this);
      this.missions.stepsAuthority = {
        stepEscort: escort.step,
        cleanupEscort: escort.cleanup,
        restoreEscort: escort.restore,
        raiseWanted: (player, stars) => {
          const run = player.missions.runner.run;
          const clean = !player.law.points;
          const raised = this.police.raiseTo(player, stars);
          if (raised && clean && run) run.missionHeat = { points: player.law.points, respawns: player.law.respawns };
          return raised;
        },
        cleanupPlaytestHeat: (player, run) => {
          const heat = run?.missionHeat;
          if (heat && player.law.stars && player.law.points <= heat.points && player.law.respawns === heat.respawns) {
            this.police.remove(player);
            player.law = { ...newCase(), hp: player.law.hp, respawns: player.law.respawns };
          }
        },
        carStillUsable: (id) => {
          const car = this.vehicles.get(id);
          return !!car && ![VEHICLE_STATE.WRECKED, VEHICLE_STATE.SINKING].includes(car.state);
        },
      };
    }
    this.dockside = createRoomDockside(this);
    if (this.missions) this.missions.stepsAuthority = {
      ...this.missions.stepsAuthority,
      stepDockside: this.dockside.step,
      cleanupDockside: this.dockside.cleanup,
    };
    this.taxiDepot = createRoomTaxiDepot(this);
    if (this.missions && this.taxiDepot) this.missions.stepsAuthority = {
      ...this.missions.stepsAuthority,
      stepDepotCab: this.taxiDepot.step,
      cleanupDepotCab: this.taxiDepot.cleanup,
      depotCabPose: this.taxiDepot.pose,
    };
    this.combat = new Combat(this);
    this.interactions = createPlayerInteractions(this);
    this.tickCount = 0;
    this.travisCar = createTravisCarRuntime(this);
    this.respray = createResprayCheckout(this);
    if (this.travisCar) {
      this.travisCar.fresh();
      if (this.missions) this.missions.stepsAuthority = {
        ...this.missions.stepsAuthority,
        stepTravis: this.travisCar.step,
        cleanupTravis: this.travisCar.cleanup,
      };
    }
    this.crimeClock = 0; // seconds, drives streak/cap windows
    this.lastTickMs = 0;
    // Load telemetry for the admin dashboard: rolling tick durations
    // (~30s at 20Hz) plus cumulative snapshot traffic counters.
    this._tickSamplesMs = [];
    this.snapshotMsAvg = 0;
    this.snapshotsSent = 0;
    this.snapshotBytes = 0;
    this._checkpointInFlight = null;

    this._tickTimer = null;
    this._snapshotTimer = null;
    this._checkpointTimer = null;
  }

  /**
   * Epoch-anchored world time in [0, 1). Survives restarts with zero timer drift.
   */
  getWorldTime(nowMs = Date.now()) {
    const sec = nowMs / 1000 + this.worldClockOffsetSec;
    const mod = ((sec % this.dayCycleSeconds) + this.dayCycleSeconds) % this.dayCycleSeconds;
    return mod / this.dayCycleSeconds;
  }

  async addPlayer({ id, username, profile = {}, sendFn, closeFn, playtestMissionId, spawnNearPlayerId = null, spawnOverride = null }) {
    if (!this.players.has(id) && this.players.size >= this.maxPlayers) {
      return {
        ok: false,
        code: "ROOM_FULL",
        message: `Room is full (${this.players.size}/${this.maxPlayers}).`,
      };
    }

    if (this.players.has(id)) {
      await this.removePlayer(id);
    }

    const fallbackSpawn = this.docksidePlaytest?.wakeUpBroke?.spawn ?? this.docksidePlaytest?.spawn
      ?? getRandomRoadsideSpawn(Math.random, this.map);
    const cleanName = sanitizeUsername(username);

    const saved = await this.store.loadOrCreatePlayer({
      id,
      username: cleanName,
      regionId: this.regionId,
      spawn: fallbackSpawn,
      vehicleModel: "redHatchback",
    });

    // A previous save must never load the character into water: the map
    // may have been edited (or the save made) since that position was
    // stored. The random roadside spawn above is only a fallback for new
    // players, so validate the saved spot against THIS map and relocate
    // to a random street when it is wet.
    let start = isPlayerInWater(saved.x, saved.z, 0.7, this.map)
      ? fallbackSpawn
      : saved;
    // Join-friend: land next to the friend when they're in this room.
    const friend = spawnNearPlayerId && spawnNearPlayerId !== id
      ? this.players.get(spawnNearPlayerId)
      : null;
    if (friend && !friend.interior) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const near = {
        x: friend.x + Math.cos(friend.heading) * 2.6 * side,
        z: friend.z - Math.sin(friend.heading) * 2.6 * side,
        heading: friend.heading,
      };
      if (!isPlayerInWater(near.x, near.z, 0.7, this.map)) start = near;
    }
    if (spawnOverride && Number.isFinite(spawnOverride.x) && Number.isFinite(spawnOverride.z) &&
        !isPlayerInWater(spawnOverride.x, spawnOverride.z, 0.7, this.map)) {
      start = {
        x: spawnOverride.x,
        z: spawnOverride.z,
        heading: Number.isFinite(spawnOverride.heading) ? spawnOverride.heading : (start.heading ?? saved.heading),
      };
    }

    const inventory = await this.store.getInventory?.(saved.id);
    const collectedFlags = this.store.getPlayerFlags
      ? await this.store.getPlayerFlags(saved.id, "collectible:")
      : [];
    const netId = this.nextPlayerNetId++;
    const crime = createCrimeState(saved.crime ?? profile.crime ?? {});
    // Banked points are the ONLY source of level. Never seed points from a
    // legacy/admin-set players.level: a level-69 test account minted
    // 876,575 fake points that way and topped the leaderboard (2026-12-14).
    // Admins grant level explicitly via the admin panel, which sets points.
    const player = {
      id: saved.id,
      law: newCase(),
      crime,
      netId,
      username: saved.username,
      money: saved.money,
      loadout: playerLoadout(inventory),
      level: levelFromPoints(crime.points),
      avatar: saved.avatar ?? profile.avatar ?? null,
      playerMesh: normalizePlayerMesh(saved.playerMesh ?? profile.playerMesh ?? null),
      isTest: !!profile.isTest,
      isImpersonation: !!profile.isImpersonation,
      mode: PLAYER_MODE.ON_FOOT,
      vehicleId: null,
      interior: null,
      armor: 0,
      collected: new Set(collectedFlags),
      x: start.x,
      z: start.z,
      elevY: 0,
      vx: 0,
      vz: 0,
      heading: start.heading ?? saved.heading,
      speed: 0,
      animState: "idle",
      animPhase: 0,
      lastSeq: 0,
      lastReceivedSeq: 0,
      inputQueue: [],
      inputCredit: 0,
      lastSavedX: start.x,
      lastSavedZ: start.z,
      dirtyCheckpoint: false,
      parkedTicks: new Map(),
      knownPlayerNetIds: new Map(), // netId -> level last sent (resend meta on level-up)
      knownVehicleNetIds: new Set(),
      nearbyVehicleNetIds: new Set(),
      sendFn: sendFn || (() => {}),
      closeFn: closeFn || (() => {}),
    };

    if (this.missions && !this.missions.onComplete) {
      this.missions.onComplete = (p, mission) => {
        if (mission.id === TRAVIS_CAR_MISSION && this.docksidePlaytest?.wakeUpBroke) {
          if (this.docksidePlaytest.live) this.spawnStoryLoaner(p);
          else this.vehicles.resetParkedVehicle(this.docksidePlaytest.car, this.tickCount);
          return;
        }
        this.awardJob(p, mission.steps?.some((step) => step.vehicleModel === "yellowTaxiCab"));
      };
    }
    await this.missions?.attach(player);
    await this.npcs?.attach(player);

    if (this.docksidePlaytest?.live) {
      if (!player.missions?.completed.has(TRAVIS_CAR_MISSION)) this.travisCar?.recover(player, player.missions?.runner.run);
      else if (!player.missions?.completed.has(DOCKSIDE_MISSION)) this.spawnStoryLoaner(player, player.docksideCarPose);
    } else if (this.docksidePlaytest && this.players.size === 0) {
      const attemptActive = player.missions?.runner.run?.status === "active";
      const spec = this.docksidePlaytest.car;
      if (this.docksidePlaytest.wakeUpBroke && !player.missions?.completed.has(TRAVIS_CAR_MISSION)) {
        // Keep the saved walk/checkpoint. Redban's unrelated work car is
        // reserved at his marina and becomes available after the trailer return.
        this.vehicles.clearReservedVehicle(spec);
        if (this.docksideProfileId && this.docksideProfileId !== player.id) this.travisCar?.fresh();
        this.travisCar?.recover(player, player.missions?.runner.run);
      } else if (!attemptActive) {
        // Preserve the story's actual location; the direct Dockside test
        // still starts at the marina. Never teleport Travis's player.
        if (!this.docksidePlaytest.wakeUpBroke) {
          const { x, z, heading } = this.docksidePlaytest.spawn;
          Object.assign(player, { x, z, heading, lastSavedX: x, lastSavedZ: z });
        }
        this.vehicles.resetParkedVehicle(spec, this.tickCount);
      } else if (this.docksideProfileId !== player.id) {
        // A resumed attempt allocated to a different private room keeps
        // the original location instead of receiving a new marina run.
        this.vehicles.resetParkedVehicle(spec, this.tickCount, player.docksideCarPose);
      }
      this.docksideProfileId = player.id;
    }
    const playtestMissionStarted = playtestMissionId ? this.jumpMissionForPlaytest(player, playtestMissionId, false).ok : false;
    // Mission setup can move the player or restore a vehicle over the save.
    recoverPlayer(this, player);
    const allVehicles = this.vehicles.getAllMeta(id);
    for (let i = 0; i < allVehicles.length; i++) {
      player.knownVehicleNetIds.add(allVehicles[i].n);
    }

    this.players.set(player.id, player);
    this.playersByNetId.set(player.netId, player);
    this.grid.upsert(player.id, player.x, player.z);

    const nowMs = Date.now();
    return {
      ok: true,
      player,
      playtestMissionStarted,
      welcomePayload: {
        type: S2C.WELCOME,
        protocol: PROTOCOL_VERSION,
        roomId: this.roomId,
        regionId: this.regionId,
        playerId: player.id,
        netId: player.netId,
        username: player.username,
        level: player.level,
        crime: crimeSnapshot(player.crime, { drainEvents: false }),
        avatar: player.avatar,
        playerMesh: player.playerMesh,
        money: player.money,
        ownedWeapons: Object.keys(player.loadout.weapons),
        collectibles: [...player.collected],
        collectibleTotal: this.collectibles.length,
        missions: this.missions?.view(player),
        npcs: this.npcs?.view(player),
        tickRate: this.tickRate,
        snapshotRate: this.snapshotRate,
        interestRadius: this.interestRadius,
        worldTime: round3(this.getWorldTime(nowMs)),
        worldClock: {
          serverTime: nowMs,
          dayCycleSeconds: this.dayCycleSeconds,
          offsetSec: this.worldClockOffsetSec,
        },
        self: {
          x: round2(player.x),
          z: round2(player.z),
          heading: round3(player.heading),
          speed: 0,
          mode: player.mode,
          vehicleId: player.vehicleId,
          animState: player.animState,
          lastSeq: 0,
          hp: player.law.hp,
          armor: player.armor,
        },
        vehicles: allVehicles,
      },
    };
  }

  enqueueInput(playerId, rawInput) {
    const player = this.players.get(playerId);
    if (!player) return false;
    const input = sanitizeInput(rawInput);
    // Strict monotonic sequence enforcement (rejects seq <= 0 and replays)
    if (input.seq <= 0 || input.seq <= player.lastReceivedSeq) {
      return false;
    }
    player.lastReceivedSeq = input.seq;
    // A visit uses its own input stream and leaves the street position at the door.
    if (player.interior || player.storyFreeze || player.pendingRespawn) return true;
    if (player.inputQueue.length >= NET_DEFAULTS.MAX_INPUT_QUEUE) {
      player.inputQueue.shift();
    }
    player.inputQueue.push(input);
    return true;
  }

  handleVehicleEnter(playerId, vehicleNetId) {
    const player = this.players.get(playerId);
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    if (player.interior) return { ok: false, code: "IN_INTERIOR" };
    const target = this.vehicles.get(Number(vehicleNetId));
    if (player.pendingRespawn || player.storyFreeze || target?.missionEscortLocked || target?.storyLocked ||
        (target?.storyVehicleOwner && target.storyVehicleOwner !== player.id) ||
        (target?.depotCabOwner && target.depotCabOwner !== player.id)) return { ok: false, code: "VEHICLE_OCCUPIED" };
    const theft = target?.state === VEHICLE_STATE.TRAFFIC;
    const waterPilotWasDown = target?.spec?.category === "watercraft" && target.riderDead;
    const approach = { x: player.x, z: player.z };
    const res = this.vehicles.enterVehicle(vehicleNetId, player, this.tickCount);
    if (res.ok) {
      resetMovement(player);
      this.grid.upsert(player.id, player.x, player.z);

    }
    if (res.ok) this.police.onVehicleEnter(player, target, approach, theft, waterPilotWasDown);
    return res;
  }

  // Dev shortcut (T): spawn a random car with the player already inside.
  // Pressing again deletes the last spawned car and swaps into the next
  // random one, keeping position, heading and speed.
  handleDevSpawnCar(playerId) {
    const player = this.players.get(playerId);
    if ((this.docksidePlaytest && !this.docksidePlaytest.live) || !player || player.interior) return { ok: false, code: "UNAVAILABLE" };
    const { x, z, heading } = player;
    const speed = player.vehicleId != null ? (player.speed || 0) : 0;
    const last = player.devCarNetId != null ? this.vehicles.get(player.devCarNetId) : null;
    const lastModel = last?.modelId ?? null;
    if (player.vehicleId != null) this.vehicles.exitVehicle(player, this.tickCount);
    if (last && last.driverId === null) this.vehicles.removeVehicle(last.netId);
    player.devCarNetId = null;
    // Back to the exact spot (exitVehicle may have stepped the player aside).
    player.x = x; player.z = z; player.heading = heading;
    let picked = null;
    for (let i = 0; i < 12 && !picked; i++) {
      const cand = pickWeightedVehicle(Math.random, {
        pool: "traffic", exclude: lastModel ? [lastModel] : null,
      });
      if (cand && !cand.spec.pools.includes("emergency")) picked = cand;
    }
    picked ??= pickWeightedVehicle(Math.random, { pool: "traffic" });
    const car = this.vehicles.spawnVehicle({
      modelId: picked.modelId, colorHex: picked.colorHex,
      x, z, heading, speed, tick: this.tickCount,
    });
    const res = this.vehicles.enterVehicle(car.netId, player, this.tickCount);
    if (!res.ok) {
      this.vehicles.removeVehicle(car.netId);
      return res;
    }
    player.speed = speed;
    player.devCarNetId = car.netId;
    resetMovement(player);
    this.grid.upsert(player.id, player.x, player.z);
    return { ok: true, vehicle: car };
  }

  syncPlayerMoney(playerId, money) {
    const player = this.players.get(playerId);
    if (player && Number.isFinite(Number(money))) {
      player.money = Number(money);
    }
  }

  canSpawnOwnedVehicle(modelId, spawn, enteringPlayerId = null) {
    if (!spawn || !Number.isFinite(spawn.x) || !Number.isFinite(spawn.z)) return false;
    const spec = getVehicleSpec(modelId);
    return this.vehicles.isSpawnPointClear(spawn.x, spawn.z, spec.radius || 1.44, this.players, enteringPlayerId);
  }

  getOwnedVehicleEntity(ownedVehicleId) {
    const netId = this.ownedVehicleNetIds.get(ownedVehicleId);
    const car = netId == null ? null : this.vehicles.get(netId);
    if (car && car.ownedVehicleId === ownedVehicleId) return car;
    // Repair a lost index before concluding that a car needs a new entity.
    this.ownedVehicleNetIds.delete(ownedVehicleId);
    for (const candidate of this.vehicles.vehicles.values()) {
      if (candidate.ownedVehicleId === ownedVehicleId) {
        this.ownedVehicleNetIds.set(ownedVehicleId, candidate.netId);
        return candidate;
      }
    }
    return null;
  }

  deliverOwnedVehicle(playerId, ownedVehicle, location, offsets) {
    const player = this.players.get(playerId);
    if (!player || player.interior || player.storyFreeze || player.pendingRespawn ||
        ![PLAYER_MODE.ON_FOOT, PLAYER_MODE.IN_VEHICLE].includes(player.mode) ||
        Math.hypot(player.x-location.x, player.z-location.z) > location.radius) return null;
    const heading = location.spawnHeading;
    for (const offset of offsets) {
      const car = this.spawnOwnedVehicle(playerId, ownedVehicle, {
        x: location.spawnX + offset * Math.cos(heading),
        z: location.spawnZ - offset * Math.sin(heading), heading,
      }, playerId);
      if (!car) continue;
      if (player.vehicleId != null) this.vehicles.exitVehicle(player, this.tickCount);
      const before = {x:player.x,z:player.z};
      player.x = car.x;
      player.z = car.z;
      if (this.handleVehicleEnter(playerId, car.netId).ok) return car;
      Object.assign(player, before);
      this.despawnOwnedVehicle(ownedVehicle.id);
      return null;
    }
    return null;
  }

  spawnOwnedVehicle(playerId, ownedVehicle, spawn, enteringPlayerId = null) {
    if (!ownedVehicle?.id || !spawn) return null;
    if (this.ownedVehicleNetIds.has(ownedVehicle.id)) {
      this.despawnOwnedVehicle(ownedVehicle.id);
    }
    if (!this.canSpawnOwnedVehicle(ownedVehicle.modelId, spawn, enteringPlayerId)) return null;
    const car = this.vehicles.spawnVehicle({
      modelId: ownedVehicle.modelId,
      colorHex: ownedVehicle.paint ?? null,
      x: spawn.x,
      z: spawn.z,
      heading: spawn.heading ?? 0,
      state: VEHICLE_STATE.PARKED,
      tick: this.tickCount,
      ownedVehicleId: ownedVehicle.id,
      ownerId: playerId,
      upgrades: ownedVehicle.upgrades || null,
    });
    this.ownedVehicleNetIds.set(ownedVehicle.id, car.netId);
    return car;
  }

  despawnOwnedVehicle(ownedVehicleId) {
    const car = this.getOwnedVehicleEntity(ownedVehicleId);
    if (!car) return false;
    this.ownedVehicleNetIds.delete(ownedVehicleId);
    const netId = car.netId;
    if (car.driverId != null) {
      const driver = this.players.get(car.driverId);
      if (driver?.vehicleId === netId) this.vehicles.exitVehicle(driver, this.tickCount);
    }
    this.vehicles.removeVehicle(netId);
    return true;
  }

  updateOwnedVehicleAppearance(ownedVehicle) {
    if (!ownedVehicle?.id) return false;
    const car = this.getOwnedVehicleEntity(ownedVehicle.id);
    if (!car) return false;
    car.colorHex = ownedVehicle.paint ?? car.colorHex;
    car.upgrades = ownedVehicle.upgrades ? { ...ownedVehicle.upgrades } : {};
    car.spec = applyUpgradesToSpec(getVehicleSpec(car.modelId), car.upgrades);
    if (car.damage?.maxHp && car.spec.maxHp !== car.damage.maxHp) {
      car.damage.hp = car.damage.hp / car.damage.maxHp * car.spec.maxHp;
      car.damage.maxHp = car.spec.maxHp;
    }
    car.dirtyTick = this.tickCount;
    for (const p of this.players.values()) {
      p.knownVehicleNetIds.delete(car.netId);
      p.parkedTicks.delete(car.netId);
    }
    return true;
  }

  handleAttack(playerId, message) {
    const p = this.players.get(playerId);
    // TODO(cashier robbery): allow threats at eligible counters (e.g. grocery)
    // through a validated robbery action. Never route indoor shots to street combat.
    return !!p && !p.interior && !p.storyFreeze && !p.pendingRespawn && this.combat.attack(p, message);
  }

  _sendInteriorState(player) {
    try {
      player.sendFn(encodeMessage({
        type: S2C.INTERIOR_STATE,
        inside: Boolean(player.interior),
        interiorType: player.interior?.type ?? null,
        visitId: player.interior?.visitId,
        cast: player.interior?.cast,
        ...(player.interior?.property ? {property:player.interior.property} : {}),
        doorId: player.interior?.doorId ?? null,
        label: player.interior ? INTERIOR_TYPES[player.interior.type].label : null,
        x: round2(player.x),
        z: round2(player.z),
        heading: round3(player.heading),
        elevY: player.elevY ?? 0,
        money: player.money,
        hp: player.law.hp,
        armor: player.armor,
      }));
    } catch {}
  }

  handleInteriorEnter(playerId, doorId) {
    const player = this.players.get(playerId);
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    const reject = code => {
      this._sendInteriorState(player);
      return {ok:false,code};
    };
    if (player.interior) return reject("ALREADY_INSIDE");
    if (player.pendingRespawn) return reject("SCENE_ACTIVE");
    if (player.mode !== PLAYER_MODE.ON_FOOT || player.vehicleId != null) {
      return reject("NOT_ON_FOOT");
    }
    const door = this.doorsById.get(String(doorId || ""));
    if (!door) return reject("UNKNOWN_DOOR");
    const dist = Math.hypot(player.x - door.x, player.z - door.z);
    if (!matchesInteriorDoorHeight(door,player.elevY) ||
        dist > (door.enterRadius ?? INTERIOR_ENTER_RADIUS) + INTERIOR_ENTER_TOLERANCE) {
      return reject("TOO_FAR");
    }
    player.interior = {
      ...createVisit(door.type,door.doorId),
      returnAnchor: { x: door.x, z: door.z, heading: door.exitHeading, elevY: door.elevY ?? 0 },
    };
    this.configurePropertyVisit?.(player,door,player.interior);
    // Park at the doorstep: street position, checkpoint and grid all keep
    // pointing at the door while the client runs the room locally.
    player.x = door.x;
    player.z = door.z;
    player.elevY = door.elevY ?? 0;
    player.vx = 0;
    player.vz = 0;
    player.speed = 0;
    player.animState = "idle";
    resetMovement(player);
    this.grid.remove(player.id);
    player.dirtyCheckpoint = true;
    this.companions.enter(player, player.interior);
    this._sendInteriorState(player);
    this.companions.entered(player);
    return { ok: true, type: door.type, doorId: door.doorId };
  }

  handleInteriorMove(playerId, msg) {
    const player = this.players.get(playerId);
    return moveInside(player?.interior, msg);
  }

  handleInteriorExit(playerId, visitId) {
    const player = this.players.get(playerId);
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    if (!player.interior) return { ok: false, code: "NOT_INSIDE" };
    if (visitId !== player.interior.visitId) return {ok:false,code:"STALE_VISIT"};
    const { position, type, busy } = player.interior;
    const { exit } = interiorRoom(type);
    if (busy || Math.hypot(position.x-exit.x,position.z-exit.z) > exit.radius+.05) {
      return this._interiorResult(player, {action:"exit"}, {ok:false,code:busy ? "RATE_LIMITED" : "TOO_FAR"});
    }
    const anchor = player.interior.returnAnchor;
    this.companions.exit(player);
    player.interior = null;
    player.x = anchor.x;
    player.z = anchor.z;
    player.heading = anchor.heading;
    player.elevY = anchor.elevY ?? 0;
    player.vx = 0;
    player.vz = 0;
    player.speed = 0;
    player.mode = PLAYER_MODE.ON_FOOT;
    player.animState = "idle";
    resetMovement(player);
    this.grid.upsert(player.id, player.x, player.z);
    player.dirtyCheckpoint = true;
    this._sendInteriorState(player);
    this.companions.exited(player);
    return { ok: true };
  }

  /** Lifetime counter increment, batched and flushed with checkpoints. */
  bumpStat(player, key, n = 1) {
    if (!player || !n) return;
    player.statDeltas = player.statDeltas || {};
    player.statDeltas[key] = (player.statDeltas[key] || 0) + n;
  }

  flushStats(player) {
    const deltas = player?.statDeltas;
    if (!deltas || !Object.keys(deltas).length || !this.store.bumpStats) return player?.statsSavePending ?? Promise.resolve();
    player.statDeltas = {};
    const previous = player.statsSavePending ?? Promise.resolve();
    const pending = previous.then(() => this.store.bumpStats(player.id, deltas))
      .catch((error) => {
        // Keep failed increments available for the next checkpoint/attempt.
        for (const [key, n] of Object.entries(deltas)) this.bumpStat(player, key, n);
        console.error("Stats save failed", error);
      });
    player.statsSavePending = pending;
    return pending;
  }

  /** Crime points into the spree pool. Call AFTER police.report so heat counts. */
  awardCrime(player, kind) {
    if (!player.crime) player.crime = createCrimeState();
    const stat = {
      killPolice: "copsKilled",
      runOver: "runOvers",
      destroyVehicle: "vehiclesWrecked",
    }[kind];
    if (stat) this.bumpStat(player, stat);
    return applyCrime(player.crime, kind, {
      stars: player.law?.stars ?? 1,
      now: this.crimeClock,
    });
  }

  /** Mission/fare points bank instantly, no wanted level needed. */
  awardJob(player, isFare) {
    if (!player.crime) player.crime = createCrimeState();
    const events = applyJob(player.crime, isFare ? "fare" : "mission", { now: this.crimeClock });
    this.afterCrimeBank(player, events);
    return events;
  }

  /** Case closed: escape banks the pool, busted/wasted loses half of it. */
  settleCrimeCase(player, outcome, stars) {
    if (!player.crime) player.crime = createCrimeState();
    const events = outcome === "ESCAPED"
      ? bankSpree(player.crime, stars, { now: this.crimeClock })
      : loseHalfSpree(player.crime, outcome);
    this.afterCrimeBank(player, events);
    return events;
  }

  afterCrimeBank(player, events) {
    player.level = levelFromPoints(player.crime.points);
    for (const event of events) {
      if (event.kind === "levelUp" && this.store.recordAnalyticsEvent) {
        for (const region of REGIONS) {
          if (region.minLevel !== event.level || region.minLevel <= 1) continue;
          player.analyticsPending = Promise.resolve(player.analyticsPending)
            .then(() => this.store.recordAnalyticsEvent({
              playerId: player.id,
              eventName: "island_unlocked",
              properties: { level: event.level },
              regionId: region.id,
              isTest: player.isTest,
              isImpersonation: player.isImpersonation,
            }))
            .catch((e) => console.warn("[analytics] island_unlocked failed:", e.message));
        }
      }
      if (event.kind !== "levelUp" || !event.cash) continue;
      // Idempotent per level reached: points never decrease, so a level
      // can only be paid once even across reconnects/restarts.
      const charge = {
        playerId: player.id,
        idempotencyKey: `levelup:${player.id}:${event.level}`,
        deltaMoney: event.cash,
        reason: "level_up_bonus",
        meta: { level: event.level },
      };
      player.levelUpPending = Promise.resolve(player.levelUpPending)
        .then(() => this.store.applyEconomyTx(charge))
        .then((result) => { if (result?.ok) player.money = result.money; })
        .catch((error) => console.error("Level-up bonus failed", error));
    }
    this.persistCrime(player);
  }

  persistCrime(player) {
    if (!player.crime || !this.store.saveCrimeStats) return Promise.resolve();
    const payload = {
      points: player.crime.points,
      level: levelFromPoints(player.crime.points),
      counters: { ...player.crime.counters },
    };
    player.crimeSavePending = Promise.resolve(player.crimeSavePending)
      .then(() => this.store.saveCrimeStats(player.id, payload))
      .catch((error) => console.error("Crime stats save failed", error));
    return player.crimeSavePending;
  }

  issueFine(p, amount, outcome) {
    this.bumpStat(p, "finesPaid", amount);
    const law = p.law;
    const charge = {
      playerId: p.id, idempotencyKey: "police:" + crypto.randomUUID(),
      deltaMoney: -amount, reason: "police_fine", meta: { outcome },
    };
    p.finePending = (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const result = await this.store.applyEconomyTx(charge);
          if (!result.ok) throw new Error(result.error);
          p.money = result.money;
          law.fine = amount;
          return;
        } catch (error) {
          if (attempt === 2) console.error("Police fine failed", error);
        }
      }
    })();
  }

  respawn(p, spawn) {
    if (p.vehicleId != null) this.handleVehicleExit(p.id);
    resetMovement(p);
    p.pendingRespawn = { spawn, remaining: NET_DEFAULTS.RESPAWN_DELAY_SECONDS };
  }

  finishRespawn(p) {
    const { spawn } = p.pendingRespawn;
    p.pendingRespawn = null;
    resetMovement(p);
    Object.assign(p, spawn, {
      mode: PLAYER_MODE.ON_FOOT, vehicleId: null, elevY: 0, speed: 0, vx: 0, vz: 0,
      animState: "idle", dirtyCheckpoint: true,
    });
    this.grid.upsert(p.id, p.x, p.z);
  }

  handleVehicleExit(playerId) {
    const player = this.players.get(playerId);
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    if (player.storyFreeze) return { ok: false, code: "SCENE_ACTIVE" };
    const car = this.vehicles.get(player.vehicleId);
    const res = this.vehicles.exitVehicle(player, this.tickCount);
    if (res.ok) {
      this.companions.driverExit(player, car);
      if (car?.retireDepotCab) this.vehicles.removeVehicle(car.netId);
      player.elevY = 0;
      resetMovement(player);
      this.grid.upsert(player.id, player.x, player.z);
    }
    return res;
  }

  _interiorResult(player, message, result) {
    const visit = player.interior;
    if (result.code === "TOO_FAR") {
      visit.position.vx = visit.position.vz = visit.position.speed = 0;
    }
    try {
      player.sendFn(encodeMessage({
        ...result, type:S2C.INTERIOR_RESULT, action:message.action, visitId:visit?.visitId,
        money:player.money, hp:player.law.hp, armor:player.armor,
        ...(result.code === "TOO_FAR" ? {position:visit.position} : {}),
      }));
    } catch {}
    return result;
  }

  async handleShopBuy(playerId, message = {}) {
    const player = this.players.get(playerId);
    if (!player) return { ok:false, code:"PLAYER_NOT_FOUND" };
    const anchor = this.buildingAnchors.find(a => a.id === message.anchorId);
    const result = anchor
      ? await buyAtShop(this.store, player, anchor, message)
      : { ok:false, code:"NOT_A_SHOP" };
    try {
      player.sendFn(encodeMessage({
        type: S2C.SHOP_RESULT, anchorId: message.anchorId ?? null,
        itemId: message.itemId ?? null, ...result,
        money: player.money, hp: player.law.hp, armor: player.armor,
      }));
    } catch {}
    return result;
  }

  async handleInteriorTransact(playerId, message = {}) {
    const player = this.players.get(playerId);
    if (!player) return { ok:false, code:"PLAYER_NOT_FOUND" };
    const result = await interactInside(this.store,player,message);
    return this._interiorResult(player,message,result);
  }

  /**
   * Event-driven pickup claim: the client detects proximity and claims once;
   * the server validates space/distance/respawn/not-full and grants.
   * No tick polling, taken notice only inside the interest radius.
   */
  async handlePickupClaim(playerId, pickupId) {
    const player = this.players.get(playerId);
    if (String(pickupId || "").startsWith("collectible:")) {
      return this._handleCollectibleClaim(player, String(pickupId));
    }
    const id = String(pickupId || "");
    const sidearmDrop = this.police.sidearmDrops.get(id);
    const pickup = sidearmDrop || this.pickupsById.get(id);
    const reply = (result) => {
      try {
        player?.sendFn(encodeMessage({
          type: S2C.PICKUP_RESULT,
          pickupId: pickup?.id ?? String(pickupId || ""),
          ok: Boolean(result.ok),
          code: result.code || null,
          pickupType: pickup?.type ?? null,
          amount: result.amount ?? pickup?.amount ?? 0,
          weaponId: pickup?.weaponId ?? null,
          reserve: result.reserve ?? null,
          ...(result.ok && (sidearmDrop || pickup?.type === "weapon")
            ? { mag: result.mag ?? null, grantedWeapon: result.grantedWeapon }
            : {}),
          respawnAt: result.respawnAt ?? null,
          money: player?.money,
          hp: player?.law.hp,
          armor: player?.armor,
          reserves: result.reserves ?? null,
          playerMesh: result.playerMesh ?? null,
        }));
      } catch {}
      return result;
    };
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    if (!pickup) return reply({ ok: false, code: "UNKNOWN_PICKUP" });
    const now = Date.now();
    if (now - (player.lastPickupClaimAt || 0) < 150) return reply({ ok: false, code: "RATE_LIMITED" });
    player.lastPickupClaimAt = now;
    if (player.interior) return reply({ ok: false, code: "IN_INTERIOR" });
    if (player.mode !== PLAYER_MODE.ON_FOOT || player.vehicleId != null) {
      return reply({ ok: false, code: "NOT_ON_FOOT" });
    }
    const dist = Math.hypot(player.x - pickup.x, player.z - pickup.z);
    if (dist > PICKUP_CLAIM_RADIUS + PICKUP_CLAIM_TOLERANCE) return reply({ ok: false, code: "TOO_FAR" });
    if (sidearmDrop) {
      if (sidearmDrop.expiresTick <= this.tickCount) return reply({ ok: false, code: "EXPIRED" });
      if (player.pendingRespawn || player.storyFreeze || !this.police.visible(player, pickup)) {
        return reply({ ok: false, code: "UNAVAILABLE" });
      }

      const loadout = (player.loadout ??= playerLoadout());
      const weaponId = POLICE_SIDEARM_DROP.weaponId;
      const weapon = WEAPONS_BY_ID[weaponId];
      const current = loadout.weapons[weaponId];
      const amount = current ? Math.min(pickup.amount, weapon.reserveMax - current.reserve) : pickup.amount;
      if (amount <= 0) return reply({ ok: false, code: "FULL_AMMO" });

      // Consume synchronously before granting, so two overlapping players
      // cannot both receive this temporary drop. No timed respawn or DB grant.
      this.police.sidearmDrops.delete(id);
      if (current) {
        current.reserve += amount;
        return reply({ ok: true, amount, reserve: current.reserve, grantedWeapon: false });
      }
      grantWeapon(loadout, weaponId);
      const granted = loadout.weapons[weaponId];
      granted.mag = Math.min(amount, weapon.magSize);
      granted.reserve = 0;
      return reply({ ok: true, amount, mag: granted.mag, reserve: 0, grantedWeapon: true });
    }

    const state = this.pickupState.get(pickup.id) || { respawnAt: 0, epoch: 0 };
    if (state.respawnAt > now) return reply({ ok: false, code: "RESPAWNING", respawnAt: state.respawnAt });

    let reserve = null;
    let mag = null;
    let grantedWeapon = false;
    if (pickup.type === "health" && player.law.hp >= 100) return reply({ ok: false, code: "FULL_HP" });
    if (pickup.type === "armor" && player.armor >= 100) return reply({ ok: false, code: "FULL_ARMOR" });
    if (pickup.type === "ammo") {
      const loadout = (player.loadout ??= playerLoadout());
      const weaponState = loadout.weapons[pickup.weaponId];
      const reserveMax = WEAPONS_BY_ID[pickup.weaponId]?.reserveMax ?? Infinity;
      if (!weaponState) return reply({ok:false,code:"NEED_WEAPON"});
      if (weaponState.reserve >= reserveMax) return reply({ ok: false, code: "FULL_AMMO" });
    }
    if (pickup.type === "weapon") {
      const loadout = (player.loadout ??= playerLoadout());
      const weapon = WEAPONS_BY_ID[pickup.weaponId];
      const weaponState = loadout.weapons[pickup.weaponId];
      if (weaponState && weaponState.reserve >= (weapon?.reserveMax ?? Infinity)) {
        return reply({ ok: false, code: "FULL_AMMO" });
      }
    }

    if (pickup.type === "money") {
      const tx = await this.store.applyEconomyTx({
        playerId: player.id,
        idempotencyKey: `pickup:${crypto.randomUUID()}:${player.id}`,
        deltaMoney: pickup.amount,
        reason: "pickup_money",
        meta: { pickupId: pickup.id, regionId: this.regionId ?? this.map?.regionId ?? "vice-key-1" },
      });
      if (!tx.ok) return reply({ ok: false, code: tx.error || "TX_FAILED", respawnAt: tx.respawnAt });
      player.money = tx.money;
    } else if (pickup.type === "health") {
      player.law.hp = Math.min(100, player.law.hp + pickup.amount);
    } else if (pickup.type === "armor") {
      // Stored + synced now; damage absorption lands with #5 health.
      player.armor = Math.min(100, player.armor + pickup.amount);
    } else if (pickup.type === "ammo") {
      const weaponState = player.loadout.weapons[pickup.weaponId];
      const reserveMax = WEAPONS_BY_ID[pickup.weaponId]?.reserveMax ?? Infinity;
      weaponState.reserve = Math.min(reserveMax, weaponState.reserve + pickup.amount);
      reserve = weaponState.reserve;
    } else if (pickup.type === "weapon") {
      const loadout = (player.loadout ??= playerLoadout());
      const weapon = WEAPONS_BY_ID[pickup.weaponId];
      const current = loadout.weapons[pickup.weaponId];
      if (current) {
        current.reserve = Math.min(weapon.reserveMax, current.reserve + pickup.amount);
        reserve = current.reserve;
      } else {
        grantWeapon(loadout, pickup.weaponId);
        const granted = loadout.weapons[pickup.weaponId];
        granted.mag = Math.min(pickup.amount, weapon.magSize);
        granted.reserve = Math.max(0, pickup.amount - granted.mag);
        mag = granted.mag;
        reserve = granted.reserve;
        grantedWeapon = true;
      }
    }

    this.bumpStat(player, "pickupsCollected");
    const respawnAt = now + PICKUP_TYPES[pickup.type].respawnMs;
    this.pickupState.set(pickup.id, { respawnAt, epoch: state.epoch + 1 });

    // Taken notice: interest radius only, never a broadcast.
    const nearbyIds = this.grid.queryRadius(pickup.x, pickup.z, this.interestRadius);
    for (const id of nearbyIds) {
      if (id === playerId) continue;
      const other = this.players.get(id);
      if (!other || other.interior) continue;
      try {
        other.sendFn(encodeMessage({ type: S2C.PICKUP_TAKEN, pickupId: pickup.id, respawnAt }));
      } catch {}
    }
    return reply({ ok: true, respawnAt, reserve, mag, grantedWeapon });
  }

  async _handleCollectibleClaim(player, collectibleId) {
    const item = this.collectiblesById.get(collectibleId);
    const reply = (result) => {
      try {
        player?.sendFn(encodeMessage({
          type: S2C.PICKUP_RESULT,
          pickupId: collectibleId,
          ok: Boolean(result.ok),
          code: result.code || null,
          pickupType: "flamingo",
          amount: result.amount ?? 0,
          collected: player ? player.collected.size : 0,
          collectibleTotal: this.collectibles.length,
          money: player?.money,
          hp: player?.law.hp,
          armor: player?.armor,
          reserves: result.reserves ?? null,
          playerMesh: result.playerMesh ?? null,
        }));
      } catch {}
      return result;
    };
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    if (!item) return reply({ ok: false, code: "UNKNOWN_PICKUP" });
    const now = Date.now();
    if (now - (player.lastPickupClaimAt || 0) < 150) return reply({ ok: false, code: "RATE_LIMITED" });
    player.lastPickupClaimAt = now;
    if (player.interior) return reply({ ok: false, code: "IN_INTERIOR" });
    if (player.mode !== PLAYER_MODE.ON_FOOT || player.vehicleId != null) {
      return reply({ ok: false, code: "NOT_ON_FOOT" });
    }
    if (player.collected.has(item.id)) return reply({ ok: false, code: "ALREADY_COLLECTED" });
    const dist = Math.hypot(player.x - item.x, player.z - item.z);
    if (dist > PICKUP_CLAIM_RADIUS + PICKUP_CLAIM_TOLERANCE) return reply({ ok: false, code: "TOO_FAR" });

    // Persist first: the flag is the no-double-claim lock across sessions.
    const flag = this.store.setPlayerFlag
      ? await this.store.setPlayerFlag(player.id, item.id)
      : { ok: true, alreadySet: false };
    if (flag.alreadySet) {
      player.collected.add(item.id);
      return reply({ ok: false, code: "ALREADY_COLLECTED" });
    }
    player.collected.add(item.id);
    const milestone = COLLECTIBLE_MILESTONES[player.collected.size] || 0;
    const amount = COLLECTIBLE_REWARD + milestone;
    const tx = await this.store.applyEconomyTx({
      playerId: player.id,
      idempotencyKey: `collectible:${player.id}:${item.id}`,
      deltaMoney: amount,
      reason: "collectible_flamingo",
      meta: { collectibleId: item.id, milestone },
    });
    if (tx.ok) player.money = tx.money;
    this.bumpStat(player, "flamingosCollected");
    return reply({ ok: true, amount });
  }

  missionSafehouseSpawn(player) {
    if (!this.docksidePlaytest?.workshop) return null;
    const home = player.missions?.storyHome;
    if (!home) return null;
    const point = this.docksidePlaytest.workshopAnchors?.OWNED_TRAILER;
    if (point?.buildingId !== home.id || isPlayerInWater(point.x, point.z, .55, this.map)) return null;
    if (this.vehicles.grid.queryRadius(point.x, point.z, 1.8).length) return null;
    return { x: point.x, z: point.z };
  }

  async handleRespray(playerId, phase, message) {
    const original = this.players.get(playerId);
    const result = await this.respray.handle(playerId, phase, message);
    if (result && original && this.players.get(playerId) === original) {
      try { original.sendFn(encodeMessage({ type: S2C.RESPRAY_RESULT, ...result })); } catch {}
    }
    return result;
  }

  spawnStoryLoaner(player, resumePose) {
    const spec = this.docksidePlaytest?.car;
    if (!spec) return null;
    const existing = [...this.vehicles.vehicles.values()].find(v => v.storyVehicleOwner === player.id && v.storyLoaner);
    if (existing?.driverId || (existing && ![VEHICLE_STATE.WRECKED, VEHICLE_STATE.SINKING].includes(existing.state))) {
      return existing;
    }
    if (existing) this.vehicles.removeVehicle(existing.netId);
    const car = this.vehicles.spawnVehicle({ ...spec, ...resumePose,
      respawnDelay: 0, state: VEHICLE_STATE.PARKED, tick: this.tickCount });
    car.storyVehicleOwner = player.id;
    car.storyLoaner = true;
    return car;
  }

  jumpMissionForPlaytest(player, missionId, publish = true) {
    const oldRun = player?.missions?.runner.run;
    const cleaningTravis = oldRun?.status === "active" && oldRun.mission.id === TRAVIS_CAR_MISSION;
    const result = this.missions.jumpForPlaytest(player, missionId);
    if (!result.ok) return result;
    if (this.docksidePlaytest?.live && missionId === DOCKSIDE_MISSION) this.spawnStoryLoaner(player);
    else if (this.docksidePlaytest && missionId === DOCKSIDE_MISSION) {
      this.vehicles.resetParkedVehicle(this.docksidePlaytest.car, this.tickCount);
    }
    if (missionId === TRAVIS_CAR_MISSION && !cleaningTravis) this.travisCar?.fresh(player);
    if (publish) this.missions.publish(player);
    return result;
  }

  handleMissionAction(playerId, message) {
    const player = this.players.get(playerId);
    if (!player || player.interior) return;
    const before = player.missions?.runner.run;
    this.missions?.action(player, message);
    const after = player.missions?.runner.run;
    if (this.docksidePlaytest?.live && after !== before && after?.status === "active" && after.mission.id === DOCKSIDE_MISSION) {
      this.spawnStoryLoaner(player);
    }
  }

  handleNpcAction(playerId, message) {
    const player = this.players.get(playerId);
    if (!player) return;
    if (message.action === "companion") return this.companions.handle(player, message);
    if (message.action === "contacts" && this.missions?.wakeUpBrokeInProgress(player)) return;

    this.npcs?.action(player, message);
  }

  async removePlayer(playerId) {
    const player = this.players.get(playerId);
    if (!player) return false;
    if (player.pendingRespawn) this.finishRespawn(player);
    this.travisCar?.pause(player, player.missions?.runner.run);

    if (player.mode === PLAYER_MODE.IN_VEHICLE) {
      this.vehicles.exitVehicle(player, this.tickCount);
    }

    this.taxiDepot?.pause(player, player.missions?.runner.run);

    if (this.docksidePlaytest && player.missions?.runner.run?.status === "active") {
      const spec = this.docksidePlaytest.car;
      const car = [...this.vehicles.vehicles.values()].find((v) =>
        (this.docksidePlaytest.live ? v.storyLoaner && v.storyVehicleOwner === playerId
          : v.modelId === spec.modelId && v.colorHex === spec.colorHex)
        && v.state !== VEHICLE_STATE.WRECKED && v.state !== VEHICLE_STATE.SINKING);
      if (car) player.docksideCarPose = { x: car.x, z: car.z, heading: car.heading };
    }
    if (this.docksidePlaytest?.live) {
      for (const car of this.vehicles.vehicles.values()) {
        if (car.storyVehicleOwner === playerId) this.vehicles.removeVehicle(car.netId);
      }
    }
    this.companions.detach(player);
    this.police.remove(player);
    this.interactions?.onPlayerLeave(playerId);
    this.players.delete(playerId);
    this.playersByNetId.delete(player.netId);
    this.grid.remove(playerId);

    for (const other of this.players.values()) {
      other.knownPlayerNetIds.delete(player.netId);
    }

    // A periodic batch may still contain the disconnected player's old
    // coordinates. Finish that write before saving the final position so
    // reconnect cannot load an earlier snapshot from a delayed database op.
    const previousCheckpoint = this._checkpointInFlight;
    await Promise.all([
      this.missions?.detach(player),
      this.npcs?.detach(player),
      player.finePending,
      player.levelUpPending,
      (async () => {
        await this.flushStats(player);
        if (Object.keys(player.statDeltas ?? {}).length) await this.flushStats(player);
      })(),
      this.persistCrime(player),
      Promise.resolve(previousCheckpoint).then(() => this.store.savePlayerCheckpoint(playerId, {
        // Disconnect inside: respawn at the door, never in pocket coords.
        ...(player.interior ? player.interior.returnAnchor : { x: player.x, z: player.z, heading: player.heading }),
        regionId: this.regionId,
      })),
    ]);
    return true;
  }

  step(dt) {
    const start = performance.now();
    const clampedDt = Math.max(0, Math.min(0.1, dt));
    this.tickCount += 1;
    this.crimeClock += clampedDt;
    this.respray.step(clampedDt);

    // 1. Step all connected players (on foot or driving an authoritative vehicle)
    for (const player of this.players.values()) {
      if (player.pendingRespawn) {
        player.pendingRespawn.remaining -= clampedDt;
        if (player.pendingRespawn.remaining <= 1e-8) this.finishRespawn(player);
        continue;
      }
      if (player.interior || player.storyFreeze) continue;
      if (player.mode === PLAYER_MODE.IN_VEHICLE && player.vehicleId !== null) {
        const v = this.vehicles.get(player.vehicleId);
        if (!v || v.driverId !== player.id) {
          this.vehicles.exitVehicle(player, this.tickCount);
          resetMovement(player);
          continue;
        }
        player.honkTimer = Math.max(0, (player.honkTimer || 0) - clampedDt);
        const colliders = this.colliderGrid.query(v.x, v.z, 10);
        advanceInputs(player, clampedDt, (input, seconds) => {
          if (input.horn) player.honkTimer = 0.65;
          if (v.washLeft) input = { brake: true };
          if (v.modelId === "tank" && Number.isFinite(input.turret)) {
            const diff = Math.atan2(Math.sin(input.turret - (v.turretHeading ?? v.heading)),
              Math.cos(input.turret - (v.turretHeading ?? v.heading)));
            const maxTurn = 1.2 * seconds;
            v.turretHeading = (v.turretHeading ?? v.heading) +
              Math.max(-maxTurn, Math.min(maxTurn, diff));
          }
          const res = stepVehicle(v, input, seconds, colliders, v.spec, this.map);
          if (res?.crashed) {
            this.police.report(player, WANTED_POINTS.vehicleCrash);
            this.awardCrime(player, "destroyVehicle");
            this.vehicles.destroyVehicle(v, this.tickCount, this.players);
            resetMovement(player);
            return;
          }
          this.vehicles.resolveDrivenContacts(v, this.tickCount, colliders, input);
          if (
            player.mode === PLAYER_MODE.IN_VEHICLE &&
            (v.altitude || 0) <= 0 &&
            !isWaterCapableVehicle(v.spec) &&
            isVehicleInWater(v.x, v.z, this.map)
          ) {
            this.vehicles.startSinking(v, this.tickCount, this.players);
            resetMovement(player);
          }
        });
        v.dirtyTick = this.tickCount;
        if (this.vehicles.get(v.netId)) {
          this.vehicles.grid.upsert(v.netId, v.x, v.z);
        }
      } else {
        player.honkTimer = 0;
        let colliders, vehicleObs;
        advanceInputs(player, clampedDt, (input, seconds) => {
          if (input.jump && !player.jumpHeld && player.mode === PLAYER_MODE.ON_FOOT &&
              recoverPlayer(this, player, input)) {
            colliders = vehicleObs = null;
          }
          player.jumpHeld = !!input.jump;
          colliders ??= this.colliderGrid.query(player.x, player.z, 8);
          vehicleObs ??= this.vehicles.getNearbyObstacles(player.x, player.z, 12);
          stepPlayerOnFoot(player, input, seconds, {
            azimuth: input.azimuth ?? 0,
            colliders,
            vehicleObstacles: vehicleObs,
            map: this.map,
          });
        });
      }
    }

    // A later driver can push a vehicle that already took its turn.
    // Publish the final position of both drivers for this tick.
    for (const player of this.players.values()) {
      if (player.interior) continue;
      const previousVehicleModel = player.vehicleModel ?? null;
      player.vehicleModel = null;
      player.vehiclePaint = null;
      if (player.vehicleId !== null) {
        const v = this.vehicles.get(player.vehicleId);
        if (v) {
          player.x = v.x;
          player.z = v.z;
          player.heading = v.heading;
          player.speed = v.speed;
          player.vehicleModel = v.modelId;
          player.vehiclePaint = typeof v.colorHex === "string" ? v.colorHex.toLowerCase()
            : "#" + Number(v.colorHex).toString(16).padStart(6, "0");
        }
      }
      // Vehicle-locked missions (taxi fares) appear/disappear with the car.
      if (player.vehicleModel !== previousVehicleModel && player.missions) {
        this.missions?.publish(player);
      }
      if (Math.hypot(player.x - player.lastSavedX, player.z - player.lastSavedZ) >= 0.5) {
        player.dirtyCheckpoint = true;
      }
      this.grid.upsert(player.id, player.x, player.z);
    }

    // 2. Step ambient traffic & coasting vehicles
    this.vehicles.step(clampedDt, this.tickCount, this.players);

    this.combat.step(clampedDt);
    this.police.step(clampedDt);
    this.companions.step(clampedDt);
    this.interactions?.step();
    for (const player of this.players.values()) if (!player.interior) this.missions?.step(player, clampedDt);

    this.lastTickMs = performance.now() - start;
    this._tickSamplesMs.push(this.lastTickMs);
    if (this._tickSamplesMs.length > 600) this._tickSamplesMs.splice(0, this._tickSamplesMs.length - 600);
  }

  buildSnapshotFor(playerId) {
    const self = this.players.get(playerId);
    if (!self) return null;

    const nearbyPlayerIds = this.grid.queryRadius(self.x, self.z, this.interestRadius);
    const nearbyPlayers = [];
    const newPlayerMetas = [];

    for (let i = 0; i < nearbyPlayerIds.length; i++) {
      const id = nearbyPlayerIds[i];
      if (id === playerId) continue;
      const other = this.players.get(id);
      if (!other || other.interior) continue;
      if (self.knownPlayerNetIds.get(other.netId) !== other.level) {
        self.knownPlayerNetIds.set(other.netId, other.level);
        newPlayerMetas.push({
          n: other.netId,
          id: other.id,
          username: other.username,
          level: other.level,
          title: titleForLevel(other.level),
          avatar: other.avatar,
          playerMesh: other.playerMesh,
        });
      }
      nearbyPlayers.push({
        n: other.netId,
        id: other.id,
        x: round2(other.x),
        z: round2(other.z),
        y: round2(other.elevY || 0),
        h: round3(other.heading),
        m: other.mode,
        v: other.vehicleId || 0,
        a: other.animState,
      });
    }

    const nearbyVehIds = this.vehicles.grid.queryRadius(self.x, self.z, this.interestRadius)
      .filter((id) => {
        const owner = this.vehicles.get(id)?.storyVehicleOwner;
        return !owner || owner === self.id;
      });
    // A sleeping car missing from the hot list is still present. Explicitly
    // retire only vehicles that actually left this player's interest area.
    const nearby = new Set(nearbyVehIds);
    const removedVehicles = [];
    for (const id of self.nearbyVehicleNetIds) {
      if (nearby.has(id)) continue;
      removedVehicles.push(id);
      self.parkedTicks.delete(id);
    }
    self.nearbyVehicleNetIds = nearby;
    const activeVehicles = [];
    const newVehicleMetas = [];

    for (let i = 0; i < nearbyVehIds.length; i++) {
      const v = this.vehicles.get(nearbyVehIds[i]);
      if (!v) continue;
      if (!self.knownVehicleNetIds.has(v.netId)) {
        self.knownVehicleNetIds.add(v.netId);
        newVehicleMetas.push(this.vehicles.serializeMeta(v));
      }
      // A car may have moved and gone back to sleep outside this player's
      // interest radius. Send its final position once when it comes back.
      if (v.state === VEHICLE_STATE.PARKED) {
        if (self.parkedTicks.get(v.netId) === v.dirtyTick) continue;
        self.parkedTicks.set(v.netId, v.dirtyTick);
      } else {
        self.parkedTicks.delete(v.netId);
      }
      activeVehicles.push(this.vehicles.serializeHot(v));
    }

    return {
      newPlayerMetas,
      newVehicleMetas,
      snapshot: {
        type: S2C.SNAPSHOT,
        police: this.police.snapshot(self),
        crime: self.crime ? crimeSnapshot(self.crime) : undefined,
        tick: this.tickCount,
        serverTime: Date.now(),
        playerCount: this.players.size,
        self: {
          vx: round2(self.vx),
          vz: round2(self.vz),
          x: round2(self.x),
          z: round2(self.z),
          elevY: round2(self.elevY || 0),
          heading: round3(self.heading),
          speed: round2(self.speed),
          mode: self.mode,
          vehicleId: self.vehicleId,
          animState: self.animState,
          lastSeq: self.lastSeq,
          money: self.money,
          hp: self.law.hp,
          armor: self.armor,
        },
        players: nearbyPlayers,
        vehicles: activeVehicles,
        removedVehicles: removedVehicles.length ? removedVehicles : undefined,
      },
    };
  }

  broadcastSnapshots() {
    const startedAt = performance.now();
    for (const player of this.players.values()) {
      // Private interior: no street simulation, no snapshots (perf rule).
      if (player.interior) continue;
      const built = this.buildSnapshotFor(player.id);
      if (!built) continue;
      try {
        if (built.newPlayerMetas.length > 0) {
          const meta = encodeMessage({ type: S2C.PLAYER_META, players: built.newPlayerMetas });
          this.snapshotBytes += meta.length;
          player.sendFn(meta);
        }
        if (built.newVehicleMetas.length > 0) {
          const meta = encodeMessage({ type: S2C.VEHICLE_META, vehicles: built.newVehicleMetas });
          this.snapshotBytes += meta.length;
          player.sendFn(meta);
        }
        const payload = encodeMessage(built.snapshot);
        this.snapshotsSent += 1;
        this.snapshotBytes += payload.length;
        player.sendFn(payload);
      } catch {
        // Ignore broken sockets; close event handles cleanup
      }
    }
    const elapsedMs = performance.now() - startedAt;
    this.snapshotMsAvg = this.snapshotMsAvg === 0
      ? elapsedMs
      : this.snapshotMsAvg + (elapsedMs - this.snapshotMsAvg) * 0.05;
  }

  broadcastNearbyChat(playerId, rawText) {
    const sender = this.players.get(playerId);
    if (!sender) return;
    const text = String(rawText ?? "").trim().slice(0, 140);
    if (!text) return;

    const payload = encodeMessage({
      type: S2C.CHAT,
      fromId: sender.id,
      username: sender.username,
      text,
      time: Date.now(),
    });

    const nearbyIds = this.grid.queryRadius(sender.x, sender.z, this.interestRadius);
    for (const id of nearbyIds) {
      const target = this.players.get(id);
      if (!target) continue;
      try {
        target.sendFn(payload);
      } catch {}
    }
  }

  /** Global chat: deliver a message to every connected player, regardless of position. */
  broadcastGlobalChat(playerId, rawText) {
    const sender = this.players.get(playerId);
    if (!sender) return;
    const text = String(rawText ?? "")
      .replace(/[\r\n\t]+/g, " ")
      .trim()
      .slice(0, 140);
    if (!text) return;

    const payload = encodeMessage({
      type: S2C.CHAT,
      fromId: sender.id,
      username: sender.username,
      text,
      time: Date.now(),
    });

    for (const target of this.players.values()) {
      try {
        target.sendFn(payload);
      } catch {}
    }
  }

  checkpointAll() {
    if (this._checkpointInFlight) return this._checkpointInFlight;
    const operation = (async () => {
      try {
        const dirty = [];
        for (const player of this.players.values()) {
          if (!player.dirtyCheckpoint) continue;
          const at = player.pendingRespawn?.spawn ?? player.interior?.returnAnchor ?? player;
          dirty.push({
            regionId: this.regionId,
            playerId: player.id,
            x: at.x,
            z: at.z,
            heading: at.heading,
            _ref: player,
          });
        }
        for (const player of this.players.values()) void this.flushStats(player);
        if (dirty.length === 0) return;
        await this.store.savePlayerCheckpointsBatch(dirty);
        for (const saved of dirty) {
          const p = saved._ref;
          p.lastSavedX = saved.x;
          p.lastSavedZ = saved.z;
          // Never clear movement that happened while a database write was
          // pending. Compare the same authoritative position representation.
          const now = p.pendingRespawn?.spawn ?? p.interior?.returnAnchor ?? p;
          p.dirtyCheckpoint = now.x !== saved.x || now.z !== saved.z || now.heading !== saved.heading;
        }
      } catch (e) {
        console.error("[room] checkpointAll failed:", e);
      }
    })();
    this._checkpointInFlight = operation;
    operation.then(() => {
      if (this._checkpointInFlight === operation) this._checkpointInFlight = null;
    });
    return operation;
  }

  start() {
    if (this._tickTimer) return;
    const fixedDt = 1 / this.tickRate;
    // setInterval can run consistently late. Keep fixed simulation steps,
    // carrying fractional time forward, with bounded catch-up after stalls.
    const tickMs = 1000 / this.tickRate;
    let last = performance.now();
    let elapsed = 0;
    this._tickTimer = setInterval(() => {
      const now = performance.now();
      elapsed = Math.min(4 * tickMs, elapsed + now - last);
      last = now;
      while (elapsed >= tickMs) {
        this.step(fixedDt);
        elapsed -= tickMs;
      }
    }, Math.ceil(tickMs));
    this._snapshotTimer = setInterval(() => this.broadcastSnapshots(), Math.round(1000 / this.snapshotRate));
    this._checkpointTimer = setInterval(() => {
      this.checkpointAll();
    }, this.checkpointIntervalMs);
  }

  async stop() {
    if (this._tickTimer) {
      clearInterval(this._tickTimer);
      this._tickTimer = null;
    }
    if (this._snapshotTimer) {
      clearInterval(this._snapshotTimer);
      this._snapshotTimer = null;
    }
    if (this._checkpointTimer) {
      clearInterval(this._checkpointTimer);
      this._checkpointTimer = null;
    }
    if (this._checkpointInFlight) await this._checkpointInFlight;
    await this.checkpointAll();
  }

  getStats() {
    const samples = this._tickSamplesMs;
    let tickAvgMs = 0;
    let tickP95Ms = 0;
    let tickMaxMs = 0;
    if (samples.length > 0) {
      const sorted = [...samples].sort((a, b) => a - b);
      tickAvgMs = samples.reduce((sum, ms) => sum + ms, 0) / samples.length;
      tickP95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      tickMaxMs = sorted[sorted.length - 1];
    }
    return {
      roomId: this.roomId,
      regionId: this.regionId,
      players: this.players.size,
      maxPlayers: this.maxPlayers,
      vehicles: this.vehicles.getStats(),
      tickCount: this.tickCount,
      tickRate: this.tickRate,
      snapshotRate: this.snapshotRate,
      lastTickMs: Number(this.lastTickMs.toFixed(3)),
      tickAvgMs: Number(tickAvgMs.toFixed(3)),
      tickP95Ms: Number(tickP95Ms.toFixed(3)),
      tickMaxMs: Number(tickMaxMs.toFixed(3)),
      snapshotMsAvg: Number(this.snapshotMsAvg.toFixed(3)),
      snapshotsSent: this.snapshotsSent,
      snapshotBytes: this.snapshotBytes,
      worldTime: round3(this.getWorldTime()),
      interestRadius: this.interestRadius,
    };
  }
}
