import { isNightTime } from "./night-workers.js";
import { joinTasks,cancelledJoin,invalidFriendJoin,discardPreparedPlayer } from "./room-join.js";
import { createSnapshotFrame, encodeRoomSnapshot } from "./room-snapshot-frame.js";
import { bumpPlayerStat, flushPlayerStats, persistPlayerCrime, queueLevelRewards, checkpointRoom, checkpointDepartedPlayer, trackPlayerWork } from "./room-persistence.js";
import { bindPlayerAnalytics } from "./gameplay-profile.js";
import { createVisit, moveInside, interactInside, restoreInteriorPosition } from "./interior-service.js";
import {COMPANION_WARDROBE_ACTION,loadCompanionOutfits} from "./companion-wardrobe.js";
import { createRoomCompanions } from "./room-companions.js";
import { buyAtShop } from "./shop-service.js";
import { normalizePlayerMesh } from "../data/player-meshes.js";
import { TRAVIS_CAR_MISSION } from "./wake-up-broke.js";
import { createResprayCheckout } from "./respray-checkout.js";
import { createTravisCarRuntime } from "./travis-car-runtime.js";
import { createRoomTaxiDepot } from "./room-taxi-depot.js";
import { createRoomMissionEscort } from "./room-mission-escort.js";
import { createRoomDockside } from "./room-dockside.js";
import { RoomPirates } from "./room-pirates.js";
import { PIRATE_CHEST_PREFIX } from "./pirate-authoring.js";
import { missionCurbsideLocked } from "./missions.js";
import { Police, WANTED_POINTS, newCase } from "./police.js";
import { DOCKSIDE_MISSION } from "./dockside-playtest.js";
import { Combat } from "./combat.js";
import { createPlayerInteractions } from "./player-interactions.js";
import { SpatialGrid } from "./spatial-grid.js";
import { isVehicleInWater, stepVehicle } from "./vehicle-physics.js";
import { isWaterCapableVehicle } from "./seaplane-physics.js";
import { stepAircraftFall, isPlayerInWater, stepPlayerOnFoot } from "./player-physics.js";
import { recoverPlayer } from "./player-recovery.js";
import { roadFurnitureColliders } from "./road-furniture.js";
import { StaticColliderGrid } from "./island-layout.js";
import { getRandomRoadsideSpawn } from "./island-math.js";
import {
  PROTOCOL_VERSION,
  NET_DEFAULTS,
  S2C,
  PLAYER_MODE,
  VEHICLE_STATE,
  sanitizeUsername,
  sanitizeInput,
  hasSafeMovementScalars,
  wireNumber,
  encodeMessage,
} from "./protocol.js";
import { VehicleRegistry, applyUpgradesToSpec } from "./vehicle-registry.js";
import { getVehicleSpec, pickWeightedVehicle } from "./vehicle-catalog.js";
import { playerLoadout } from "./weapons.js";
import {createCollectionWildlife} from "./collection-wildlife.js";
import { collectionProgressState, collectionSnapshot, planCharismaXpAward } from "./collection-delivery.js";
import { companionForWorldNpc } from "./companions.js";
import { resolveWorldSocialAction, worldSocialContext } from "./world-social.js";
import {collectionBeachCollectors} from "./collection-interaction.js";
import {collectionResult,collectionVisitDrops,handleCollectionAction} from "./room-collection-delivery.js";
import { handlePickupClaim } from "./room-pickups.js";
import { createWorldCollectibles } from "./beach-collectibles.js";
import { wildlifeFindHabitats } from "./wildlife-find-habitats.js";
import { groundFindHabitats } from "./ground-find-habitats.js";
import { honeyFindSources } from "./honey-finds.js";
import { flamingoYardHabitats } from "./flamingo-yards.js";
import { bagStackSize } from "./collecting-bag.js";
import {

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
  isHomeInterior,
  matchesInteriorDoorHeight,
  deriveDoors,
} from "./interiors.js";
import { listProperties } from "./property-catalog.js";
import { projectResidentialGarageVehicles } from "./residential-garage-vehicles.js";
import {
  alignVehicleInGarageBay,
  findFreeGarageBay,
  resolveBuildingParkingBays,
  resolveGarageRoadExitPose,
} from "./building-parking.js";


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
    if (player.pendingBoarding && queue[0].seq > player.pendingBoarding.afterSeq) break;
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
  if (player.pendingBoarding) {
    player.vehicleActionId = player.pendingBoarding.actionId;
    player.pendingBoarding = null;
  }
}

