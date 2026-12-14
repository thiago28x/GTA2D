import { DEFAULT_REGION_ID } from "../../shared/regions.js";
import { readdirSync, readFileSync } from "fs";
import { resolve } from "path";
import { SQL } from "bun";
import { memoryAccountMethods, pgAccountMethods } from "./accounts-store.js";

class MemoryStore {
  constructor() {
    this.mode = "memory";
    this.players = new Map();
    this.positions = new Map();
    this.inventory = new Map(); // playerId -> Map(itemId -> qty)
    this.ledger = new Map(); // idempotencyKey -> record
    this.missions = new Map(); // playerId -> Map(missionId -> { status, progress })
    this.flags = new Map(); // playerId -> Set(flagKey)
    this._initAccounts();
  }

  async init() {}

  async close() {}

  async loadOrCreatePlayer({ id, username, spawn, vehicleModel, regionId = DEFAULT_REGION_ID }) {
    let player = this.players.get(id);
    if (!player) {
      player = {
        id,
        username,
        money: 500,
        vehicleModel,
        x: spawn.x,
        z: spawn.z,
        heading: spawn.heading,
      };
      this.players.set(id, player);
      this.inventory.set(id, new Map());
      this.missions.set(id, new Map());
    } else if (username) {
      player.username = username;
    }
    return { ...player, ...(this.positions.get(id)?.get(regionId) ?? spawn) };
  }

  async savePlayerCheckpoint(playerId, state) {
    const player = this.players.get(playerId);
    if (!player) return;
    if (!this.positions.has(playerId)) this.positions.set(playerId, new Map());
    this.positions.get(playerId).set(state.regionId ?? DEFAULT_REGION_ID, {
      x: state.x, z: state.z, heading: state.heading,
    });
    player.x = state.x;
    player.z = state.z;
    player.heading = state.heading;
    if (state.vehicleModel) player.vehicleModel = state.vehicleModel;
  }

  async savePlayerCheckpointsBatch(entries = []) {
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      await this.savePlayerCheckpoint(e.playerId, e);
    }
  }

  async getInventory(playerId) {
    const inv = this.inventory.get(playerId);
    if (!inv) return [];
    return Array.from(inv.entries())
      .filter(([, qty]) => qty > 0)
      .map(([itemId, quantity]) => ({ itemId, quantity }));
  }

  async applyEconomyTx({
    playerId,
    idempotencyKey,
    deltaMoney = 0,
    itemId = null,
    deltaQty = 0,
    reason = "tx",
    meta = {},
  }) {
    if (!idempotencyKey) throw new Error("idempotencyKey is required");
    const player = this.players.get(playerId);
    if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };

    const inv = this.inventory.get(playerId) || new Map();
    if (!this.inventory.has(playerId)) this.inventory.set(playerId, inv);

    const existing = this.ledger.get(idempotencyKey);
    if (existing) {
      return {
        ok: true,
        idempotentReplay: true,
        money: player.money,
        itemQuantity: itemId ? (inv.get(itemId) || 0) : null,
      };
    }

    const nextMoney = player.money + deltaMoney;
    if (nextMoney < 0) {
      return { ok: false, error: "INSUFFICIENT_FUNDS" };
    }

    let nextQty = null;
    if (itemId) {
      const curQty = inv.get(itemId) || 0;
      nextQty = curQty + deltaQty;
      if (nextQty < 0) {
        return { ok: false, error: "INSUFFICIENT_ITEMS" };
      }
    }

    player.money = nextMoney;
    if (itemId) {
      if (nextQty === 0) inv.delete(itemId);
      else inv.set(itemId, nextQty);
    }

    this.ledger.set(idempotencyKey, {
      playerId,
      idempotencyKey,
      deltaMoney,
      itemId,
      deltaQty,
      reason,
      meta,
      createdAt: Date.now(),
    });

    return {
      ok: true,
      idempotentReplay: false,
      money: player.money,
      itemQuantity: nextQty,
    };
  }

  async saveMissionProgress(playerId, missionId, status, progress = {}) {
    let map = this.missions.get(playerId);
    if (!map) {
      map = new Map();
      this.missions.set(playerId, map);
    }
    map.set(missionId, { status, progress: { ...progress } });
  }

  async getMissionProgress(playerId) {
    const map = this.missions.get(playerId);
    if (!map) return [];
    return Array.from(map.entries()).map(([missionId, v]) => ({
      missionId,
      status: v.status,
      progress: { ...v.progress },
    }));
  }

  async getPlayerFlags(playerId, prefix = "") {
    const set = this.flags.get(playerId);
    if (!set) return [];
    return [...set].filter((k) => k.startsWith(prefix));
  }

  async setPlayerFlag(playerId, flagKey) {
    let set = this.flags.get(playerId);
    if (!set) {
      set = new Set();
      this.flags.set(playerId, set);
    }
    if (set.has(flagKey)) return { ok: true, alreadySet: true };
    set.add(flagKey);
    return { ok: true, alreadySet: false };
  }
}

