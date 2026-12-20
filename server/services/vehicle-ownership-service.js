import {
  AFTERHOURS_UPGRADE_BY_ID,
  DEALERSHIP_BY_MODEL,
  DEALERSHIP_INTERACT_RADIUS,
  GARAGE_INTERACT_RADIUS,
  GARAGE_STORE_VEHICLE_RADIUS,
  canGarageStoreKind,
  extractDealershipsFromMap,
  extractGaragesFromMap,
  isV1LiveVehicleKind,
} from "../../shared/vehicle-ownership.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";
import { supportsLiveAfterhoursDecal } from "../../shared/afterhours-decals.js";
import { isPremiumVehicle } from "../../shared/vehicle-catalog.js";

const VALID_CLIENT_KEY = /^[A-Za-z0-9:_-]{4,120}$/;

export function createVehicleOwnershipService({
  store,
  loadRegionMap,
  serverInstanceId,
  getLiveSession,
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
    if (player.interior || player.storyFreeze) {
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

  function mapForState(playerId, fallbackRegionId = "vice-key-1") {
    const live = getLiveSession ? getLiveSession(playerId) : null;
    if (live?.room?.map) return live.room.map;
    try {
      return loadRegionMap ? loadRegionMap(fallbackRegionId) : null;
    } catch {
      return null;
    }
  }

  return {
    serverInstanceId,

    async getPlayerGarageState(playerId, regionId = "vice-key-1") {
      const map = mapForState(playerId, regionId);
      const [vehicles, ownedGarages] = await Promise.all([
        store.listOwnedVehicles(playerId),
        store.listPlayerGarages(playerId),
      ]);
      const garages = extractGaragesFromMap(map).map((g) => ({
        ...g,
        hasAccess: !g.garage.buyable || ownedGarages.includes(g.id),
      }));
      const dealerships = extractDealershipsFromMap(map);
      return {
        regionId: map?.regionId || regionId,
        vehicles,
        ownedGarages,
        garages,
        dealerships,
      };
    },

    async buyFromDealership({ playerId, dealershipId, modelId, garageId, clientKey }) {
      if (!clientKey || typeof clientKey !== "string" || !VALID_CLIENT_KEY.test(clientKey)) {
        return { ok: false, error: "IDEMPOTENCY_KEY_REQUIRED" };
      }
      const ctx = resolveLiveContext(playerId);
      if (!ctx.ok) return ctx;

      const dealerships = extractDealershipsFromMap(ctx.room.map);
      const dealership = dealerships.find((d) => d.id === dealershipId) || (dealerships.length === 1 && !dealershipId ? dealerships[0] : null);
      if (!dealership) return { ok: false, error: "DEALERSHIP_NOT_FOUND" };

      const dist = Math.hypot(ctx.player.x - dealership.x, ctx.player.z - dealership.z);
      if (dist > DEALERSHIP_INTERACT_RADIUS) {
        return { ok: false, error: "TOO_FAR" };
      }

      if (isPremiumVehicle(modelId)) return { ok: false, error: "PREMIUM_VEHICLE_ONLY" };
      const entry = DEALERSHIP_BY_MODEL[modelId];
      if (!entry) return { ok: false, error: "INVALID_MODEL" };
      if (!isV1LiveVehicleKind(entry.kind)) {
        return { ok: false, error: "VEHICLE_KIND_EDITOR_ONLY", kind: entry.kind };
      }

      const garages = extractGaragesFromMap(ctx.room.map);
      const targetGarage = garageId
        ? garages.find((g) => g.id === garageId)
        : (garages.find((g) => !g.garage.buyable && canGarageStoreKind(g.garage, entry.kind)) || garages[0]);
      if (!targetGarage) return { ok: false, error: "GARAGE_NOT_FOUND" };

      const hasAccess = await store.hasGarageAccess(playerId, targetGarage.id, targetGarage.garage);
      if (!hasAccess) return { ok: false, error: "GARAGE_NOT_OWNED" };
      if (!canGarageStoreKind(targetGarage.garage, entry.kind)) {
        return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind: entry.kind };
      }

      const requestFingerprint = JSON.stringify({
        dealershipId: dealership.id,
        modelId: entry.modelId,
        garageId: targetGarage.id,
      });

      return withLock(`player:${playerId}`, async () => {
        const res = await store.buyVehicle({
          playerId,
          modelId: entry.modelId,
          price: entry.price,
          paint: entry.defaultPaint,
          garageId: targetGarage.id,
          garageConfig: targetGarage.garage,
          clientKey,
          requestFingerprint,
        });
        if (res.ok && Number.isFinite(res.money)) {
          ctx.room.syncPlayerMoney(playerId, res.money);
        }
        return res;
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
      if (!garage.garage.buyable) return { ok: false, error: "GARAGE_PUBLIC" };

      const dist = Math.hypot(ctx.player.x - garage.x, ctx.player.z - garage.z);
      if (dist > GARAGE_INTERACT_RADIUS) {
        return { ok: false, error: "TOO_FAR" };
      }

      const requestFingerprint = JSON.stringify({ garageId: garage.id });
      return withLock(`player:${playerId}`, async () => {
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

    async installUpgrade({ playerId, vehicleId, garageId, upgradeId, clientKey }) {
      if (!clientKey || typeof clientKey !== "string" || !VALID_CLIENT_KEY.test(clientKey)) {
        return { ok: false, error: "IDEMPOTENCY_KEY_REQUIRED" };
      }
      const ctx = resolveLiveContext(playerId);
      if (!ctx.ok) return ctx;

      const garage = extractGaragesFromMap(ctx.room.map).find((g) => g.id === garageId);
      if (!garage) return { ok: false, error: "GARAGE_NOT_FOUND" };

      const hasAccess = await store.hasGarageAccess(playerId, garage.id, garage.garage);
      if (!hasAccess) return { ok: false, error: "GARAGE_NOT_OWNED" };

      const dist = Math.hypot(ctx.player.x - garage.x, ctx.player.z - garage.z);
      if (dist > GARAGE_INTERACT_RADIUS) {
        return { ok: false, error: "TOO_FAR" };
      }

      if (!Object.hasOwn(AFTERHOURS_UPGRADE_BY_ID, upgradeId)) return { ok: false, error: "INVALID_UPGRADE" };
      const upgrade = AFTERHOURS_UPGRADE_BY_ID[upgradeId];

      const requestFingerprint = JSON.stringify({
        vehicleId,
        garageId: garage.id,
        upgradeId: upgrade.id,
      });

      return withLock(`player:${playerId}`, async () => {
        const vehicle = await store.getOwnedVehicle(vehicleId);
        if (!vehicle || vehicle.ownerId !== playerId) return { ok: false, error: "VEHICLE_NOT_FOUND" };
        if (upgrade.modelId && vehicle.modelId !== upgrade.modelId) {
          return { ok: false, error: "INCOMPATIBLE_UPGRADE" };
        }
        if (upgrade.slot === "decal" && !supportsLiveAfterhoursDecal(vehicle.modelId)) {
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
          price: upgrade.price,
          upgrade: { slot: upgrade.slot, id: upgrade.id },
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

    async retrieveVehicle({ playerId, vehicleId, garageId }) {
      const ctx = resolveLiveContext(playerId);
      if (!ctx.ok) return ctx;

      const garage = extractGaragesFromMap(ctx.room.map).find((g) => g.id === garageId);
      if (!garage) return { ok: false, error: "GARAGE_NOT_FOUND" };

      const hasAccess = await store.hasGarageAccess(playerId, garage.id, garage.garage);
      if (!hasAccess) return { ok: false, error: "GARAGE_NOT_OWNED" };

      const dist = Math.hypot(ctx.player.x - garage.x, ctx.player.z - garage.z);
      if (dist > GARAGE_INTERACT_RADIUS) {
        return { ok: false, error: "TOO_FAR" };
      }

      const spawn = {
        x: garage.spawnX,
        z: garage.spawnZ,
        heading: garage.spawnHeading,
      };

      return withLock(`vehicle:${vehicleId}`, async () => {
        const vehicle = await store.getOwnedVehicle(vehicleId);
        if (!vehicle || vehicle.ownerId !== playerId) return { ok: false, error: "VEHICLE_NOT_FOUND" };
        if (!isV1LiveVehicleKind(vehicle.kind)) {
          return { ok: false, error: "VEHICLE_KIND_EDITOR_ONLY", kind: vehicle.kind };
        }
        if (!canGarageStoreKind(garage.garage, vehicle.kind)) {
          return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind: vehicle.kind };
        }
        if (vehicle.garageId && vehicle.garageId !== garage.id) {
          return { ok: false, error: "WRONG_GARAGE", storedGarageId: vehicle.garageId };
        }
        if (!ctx.room.canSpawnOwnedVehicle(vehicle.modelId, spawn)) {
          return { ok: false, error: "SPAWN_BLOCKED" };
        }

        const checkout = await store.checkoutOwnedVehicle({
          playerId,
          vehicleId,
          garageId: garage.id,
          connectionId: ctx.connectionId,
          roomId: ctx.roomId,
          serverInstanceId,
        });
        if (!checkout.ok) return checkout;

        // Re-verify live context after await and require a real world network entity.
        const current = resolveLiveContext(playerId);
        if (!current.ok || current.connectionId !== ctx.connectionId || current.roomId !== ctx.roomId) {
          await store.rollbackCheckout({
            playerId,
            vehicleId,
            connectionId: ctx.connectionId,
            roomId: ctx.roomId,
            serverInstanceId,
          });
          return { ok: false, error: "SESSION_CLOSED" };
        }

        const spawned = current.room.spawnOwnedVehicle(playerId, checkout.vehicle, spawn);
        if (!spawned) {
          await store.rollbackCheckout({
            playerId,
            vehicleId,
            connectionId: ctx.connectionId,
            roomId: ctx.roomId,
            serverInstanceId,
          });
          return { ok: false, error: "SPAWN_BLOCKED" };
        }

        return {
          ok: true,
          vehicle: checkout.vehicle,
          netId: spawned.netId,
          spawn,
        };
      });
    },

    async storeVehicle({ playerId, vehicleId, garageId }) {
      const ctx = resolveLiveContext(playerId);
      if (!ctx.ok) return ctx;

      const garage = extractGaragesFromMap(ctx.room.map).find((g) => g.id === garageId);
      if (!garage) return { ok: false, error: "GARAGE_NOT_FOUND" };

      const hasAccess = await store.hasGarageAccess(playerId, garage.id, garage.garage);
      if (!hasAccess) return { ok: false, error: "GARAGE_NOT_OWNED" };

      const dist = Math.hypot(ctx.player.x - garage.x, ctx.player.z - garage.z);
      if (dist > GARAGE_INTERACT_RADIUS) {
        return { ok: false, error: "TOO_FAR" };
      }

      return withLock(`player:${playerId}`, () =>
        withLock(`vehicle:${vehicleId}`, async () => {
          const vehicle = await store.getOwnedVehicle(vehicleId);
          if (!vehicle || vehicle.ownerId !== playerId) return { ok: false, error: "VEHICLE_NOT_FOUND" };
          if (!isV1LiveVehicleKind(vehicle.kind)) {
            return { ok: false, error: "VEHICLE_KIND_EDITOR_ONLY", kind: vehicle.kind };
          }
          if (!canGarageStoreKind(garage.garage, vehicle.kind)) {
            return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind: vehicle.kind };
          }

          const entity = ctx.room.getOwnedVehicleEntity(vehicleId);
          if (!entity) return { ok: false, error: "VEHICLE_NOT_ACTIVE_HERE" };
          if (entity.driverId && entity.driverId !== playerId) {
            return { ok: false, error: "VEHICLE_IN_USE" };
          }
          if (entity.state === VEHICLE_STATE.WRECKED || entity.state === VEHICLE_STATE.SINKING || entity.damage?.exploded) {
            return { ok: false, error: "VEHICLE_WRECKED" };
          }
          if (Math.hypot(entity.x - garage.x, entity.z - garage.z) > GARAGE_STORE_VEHICLE_RADIUS) {
            return { ok: false, error: "VEHICLE_TOO_FAR" };
          }

          const stored = await store.storeOwnedVehicle({
            playerId,
            vehicleId,
            garageId: garage.id,
            garageConfig: garage.garage,
            connectionId: ctx.connectionId,
            roomId: ctx.roomId,
            serverInstanceId,
          });
          if (!stored.ok) return stored;

          ctx.room.despawnOwnedVehicle(vehicleId);
          return stored;
        })
      );
    },

    async releaseConnection({ playerId, connectionId, roomId, room }) {
      if (!playerId || !connectionId || !roomId) return [];
      const releasedIds = await store.releaseConnectionVehicles({
        playerId,
        connectionId,
        roomId,
        serverInstanceId,
      });
      if (room && releasedIds?.length) {
        for (const vid of releasedIds) {
          room.despawnOwnedVehicle(vid);
        }
      }
      return releasedIds || [];
    },
  };
}
