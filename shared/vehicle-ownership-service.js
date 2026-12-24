import {
  AFTERHOURS_UPGRADE_BY_ID,
  DEALERSHIP_BY_MODEL,
  DEALERSHIP_INTERACT_RADIUS,
  GARAGE_INTERACT_RADIUS,
  GARAGE_STORE_VEHICLE_RADIUS,
  canGarageStoreKind,
  canGarageStoreSavedVehicle,
  extractDealershipsFromMap,
  extractGaragesFromMap,
  extractCustomsFromMap,
  getVehicleKind,
  isLandGarageStorableModel,
  isV1LiveVehicleKind,
} from "./vehicle-ownership.js";
import { VEHICLE_STATE } from "./protocol.js";
import { supportsLiveAfterhoursDecal } from "./afterhours-decals.js";
import { isPremiumVehicle } from "./vehicle-catalog.js";

const VALID_CLIENT_KEY = /^[A-Za-z0-9:_-]{4,120}$/;
const VALID_VEHICLE_ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const validVehicleId = id => typeof id === "string" && VALID_VEHICLE_ID.test(id);

export function createVehicleOwnershipService({
  store,
  loadRegionMap,
  serverInstanceId,
  getLiveSession,
  getRooms,
}) {
  const locks = new Map();
  async function withLock(key, fn) {
    const prev = locks.get(key) || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => next);
    locks.set(key, tail);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (locks.get(key) === tail) locks.delete(key);
    }
  }

  function resolveLiveContext(playerId) {
    const live = getLiveSession ? getLiveSession(playerId) : null;
    if (!live || !live.room || !live.connectionId || !live.roomId) {
      return { ok: false, error: "NO_ACTIVE_ROOM" };
    }
    const player = live.room.players.get(playerId);
    if (!player) return { ok: false, error: "NO_ACTIVE_ROOM" };
    if (player.interior || player.storyFreeze || player.pendingRespawn) {
      return { ok: false, error: "PLAYER_BUSY" };
    }
    return {
      ok: true,
      room: live.room,
      roomId: live.roomId,
      connectionId: live.connectionId,
      player,
    };
  }

  // Authorize queued operations against the same live actor, not a stale
  // player object captured before an awaited store read or owner lock.
  function checkLiveContext(playerId,expected,location) {
    const current=resolveLiveContext(playerId);
    if (!current.ok) return current;
    if (current.connectionId!==expected.connectionId || current.roomId!==expected.roomId ||
        current.player!==expected.player || current.room!==expected.room) {
      return {ok:false,error:"SESSION_CLOSED"};
    }
    if (location && !(Math.hypot(current.player.x-location.x,current.player.z-location.z)<=location.radius)) {
      return {ok:false,error:"TOO_FAR"};
    }
    return current;
  }

  function mapForState(playerId, fallbackRegionId = "vice-key-1") {
    const live = getLiveSession ? getLiveSession(playerId) : null;
    if (live?.room?.map) return live.room.map;
    try {
      return loadRegionMap ? loadRegionMap(fallbackRegionId) : null;
    } catch {
      return null;
    }
  }

  // Run under the owner's lock, including reads which can repair a checkout.
  // An active database row alone doesn't mean there is still a car to drive.
  async function reconcile(ctx, vehicle, recall = false) {
    if (vehicle?.status !== "spawned") return vehicle;
    const room = ctx.room.getOwnedVehicleEntity(vehicle.id) ? ctx.room
      : getRooms?.().find(other => other !== ctx.room && other.getOwnedVehicleEntity(vehicle.id));
    const car = room?.getOwnedVehicleEntity(vehicle.id);
    const driver = car?.driverId == null ? null : room.players.get(car.driverId);
    const occupied = driver && driver.vehicleId === car.netId;
    if (occupied && car.driverId !== vehicle.ownerId) {
      return { ...vehicle, garageState: "occupied" };
    }
    const wrecked = car && (car.state === VEHICLE_STATE.WRECKED ||
      car.state === VEHICLE_STATE.SINKING || car.damage?.exploded);
    const lostDriver = car?.driverId != null && !occupied;
    if (car && !wrecked && !lostDriver && room === ctx.room && (!recall || occupied)) {
      const home = extractGaragesFromMap(room.map).find(g => g.id === vehicle.garageId);
      const nearHome = home && Math.hypot(car.x - home.x, car.z - home.z) <= GARAGE_STORE_VEHICLE_RADIUS;
      return { ...vehicle, garageState: occupied ? "driving" : "parked", nearHome: !!nearHome };
    }

    // An abandoned car, a wreck, or an explicit recall goes back to the same
    // reserved slot. Block entry until persistence succeeds or fails.
    if (car) car.returningToGarage = true;
    try {
      const stored = await store.returnToReservedSlot({
        playerId: vehicle.ownerId, vehicleId: vehicle.id, serverInstanceId,
      });
      if (stored) {
        if (car) room.despawnOwnedVehicle(vehicle.id);
        return stored;
      }
      const latest = await store.getOwnedVehicle(vehicle.id);
      if (latest?.status === "stored") return latest;
      return { ...vehicle, garageState: "syncing" };
    } finally {
      if (car) car.returningToGarage = false;
    }
  }

  async function checkoutAndSpawn(ctx, playerId, vehicleId, garageId, location, offsets) {
    const valid=checkLiveContext(playerId,ctx,location);
    if(!valid.ok)return valid;
    const checkout = await store.checkoutOwnedVehicle({
      playerId,
      vehicleId,
      garageId,
      connectionId: ctx.connectionId,
      roomId: ctx.roomId,
      serverInstanceId,
    });
    if (!checkout.ok) return checkout;

    let spawned;
    try {
      const current=checkLiveContext(playerId,ctx,location);
      if(!current.ok)return current;
      spawned = current.room.deliverOwnedVehicle(playerId, checkout.vehicle, location, offsets);
      if (!spawned) return { ok: false, error: "SPAWN_BLOCKED" };
      return {
        ok: true, vehicle: checkout.vehicle, netId: spawned.netId,
        spawn: { x: spawned.x, z: spawned.z, heading: spawned.heading },
      };
    } finally {
      if (!spawned) {
        ctx.room.despawnOwnedVehicle(vehicleId);
        await store.rollbackCheckout({
          playerId, vehicleId, connectionId: ctx.connectionId, roomId: ctx.roomId, serverInstanceId,
        });
      }
    }
  }

  return {
    serverInstanceId,

    async getPlayerGarageState(playerId, regionId = "vice-key-1") {
      const map = mapForState(playerId, regionId);
      const [vehicles, ownedGarages, deeds] = await Promise.all([
        withLock(`player:${playerId}`, async () => {
          const list = await store.listOwnedVehicles(playerId);
          const ctx = resolveLiveContext(playerId);
          if (!ctx.ok) return list;
          const result = [];
          for (const vehicle of list) result.push(await reconcile(ctx, vehicle));
          return result;
        }),
        store.listPlayerGarages(playerId),
        store.listGaragePropertyDeeds(playerId),
      ]);
      const reservations = new Map();
      for (const car of vehicles) reservations.set(car.garageId, (reservations.get(car.garageId) || 0) + 1);
      const garageAccess = new Set(ownedGarages);
      const ownedDeeds = new Map(deeds.map(d => [d.id, d]));
      const garages = extractGaragesFromMap(map).map((g) => {
        const reserved = reservations.get(g.id) || 0;
        const deed = ownedDeeds.get(g.propertyId);
        const hasAccess = g.propertyId ? deed?.garage_id === g.id
          : !g.garage.buyable || garageAccess.has(g.id);
        const cfg = deed && hasAccess ? { ...g.garage, capacity: Number(deed.capacity) } : g.garage;
        return { ...g, garage:cfg, hasAccess, reserved, free: Math.max(0, cfg.capacity - reserved) };
      });
      const dealerships = extractDealershipsFromMap(map);
      const storableVehicles = [];
      const liveCtx = resolveLiveContext(playerId);
      if (liveCtx.ok && liveCtx.room?.vehicles?.vehicles) {
        const accessible = garages.filter((g) => g.hasAccess);
        const canClaimEntity = (entity, g) => {
          if (!entity || entity.ownedVehicleId) return false;
          if (entity.storyScripted || entity.storyVehicleOwner || entity.depotCabOwner || entity.escortVehicle) return false;
          if (isPremiumVehicle(entity.modelId)) return false;
          if (entity.state === VEHICLE_STATE.WRECKED || entity.state === VEHICLE_STATE.SINKING || entity.damage?.exploded) return false;
          if (entity.driverId != null && entity.driverId !== playerId) return false;
          const kind = getVehicleKind(entity.modelId);
          if (!canGarageStoreSavedVehicle(g.garage, entity.modelId, kind)) return false;
          return Math.hypot(entity.x - g.x, entity.z - g.z) <= GARAGE_STORE_VEHICLE_RADIUS;
        };
        const driven = liveCtx.player.vehicleId != null
          ? liveCtx.room.vehicles.vehicles.get(liveCtx.player.vehicleId)
          : null;
        for (const g of accessible) {
          if (Math.hypot(liveCtx.player.x - g.x, liveCtx.player.z - g.z) > GARAGE_INTERACT_RADIUS) continue;
          let picked = driven && canClaimEntity(driven, g) ? driven : null;
          if (!picked) {
            let bestDist = GARAGE_STORE_VEHICLE_RADIUS;
            for (const entity of liveCtx.room.vehicles.vehicles.values()) {
              if (!canClaimEntity(entity, g)) continue;
              const d = Math.hypot(entity.x - liveCtx.player.x, entity.z - liveCtx.player.z);
              if (d <= 9 && d < bestDist) {
                bestDist = d;
                picked = entity;
              }
            }
          }
          if (picked) {
            storableVehicles.push({
              netId: picked.netId,
              garageId: g.id,
              modelId: picked.modelId,
              kind: getVehicleKind(picked.modelId),
              paint: picked.colorHex ?? null,
              driving: picked.driverId === playerId,
            });
          }
        }
      }
      return {
        regionId: map?.regionId || regionId,
        vehicles,
        storableVehicles,
        customsEnabled: !!store.sql,
        ownedGarages: garages.filter(g => g.hasAccess && g.garage.buyable).map(g => g.id),
        garages,
        dealerships,
      };
    },

    async buyFromDealership({ playerId, dealershipId, modelId, garageId, clientKey, paint, driveAway, expectedCash }) {
      if (!clientKey || typeof clientKey !== "string" || !VALID_CLIENT_KEY.test(clientKey)) {
        return { ok: false, error: "IDEMPOTENCY_KEY_REQUIRED" };
      }
      const ctx = resolveLiveContext(playerId);
      if (!ctx.ok) return ctx;

      const dealerships = extractDealershipsFromMap(ctx.room.map);
      const dealership = dealerships.find((d) => d.id === dealershipId) || (dealerships.length === 1 && !dealershipId ? dealerships[0] : null);
      if (!dealership) return { ok: false, error: "DEALERSHIP_NOT_FOUND" };

      const dist = Math.hypot(ctx.player.x - dealership.x, ctx.player.z - dealership.z);
      if (!(dist <= DEALERSHIP_INTERACT_RADIUS)) {
        return { ok: false, error: "TOO_FAR" };
      }

      if (paint !== undefined && (typeof paint !== "string" || !/^#[a-f0-9]{6}$/i.test(paint))) {
        return {ok:false,error:"INVALID_PAINT"};
      }
      if (typeof modelId !== "string") return {ok:false,error:"INVALID_MODEL"};
      if (isPremiumVehicle(modelId)) return { ok: false, error: "PREMIUM_VEHICLE_ONLY" };
      const entry = Object.hasOwn(DEALERSHIP_BY_MODEL,modelId) && DEALERSHIP_BY_MODEL[modelId];
      if (!entry) return { ok: false, error: "INVALID_MODEL" };
      if (!isV1LiveVehicleKind(entry.kind)) {
        return { ok: false, error: "VEHICLE_KIND_EDITOR_ONLY", kind: entry.kind };
      }

      const garages = extractGaragesFromMap(ctx.room.map);
      const targetGarage = garageId
        ? garages.find((g) => g.id === garageId)
        : (garages.find((g) => !g.garage.buyable && canGarageStoreKind(g.garage, entry.kind)) || garages[0]);
      if (!targetGarage) return { ok: false, error: "GARAGE_NOT_FOUND" };

      const garageConfig = await store.getAccessibleGarageConfig(playerId, targetGarage.id, targetGarage.garage);
      if (!garageConfig) return { ok: false, error: "GARAGE_NOT_OWNED" };
      if (!canGarageStoreKind(targetGarage.garage, entry.kind)) {
        return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind: entry.kind };
      }

      const requestFingerprint = JSON.stringify({
        dealershipId: dealership.id,
        paint, driveAway, expectedCash,
        modelId: entry.modelId,
        garageId: targetGarage.id,
      });

      return withLock(`player:${playerId}`, async () => {
        const valid=checkLiveContext(playerId,ctx,dealership);
        if(!valid.ok)return valid;
        const res = await store.buyVehicle({
          playerId,
          modelId: entry.modelId,
          price: entry.price, expectedCash,
          paint: paint ?? entry.defaultPaint,
          garageId: targetGarage.id,
          garageConfig,
          clientKey,
          requestFingerprint,
        });
        if (res.ok && Number.isFinite(res.money)) {
          ctx.room.syncPlayerMoney(playerId, res.money);
        }
        if (!res.ok || !driveAway || res.idempotentReplay) return res;
        // The purchase already owns a garage space. A blocked forecourt or
        // disconnect leaves the car there, with no second purchase needed.
        const delivery = await checkoutAndSpawn(ctx, playerId, res.vehicle.id, targetGarage.id, dealership, [0, -4.5, 4.5]);
        return delivery.ok ? { ...res, ...delivery } : { ...res, deliveryError: delivery.error };
      });
    },

    async buyGarage({ playerId, garageId, clientKey }) {
      if (!clientKey || typeof clientKey !== "string" || !VALID_CLIENT_KEY.test(clientKey)) {
        return { ok: false, error: "IDEMPOTENCY_KEY_REQUIRED" };
      }
      const ctx = resolveLiveContext(playerId);
      if (!ctx.ok) return ctx;

      const garage = extractGaragesFromMap(ctx.room.map).find((g) => g.id === garageId);
      if (!garage) return { ok: false, error: "GARAGE_NOT_FOUND" };
      if (garage.propertyId) return { ok: false, error: "PROPERTY_DEED_REQUIRED" };
      if (!garage.garage.buyable) return { ok: false, error: "GARAGE_PUBLIC" };

      const dist = Math.hypot(ctx.player.x - garage.x, ctx.player.z - garage.z);
      if (!(dist <= GARAGE_INTERACT_RADIUS)) {
        return { ok: false, error: "TOO_FAR" };
      }

      const requestFingerprint = JSON.stringify({ garageId: garage.id });
      return withLock(`player:${playerId}`, async () => {
        const valid=checkLiveContext(playerId,ctx,garage);
        if(!valid.ok)return valid;
        const res = await store.buyGarageAccess({
          playerId,
          garageId: garage.id,
          price: garage.garage.price,
          clientKey,
          requestFingerprint,
        });
        if (res.ok && Number.isFinite(res.money)) {
          ctx.room.syncPlayerMoney(playerId, res.money);
        }
        return res;
      });
    },

    async installUpgrade({ playerId, vehicleId, garageId, upgradeId, clientKey, build, expectedCash }) {
      if (!clientKey || typeof clientKey !== "string" || !VALID_CLIENT_KEY.test(clientKey)) {
        return { ok: false, error: "IDEMPOTENCY_KEY_REQUIRED" };
      }
      const ctx = resolveLiveContext(playerId);
      if (!ctx.ok) return ctx;

      const customs = build !== undefined;
      if (customs && (!store.sql || !validVehicleId(vehicleId) || !build?.options)) {
        return {ok:false,error:"INVALID_BUILD"};
      }
      if(!validVehicleId(vehicleId))return{ok:false,error:"VEHICLE_NOT_FOUND"};
      const shop = customs && extractCustomsFromMap(ctx.room.map).find(g=>g.id===garageId);
      const garage = shop || extractGaragesFromMap(ctx.room.map).find((g) => g.id === garageId);
      if (!garage) return { ok: false, error: "GARAGE_NOT_FOUND" };

      const garageConfig = shop || await store.getAccessibleGarageConfig(playerId, garage.id, garage.garage);
      if (!garageConfig) return { ok: false, error: "GARAGE_NOT_OWNED" };

      const dist = Math.hypot(ctx.player.x - garage.x, ctx.player.z - garage.z);
      if (!(dist <= GARAGE_INTERACT_RADIUS)) {
        return { ok: false, error: "TOO_FAR" };
      }

      if (!customs && (typeof upgradeId !== "string" || !Object.hasOwn(AFTERHOURS_UPGRADE_BY_ID, upgradeId))) return { ok: false, error: "INVALID_UPGRADE" };
      const upgrade = customs ? null : AFTERHOURS_UPGRADE_BY_ID[upgradeId];

      const requestFingerprint = JSON.stringify({
        vehicleId,
        garageId: garage.id,
        upgradeId: upgrade?.id, build, expectedCash,
      });

      return withLock(`player:${playerId}`, async () => {
        const record = await store.getOwnedVehicle(vehicleId);
        if (!record || record.ownerId !== playerId) return { ok: false, error: "VEHICLE_NOT_FOUND" };
        let valid=checkLiveContext(playerId,ctx,garage);
        if(!valid.ok)return valid;
        const vehicle = await reconcile(ctx, record);
        valid=checkLiveContext(playerId,ctx,garage);
        if(!valid.ok)return valid;
        if (vehicle.garageState === "syncing") return { ok: false, error: "VEHICLE_SYNCING" };
        if (vehicle.garageState === "occupied") return { ok: false, error: "VEHICLE_IN_USE" };
        if (shop && vehicle.status !== "spawned") return {ok:false,error:"BRING_YOUR_CAR"};
        if (upgrade?.modelId && vehicle.modelId !== upgrade.modelId) {
          return { ok: false, error: "INCOMPATIBLE_UPGRADE" };
        }
        if (upgrade?.slot === "decal" && !supportsLiveAfterhoursDecal(vehicle.modelId)) {
          return { ok: false, error: "UNSUPPORTED_DECAL_VEHICLE" };
        }
        if (vehicle.status === "spawned") {
          const entity = ctx.room.getOwnedVehicleEntity(vehicleId);
          if (!entity) return { ok: false, error: "VEHICLE_NOT_ACTIVE_HERE" };
          if (Math.hypot(entity.x - garage.x, entity.z - garage.z) > GARAGE_STORE_VEHICLE_RADIUS) {
            return { ok: false, error: "VEHICLE_TOO_FAR" };
          }
        } else if (vehicle.garageId && vehicle.garageId !== garage.id) {
          return { ok: false, error: "WRONG_GARAGE", storedGarageId: vehicle.garageId };
        }

        const res = await store.installOwnedUpgrade({
          playerId,
          vehicleId,
          price: upgrade?.price, build, expectedCash,
          upgrade: upgrade && { slot: upgrade.slot, id: upgrade.id },
          clientKey,
          requestFingerprint,
        });
        if (res.ok) {
          if (Number.isFinite(res.money)) ctx.room.syncPlayerMoney(playerId, res.money);
          if (res.vehicle) ctx.room.updateOwnedVehicleAppearance(res.vehicle);
        }
        return res;
      });
    },

    async retrieveVehicle({ playerId, vehicleId, garageId, recall = false }) {
      if(!validVehicleId(vehicleId))return{ok:false,error:"VEHICLE_NOT_FOUND"};
      const ctx = resolveLiveContext(playerId);
      if (!ctx.ok) return ctx;

      const garage = extractGaragesFromMap(ctx.room.map).find((g) => g.id === garageId);
      if (!garage) return { ok: false, error: "GARAGE_NOT_FOUND" };

      const garageConfig = await store.getAccessibleGarageConfig(playerId, garage.id, garage.garage);
      if (!garageConfig) return { ok: false, error: "GARAGE_NOT_OWNED" };

      const dist = Math.hypot(ctx.player.x - garage.x, ctx.player.z - garage.z);
      if (!(dist <= GARAGE_INTERACT_RADIUS)) {
        return { ok: false, error: "TOO_FAR" };
      }

      const spawn = {
        x: garage.spawnX,
        z: garage.spawnZ,
        heading: garage.spawnHeading,
      };

      return withLock(`player:${playerId}`, async () => {
        const vehicle = await store.getOwnedVehicle(vehicleId);
        if (!vehicle || vehicle.ownerId !== playerId) return { ok: false, error: "VEHICLE_NOT_FOUND" };
        const canStoreSaved = vehicle.acquisitionType === "garage_park"
          ? canGarageStoreSavedVehicle(garage.garage, vehicle.modelId, vehicle.kind)
          : (isV1LiveVehicleKind(vehicle.kind) && canGarageStoreKind(garage.garage, vehicle.kind));
        if (!canStoreSaved) {
          return {
            ok: false,
            error: isV1LiveVehicleKind(vehicle.kind) || vehicle.acquisitionType === "garage_park"
              ? "VEHICLE_KIND_NOT_ALLOWED"
              : "VEHICLE_KIND_EDITOR_ONLY",
            kind: vehicle.kind,
          };
        }
        if (vehicle.garageId && vehicle.garageId !== garage.id) {
          return { ok: false, error: "WRONG_GARAGE", storedGarageId: vehicle.garageId };
        }
        const current=checkLiveContext(playerId,ctx,garage);
        if(!current.ok)return current;
        const ready = await reconcile(ctx, vehicle, recall);
        if (ready.garageState === "occupied") return { ok: false, error: "VEHICLE_IN_USE" };
        if (ready.garageState === "syncing") return { ok: false, error: "VEHICLE_SYNCING" };
        if (ready.status !== "stored") return { ok: false, error: "VEHICLE_ALREADY_SPAWNED" };
        if (!ctx.room.canSpawnOwnedVehicle(vehicle.modelId, spawn, playerId)) {
          return { ok: false, error: "SPAWN_BLOCKED" };
        }

        return checkoutAndSpawn(ctx, playerId, vehicleId, garage.id, garage, [0]);
      });
    },

    async storeVehicle({ playerId, vehicleId, netId, garageId }) {
      const hasNetId = netId !== undefined && netId !== null && Number.isInteger(Number(netId));
      if (!hasNetId && !validVehicleId(vehicleId)) return { ok: false, error: "VEHICLE_NOT_FOUND" };
      const ctx = resolveLiveContext(playerId);
      if (!ctx.ok) return ctx;

      const garage = extractGaragesFromMap(ctx.room.map).find((g) => g.id === garageId);
      if (!garage) return { ok: false, error: "GARAGE_NOT_FOUND" };

      const garageConfig = await store.getAccessibleGarageConfig(playerId, garage.id, garage.garage);
      if (!garageConfig) return { ok: false, error: "GARAGE_NOT_OWNED" };

      const dist = Math.hypot(ctx.player.x - garage.x, ctx.player.z - garage.z);
      if (!(dist <= GARAGE_INTERACT_RADIUS)) {
        return { ok: false, error: "TOO_FAR" };
      }

      return withLock(`player:${playerId}`, async () => {
        // Claim and save a driven/parked world vehicle into the player's garage DB record.
        if (hasNetId && !validVehicleId(vehicleId)) {
          const entity = ctx.room.vehicles?.vehicles?.get(Number(netId));
          if (!entity) return { ok: false, error: "VEHICLE_NOT_FOUND" };
          if (entity.ownedVehicleId) {
            if (entity.ownerId !== playerId) return { ok: false, error: "VEHICLE_IN_USE" };
            vehicleId = entity.ownedVehicleId;
          } else {
            if (entity.storyScripted || entity.storyVehicleOwner || entity.depotCabOwner || entity.escortVehicle) {
              return { ok: false, error: "VEHICLE_UNAVAILABLE" };
            }
            if (isPremiumVehicle(entity.modelId)) {
              return { ok: false, error: "VEHICLE_UNAVAILABLE" };
            }
            if (entity.state === VEHICLE_STATE.WRECKED || entity.state === VEHICLE_STATE.SINKING || entity.damage?.exploded) {
              return { ok: false, error: "VEHICLE_WRECKED" };
            }
            if (entity.driverId != null && entity.driverId !== playerId) {
              return { ok: false, error: "VEHICLE_IN_USE" };
            }
            if (Math.hypot(entity.x - garage.x, entity.z - garage.z) > GARAGE_STORE_VEHICLE_RADIUS) {
              return { ok: false, error: "VEHICLE_TOO_FAR" };
            }
            const kind = getVehicleKind(entity.modelId);
            if (!canGarageStoreSavedVehicle(garage.garage, entity.modelId, kind)) {
              return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind };
            }
            const valid = checkLiveContext(playerId, ctx, garage);
            if (!valid.ok) return valid;
            const stored = await store.claimAndStoreVehicle({
              playerId,
              modelId: entity.modelId,
              paint: entity.colorHex ?? null,
              garageId: garage.id,
              garageConfig,
            });
            if (stored.ok) {
              if (entity.driverId != null) {
                const driver = ctx.room.players.get(entity.driverId);
                if (driver?.vehicleId === entity.netId) ctx.room.vehicles.exitVehicle(driver, ctx.room.tickCount);
              }
              ctx.room.vehicles.removeVehicle(entity.netId);
            }
            return stored;
          }
        }

        const vehicle = await store.getOwnedVehicle(vehicleId);
        if (!vehicle || vehicle.ownerId !== playerId) return { ok: false, error: "VEHICLE_NOT_FOUND" };
        const canStoreSaved = vehicle.acquisitionType === "garage_park"
          ? canGarageStoreSavedVehicle(garage.garage, vehicle.modelId, vehicle.kind)
          : (isV1LiveVehicleKind(vehicle.kind) && canGarageStoreKind(garage.garage, vehicle.kind));
        if (!canStoreSaved) {
          return {
            ok: false,
            error: isV1LiveVehicleKind(vehicle.kind) || vehicle.acquisitionType === "garage_park"
              ? "VEHICLE_KIND_NOT_ALLOWED"
              : "VEHICLE_KIND_EDITOR_ONLY",
            kind: vehicle.kind,
          };
        }

        let valid=checkLiveContext(playerId,ctx,garage);
        if(!valid.ok)return valid;
        const current = await reconcile(ctx, vehicle);
        valid=checkLiveContext(playerId,ctx,garage);
        if(!valid.ok)return valid;
        if (current.status === "stored") {
          if (current.garageId !== garage.id) return { ok: false, error: "WRONG_GARAGE" };
          return { ok: true, vehicle: current };
        }
        if (current.garageState === "occupied") return { ok: false, error: "VEHICLE_IN_USE" };
        const entity = ctx.room.getOwnedVehicleEntity(vehicleId);
        if (!entity) return { ok: false, error: "VEHICLE_SYNCING" };
        if (entity.driverId && entity.driverId !== playerId) return { ok: false, error: "VEHICLE_IN_USE" };
        if (Math.hypot(entity.x - garage.x, entity.z - garage.z) > GARAGE_STORE_VEHICLE_RADIUS) {
          return { ok: false, error: "VEHICLE_TOO_FAR" };
        }

        entity.returningToGarage = true;
        try {
          // The home slot is already reserved, even if the player has
          // reconnected since the car was taken out.
          if (vehicle.garageId === garage.id) {
            const saved = await store.returnToReservedSlot({ playerId, vehicleId, serverInstanceId });
            if (!saved) return { ok: false, error: "VEHICLE_SYNCING" };
            ctx.room.despawnOwnedVehicle(vehicleId);
            return { ok: true, vehicle: saved };
          }
          const stored = await store.storeOwnedVehicle({
            playerId, vehicleId, garageId: garage.id, garageConfig,
            connectionId: ctx.connectionId, roomId: ctx.roomId, serverInstanceId,
          });
          if (stored.ok) ctx.room.despawnOwnedVehicle(vehicleId);
          return stored;
        } finally {
          entity.returningToGarage = false;
        }
      });
    },

    async releaseConnection({ playerId, connectionId, roomId, room }) {
      if (!playerId || !connectionId || !roomId) return [];
      return withLock(`player:${playerId}`, async () => {
        const releasedIds = await store.releaseConnectionVehicles({
          playerId, connectionId, roomId, serverInstanceId,
        });
        for (const id of releasedIds) room?.despawnOwnedVehicle(id);
        return releasedIds;
      });
    },
  };
}
