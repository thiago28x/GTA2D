import { withResprayFinish } from "./respray-paints.js";
import { recordEconomyStats } from "./player-stats.js";
import { canGarageStoreKind, canGarageStoreSavedVehicle, getVehicleKind } from "./vehicle-ownership.js";

export function toPublicVehicle(v) {
  if (!v) return null;
  return {
    id: String(v.id),
    ownerId: v.ownerId,
    modelId: v.modelId,
    kind: v.kind,
    paint: v.paint ?? null,
    upgrades: { ...(v.upgrades || {}) },
    garageId: v.garageId ?? null,
    status: v.status || "stored",
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  };
}

function cloneInternalVehicle(v) {
  if (!v) return null;
  return {
    ...toPublicVehicle(v),
    activeSessionId: v.activeSessionId ?? null,
    activeRoomId: v.activeRoomId ?? null,
    activeServerId: v.activeServerId ?? null,
  };
}

export const memoryVehicleMethods = {
  _initVehicles() {
    this.ownedVehicles = new Map(); // vehicleId -> internal record
    this.playerGarages = new Map(); // playerId -> Set(garageId)
    this.vehicleTxIdempotency = new Map(); // `${playerId}:${operation}:${clientKey}` -> { fingerprint, response }
    this.serverInstances = new Map(); // serverId -> lastHeartbeatMs
  },

  async touchServerInstance(serverId) {
    if (!serverId) return;
    this.serverInstances.set(serverId, Date.now());
  },

  async unregisterServerInstance(serverId) {
    if (!serverId) return;
    const now = new Date().toISOString();
    for (const v of this.ownedVehicles.values()) {
      if (v.status === "spawned" && v.activeServerId === serverId) {
        v.status = "stored";
        v.activeSessionId = null;
        v.activeRoomId = null;
        v.activeServerId = null;
        v.updatedAt = now;
      }
    }
    this.serverInstances.delete(serverId);
  },

  async reclaimStaleServerVehicles(ttlSeconds = 15) {
    const cutoff = Date.now() - Math.max(1, Number(ttlSeconds) || 15) * 1000;
    const now = new Date().toISOString();
    let count = 0;
    for (const v of this.ownedVehicles.values()) {
      if (v.status !== "spawned") continue;
      const hb = v.activeServerId ? this.serverInstances.get(v.activeServerId) : null;
      if (!hb || hb < cutoff) {
        v.status = "stored";
        v.activeSessionId = null;
        v.activeRoomId = null;
        v.activeServerId = null;
        v.updatedAt = now;
        count++;
      }
    }
    return count;
  },

  async returnToReservedSlot({ playerId, vehicleId, serverInstanceId }) {
    const v = this.ownedVehicles.get(vehicleId);
    if (!v || v.ownerId !== playerId || v.status !== "spawned") return null;
    const heartbeat = this.serverInstances.get(v.activeServerId);
    if (v.activeServerId !== serverInstanceId && heartbeat >= Date.now() - 15000) return null;
    v.status = "stored";
    v.activeSessionId = v.activeRoomId = v.activeServerId = null;
    v.updatedAt = new Date().toISOString();
    return toPublicVehicle(v);
  },

  async listOwnedVehicles(playerId) {
    const out = [];
    for (const v of this.ownedVehicles.values()) {
      if (v.ownerId === playerId) out.push(toPublicVehicle(v));
    }
    out.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    return out;
  },

  async getOwnedVehicle(vehicleId) {
    return toPublicVehicle(this.ownedVehicles.get(vehicleId));
  },

  async listPlayerGarages(playerId) {
    return Array.from(this.playerGarages.get(playerId) || []);
  },

  async listGaragePropertyDeeds(playerId) {
    return (this.housingPlaytest ? this.sessionHousing?.deeds(playerId) || [] : [])
      .map(d=>({id:d.propertyId,garage_id:d.garageId,capacity:d.capacity}));
  },

  async getAccessibleGarageConfig(playerId, garageId, garageConfig) {
    if (garageConfig?.propertyId) {
      const deed=(await this.listGaragePropertyDeeds(playerId)).find(d=>d.id===garageConfig.propertyId&&d.garage_id===garageId);
      return deed?{...garageConfig,capacity:deed.capacity}:null;
    }
    return (!garageConfig.buyable || this.playerGarages.get(playerId)?.has(garageId)) ? garageConfig : null;
  },

  async buyGarageAccess({ playerId, garageId, price = 0, clientKey, requestFingerprint }) {
    if (!clientKey) throw new Error("clientKey is required");
    const opKey = `${playerId}:garage_buy:${clientKey}`;
    const existing = this.vehicleTxIdempotency.get(opKey);
    const player = this.players.get(playerId);
    if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };
    if (existing) {
      if (existing.fingerprint !== requestFingerprint) {
        return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
      }
      return { ...existing.response, idempotentReplay: true, money: player.money };
    }
    let owned = this.playerGarages.get(playerId);
    if (!owned) {
      owned = new Set();
      this.playerGarages.set(playerId, owned);
    }
    if (owned.has(garageId)) {
      return { ok: false, error: "GARAGE_ALREADY_OWNED", money: player.money };
    }
    const cost = Math.max(0, Math.floor(Number(price) || 0));
    if (player.money < cost) return { ok: false, error: "INSUFFICIENT_FUNDS" };
    player.money -= cost;
    recordEconomyStats(player, { deltaMoney: -cost });
    owned.add(garageId);
    const ledgerKey = `garage_buy:${playerId}:${clientKey}`;
    this.ledger.set(ledgerKey, { playerId, deltaMoney: -cost, reason: "garage_buy", meta: { garageId } });
    const response = { ok: true, idempotentReplay: false, garageId, money: player.money };
    this.vehicleTxIdempotency.set(opKey, { fingerprint: requestFingerprint, response });
    return response;
  },

  async buyVehicle({
    playerId,
    modelId,
    price, expectedCash,
    paint = null,
    garageId,
    garageConfig,
    clientKey,
    requestFingerprint,
  }) {
    if (!clientKey) throw new Error("clientKey is required");
    const opKey = `${playerId}:vehicle_buy:${clientKey}`;
    const existing = this.vehicleTxIdempotency.get(opKey);
    const player = this.players.get(playerId);
    if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };
    if (existing) {
      if (existing.fingerprint !== requestFingerprint) {
        return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
      }
      const v = this.ownedVehicles.get(existing.response.vehicle?.id);
      return {
        ok: true,
        idempotentReplay: true,
        vehicle: toPublicVehicle(v) || existing.response.vehicle,
        money: player.money,
      };
    }

    if(expectedCash!==undefined && (!Number.isSafeInteger(expectedCash)||expectedCash!==price))
      return {ok:false,error:"PRICE_CHANGED"};
    const kind = getVehicleKind(modelId);
    if (garageConfig && !canGarageStoreKind(garageConfig, kind)) {
      return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind };
    }
    if (garageConfig && Number.isFinite(garageConfig.capacity)) {
      let count = 0;
      for (const v of this.ownedVehicles.values()) {
        if (v.ownerId === playerId && v.garageId === garageId) count++;
      }
      if (count >= garageConfig.capacity) {
        return { ok: false, error: "GARAGE_FULL", capacity: garageConfig.capacity };
      }
    }

    const cost = Math.max(0, Math.floor(Number(price) || 0));
    if (player.money < cost) return { ok: false, error: "INSUFFICIENT_FUNDS" };

    player.money -= cost;
    recordEconomyStats(player, { deltaMoney: -cost, carsBought: 1 });
    const now = new Date().toISOString();
    const vehicle = {
      id: globalThis.crypto.randomUUID(),
      ownerId: playerId,
      modelId,
      kind,
      paint: paint || null,
      upgrades: {},
      garageId: garageId || null,
      status: "stored",
      activeSessionId: null,
      activeRoomId: null,
      activeServerId: null,
      createdAt: now,
      updatedAt: now,
    };
    this.ownedVehicles.set(vehicle.id, vehicle);
    const ledgerKey = `vehicle_buy:${playerId}:${clientKey}`;
    this.ledger.set(ledgerKey, {
      playerId,
      deltaMoney: -cost,
      reason: "vehicle_buy",
      meta: { vehicleId: vehicle.id, modelId, garageId },
    });
    const pub = toPublicVehicle(vehicle);
    const response = { ok: true, idempotentReplay: false, vehicle: pub, money: player.money };
    this.vehicleTxIdempotency.set(opKey, { fingerprint: requestFingerprint, response });
    return response;
  },

  async installOwnedUpgrade({
    playerId,
    vehicleId,
    price = 0,
    upgrade,
    clientKey,
    requestFingerprint,
  }) {
    if (!clientKey) throw new Error("clientKey is required");
    const opKey = `${playerId}:vehicle_upgrade:${clientKey}`;
    const existing = this.vehicleTxIdempotency.get(opKey);
    const player = this.players.get(playerId);
    if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };
    if (existing) {
      if (existing.fingerprint !== requestFingerprint) {
        return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
      }
      const v = this.ownedVehicles.get(vehicleId);
      return {
        ok: true,
        idempotentReplay: true,
        vehicle: toPublicVehicle(v) || existing.response.vehicle,
        money: player.money,
      };
    }

    const vehicle = this.ownedVehicles.get(vehicleId);
    if (!vehicle || vehicle.ownerId !== playerId) return { ok: false, error: "VEHICLE_NOT_FOUND" };
    if (upgrade?.slot && vehicle.upgrades?.[upgrade.slot] === upgrade.id) {
      return { ok: false, error: "UPGRADE_ALREADY_INSTALLED" };
    }
    const cost = Math.max(0, Math.floor(Number(price) || 0));
    if (player.money < cost) return { ok: false, error: "INSUFFICIENT_FUNDS" };

    player.money -= cost;
    recordEconomyStats(player, { deltaMoney: -cost });
    if (upgrade?.slot && upgrade?.id) {
      vehicle.upgrades = { ...(vehicle.upgrades || {}), [upgrade.slot]: upgrade.id };
    }
    vehicle.updatedAt = new Date().toISOString();
    const ledgerKey = `vehicle_upgrade:${playerId}:${clientKey}`;
    this.ledger.set(ledgerKey, {
      playerId,
      deltaMoney: -cost,
      reason: "vehicle_upgrade",
      meta: { vehicleId, upgrade },
    });
    const pub = toPublicVehicle(vehicle);
    const response = { ok: true, idempotentReplay: false, vehicle: pub, money: player.money };
    this.vehicleTxIdempotency.set(opKey, { fingerprint: requestFingerprint, response });
    return response;
  },

  async applyOwnedResprayTx({
    playerId,
    vehicleId,
    price,
    color,
    finish = "stock",
    paintId = null,
    idempotencyKey,
    netId = null,
  }) {
    if (!idempotencyKey) throw new Error("idempotencyKey is required");
    const player = this.players.get(playerId);
    if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };
    const existing = this.ledger.get(idempotencyKey);
    const vehicle = this.ownedVehicles.get(vehicleId);
    if (existing) {
      if (existing.playerId !== playerId) return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
      return {
        ok: true,
        idempotentReplay: true,
        money: player.money,
        vehicle: toPublicVehicle(vehicle),
      };
    }
    if (!vehicle || vehicle.ownerId !== playerId) {
      return { ok: false, error: "VEHICLE_NOT_FOUND" };
    }
    const cost = Math.max(0, Math.floor(Number(price) || 0));
    if (player.money < cost) return { ok: false, error: "INSUFFICIENT_FUNDS" };
    player.money -= cost;
    recordEconomyStats(player, { deltaMoney: -cost, resprays: 1 });
    vehicle.paint = color;
    vehicle.upgrades = withResprayFinish(vehicle.upgrades, finish);
    vehicle.updatedAt = new Date().toISOString();
    this.ledger.set(idempotencyKey, {
      playerId,
      deltaMoney: -cost,
      reason: "pay_n_spray",
      meta: { color, finish, price: cost, paintId, vehicleId: netId, ownedVehicleId: vehicleId },
    });
    return {
      ok: true,
      idempotentReplay: false,
      statsCommitted: true,
      money: player.money,
      vehicle: toPublicVehicle(vehicle),
    };
  },

  async checkoutOwnedVehicle({
    playerId,
    vehicleId,
    garageId,
    connectionId,
    roomId,
    serverInstanceId,
    staleTtlSeconds = 15,
  }) {
    const vehicle = this.ownedVehicles.get(vehicleId);
    if (!vehicle || vehicle.ownerId !== playerId) return { ok: false, error: "VEHICLE_NOT_FOUND" };
    if (vehicle.garageId && vehicle.garageId !== garageId) {
      return { ok: false, error: "WRONG_GARAGE", storedGarageId: vehicle.garageId };
    }
    if (vehicle.status === "spawned") {
      const cutoff = Date.now() - Math.max(1, Number(staleTtlSeconds) || 15) * 1000;
      const hb = vehicle.activeServerId ? this.serverInstances.get(vehicle.activeServerId) : null;
      if (hb && hb >= cutoff) {
        return { ok: false, error: "VEHICLE_ALREADY_SPAWNED" };
      }
    }
    vehicle.status = "spawned";
    vehicle.activeSessionId = connectionId;
    vehicle.activeRoomId = roomId;
    vehicle.activeServerId = serverInstanceId;
    vehicle.updatedAt = new Date().toISOString();
    return { ok: true, vehicle: toPublicVehicle(vehicle) };
  },

  async rollbackCheckout({ playerId, vehicleId, connectionId, roomId, serverInstanceId }) {
    const vehicle = this.ownedVehicles.get(vehicleId);
    if (!vehicle || vehicle.ownerId !== playerId) return false;
    if (
      vehicle.status === "spawned" &&
      vehicle.activeSessionId === connectionId &&
      vehicle.activeRoomId === roomId &&
      vehicle.activeServerId === serverInstanceId
    ) {
      vehicle.status = "stored";
      vehicle.activeSessionId = null;
      vehicle.activeRoomId = null;
      vehicle.activeServerId = null;
      vehicle.updatedAt = new Date().toISOString();
      return true;
    }
    return false;
  },

  async storeOwnedVehicle({
    playerId,
    vehicleId,
    garageId,
    garageConfig,
    connectionId,
    roomId,
    serverInstanceId,
  }) {
    const vehicle = this.ownedVehicles.get(vehicleId);
    if (!vehicle || vehicle.ownerId !== playerId) return { ok: false, error: "VEHICLE_NOT_FOUND" };
    if (
      vehicle.status !== "spawned" ||
      vehicle.activeSessionId !== connectionId ||
      vehicle.activeRoomId !== roomId ||
      vehicle.activeServerId !== serverInstanceId
    ) {
      return { ok: false, error: "VEHICLE_NOT_ACTIVE_HERE" };
    }
    if (garageConfig && !canGarageStoreSavedVehicle(garageConfig, vehicle.modelId, vehicle.kind)) {
      return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind: vehicle.kind };
    }
    if (garageConfig && Number.isFinite(garageConfig.capacity)) {
      let count = 0;
      for (const v of this.ownedVehicles.values()) {
        if (v.ownerId === playerId && v.garageId === garageId && v.id !== vehicleId) {
          count++;
        }
      }
      if (count >= garageConfig.capacity) {
        return { ok: false, error: "GARAGE_FULL", capacity: garageConfig.capacity };
      }
    }
    vehicle.status = "stored";
    vehicle.garageId = garageId;
    vehicle.activeSessionId = null;
    vehicle.activeRoomId = null;
    vehicle.activeServerId = null;
    vehicle.updatedAt = new Date().toISOString();
    return { ok: true, vehicle: toPublicVehicle(vehicle) };
  },

  async claimAndStoreVehicle({
    playerId,
    modelId,
    paint = null,
    garageId,
    garageConfig,
  }) {
    if (!this.players.has(playerId)) return { ok: false, error: "PLAYER_NOT_FOUND" };
    const kind = getVehicleKind(modelId);
    if (garageConfig && !canGarageStoreSavedVehicle(garageConfig, modelId, kind)) {
      return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind };
    }
    if (garageConfig && Number.isFinite(garageConfig.capacity)) {
      let count = 0;
      for (const v of this.ownedVehicles.values()) {
        if (v.ownerId === playerId && v.garageId === garageId) count++;
      }
      if (count >= garageConfig.capacity) {
        return { ok: false, error: "GARAGE_FULL", capacity: garageConfig.capacity };
      }
    }
    const now = new Date().toISOString();
    const vehicle = {
      id: newId(),
      ownerId: playerId,
      modelId,
      kind,
      paint,
      upgrades: {},
      garageId,
      status: "stored",
      acquisitionType: "garage_park",
      activeSessionId: null,
      activeRoomId: null,
      activeServerId: null,
      createdAt: now,
      updatedAt: now,
    };
    this.ownedVehicles.set(vehicle.id, vehicle);
    return { ok: true, vehicle: toPublicVehicle(vehicle) };
  },

  async releaseConnectionVehicles({ playerId, connectionId, roomId, serverInstanceId }) {
    const now = new Date().toISOString();
    const releasedIds = [];
    for (const v of this.ownedVehicles.values()) {
      if (
        v.status === "spawned" &&
        v.ownerId === playerId &&
        v.activeSessionId === connectionId &&
        v.activeRoomId === roomId &&
        v.activeServerId === serverInstanceId
      ) {
        v.status = "stored";
        v.activeSessionId = null;
        v.activeRoomId = null;
        v.activeServerId = null;
        v.updatedAt = now;
        releasedIds.push(v.id);
      }
    }
    return releasedIds;
  },

  // Internal helper for inspecting active records in unit tests without leaking via public APIs.
  _debugGetInternalVehicle(vehicleId) {
    return cloneInternalVehicle(this.ownedVehicles.get(vehicleId));
  },
};

