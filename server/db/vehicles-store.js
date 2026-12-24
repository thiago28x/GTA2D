import { prepareBuild } from "./customs.js";
import { withResprayFinish } from "../../shared/respray-paints.js";
import crypto from "crypto";
import { canGarageStoreKind, canGarageStoreSavedVehicle, getVehicleKind } from "../../shared/vehicle-ownership.js";

function parseJsonObj(val) {
  if (!val) return {};
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof val === "object" && !Array.isArray(val) ? val : {};
}

import { toPublicVehicle, memoryVehicleMethods } from "../../shared/memory-vehicles.js";
export { toPublicVehicle, memoryVehicleMethods };

function rowToPublicVehicle(row) {
  if (!row) return null;
  const cust = parseJsonObj(row.customization);
  const upgrades = cust.upgrades && typeof cust.upgrades === "object" ? cust.upgrades : cust;
  return {
    id: String(row.id),
    ownerId: row.owner_player_id,
    modelId: row.vehicle_model,
    kind: row.kind || getVehicleKind(row.vehicle_model),
    acquisitionType: row.acquisition_type ?? null,
    paint: row.color_hex ?? null,
    upgrades: { ...upgrades },
    parts: cust.parts || {},
    garageId: row.garage_id ?? null,
    status: row.status === "active" ? "spawned" : (row.status || "stored"),
    createdAt: row.acquired_at instanceof Date ? row.acquired_at.toISOString() : String(row.acquired_at || ""),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at || ""),
  };
}