// A reconnect or network stall can deliver a whole second of controls at
// once. A queue as long as the stall never drains if inputs continue at
// tick rate. Keep the newest catch-up window, retiring superseded commands
// without awarding any movement time.
function queueMovement(player, input) {
  const queue = player.inputQueue;
  queue.push(input);
  let seconds = 0;
  for (let i = queue.length - 1; i >= 0; i--) {
    seconds += queue[i].dt;
    if (seconds > NET_DEFAULTS.MAX_CATCHUP_SECONDS + 1e-9 ||
        queue.length - i > NET_DEFAULTS.MAX_INPUT_QUEUE) {
      player.lastSeq = queue[i].seq;
      queue.splice(0, i + 1);
      break;
    }
  }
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
    serverInstanceId = null,
    missions = null,
    docksidePlaytest = null,
    npcs = null,
    colliders = [],
    buildingAnchors = [],
    parkedVehicles = [],
    trafficCount = 32,
    map = null,
    canIdleWhenEmpty = null,
    reuseAmbientGeometry = false,
  }) {
    this.roomId = roomId;
    this.serverInstanceId=serverInstanceId;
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
    this.reuseAmbientGeometry=reuseAmbientGeometry;

    this.colliders = colliders;
    this.buildingAnchors = buildingAnchors;
    this.doors = deriveDoors(buildingAnchors);
    this.doorsById = new Map(this.doors.map((d) => [d.doorId, d]));
    this.mapObjectsById = new Map((map?.objects || []).filter(o => o && !o.deleted && o.id).map(o => [o.id, o]));
    this.homePropsByDoor = new Map();
    if (map) {
      for (const prop of listProperties(map)) {
        if (prop.doorId) this.homePropsByDoor.set(prop.doorId, prop);
      }
    }
    this.pickups = derivePickups(buildingAnchors);
    this.pickupsById = new Map(this.pickups.map((p) => [p.id, p]));
    // pickupId -> { respawnAt, epoch } (epoch makes money grants idempotent)
    this.pickupState = new Map();
    this.collectibles = []; // Retired legacy per-player floating pickups.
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
    this.vehicles.onRemoved = vehicle => {
      // Network IDs are never reused in a room. Permanently destroyed
      // entities shouldn't accumulate in every long-lived player's known
      // metadata set; keep nearby ids until the removal packet is built.
      for(const player of this.players.values()){
        player.knownVehicleNetIds?.delete(vehicle.netId);
        player.parkedTicks?.delete(vehicle.netId);
      }
      if(vehicle.ownedVehicleId&&this.ownedVehicleNetIds.get(vehicle.ownedVehicleId)===vehicle.netId)
        this.ownedVehicleNetIds.delete(vehicle.ownedVehicleId);
    };
    this.playersByNetId = new Map(); // netId -> Player
    this.nextPlayerNetId = 1;
    this.grid = new SpatialGrid(NET_DEFAULTS.CELL_SIZE);
    this.police = new Police(this);
    this.pirates = new RoomPirates(this,{parkedVehicles});
    const wildlifeHabitats=wildlifeFindHabitats(this.map,this.colliders);
    const lawn=flamingoYardHabitats(this.map,this.colliders,this.buildingAnchors);
    this.flamingoYardCount=lawn.length;
    this.beachFinds = createWorldCollectibles(this.police.people.beachFindRoutes ?? [], {
      ...wildlifeHabitats,...groundFindHabitats(this.map,this.colliders,this.buildingAnchors),lawn,
      honey: honeyFindSources(this.map,this.colliders),
    });
    this.collectionWildlife=createCollectionWildlife(this.map,{colliders:this.colliders,beaches:this.police.people.beachFindRoutes??[],habitats:wildlifeHabitats});
    this.collectionCollectors=regionId==="vice-key-1"?collectionBeachCollectors(this.police.people.beachFindRoutes??[]):[];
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
    this._pendingPlayerActions = new Set();
    this._pendingDepartures = new Set();
    this.canIdleWhenEmpty=typeof canIdleWhenEmpty==="function" ? canIdleWhenEmpty : null;
    this.emptySimulationPaused=false;

    this._tickTimer = null;
    this._snapshotTimer = null;
    this._checkpointTimer = null;
  }

  /**
   * Epoch-anchored world time in [0, 1). Survives restarts with zero timer drift.
   */
  getWorldTime(nowMs = Date.now()) {
    if (this.docksidePlaytest?.studio && Number.isFinite(this.studioTime)) return this.studioTime;
    const sec = nowMs / 1000 + this.worldClockOffsetSec;
    const mod = ((sec % this.dayCycleSeconds) + this.dayCycleSeconds) % this.dayCycleSeconds;
    return mod / this.dayCycleSeconds;
  }

  /**
   * Shift the room's epoch-anchored world clock to normalizedTime in [0, 1)
   * and broadcast the updated clock to all connected players in the room.
   */
  setWorldTime(normalizedTime, nowMs = Date.now()) {
    const value = Number(normalizedTime);
    if (!Number.isFinite(value)) return false;
    const wrapped = ((value % 1) + 1) % 1;
    const targetSec = wrapped * this.dayCycleSeconds;
    const baseMod = ((nowMs / 1000) % this.dayCycleSeconds + this.dayCycleSeconds) % this.dayCycleSeconds;
    this.worldClockOffsetSec = targetSec - baseMod;
    const payload = encodeMessage({
      type: S2C.WORLD_CLOCK,
      worldClock: {
        serverTime: nowMs,
        dayCycleSeconds: this.dayCycleSeconds,
        offsetSec: this.worldClockOffsetSec,
      },
    });
    for (const player of this.players.values()) {
      try { player.sendFn?.(payload); } catch {}
    }
    return true;
  }

  handleDevWorldTime(playerId, normalizedTime, nowMs = Date.now()) {
    if (!this.players.has(playerId)) return false;
    return this.setWorldTime(normalizedTime, nowMs);
  }

  async addPlayer({ id, username, profile = {}, sendFn, closeFn, playtestMissionId, spawnNearPlayerId = null, spawnOverride = null, nearbyVehicleWelcome = false, stillJoining = ()=>true }) {
    if (!stillJoining()) return cancelledJoin();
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
    if (!stillJoining()) return cancelledJoin();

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

    if (!stillJoining()) return cancelledJoin();
    // A private friend-spawn ticket can outlive a friendship removal on
    // another process. Validate the durable relationship again after the
    // account load, before sampling the target actor's position.
    if(spawnNearPlayerId && (spawnNearPlayerId===id ||
        !await this.store.areFriends?.(id,spawnNearPlayerId) ||
        !this.players.has(spawnNearPlayerId))) {
      return invalidFriendJoin();
    }
    if (!stillJoining()) return cancelledJoin();
    const [inventory,collectedFlags,collectionStorageFlags,collectionProgress,pirateOpened] = await joinTasks([
      ()=>this.store.getInventory?.(saved.id),
      ()=>this.store.getPlayerFlags?.(saved.id,"collectible:") ?? [],
      ()=>this.store.getPlayerFlags?.(saved.id,"collection-storage:") ?? [],
      ()=>this.store.getCollectionProgress?.(saved.id) ?? null,
      ()=>this.pirates.chests.size ? this.store.getPlayerFlags?.(saved.id,PIRATE_CHEST_PREFIX + this.regionId + ":") ?? [] : [],
    ]);
    if (!stillJoining()) return cancelledJoin();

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
    if (spawnNearPlayerId && !friend) return invalidFriendJoin();
    if (friend && !friend.interior) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const near = {
        x: friend.x + Math.cos(friend.heading) * 2.6 * side,
        z: friend.z - Math.sin(friend.heading) * 2.6 * side,
        heading: friend.heading,
      };
      if (!isPlayerInWater(near.x, near.z, 0.7, this.map)) start = near;
    }
    if (spawnOverride && Number.isFinite(spawnOverride.x) && Number.isFinite(spawnOverride.z)) {
      start = {
        x: spawnOverride.x,
        z: spawnOverride.z,
        heading: Number.isFinite(spawnOverride.heading) ? spawnOverride.heading : (start.heading ?? saved.heading),
      };
    }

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
      mode: PLAYER_MODE.ON_FOOT,
      vehicleId: null,
      interior: null,
      armor: 0,
      collected: new Set(collectedFlags),
      collectionStorageClaims:new Set(collectionStorageFlags),
      pirateOpened:new Set(pirateOpened),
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

    bindPlayerAnalytics(player, profile);
    if (this.missions && !this.missions.onComplete) {
      this.missions.onComplete = (p, mission) => {
        if (mission.id === TRAVIS_CAR_MISSION && this.docksidePlaytest?.wakeUpBroke) {
          // A reward can settle during disconnect. The next join restores
          // the reserved story car from its receipt; don't recreate an
          // unowned room entity after removePlayer already cleaned it up.
          if (p.missions?.detached) return;
          if (this.docksidePlaytest.live) this.spawnStoryLoaner(p);
          else this.vehicles.resetParkedVehicle(this.docksidePlaytest.car, this.tickCount);
          return;
        }
        this.awardJob(p, mission.steps?.some((step) => step.vehicleModel === "yellowTaxiCab"));
      };
    }
    try {
      // Mission attachment reconciles the player's mission receipts; the
      // relationship attachment only reads NPC rows. Neither consumes the
      // other's state, and both finish before any story vehicle or WELCOME.
      await joinTasks([()=>this.missions?.attach(player),()=>this.npcs?.attach(player),
        ()=>loadCompanionOutfits(this.store,player)]);
      if (!stillJoining()) {
        await discardPreparedPlayer(this,player);
        return cancelledJoin();
      }
      if (spawnNearPlayerId && (!await this.store.areFriends?.(id,spawnNearPlayerId) ||
          this.players.get(spawnNearPlayerId)!==friend)) {
        await discardPreparedPlayer(this,player);
        return invalidFriendJoin();
      }
      if (!stillJoining()) {
        await discardPreparedPlayer(this,player);
        return cancelledJoin();
      }
      // Direct/in-process callers also cannot overfill a room or install two
      // actors after concurrent async preparation. The transport additionally
      // reserves pending capacity and serializes same-account joins.
      if (this.players.has(id) || this.players.size >= this.maxPlayers) {
        await discardPreparedPlayer(this,player);
        return {ok:false,code:"ROOM_FULL",message:`Room is full (${this.players.size}/${this.maxPlayers}).`};
      }
    } catch(error) {
      await discardPreparedPlayer(this,player);
      throw error;
    }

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
    if (spawnOverride && isPlayerInWater(player.x, player.z, 0.7, this.map)) {
      player.x = fallbackSpawn.x;
      player.z = fallbackSpawn.z;
      player.heading = fallbackSpawn.heading ?? player.heading;
    }
    // Playtest previews may teleport the camera to mission vehicles during
    // entry. Keep their legacy full welcome and leave older clients unchanged.
    const vehicleWelcome = nearbyVehicleWelcome && !this.docksidePlaytest?.workshop
      ? this.vehicles.getWelcomeMeta(player, this.interestRadius)
      : { vehicles: this.vehicles.getAllMeta(id) };
    for (const meta of vehicleWelcome.vehicles) {
      player.knownVehicleNetIds.add(meta.n);
    }

    this.players.set(player.id, player);
    this.playersByNetId.set(player.netId, player);
    const resume = !spawnOverride && !spawnNearPlayerId && !playtestMissionId &&
      !player.storyFreeze && !player.pendingRespawn && player.mode === PLAYER_MODE.ON_FOOT
      ? saved.interior : null;
    const resumeDoor = resume && this.doorsById.get(resume.doorId);
    if (resumeDoor && resumeDoor.type === resume.type) {
      await this._openInteriorVisit(player, resumeDoor, {viaGarage: Boolean(resume.viaGarage), resume});
      this.companions.enter(player, player.interior);
    } else {
      this.grid.upsert(player.id, player.x, player.z);
      // Invalidate stale saved doors and intentional friend/editor spawns.
      if (saved.interior) player.dirtyCheckpoint = true;
    }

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
        fruitTrees: this.combat.fruitTrees.snapshot(this.combat.time),
        fruitDrops: this.combat.fruitTrees.drops.snapshot(this.combat.time),
        beachFinds: this.beachFinds.snapshot(), beachTime: Math.round(this.combat.time),
        bagInventory: (inventory ?? []).filter(row => bagStackSize(row.itemId) > 0),
        collectionProgress, collectionCollectors:this.collectionCollectors,
        collectionWildlife:this.collectionWildlife.snapshot(this.getWorldTime(nowMs)),
        collectibleTotal: this.flamingoYardCount,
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
        ...vehicleWelcome,
        ...(player.interior ? { interior: this._interiorStatePayload(player) } : {}),
      },
    };
  }

  enqueueInput(playerId, rawInput) {
    const player = this.players.get(playerId);
    if (!player || !hasSafeMovementScalars(rawInput)) return false;
    const input = sanitizeInput(rawInput);
    // Strict monotonic sequence enforcement (rejects seq <= 0 and replays)
    if (input.seq <= 0 || input.seq <= player.lastReceivedSeq) {
      return false;
    }
    player.lastReceivedSeq = input.seq;
    // A visit uses its own input stream and leaves the street position at the door.
    if (missionCurbsideLocked(player)) {
      resetMovement(player);
      return true;
    }
    if (player.interior || player.storyFreeze || player.pendingRespawn) return true;
    queueMovement(player, input);
    return true;
  }

  handleVehicleEnter(playerId, vehicleNetId, actionId) {
    const player = this.players.get(playerId);
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    const previousAction = player.vehicleActionId;
    const ordered = Number.isSafeInteger(actionId) && actionId > 0;
    if (ordered) {
      player.pendingBoarding = null;
      player.vehicleActionId = actionId;
    }
    if (player.interior) return { ok: false, code: "IN_INTERIOR" };
    const id = wireNumber(vehicleNetId);
    if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, code: "VEHICLE_NOT_FOUND" };
    const target = this.vehicles.get(id);
    if (player.pendingRespawn || player.storyFreeze || missionCurbsideLocked(player) || target?.missionEscortLocked || target?.storyLocked ||
        (target?.storyVehicleOwner && target.storyVehicleOwner !== player.id) ||
        (target?.depotCabOwner && target.depotCabOwner !== player.id)) return { ok: false, code: "VEHICLE_OCCUPIED" };
    const theft = target?.state === VEHICLE_STATE.TRAFFIC;
    const waterPilotWasDown = target?.spec?.category === "watercraft" && target.riderDead;
    // The final approach and the enter request often arrive in one burst.
    // Spend only time already earned by the room, with normal collisions.
    if (ordered && target && player.vehicleId === null && player.inputQueue.length && player.inputCredit > 0) {
      this.advanceOnFoot(player, 0);
      this.grid.upsert(player.id, player.x, player.z);
    }
    const approach = { x: player.x, z: player.z };
    const res = this.vehicles.enterVehicle(id, player, this.tickCount);
    if (ordered && res.code === "TOO_FAR" && player.inputQueue.length) {
      // The last step hasn't earned its tick yet. Retry exactly once after
      // those controls, before any driving commands, with all checks intact.
      player.vehicleActionId = previousAction;
      player.pendingBoarding = { id, actionId, afterSeq: player.lastReceivedSeq };
      return { ok: false, code: "PENDING_APPROACH" };
    }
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
    if ((this.docksidePlaytest && !this.docksidePlaytest.live) || !player || player.interior || missionCurbsideLocked(player)) return { ok: false, code: "UNAVAILABLE" };
    const { x, z, heading } = player;
    const speed = player.vehicleId != null ? (player.speed || 0) : 0;
    const last = player.devCarNetId != null ? this.vehicles.get(player.devCarNetId) : null;
    const lastModel = last?.modelId ?? null;
    if (player.vehicleId != null) this.vehicles.exitVehicle(player, this.tickCount);
    if (last && last.driverId === null && !last.garageProtected && !this.vehicles.isInProtectedGarageZone(last.x, last.z)) {
      this.vehicles.removeVehicle(last.netId);
    }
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
    if (!player || player.interior || player.storyFreeze || player.pendingRespawn || missionCurbsideLocked(player) ||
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
    return !!p && !p.interior && !p.storyFreeze && !p.pendingRespawn && !missionCurbsideLocked(p) && this.combat.attack(p, message);
  }

  _interiorStatePayload(player, extra = {}) {
    return {
        type: S2C.INTERIOR_STATE,
        inside: Boolean(player.interior),
        interiorType: player.interior?.type ?? null,
        visitId: player.interior?.visitId,
        cast: player.interior?.cast,
        collectionDrops:player.interior?.collectionDrops??[],
        ...(player.interior?.enteredViaGarage ? { viaGarage: true } : {}),
        ...(player.interior && isHomeInterior(player.interior.type) ? { garageParkedVehicles: player.interior.garageParkedVehicles??[] } : {}),
        ...(player.interior?.property ? {property:player.interior.property} : {}),
        ...(player.interior?.propertyAccess ? {propertyAccess:player.interior.propertyAccess} : {}),
        doorId: player.interior?.doorId ?? null,
        label: player.interior ? INTERIOR_TYPES[player.interior.type].label : null,
        x: round2(player.x),
        z: round2(player.z),
        heading: round3(player.heading),
        elevY: player.elevY ?? 0,
        ...(player.interior ? { interiorPosition: { ...player.interior.position } } : {}),
        money: player.money,
        hp: player.law.hp,
        armor: player.armor,
        ...extra,
    };
  }

  _sendInteriorState(player, extra = {}) {
    try { player.sendFn(encodeMessage(this._interiorStatePayload(player, extra))); } catch {}
  }

  handleInteriorEnter(playerId, doorId, { viaGarage = false, bayIndex = null } = {}) {
    const player = this.players.get(playerId);
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    const reject = code => {
      this._sendInteriorState(player);
      return {ok:false,code};
    };
    if (player.interior) return reject("ALREADY_INSIDE");
    if (player.pendingRespawn) return reject("SCENE_ACTIVE");
    const door = typeof doorId === "string" ? this.doorsById.get(doorId) : null;
    if (!door) return reject("UNKNOWN_DOOR");
    const dist = Math.hypot(player.x - door.x, player.z - door.z);
    let tidiedVehicle = null;
    if (viaGarage) {
      if (!isHomeInterior(door.type)) return reject("UNKNOWN_DOOR");
      if (dist > 40) return reject("TOO_FAR");
      if (player.vehicleId != null) {
        const car = this.vehicles.get(player.vehicleId);
        const prop = this.homePropsByDoor.get(door.doorId);
        const entry = prop ? this.mapObjectsById.get(prop.placementId) : null;
        const bays = entry ? resolveBuildingParkingBays(entry, { map: this.map, property: prop }) : [];
        let targetBay = null;
        if (bays.length > 0 && car) {
          const prefIdx = Number.isInteger(bayIndex) ? bayIndex : null;
          targetBay = findFreeGarageBay(bays, this.vehicles.vehicles.values(), {
            excludeNetId: car.netId,
            preferredBayIndex: prefIdx,
            near: car,
          });
          if (!targetBay) return reject("GARAGE_FULL");
        }
        this.handleVehicleExit(playerId);
        if (car && targetBay) {
          const aligned = alignVehicleInGarageBay(targetBay, car.heading);
          car.x = aligned.x;
          car.z = aligned.z;
          car.heading = aligned.heading;
          car.speed = 0;
          car.vx = 0;
          car.vz = 0;
          car.angularVelocity = 0;
          car.bumpVx = 0;
          car.bumpVz = 0;
          car.state = VEHICLE_STATE.PARKED;
          car.garageProtected = true;
          car.abandoned = false;
          car.originalTraffic = null;
          if (car.parkingSpot && car.respawnDelay > 0) this.vehicles.detachParkingSpot(car);
          else {
            car.parkingSpot = null;
            car.respawnDelay = 0;
          }
          car.dirtyTick = this.tickCount;
          this.vehicles.grid.upsert(car.netId, car.x, car.z);
          tidiedVehicle = {
            netId: car.netId,
            x: round2(car.x),
            z: round2(car.z),
            heading: round3(car.heading),
            bayIndex: targetBay.bayIndex,
          };
        }
      }
      if (player.mode !== PLAYER_MODE.ON_FOOT || player.vehicleId != null) {
        return reject("NOT_ON_FOOT");
      }
    } else {
      if (player.mode !== PLAYER_MODE.ON_FOOT || player.vehicleId != null) {
        return reject("NOT_ON_FOOT");
      }
      if (!matchesInteriorDoorHeight(door,player.elevY) ||
          dist > (door.enterRadius ?? INTERIOR_ENTER_RADIUS) + INTERIOR_ENTER_TOLERANCE) {
        return reject("TOO_FAR");
      }
    }
    this._openInteriorVisit(player, door, {viaGarage, tidiedVehicle});
    this.companions.enter(player, player.interior);
    this._sendInteriorState(player, tidiedVehicle ? { tidiedVehicle } : {});
    this.companions.entered(player);
    return { ok: true, type: door.type, doorId: door.doorId, ...(tidiedVehicle ? { tidiedVehicle } : {}) };
  }

  _openInteriorVisit(player, door, {viaGarage = false, tidiedVehicle = null, resume = null} = {}) {
    const home= isHomeInterior(door.type)?this.homePropsByDoor.get(door.doorId):null;
    const homeEntry=home?this.mapObjectsById.get(home.placementId):null;
    const garageMats=interiorRoom(door.type)?.garageMats??[];
    const garageBays=homeEntry&&garageMats.length?resolveBuildingParkingBays(homeEntry,{map:this.map,property:home}):[];
    const garageParkedVehicles=projectResidentialGarageVehicles(garageBays,garageMats,this.vehicles.vehicles.values(),tidiedVehicle?.netId);
    player.interior = {
      ...createVisit(door.type,door.doorId,{viaGarage,garageParkedVehicles,night:isNightTime(this.getWorldTime())}),
      enteredViaGarage: Boolean(viaGarage),
      returnAnchor: { x: door.x, z: door.z, heading: door.exitHeading, elevY: door.elevY ?? 0 },
    };
    if (resume) restoreInteriorPosition(player.interior, resume);
    const propertyReady = this.configurePropertyVisit?.(player,door,player.interior,{publish: !resume});
    player.interior.collectionDrops=collectionVisitDrops(player,player.interior);
    // Park street coordinates at the threshold. Interior movement and
    // persistence use the separate authoritative visit position.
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
    return propertyReady;
  }

  handleInteriorMove(playerId, msg) {
    const player = this.players.get(playerId);
    const moved = moveInside(player?.interior, msg);
    if (moved) player.dirtyCheckpoint = true;
    return moved;
  }

  handleInteriorExit(playerId, visitId, { vehicleId = null } = {}) {
    const player = this.players.get(playerId);
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    if (!player.interior || visitId !== player.interior.visitId) {
      // An unacknowledged exit leaves keyboard/touch blocked. Reply with the
      // current authoritative visit (or street state) so the client can settle.
      this._sendInteriorState(player);
      return { ok: false, code: player.interior ? "STALE_VISIT" : "NOT_INSIDE" };
    }
    const { position, type, busy } = player.interior;
    if (vehicleId != null) {
      if (busy || !isHomeInterior(type)) {
        return this._interiorResult(player, { action: "exit" }, { ok: false, code: busy ? "RATE_LIMITED" : "UNAVAILABLE" });
      }
      const id = wireNumber(vehicleId);
      const car = Number.isSafeInteger(id) && id > 0 ? this.vehicles.get(id) : null;
      if (!car || car.driverId != null || car.storyLocked || car.missionEscortLocked ||
          (car.storyVehicleOwner && car.storyVehicleOwner !== player.id) ||
          (car.depotCabOwner && car.depotCabOwner !== player.id)) {
        return this._interiorResult(player, { action: "exit" }, { ok: false, code: "VEHICLE_UNAVAILABLE" });
      }
      const anchor = player.interior.returnAnchor;
      if (!this.vehicles.isInProtectedGarageZone(car.x, car.z) ||
          Math.hypot(car.x - anchor.x, car.z - anchor.z) > 40) {
        return this._interiorResult(player, { action: "exit" }, { ok: false, code: "TOO_FAR" });
      }
      const prop = this.homePropsByDoor.get(player.interior.doorId);
      const entry = prop ? this.mapObjectsById.get(prop.placementId) : null;
      if (prop || entry) {
        const roadPose = resolveGarageRoadExitPose(this.map, prop, entry, {
          vehicles: this.vehicles.vehicles.values(),
          excludeNetId: car.netId,
          colliderGrid: this.colliderGrid,
          vehicleSpec: car.spec,
        });
        if (roadPose) {
          car.x = roadPose.x;
          car.z = roadPose.z;
          car.heading = roadPose.heading;
          car.speed = 0;
          car.vx = 0;
          car.vz = 0;
          car.angularVelocity = 0;
          car.bumpVx = 0;
          car.bumpVz = 0;
          car.garageProtected = false;
          car.dirtyTick = this.tickCount;
          this.vehicles.grid.upsert(car.netId, car.x, car.z);
        }
      }
      player.interior.hostSeat=null;
      this.companions.exit(player);
      player.interior = null;
      player.x = car.x;
      player.z = car.z;
      player.heading = car.heading;
      player.elevY = 0;
      player.vx = 0;
      player.vz = 0;
      player.speed = 0;
      player.mode = PLAYER_MODE.ON_FOOT;
      player.animState = "idle";
      resetMovement(player);
      const enterRes = this.handleVehicleEnter(playerId, id);
      if (!enterRes.ok) this.grid.upsert(player.id, player.x, player.z);
      player.dirtyCheckpoint = true;
      const vehiclePose = { x: round2(car.x), z: round2(car.z), heading: round3(car.heading) };
      this._sendInteriorState(player, enterRes.ok ? { enteredVehicleId: id, vehiclePose } : {});
      this.companions.exited(player);
      return { ok: true, ...(enterRes.ok ? { enteredVehicleId: id, vehiclePose } : {}) };
    }
    const { exit } = interiorRoom(type);
    if (busy || Math.hypot(position.x-exit.x,position.z-exit.z) > exit.radius+.05) {
      return this._interiorResult(player, {action:"exit"}, {ok:false,code:busy ? "RATE_LIMITED" : "TOO_FAR"});
    }
    const anchor = player.interior.returnAnchor;
    player.interior.hostSeat=null;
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

  bumpStat(player,key,n=1) { bumpPlayerStat(player,key,n); }
  flushStats(player) { return flushPlayerStats(this,player); }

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
    queueLevelRewards(player, events);
    this.persistCrime(player);
  }

  persistCrime(player) { return persistPlayerCrime(this,player); }

  issueFine(p, amount, outcome) {
    const law = p.law;
    const charge = {
      playerId: p.id, idempotencyKey: "police:" + crypto.randomUUID(),
      deltaMoney: -amount, reason: "police_fine", meta: { outcome },
    };
    // Don't lose an earlier in-flight fine at disconnect or publish its
    // older balance after a later fine. Level bonuses keep their original
    // amount/key and complete before this already-quoted fine is debited.
    p.finePending = Promise.allSettled([p.finePending, p.levelUpPending]).then(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const result = await this.store.applyEconomyTx(charge);
          if (!result.ok) throw new Error(result.error);
          p.money = result.money;
          // Real stores atomically count the actually debited fine. Keep a
          // compatibility fallback only for custom older stores.
          if (!result.idempotentReplay && !result.statsCommitted) this.bumpStat(p, "finesPaid", amount);
          law.fine = amount;
          return;
        } catch (error) {
          if (attempt === 2) console.error("Police fine failed", error);
        }
      }
    });
  }

  respawn(p, spawn) {
    // Forced death/capture exit must not inherit the voluntary handoff lock.
    if (p.missions?.runner?.run?.curbside) delete p.missions.runner.run.curbside;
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

  handleVehicleExit(playerId, actionId) {
    const player = this.players.get(playerId);
    if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
    if (Number.isSafeInteger(actionId) && actionId > 0) {
      player.pendingBoarding = null;
      player.vehicleActionId = actionId;
    }
    if (player.storyFreeze || missionCurbsideLocked(player)) return { ok: false, code: "SCENE_ACTIVE" };
    const car = this.vehicles.get(player.vehicleId);
    const res = this.vehicles.exitVehicle(player, this.tickCount);
    if (res.ok) {
      this.companions.driverExit(player, car);
      if (car?.retireDepotCab || car?.retireMissionEscort) this.vehicles.removeVehicle(car.netId);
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
        ...(typeof message.txId === "string" && message.txId.length <= 64 ? {txId:message.txId} : {}),
        money:player.money, hp:player.law.hp, armor:player.armor,
        ...(result.code === "TOO_FAR" ? {position:visit.position} : {}),
      }));
    } catch {}
    return result;
  }

  handleShopBuy(playerId, message = {}) {
    const player = this.players.get(playerId);
    if (!player || player.departing) return Promise.resolve({ok:false,code:"PLAYER_NOT_FOUND"});
    return trackPlayerWork(this,player,(async()=>{
      const anchor=this.buildingAnchors.find(a=>a.id===message.anchorId);
      const result=anchor ? await buyAtShop(this.store,player,anchor,message) : {ok:false,code:"NOT_A_SHOP"};
      if (this.players.get(playerId)===player) {
        try {
          player.sendFn(encodeMessage({
            type:S2C.SHOP_RESULT,anchorId:message.anchorId??null,
            itemId:message.itemId??null,...result,money:player.money,hp:player.law.hp,armor:player.armor,
          }));
        } catch {}
      }
      return result;
    })());
  }

  handleInteriorTransact(playerId, message = {}) {
    const player=this.players.get(playerId);
    if (!player || player.departing) return Promise.resolve({ok:false,code:"PLAYER_NOT_FOUND"});
    return trackPlayerWork(this,player,(async()=>{
      const result=await interactInside(this.store,player,message);
      if(result.ok && message.action===COMPANION_WARDROBE_ACTION && this.players.get(playerId)===player)
        this.companions.refreshOutfit(player);
      return this.players.get(playerId)===player ? this._interiorResult(player,message,result) : result;
    })());
  }

  handleCollectionAction(playerId,message={}) {
    const player=this.players.get(playerId);
    if(!player||player.departing)return Promise.resolve({ok:false,code:"PLAYER_NOT_FOUND"});
    if(player.collectionPending)return Promise.resolve(collectionResult(player,{ok:false,code:"RATE_LIMITED"},message));
    const pending=trackPlayerWork(this,player,(async()=>{
      let result;
      try{result=await handleCollectionAction(this,player,message);}
      catch(error){console.warn("Collection transaction failed",error?.name);result={ok:false,code:"TX_FAILED"};}
      return this.players.get(playerId)===player?collectionResult(player,result,message):result;
    })());
    player.collectionPending=pending;
    const clear=()=>{if(player.collectionPending===pending)player.collectionPending=null;};
    pending.then(clear,clear);
    return pending;
  }

  handlePickupClaim(playerId,pickupId) {
    const player=this.players.get(playerId);
    if (player?.departing) return Promise.resolve({ok:false,code:"PLAYER_NOT_FOUND"});
    if (!player || player.pickupPending) return handlePickupClaim(this,playerId,pickupId);
    const pending=trackPlayerWork(this,player,handlePickupClaim(this,playerId,pickupId));
    player.pickupPending=pending;
    const clear=()=>{if(player.pickupPending===pending)player.pickupPending=null;};
    pending.then(clear,clear);
    return pending;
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

  handleRespray(playerId, phase, message) {
    const original=this.players.get(playerId);
    if(!original || original.departing)return Promise.resolve(undefined);
    return trackPlayerWork(this,original,(async()=>{
      const result=await this.respray.handle(playerId,phase,message);
      if(result && this.players.get(playerId)===original){
        try{original.sendFn(encodeMessage({type:S2C.RESPRAY_RESULT,...result}));}catch{}
      }
      return result;
    })());
  }

  spawnStoryLoaner(player, resumePose) {
    const spec = this.docksidePlaytest?.car;
    if (!spec) return null;
    const existing = [...this.vehicles.vehicles.values()].find(v => v.storyVehicleOwner === player.id && v.storyLoaner);
    if (existing?.driverId || (existing && existing.damage?.stage !== "burning" && ![VEHICLE_STATE.WRECKED, VEHICLE_STATE.SINKING].includes(existing.state))) {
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

  resetMissionForPlaytest(playerId, message) {
    const player = this.players.get(playerId);
    if (!player || player.departing || !player.missions) return;
    this.missions.phoneAction(player, message, () => this.jumpMissionForPlaytest(player, message.missionId, false));
  }

  handleMissionAction(playerId, message) {
    const player = this.players.get(playerId);
    if (!player || player.departing ||
        (player.interior && !["interact","choose","abandon","phone_resume","phone_restart","phone_start"].includes(message.action))) return;
    const before = player.missions?.runner.run;
    this.missions?.action(player, message);
    const after = player.missions?.runner.run;
    if (this.docksidePlaytest?.live && after !== before && after?.status === "active" && after.mission.id === DOCKSIDE_MISSION) {
      this.spawnStoryLoaner(player);
    }
  }

  handleNpcAction(playerId, message) {
    const player = this.players.get(playerId);
    if (!player || player.departing) return;
    if (message.action === "companion") return trackPlayerWork(this,player,this.companions.handle(player,message));
    if (message.action === "companion_find") return this.companions.find(player, message);
    if (message.action === "world_social") return trackPlayerWork(this,player,this.handleWorldSocial(player,message));
    if (message.action === "contacts" && this.missions?.wakeUpBrokeInProgress(player)) return;

    this.npcs?.action(player, message);
  }

  async handleWorldSocial(player, message) {
    if (!player || player.departing || player.mode === PLAYER_MODE.IN_VEHICLE || player.pendingRespawn) return;
    const value = typeof message?.value === "string" ? message.value : "";
    const rawNpcId = typeof message?.npcId === "string" ? message.npcId : "";
    if (!value || !rawNpcId) return;
    const cleanId = rawNpcId.replace(/^town_/, "");
    let actor = null;
    if (player.interior) {
      actor = (player.interior.cast ?? []).find((a) => a.id === rawNpcId || a.id === cleanId) ?? null;
      if (!actor && typeof message.presetId === "string") {
        // Landmark/casino decorative guests are generated client-side in the interior;
        // accept a synthetic actor descriptor only when the player is genuinely inside that interior.
        actor = { id: cleanId, presetId: message.presetId, name: message.actorName ?? null, x: player.interior.position?.x ?? 0, z: player.interior.position?.z ?? 0 };
      }
    } else {
      actor = this.police?.people?.npcs?.find((n) => n.id === cleanId || "town_" + n.id === rawNpcId) ?? null;
      if (!actor || actor.dead || actor.inVehicle) return;
      if (Math.hypot(actor.x - player.x, actor.z - player.z) > 6.5) return;
    }
    if (!actor) return;
    const profile = companionForWorldNpc(this.map, actor, { interiorType: player.interior?.type ?? null });
    const prevState = profile && this.npcs ? this.npcs.stateFor(player, profile.id) : null;
    const encounterState = {
      warmth: Number(prevState?.flags?.socialWarmth) || Number(message.warmth) || 0,
      interactions: Number(prevState?.talkCount) || 0,
      positives: Number(prevState?.flags?.socialPositives) || 0,
      gotNumber: prevState?.flags?.gotNumber === true || prevState?.flags?.companionRide === true,
    };
    const context = worldSocialContext(actor, {
      interiorType: player.interior?.type ?? null,
      nearbyVenueType: typeof message.nearbyVenueType === "string" ? message.nearbyVenueType : null,
    });
    const outcome = resolveWorldSocialAction({
      npc: profile ? { ...actor, companionId: profile.id } : actor,
      value,
      context,
      state: encounterState,
      lastLine: prevState?.lastLine ?? null,
    });
    if (!outcome) return;

    let saved = null;
    if (profile && this.npcs) {
      saved = this.npcs.recordWorldSocial(player, profile, outcome);
    }

    let charismaXpAwarded = 0;
    let collection = null;
    if (outcome.sentiment === "positive") {
      const xpNpcKey = profile?.id ?? cleanId;
      if (this.store?.awardCharismaXp) {
        const res = await this.store.awardCharismaXp(player.id, { npcId: xpNpcKey, actionValue: value });
        if (res?.ok) {
          charismaXpAwarded = res.awarded;
          collection = res.collection;
          player.collectionProgress = collection;
        }
      } else {
        const currentState = collectionProgressState(player._collectionState ?? player.collectionProgress ?? {});
        const planned = planCharismaXpAward(currentState, { npcId: xpNpcKey, actionValue: value });
        charismaXpAwarded = planned.awarded;
        player._collectionState = planned.state;
        collection = collectionSnapshot(planned.state);
        player.collectionProgress = collection;
      }
    }

    this.npcs?.publish(player, {
      worldSocial: {
        npcId: rawNpcId,
        companionId: profile?.id ?? null,
        name: profile?.name ?? actor.name ?? null,
        value,
        ...outcome,
        affection: saved?.state?.affection ?? 0,
        warmth: saved?.state?.flags?.socialWarmth ?? encounterState.warmth,
        positives: saved?.state?.flags?.socialPositives ?? encounterState.positives,
        gotNumber: Boolean(outcome.gotNumber),
        newContact: Boolean(saved?.newContact),
        relationshipStatus: saved?.relationshipStatus ?? "stranger",
        charismaXpAwarded,
        collection,
      },
    });
  }

  async removePlayer(playerId) {
    this.collectionWildlife?.forgetPlayer(playerId);
    const player = this.players.get(playerId);
    if (!player || player.departing) return false;
    player.departing=true;
    if (player.pendingRespawn) this.finishRespawn(player);
    this.travisCar?.pause(player, player.missions?.runner.run);

    if (player.mode === PLAYER_MODE.IN_VEHICLE) {
      const car=this.vehicles.get(player.vehicleId);
      this.vehicles.exitVehicle(player, this.tickCount);
      if(car?.retireMissionEscort&&car.driverId==null)this.vehicles.removeVehicle(car.netId);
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
    if(player.interior)player.interior.hostSeat=null;
    this.companions.detach(player);
    this.respray?.onPlayerLeave?.(playerId);
    this.police.remove(player);
    const challengeDone=this.interactions?.onPlayerLeave(playerId);
    this.players.delete(playerId);
    this.playersByNetId.delete(player.netId);
    this.grid.remove(playerId);

    for (const other of this.players.values()) {
      other.knownPlayerNetIds.delete(player.netId);
    }

    const pending=checkpointDepartedPlayer(this,player,challengeDone);
    this._pendingDepartures.add(pending);
    try {await pending;}
    finally{this._pendingDepartures.delete(pending);}
    return true;
  }

  hasPendingWork() {
    return Boolean(this._checkpointInFlight || this._pendingPlayerActions.size ||
      this._pendingDepartures.size || this.interactions?.hasPendingWork?.());
  }

  advanceOnFoot(player, dt) {
    if (player.animState === "falling") {
      resetMovement(player);
      stepAircraftFall(player, dt, this.map);
      return;
    }
    let colliders, vehicleObs;
    advanceInputs(player, dt, (input, seconds) => {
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

  step(dt) {
    const start = performance.now();
    const clampedDt = Math.max(0, Math.min(0.1, dt));
    this.tickCount += 1;
    this.crimeClock += clampedDt;
    this.respray.step(clampedDt);

    // 1. Step all connected players (on foot or driving an authoritative vehicle)
    for (const player of this.players.values()) {
      this.npcs?.maintain?.(player);
      if (player.pendingBoarding && (player.pendingRespawn || player.interior || player.storyFreeze ||
          missionCurbsideLocked(player) || player.vehicleId !== null)) {
        player.vehicleActionId = player.pendingBoarding.actionId;
        player.pendingBoarding = null;
      }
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
        const simulateDrive = (input, seconds) => {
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
        };
        if (missionCurbsideLocked(player)) {
          // Drop stale queued throttle; normal physics still brake, collide
          // and process water/damage. No position or damage immunity.
          resetMovement(player);
          simulateDrive({brake:true},clampedDt);
        } else advanceInputs(player, clampedDt, simulateDrive);
        v.dirtyTick = this.tickCount;
        if (this.vehicles.get(v.netId)) {
          this.vehicles.grid.upsert(v.netId, v.x, v.z);
        }
      } else {
        player.honkTimer = 0;
        this.advanceOnFoot(player, clampedDt);
        const boarding = player.pendingBoarding;
        if (boarding && player.lastSeq >= boarding.afterSeq) {
          player.pendingBoarding = null;
          player.vehicleActionId = boarding.actionId;
          this.handleVehicleEnter(player.id, boarding.id);
        }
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
    this.pirates.step(clampedDt);
    if (this.beachFinds.advance(this.combat.time, this.players.values())) {
      const payload = encodeMessage({ type: S2C.PLAYER_EVENT, event: "beach_collectibles", items: this.beachFinds.snapshot(), beachTime: Math.round(this.combat.time) });
      for (const player of this.players.values()) { try { player.sendFn(payload); } catch {} }
    }
    this.police.step(clampedDt);
    this.companions.step(clampedDt);
    this.interactions?.step();
    // Explicit indoor story actions use authoritative local movement and
    // still need receipt persistence while the player remains in the room.
    for (const player of this.players.values()) this.missions?.step(player, clampedDt);
    this.docksidePlaytest?.studioStep?.(this,clampedDt);

    this.lastTickMs = performance.now() - start;
    this._tickSamplesMs.push(this.lastTickMs);
    if (this._tickSamplesMs.length > 600) this._tickSamplesMs.splice(0, this._tickSamplesMs.length - 600);
  }

  buildSnapshotFor(playerId, frame = null) {
    const self = this.players.get(playerId);
    if (!self) return null;

    const nearbyPlayerIds = this.grid.queryRadius(self.x, self.z, this.interestRadius);
    const nearbyPlayers = [];
    const newPlayerMetas = [];
    let closeObservers=0;

    for (let i = 0; i < nearbyPlayerIds.length; i++) {
      const id = nearbyPlayerIds[i];
      if (id === playerId) continue;
      const other = this.players.get(id);
      if (!other || other.interior) continue;
      if(frame&&frame.police.observerCount>=8){
        const dx=other.x-self.x,dz=other.z-self.z;
        if(dx*dx+dz*dz<=40*40)closeObservers++;
      }
      if (self.knownPlayerNetIds.get(other.netId) !== other.level) {
        self.knownPlayerNetIds.set(other.netId, other.level);
        let meta=frame?.playerMetas.get(other.netId);
        if(!meta){
          meta={
            n:other.netId,id:other.id,username:other.username,level:other.level,
            title:titleForLevel(other.level),avatar:other.avatar,playerMesh:other.playerMesh,
          };
          frame?.playerMetas.set(other.netId,meta);
        }
        newPlayerMetas.push(meta);
      }
      let row=frame?.playerRows.get(other.netId);
      if(!row){
        row={
          n:other.netId,id:other.id,x:round2(other.x),z:round2(other.z),
          y:round2(other.elevY||0),h:round3(other.heading),m:other.mode,
          v:other.vehicleId||0,a:other.animState,
        };
        frame?.playerRows.set(other.netId,row);
      }
      nearbyPlayers.push(row);
    }

    // Row JSON reuse wins when observers share most entities. On sparse
    // views JSON.stringify is faster; don't force the fragment encoder.
    if(closeObservers>=7)frame.denseViewers.add(playerId);
    const nearbyVehIds=this.vehicles.grid.queryRadius(self.x,self.z,this.interestRadius);
    const nearby=new Set();
    const activeVehicles=[];
    const newVehicleMetas=[];
    // Preserve candidate order and the owner's story visibility in one
    // pass; do not repeat a registry get just to filter IDs.
    for(const id of nearbyVehIds){
      const v=this.vehicles.get(id);
      if(!v || (v.storyVehicleOwner&&v.storyVehicleOwner!==self.id))continue;
      nearby.add(id);
      if(!self.knownVehicleNetIds.has(id)){
        self.knownVehicleNetIds.add(id);
        let meta=frame?.vehicleMetas.get(id);
        if(!meta){meta=this.vehicles.serializeMeta(v);frame?.vehicleMetas.set(id,meta);}
        newVehicleMetas.push(meta);
      }
      if(v.state===VEHICLE_STATE.PARKED){
        if(self.parkedTicks.get(id)===v.dirtyTick)continue;
        self.parkedTicks.set(id,v.dirtyTick);
      }else self.parkedTicks.delete(id);
      let row=frame?.vehicleRows.get(id);
      if(!row){row=this.vehicles.serializeHot(v);frame?.vehicleRows.set(id,row);}
      activeVehicles.push(row);
    }
    // A sleeping car missing from the hot list is still present. Explicitly
    // retire only vehicles that actually left this player's interest area.
    const removedVehicles=[];
    for(const id of self.nearbyVehicleNetIds){
      if(nearby.has(id))continue;
      removedVehicles.push(id);
      self.parkedTicks.delete(id);
    }
    self.nearbyVehicleNetIds=nearby;

    return {
      newPlayerMetas,
      newVehicleMetas,
      snapshot: {
        type: S2C.SNAPSHOT,
        police: this.police.snapshot(self, frame?.police),
        pirates: this.pirates.snapshot(self),
        crime: self.crime ? crimeSnapshot(self.crime) : undefined,
        tick: this.tickCount,
        serverTime: Date.now(),
        beachTime: Math.round(this.combat.time),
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
          // A queue overflow may retire later input while a boarding
          // decision is pending. Do not acknowledge past the action yet.
          lastSeq: self.pendingBoarding ? Math.min(self.lastSeq, self.pendingBoarding.afterSeq) : self.lastSeq,
          vehicleActionId: self.vehicleActionId ?? 0,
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
    let observers=0;
    for(const player of this.players.values())if(!player.interior)observers++;
    const frame=observers>=4?createSnapshotFrame(observers):null;
    for(const player of this.players.values()){
      if(player.interior)continue;
      const built=this.buildSnapshotFor(player.id,frame);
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
        const payload=frame?.denseViewers.has(player.id)?encodeRoomSnapshot(built.snapshot,frame):encodeMessage(built.snapshot);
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

  checkpointAll() { return checkpointRoom(this); }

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
      // Local normal-dev editor sessions may not be playing a game at all.
      // No players, reservations, or pending persistence means ambient AI
      // can rest; wall-clock time still advances. Never carry idle elapsed
      // into a later gameplay join or change the explicit step() method.
      if (this.canIdleWhenEmpty && !this.players.size && !this.hasPendingWork() && this.canIdleWhenEmpty()) {
        elapsed=0;last=now;
        if(!this.emptySimulationPaused){
          this.emptySimulationPaused=true;
          this.lastTickMs=0;this._tickSamplesMs.length=0;
        }
        return;
      }
      this.emptySimulationPaused=false;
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
    await this.interactions?.stop();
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