class PostgresStore {
  constructor(databaseUrl) {
    this.mode = "postgres";
    this.sql = new SQL(databaseUrl);
  }

  async init() {
    const schemaPath = resolve(import.meta.dir, "schema.sql");
    const ddl = readFileSync(schemaPath, "utf8").replace(/\uFEFF/g, "");
    await this.sql.unsafe(ddl);

    const migrationsDir = resolve(import.meta.dir, "migrations");
    let files = [];
    try {
      files = readdirSync(migrationsDir)
        .filter((f) => f.endsWith(".sql"))
        .sort();
    } catch {
      return;
    }

    for (const file of files) {
      const sql = readFileSync(resolve(migrationsDir, file), "utf8").replace(/\uFEFF/g, "");
      const stripped = sql
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim();
      if (!stripped) continue;
      await this.sql.unsafe(sql);
    }
  }

  async close() {
    await this.sql.close();
  }

  async loadOrCreatePlayer({ id, username, spawn, vehicleModel, regionId = DEFAULT_REGION_ID }) {
    const rows = await this.sql`
      INSERT INTO players (id, username, vehicle_model, pos_x, pos_z, heading)
      VALUES (${id}, ${username}, ${vehicleModel}, ${spawn.x}, ${spawn.z}, ${spawn.heading})
      ON CONFLICT (id) DO UPDATE
        SET username = EXCLUDED.username,
            updated_at = NOW()
      RETURNING id, username, money, vehicle_model, island_positions -> ${regionId}::text AS position, level, avatar, player_mesh, role
    `;
    const r = rows[0];
    return {
      id: r.id,
      username: r.username,
      money: Number(r.money),
      vehicleModel: r.vehicle_model,
      ...(r.position ?? spawn),
      level: Number(r.level),
      avatar: r.avatar,
      playerMesh: r.player_mesh,
      role: r.role,
    };
  }

  async savePlayerCheckpoint(playerId, state) {
    await this.sql`
      UPDATE players
      SET island_positions = island_positions || jsonb_build_object(
            ${state.regionId ?? DEFAULT_REGION_ID}::text,
            jsonb_build_object('x', ${state.x}::float8, 'z', ${state.z}::float8, 'heading', ${state.heading}::float8)),
          pos_x = ${state.x},
          pos_z = ${state.z},
          heading = ${state.heading},
          vehicle_model = COALESCE(${state.vehicleModel ?? null}, vehicle_model),
          updated_at = NOW()
      WHERE id = ${playerId}
    `;
  }

  async savePlayerCheckpointsBatch(entries = []) {
    if (!entries.length) return;
    const params = [];
    const tuples = [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const base = i * 5;
      tuples.push(`($${base + 1}::text, $${base + 2}::double precision, $${base + 3}::double precision, $${base + 4}::double precision, $${base + 5}::text)`);
      params.push(e.playerId, e.x, e.z, e.heading, e.regionId ?? DEFAULT_REGION_ID);
    }
    await this.sql.unsafe(
      `UPDATE players AS p
       SET island_positions = p.island_positions || jsonb_build_object(
             v.region_id, jsonb_build_object('x', v.pos_x, 'z', v.pos_z, 'heading', v.heading)),
           pos_x = v.pos_x, pos_z = v.pos_z, heading = v.heading, updated_at = NOW()
       FROM (VALUES ${tuples.join(",")}) AS v(id, pos_x, pos_z, heading, region_id)
       WHERE p.id = v.id`,
      params
    );
  }

  async getInventory(playerId) {
    const rows = await this.sql`
      SELECT item_id, quantity
      FROM inventory_items
      WHERE player_id = ${playerId} AND quantity > 0
      ORDER BY item_id
    `;
    return rows.map((r) => ({ itemId: r.item_id, quantity: Number(r.quantity) }));
  }