export const pgVehicleMethods = {
  async touchServerInstance(serverId) {
    if (!serverId) return;
    await this.sql`
      INSERT INTO server_instances (server_id, last_heartbeat)
      VALUES (${serverId}, NOW())
      ON CONFLICT (server_id) DO UPDATE SET last_heartbeat = NOW()
    `;
  },

  async unregisterServerInstance(serverId) {
    if (!serverId) return;
    await this.sql.begin(async (tx) => {
      await tx`
        UPDATE owned_vehicles
        SET status = 'stored', active_session_id = NULL, active_room_id = NULL, active_server_id = NULL, updated_at = NOW()
        WHERE status = 'active' AND active_server_id = ${serverId}
      `;
      await tx`DELETE FROM server_instances WHERE server_id = ${serverId}`;
    });
  },

  async reclaimStaleServerVehicles(ttlSeconds = 15) {
    const ttl = Math.max(1, Math.floor(Number(ttlSeconds) || 15));
    const rows = await this.sql`
      UPDATE owned_vehicles
      SET status = 'stored', active_session_id = NULL, active_room_id = NULL, active_server_id = NULL, updated_at = NOW()
      WHERE status = 'active'
        AND (
          active_server_id IS NULL
          OR active_server_id NOT IN (
            SELECT server_id FROM server_instances
            WHERE last_heartbeat >= NOW() - (${ttl} * INTERVAL '1 second')
          )
        )
      RETURNING id
    `;
    return rows.length;
  },

  // Only release the existing reservation. Never change the garage, paint,
  // customization or owner, or take a checkout held by a live peer.
  async returnToReservedSlot({ playerId, vehicleId, serverInstanceId }) {
    const [row] = await this.sql`
      UPDATE owned_vehicles AS v
      SET status = 'stored', active_session_id = NULL, active_room_id = NULL,
          active_server_id = NULL, updated_at = NOW()
      WHERE v.id = ${vehicleId}::uuid AND v.owner_player_id = ${playerId}
        AND v.status = 'active'
        AND (v.active_server_id = ${serverInstanceId} OR NOT EXISTS (
          SELECT 1 FROM server_instances s WHERE s.server_id = v.active_server_id
            AND s.last_heartbeat >= NOW() - INTERVAL '15 seconds'
        ))
      RETURNING v.*
    `;
    return rowToPublicVehicle(row);
  },

  async listOwnedVehicles(playerId) {
    const rows = await this.sql`
      SELECT id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
      FROM owned_vehicles
      WHERE owner_player_id = ${playerId}
      ORDER BY acquired_at ASC
    `;
    return rows.map(rowToPublicVehicle);
  },

  async getOwnedVehicle(vehicleId) {
    if(typeof vehicleId!=="string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(vehicleId))return null;
    const rows = await this.sql`
      SELECT id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
      FROM owned_vehicles
      WHERE id = ${vehicleId}::uuid
    `;
    return rowToPublicVehicle(rows[0]);
  },

  async listPlayerGarages(playerId) {
    const rows = await this.sql`SELECT garage_id FROM player_garages WHERE player_id = ${playerId}`;
    return rows.map((r) => r.garage_id);
  },

  async listGaragePropertyDeeds(playerId) {
    return this.sql`SELECT p.property_definition_id AS id, p.housing_garage_id AS garage_id, p.garage_capacity AS capacity
      FROM owned_properties p JOIN player_garages g ON g.player_id=p.owner_player_id AND g.garage_id=p.housing_garage_id
      WHERE p.owner_player_id=${playerId} AND p.housing_source IS NOT NULL`;
  },

  async getAccessibleGarageConfig(playerId, garageId, garageConfig) {
    if (garageConfig?.propertyId) {
      const [row] = await this.sql`SELECT p.garage_capacity AS capacity FROM player_garages g
        JOIN owned_properties p ON p.owner_player_id = g.player_id AND p.housing_garage_id = g.garage_id
        WHERE g.player_id = ${playerId} AND g.garage_id = ${garageId}
          AND p.property_definition_id = ${garageConfig.propertyId} AND p.housing_source IS NOT NULL
        LIMIT 1`;
      return row ? { ...garageConfig, capacity: Number(row.capacity) } : null;
    }
    if (!garageConfig.buyable) return garageConfig;
    const rows = await this.sql`
      SELECT 1 FROM player_garages WHERE player_id = ${playerId} AND garage_id = ${garageId}
    `;
    return rows.length ? garageConfig : null;
  },

  async buyGarageAccess({ playerId, garageId, price = 0, clientKey, requestFingerprint }) {
    if (!clientKey) throw new Error("clientKey is required");
    const cost = Math.max(0, Math.floor(Number(price) || 0));
    const ledgerKey = `garage_buy:${playerId}:${clientKey}`;
    return this.sql.begin(async (tx) => {
      const [player] = await tx`SELECT money FROM players WHERE id = ${playerId} FOR UPDATE`;
      if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };

      const existing = await tx`
        SELECT request_fingerprint, response_json FROM vehicle_tx_idempotency
        WHERE player_id = ${playerId} AND operation = 'garage_buy' AND client_key = ${clientKey}
      `;
      if (existing.length > 0) {
        if (existing[0].request_fingerprint !== requestFingerprint) {
          return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
        }
        const saved = parseJsonObj(existing[0].response_json);
        return { ...saved, idempotentReplay: true, money: Number(player.money) };
      }

      const already = await tx`SELECT 1 FROM player_garages WHERE player_id = ${playerId} AND garage_id = ${garageId}`;
      if (already.length > 0) {
        return { ok: false, error: "GARAGE_ALREADY_OWNED", money: Number(player.money) };
      }
      if (Number(player.money) < cost) return { ok: false, error: "INSUFFICIENT_FUNDS" };

      const nextMoney = Number(player.money) - cost;
      await tx`UPDATE players SET money = ${nextMoney},
        stats = stats || jsonb_build_object('cashSpent',COALESCE((stats->>'cashSpent')::bigint,0)+${cost}),
        updated_at = NOW() WHERE id = ${playerId}`;
      await tx`INSERT INTO player_garages (player_id, garage_id) VALUES (${playerId}, ${garageId})`;
      await tx`
        INSERT INTO economy_ledger (idempotency_key, player_id, delta_money, reason, meta)
        VALUES (${ledgerKey}, ${playerId}, ${-cost}, 'garage_buy', ${JSON.stringify({ garageId })}::jsonb)
      `;
      const response = { ok: true, idempotentReplay: false, garageId, money: nextMoney };
      await tx`
        INSERT INTO vehicle_tx_idempotency (player_id, operation, client_key, request_fingerprint, response_json)
        VALUES (${playerId}, 'garage_buy', ${clientKey}, ${requestFingerprint}, ${JSON.stringify(response)}::jsonb)
      `;
      return response;
    });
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
    const cost = Math.max(0, Math.floor(Number(price) || 0));
    const kind = getVehicleKind(modelId);
    const ledgerKey = `vehicle_buy:${playerId}:${clientKey}`;
    return this.sql.begin(async (tx) => {
      const [player] = await tx`SELECT money FROM players WHERE id = ${playerId} FOR UPDATE`;
      if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };

      const existing = await tx`
        SELECT request_fingerprint, response_json FROM vehicle_tx_idempotency
        WHERE player_id = ${playerId} AND operation = 'vehicle_buy' AND client_key = ${clientKey}
      `;
      if (existing.length > 0) {
        if (existing[0].request_fingerprint !== requestFingerprint) {
          return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
        }
        const saved = parseJsonObj(existing[0].response_json);
        const [v] = saved?.vehicle?.id
          ? await tx`
              SELECT id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
              FROM owned_vehicles WHERE id = ${saved.vehicle.id}::uuid
            `
          : [];
        return {
          ok: true,
          idempotentReplay: true,
          vehicle: rowToPublicVehicle(v) || saved.vehicle,
          money: Number(player.money),
        };
      }

      if(expectedCash!==undefined && (!Number.isSafeInteger(expectedCash)||expectedCash!==cost))
        return {ok:false,error:"PRICE_CHANGED"};
      if (garageConfig && !canGarageStoreKind(garageConfig, kind)) {
        return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind };
      }
      if (garageConfig && Number.isFinite(garageConfig.capacity)) {
        const [{ count }] = await tx`
          SELECT COUNT(*)::int AS count FROM owned_vehicles
          WHERE owner_player_id = ${playerId} AND garage_id = ${garageId}
        `;
        if (count >= garageConfig.capacity) {
          return { ok: false, error: "GARAGE_FULL", capacity: garageConfig.capacity };
        }
      }

      if (Number(player.money) < cost) return { ok: false, error: "INSUFFICIENT_FUNDS" };
      const nextMoney = Number(player.money) - cost;
      const vehicleId = crypto.randomUUID();
      await tx`UPDATE players SET money = ${nextMoney},
        stats = stats || jsonb_build_object('cashSpent',COALESCE((stats->>'cashSpent')::bigint,0)+${cost})
        || jsonb_build_object('carsBought',COALESCE((stats->>'carsBought')::bigint,0)+1),
        updated_at = NOW() WHERE id = ${playerId}`;
      const [inserted] = await tx`
        INSERT INTO owned_vehicles (id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type)
        VALUES (${vehicleId}::uuid, ${playerId}, ${modelId}, ${kind}, ${paint}, '{}'::jsonb, ${garageId}, 'stored', 'dealership')
        RETURNING id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
      `;
      await tx`
        INSERT INTO economy_ledger (idempotency_key, player_id, delta_money, reason, meta)
        VALUES (${ledgerKey}, ${playerId}, ${-cost}, 'vehicle_buy', ${JSON.stringify({ vehicleId, modelId, garageId })}::jsonb)
      `;
      const response = { ok: true, idempotentReplay: false, vehicle: rowToPublicVehicle(inserted), money: nextMoney };
      await tx`
        INSERT INTO vehicle_tx_idempotency (player_id, operation, client_key, request_fingerprint, response_json)
        VALUES (${playerId}, 'vehicle_buy', ${clientKey}, ${requestFingerprint}, ${JSON.stringify(response)}::jsonb)
      `;
      return response;
    });
  },

  async installOwnedUpgrade({
    playerId,
    vehicleId,
    price = 0,
    upgrade, build, expectedCash,
    clientKey,
    requestFingerprint,
  }) {
    if (!clientKey) throw new Error("clientKey is required");
    let cost = Math.max(0, Math.floor(Number(price) || 0));
    const ledgerKey = `vehicle_upgrade:${playerId}:${clientKey}`;
    return this.sql.begin(async (tx) => {
      const [player] = await tx`SELECT money FROM players WHERE id = ${playerId} FOR UPDATE`;
      if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };

      const existing = await tx`
        SELECT request_fingerprint, response_json FROM vehicle_tx_idempotency
        WHERE player_id = ${playerId} AND operation = 'vehicle_upgrade' AND client_key = ${clientKey}
      `;
      if (existing.length > 0) {
        if (existing[0].request_fingerprint !== requestFingerprint) {
          return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
        }
        const [v] = await tx`
          SELECT id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
          FROM owned_vehicles WHERE id = ${vehicleId}::uuid AND owner_player_id = ${playerId}
        `;
        const saved = parseJsonObj(existing[0].response_json);
        return {
          ok: true,
          idempotentReplay: true,
          vehicle: rowToPublicVehicle(v) || saved.vehicle,
          money: Number(player.money),
        };
      }

      const [vehicle] = await tx`
        SELECT * FROM owned_vehicles WHERE id = ${vehicleId}::uuid AND owner_player_id = ${playerId} FOR UPDATE
      `;
      if (!vehicle) return { ok: false, error: "VEHICLE_NOT_FOUND" };
      if (["seasonal","showroom"].includes(vehicle.acquisition_type) && !vehicle.garage_id) return {ok:false,error:"GARAGE_CLAIM_REQUIRED"};

      let prepared;
      if (build) {
        prepared = await prepareBuild(tx,rowToPublicVehicle(vehicle),build);
        if (prepared.error) return {ok:false,error:prepared.error};
        if (prepared.total !== expectedCash) return {ok:false,error:"PRICE_CHANGED"};
        cost = prepared.total;
      }
      const prevCust = parseJsonObj(vehicle.customization);
      const nextUpgrades = { ...(prevCust.upgrades || prevCust) };
      if (upgrade?.slot && nextUpgrades[upgrade.slot] === upgrade.id) {
        return { ok: false, error: "UPGRADE_ALREADY_INSTALLED" };
      }
      if (Number(player.money) < cost) return { ok: false, error: "INSUFFICIENT_FUNDS" };

      const nextMoney = Number(player.money) - cost;
      if (upgrade?.slot && upgrade?.id) nextUpgrades[upgrade.slot] = upgrade.id;
      if (upgrade && nextUpgrades.build) {
        nextUpgrades.build.options[upgrade.slot] = upgrade.id.split(":")[1];
      }
      const customization = prepared?.customization ?? (prevCust.upgrades
        ? {...prevCust,upgrades:nextUpgrades} : nextUpgrades);
      await tx`UPDATE players SET money = ${nextMoney},
        stats = stats || jsonb_build_object('cashSpent',COALESCE((stats->>'cashSpent')::bigint,0)+${cost}),
        updated_at = NOW() WHERE id = ${playerId}`;
      const [updated] = await tx`
        UPDATE owned_vehicles
        SET customization = ${JSON.stringify(customization)}::jsonb, color_hex = ${prepared?.color ?? vehicle.color_hex}, updated_at = NOW()
        WHERE id = ${vehicleId}::uuid
        RETURNING id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
      `;
      await tx`
        INSERT INTO economy_ledger (idempotency_key, player_id, delta_money, reason, meta)
        VALUES (${ledgerKey}, ${playerId}, ${-cost}, 'vehicle_upgrade', ${JSON.stringify({ vehicleId, upgrade })}::jsonb)
      `;
      const response = { ok: true, idempotentReplay: false, vehicle: rowToPublicVehicle(updated), money: nextMoney };
      await tx`
        INSERT INTO vehicle_tx_idempotency (player_id, operation, client_key, request_fingerprint, response_json)
        VALUES (${playerId}, 'vehicle_upgrade', ${clientKey}, ${requestFingerprint}, ${JSON.stringify(response)}::jsonb)
      `;
      return response;
    });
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
    const cost = Math.max(0, Math.floor(Number(price) || 0));
    return this.sql.begin(async (tx) => {
      const [player] = await tx`SELECT money FROM players WHERE id = ${playerId} FOR UPDATE`;
      if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };

      const existing = await tx`
        SELECT player_id FROM economy_ledger WHERE idempotency_key = ${idempotencyKey}
      `;
      const [vehicle] = await tx`
        SELECT * FROM owned_vehicles WHERE id = ${vehicleId}::uuid AND owner_player_id = ${playerId} FOR UPDATE
      `;
      if (existing.length > 0) {
        if (existing[0].player_id !== playerId) return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
        return {
          ok: true,
          idempotentReplay: true,
          money: Number(player.money),
          vehicle: rowToPublicVehicle(vehicle),
        };
      }
      if (!vehicle) return { ok: false, error: "VEHICLE_NOT_FOUND" };
      if (["seasonal","showroom"].includes(vehicle.acquisition_type) && !vehicle.garage_id) return {ok:false,error:"GARAGE_CLAIM_REQUIRED"};
      if (Number(player.money) < cost) return { ok: false, error: "INSUFFICIENT_FUNDS" };

      const nextMoney = Number(player.money) - cost;
      const oldCustomization = parseJsonObj(vehicle.customization);
      const upgrades = withResprayFinish(rowToPublicVehicle(vehicle).upgrades, finish);
      const customization = oldCustomization.upgrades && typeof oldCustomization.upgrades === "object"
        ? { ...oldCustomization, upgrades } : upgrades;
      await tx`UPDATE players SET money = ${nextMoney},
        stats = stats || jsonb_build_object('cashSpent',COALESCE((stats->>'cashSpent')::bigint,0)+${cost})
        || jsonb_build_object('resprays',COALESCE((stats->>'resprays')::bigint,0)+1),
        updated_at = NOW() WHERE id = ${playerId}`;
      const [updated] = await tx`
        UPDATE owned_vehicles
        SET color_hex = ${color}, customization = ${JSON.stringify(customization)}::jsonb,
            updated_at = NOW()
        WHERE id = ${vehicleId}::uuid
        RETURNING id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
      `;
      await tx`
        INSERT INTO economy_ledger (idempotency_key, player_id, delta_money, reason, meta)
        VALUES (${idempotencyKey}, ${playerId}, ${-cost}, 'pay_n_spray', ${JSON.stringify({ color, finish, price: cost, paintId, vehicleId: netId, ownedVehicleId: vehicleId })}::jsonb)
      `;
      return {
        ok: true,
        idempotentReplay: false,
        statsCommitted: true,
        money: nextMoney,
        vehicle: rowToPublicVehicle(updated),
      };
    });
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
    const ttl = Math.max(1, Math.floor(Number(staleTtlSeconds) || 15));
    return this.sql.begin(async (tx) => {
      const [vehicle] = await tx`
        SELECT * FROM owned_vehicles WHERE id = ${vehicleId}::uuid AND owner_player_id = ${playerId} FOR UPDATE
      `;
      if (!vehicle) return { ok: false, error: "VEHICLE_NOT_FOUND" };
      if (["seasonal","showroom"].includes(vehicle.acquisition_type) && !vehicle.garage_id) return {ok:false,error:"GARAGE_CLAIM_REQUIRED"};
      if (vehicle.garage_id && vehicle.garage_id !== garageId) {
        return { ok: false, error: "WRONG_GARAGE", storedGarageId: vehicle.garage_id };
      }
      if (vehicle.status === "active") {
        const alive = vehicle.active_server_id
          ? await tx`
              SELECT 1 FROM server_instances
              WHERE server_id = ${vehicle.active_server_id}
                AND last_heartbeat >= NOW() - (${ttl} * INTERVAL '1 second')
            `
          : [];
        if (alive.length > 0) {
          return { ok: false, error: "VEHICLE_ALREADY_SPAWNED" };
        }
      }
      const [updated] = await tx`
        UPDATE owned_vehicles
        SET status = 'active', active_session_id = ${connectionId}, active_room_id = ${roomId}, active_server_id = ${serverInstanceId}, updated_at = NOW()
        WHERE id = ${vehicleId}::uuid
        RETURNING id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
      `;
      return { ok: true, vehicle: rowToPublicVehicle(updated) };
    });
  },

  async rollbackCheckout({ playerId, vehicleId, connectionId, roomId, serverInstanceId }) {
    const rows = await this.sql`
      UPDATE owned_vehicles
      SET status = 'stored', active_session_id = NULL, active_room_id = NULL, active_server_id = NULL, updated_at = NOW()
      WHERE id = ${vehicleId}::uuid
        AND owner_player_id = ${playerId}
        AND status = 'active'
        AND active_session_id = ${connectionId}
        AND active_room_id = ${roomId}
        AND active_server_id = ${serverInstanceId}
      RETURNING id
    `;
    return rows.length > 0;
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
    return this.sql.begin(async (tx) => {
      const [player] = await tx`SELECT id FROM players WHERE id = ${playerId} FOR UPDATE`;
      if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };
      const [vehicle] = await tx`
        SELECT * FROM owned_vehicles WHERE id = ${vehicleId}::uuid AND owner_player_id = ${playerId} FOR UPDATE
      `;
      if (!vehicle) return { ok: false, error: "VEHICLE_NOT_FOUND" };
      if (["seasonal","showroom"].includes(vehicle.acquisition_type) && !vehicle.garage_id) return {ok:false,error:"GARAGE_CLAIM_REQUIRED"};
      if (
        vehicle.status !== "active" ||
        vehicle.active_session_id !== connectionId ||
        vehicle.active_room_id !== roomId ||
        vehicle.active_server_id !== serverInstanceId
      ) {
        return { ok: false, error: "VEHICLE_NOT_ACTIVE_HERE" };
      }
      const kind = vehicle.kind || getVehicleKind(vehicle.vehicle_model);
      if (garageConfig && !canGarageStoreSavedVehicle(garageConfig, vehicle.vehicle_model, kind)) {
        return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind };
      }
      if (garageConfig && Number.isFinite(garageConfig.capacity)) {
        const [{ count }] = await tx`
          SELECT COUNT(*)::int AS count FROM owned_vehicles
          WHERE owner_player_id = ${playerId} AND garage_id = ${garageId} AND id <> ${vehicleId}::uuid
        `;
        if (count >= garageConfig.capacity) {
          return { ok: false, error: "GARAGE_FULL", capacity: garageConfig.capacity };
        }
      }
      const [updated] = await tx`
        UPDATE owned_vehicles
        SET status = 'stored', garage_id = ${garageId}, active_session_id = NULL, active_room_id = NULL, active_server_id = NULL, updated_at = NOW()
        WHERE id = ${vehicleId}::uuid
        RETURNING id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
      `;
      return { ok: true, vehicle: rowToPublicVehicle(updated) };
    });
  },

  async claimAndStoreVehicle({
    playerId,
    modelId,
    paint = null,
    garageId,
    garageConfig,
  }) {
    const kind = getVehicleKind(modelId);
    return this.sql.begin(async (tx) => {
      const [player] = await tx`SELECT id FROM players WHERE id = ${playerId} FOR UPDATE`;
      if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };
      if (garageConfig && !canGarageStoreSavedVehicle(garageConfig, modelId, kind)) {
        return { ok: false, error: "VEHICLE_KIND_NOT_ALLOWED", kind };
      }
      if (garageConfig && Number.isFinite(garageConfig.capacity)) {
        const [{ count }] = await tx`
          SELECT COUNT(*)::int AS count FROM owned_vehicles
          WHERE owner_player_id = ${playerId} AND garage_id = ${garageId}
        `;
        if (count >= garageConfig.capacity) {
          return { ok: false, error: "GARAGE_FULL", capacity: garageConfig.capacity };
        }
      }
      const vehicleId = crypto.randomUUID();
      const [inserted] = await tx`
        INSERT INTO owned_vehicles (
          id, owner_player_id, vehicle_model, kind, color_hex, customization,
          garage_id, status, acquisition_type, acquisition_reference
        ) VALUES (
          ${vehicleId}::uuid, ${playerId}, ${modelId}, ${kind}, ${paint}, '{}'::jsonb,
          ${garageId}, 'stored', 'garage_park', ${garageId}
        )
        RETURNING id, owner_player_id, vehicle_model, kind, color_hex, customization, garage_id, status, acquisition_type, acquired_at, updated_at
      `;
      return { ok: true, vehicle: rowToPublicVehicle(inserted) };
    });
  },

  async releaseConnectionVehicles({ playerId, connectionId, roomId, serverInstanceId }) {
    const rows = await this.sql`
      UPDATE owned_vehicles
      SET status = 'stored', active_session_id = NULL, active_room_id = NULL, active_server_id = NULL, updated_at = NOW()
      WHERE status = 'active'
        AND owner_player_id = ${playerId}
        AND active_session_id = ${connectionId}
        AND active_room_id = ${roomId}
        AND active_server_id = ${serverInstanceId}
      RETURNING id
    `;
    return rows.map((r) => String(r.id));
  },
};