  async applyEconomyTx({
    playerId,
    idempotencyKey,
    deltaMoney = 0,
    itemId = null,
    deltaQty = 0,
    reason = "tx",
    meta = {},
  }) {
    if (!idempotencyKey) throw new Error("idempotencyKey is required");

    return await this.sql.begin(async (tx) => {
      const playerRows = await tx`
        SELECT money FROM players WHERE id = ${playerId} FOR UPDATE
      `;
      if (playerRows.length === 0) {
        return { ok: false, error: "PLAYER_NOT_FOUND" };
      }

      const curMoney = Number(playerRows[0].money);
      const existing = await tx`
        SELECT id FROM economy_ledger WHERE idempotency_key = ${idempotencyKey} LIMIT 1
      `;

      if (existing.length > 0) {
        let itemQuantity = null;
        if (itemId) {
          const itemRows = await tx`
            SELECT quantity FROM inventory_items WHERE player_id = ${playerId} AND item_id = ${itemId}
          `;
          itemQuantity = itemRows.length ? Number(itemRows[0].quantity) : 0;
        }
        return { ok: true, idempotentReplay: true, money: curMoney, itemQuantity };
      }

      const nextMoney = curMoney + deltaMoney;
      if (nextMoney < 0) {
        return { ok: false, error: "INSUFFICIENT_FUNDS" };
      }

      let nextQty = null;
      if (itemId) {
        const itemRows = await tx`
          SELECT quantity FROM inventory_items
          WHERE player_id = ${playerId} AND item_id = ${itemId}
          FOR UPDATE
        `;
        const curQty = itemRows.length ? Number(itemRows[0].quantity) : 0;
        nextQty = curQty + deltaQty;
        if (nextQty < 0) {
          return { ok: false, error: "INSUFFICIENT_ITEMS" };
        }
        await tx`
          INSERT INTO inventory_items (player_id, item_id, quantity, updated_at)
          VALUES (${playerId}, ${itemId}, ${nextQty}, NOW())
          ON CONFLICT (player_id, item_id) DO UPDATE
            SET quantity = ${nextQty}, updated_at = NOW()
        `;
      }

      await tx`
        UPDATE players SET money = ${nextMoney}, updated_at = NOW() WHERE id = ${playerId}
      `;

      await tx`
        INSERT INTO economy_ledger (player_id, idempotency_key, delta_money, item_id, delta_qty, reason, meta)
        VALUES (${playerId}, ${idempotencyKey}, ${deltaMoney}, ${itemId}, ${deltaQty}, ${reason}, ${JSON.stringify(meta)})
      `;

      return {
        ok: true,
        idempotentReplay: false,
        money: nextMoney,
        itemQuantity: nextQty,
      };
    });
  }

  async saveMissionProgress(playerId, missionId, status, progress = {}) {
    await this.sql`
      INSERT INTO mission_progress (player_id, mission_id, status, progress, updated_at)
      VALUES (${playerId}, ${missionId}, ${status}, ${JSON.stringify(progress)}, NOW())
      ON CONFLICT (player_id, mission_id) DO UPDATE
        SET status = EXCLUDED.status,
            progress = EXCLUDED.progress,
            updated_at = NOW()
    `;
  }

  async getMissionProgress(playerId) {
    const rows = await this.sql`
      SELECT mission_id, status, progress
      FROM mission_progress
      WHERE player_id = ${playerId}
    `;
    return rows.map((r) => ({
      missionId: r.mission_id,
      status: r.status,
      progress: typeof r.progress === "string" ? JSON.parse(r.progress) : r.progress,
    }));
  }

  async getPlayerFlags(playerId, prefix = "") {
    const rows = await this.sql`
      SELECT flag_key FROM player_flags
      WHERE player_id = ${playerId} AND flag_key LIKE ${prefix + "%"}
    `;
    return rows.map((r) => r.flag_key);
  }

  async setPlayerFlag(playerId, flagKey) {
    const rows = await this.sql`
      INSERT INTO player_flags (player_id, flag_key)
      VALUES (${playerId}, ${flagKey})
      ON CONFLICT (player_id, flag_key) DO NOTHING
      RETURNING flag_key
    `;
    return { ok: true, alreadySet: rows.length === 0 };
  }
}

Object.assign(MemoryStore.prototype, memoryAccountMethods);
Object.assign(PostgresStore.prototype, pgAccountMethods);

export function createStore({ databaseUrl = "" } = {}) {
  if (databaseUrl) {
    return new PostgresStore(databaseUrl);
  }
  return new MemoryStore();
}
