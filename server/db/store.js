import {memoryCollectionDeliveryMethods} from "../../shared/memory-collection-delivery.js";
import {pgCollectionDeliveryMethods} from "./collection-delivery-store.js";
import {memoryFridgeMethods} from "../../shared/home-storage.js";
import {pgCompanionWardrobeMethods} from "./companion-wardrobe-store.js";
import {pgFridgeMethods} from "./home-fridge-store.js";
import { collectingGrantAllowed, isCollectingGrantReason, collectingGrantKey } from "../../shared/collecting-bag.js";
import { validEconomyRequest, validWalletBalance, validInventoryQuantity, prepareEconomyMeta } from "../../shared/economy-validation.js";
import { commitSessionCrimeStats } from "../../shared/crime-reward-receipts.js";
import { commitPgCrimeStats } from "./crime-rewards-store.js";
import { economyReceiptDetails } from "../../shared/economy-receipt-details.js";
import { memoryProfileMethods,pgProfileMethods } from "./player-profile-store.js";
import { drainDailyHeat } from "./heat.js";
import { STREET_CASH_DAILY_CAP, STREET_CASH_COOLDOWN_MS, STREET_CASH_WINDOW_MS } from "../../shared/economy-balance.js";
import { DEFAULT_REGION_ID } from "../../shared/regions.js";
import { readdirSync, readFileSync } from "fs";
import { resolve } from "path";
import { SQL } from "bun";
import { memoryAccountMethods, pgAccountMethods } from "./accounts-store.js";
import { memoryAnalyticsMethods, pgAnalyticsMethods } from "./analytics-store.js";
import { memoryDeviceMethods, pgDeviceMethods } from "./device-store.js";
import { memoryFeatureRequestMethods, pgFeatureRequestMethods } from "./feature-requests-store.js";
import { memoryEmailSuppressionMethods, pgEmailSuppressionMethods } from "./email-suppressions-store.js";
import { sessionHousing } from "../../shared/session-housing.js";
import { recordEconomyStats } from "../../shared/player-stats.js";
import { memoryVehicleMethods, pgVehicleMethods } from "./vehicles-store.js";
import { memoryChatMethods, pgChatMethods } from "./chat-store.js";
import { memoryFriendMethods, pgFriendMethods } from "./friends-store.js";
import { memoryCollectibleMethods, pgCollectibleMethods } from "./collectibles-store.js";
import { pgChallengeEscrowMethods } from "./challenge-escrow-store.js";

function cashPickupAllowance(rows, amount, meta, now) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 100 ||
      typeof meta?.pickupId !== "string" || !meta.pickupId || typeof meta?.regionId !== "string" || !meta.regionId) {
    return {ok:false,error:"INVALID_PICKUP"};
  }
  let spent=0, earliest=Infinity, latest=-Infinity;
  for (const row of rows) {
    const at=Number(new Date(row.createdAt));
    if (!Number.isFinite(at) || at <= now-STREET_CASH_WINDOW_MS) continue;
    spent+=Math.max(0,Number(row.deltaMoney)||0);
    earliest=Math.min(earliest,at);
    let prior=row.meta;
    if(typeof prior==="string"){try{prior=JSON.parse(prior);}catch{prior=null;}}
    if (prior?.pickupId === meta.pickupId && (!prior.regionId || prior.regionId === meta.regionId)) latest=Math.max(latest,at);
  }
  if (latest+STREET_CASH_COOLDOWN_MS > now)
    return {ok:false,error:"PICKUP_COOLDOWN",respawnAt:latest+STREET_CASH_COOLDOWN_MS};
  if (spent+amount > STREET_CASH_DAILY_CAP)
    return {ok:false,error:"PICKUP_DAILY_LIMIT",respawnAt:earliest+STREET_CASH_WINDOW_MS};
  return null;
}

class MemoryStore {
  constructor() {
    this.mode = "memory";
    this.players = new Map();
    this.positions = new Map();
    this.inventory = new Map(); // playerId -> Map(itemId -> qty)
    this.ledger = new Map(); // idempotencyKey -> record
    this.missions = new Map(); // playerId -> Map(missionId -> { status, progress })
    this.npcStates = new Map(); // playerId -> Map(npcId -> relationship state)
    this.flags = new Map(); // playerId -> Set(flagKey)
    this._initAccounts();
    this._initAnalytics();
    this._initDevices();
    this._initFeatureRequests();
    this._initEmailSuppressions();
    this._initVehicles();
    this.sessionHousing=sessionHousing({
      getMoney:id=>this.players.get(id)?.money,
      debit:(id,amount,propertyId,key)=>{
        const player=this.players.get(id);
        if(!player || player.money<amount)return false;
        player.money-=amount;
        player.stats ||= {};
        player.stats.cashSpent=(player.stats.cashSpent||0)+amount;
        this.ledger.set("session-house:"+id+":"+key,{playerId:id,deltaMoney:-amount,reason:"property_purchase",meta:{propertyId},createdAt:Date.now()});
        return true;
      },
      used:(id,garageId)=>[...this.ownedVehicles.values()].filter(v=>v.ownerId===id&&v.garageId===garageId).length,
      onDeed:(id,deed)=>{
        if(!this.playerGarages.has(id))this.playerGarages.set(id,new Set());
        this.playerGarages.get(id).add(deed.garageId);
      },
    });
    this._initChat();
    this._initFriends();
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
        level: 1,
        crimePoints: 0,
        crimeCounters: { kills: 0, missions: 0, fares: 0, arrests: 0, escapes: 0, carsStolen: 0 },
        stats: {},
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
    return {
      ...player,
      ...(this.positions.get(id)?.get(regionId) ?? spawn),
      crime: { points: player.crimePoints ?? 0, counters: { ...(player.crimeCounters ?? {}) } },
    };
  }

  async setPlayerMesh(playerId, playerMesh) {
    const player = this.players.get(playerId);
    if (player) player.playerMesh = playerMesh;
  }

  async savePlayerCheckpoint(playerId, state) {
    const player = this.players.get(playerId);
    if (!player) return;
    if (!this.positions.has(playerId)) this.positions.set(playerId, new Map());
    this.positions.get(playerId).set(state.regionId ?? DEFAULT_REGION_ID, {
      x: state.x, z: state.z, heading: state.heading, interior: state.interior ?? null,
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

  async getResprayReceipt(playerId, idempotencyKey) {
    const saved = this.ledger.get(idempotencyKey);
    return saved?.playerId === playerId && saved.reason === "pay_n_spray" ? saved.meta : null;
  }

  async applyEconomyTx({
    playerId,
    idempotencyKey,
    deltaMoney = 0,
    itemId = null,
    deltaQty = 0,
    maxQty = Infinity,
    playerMesh = null,
    reason = "tx",
    meta = {},
    includeReceipt = false,
  }) {
    if (!validEconomyRequest({playerId,idempotencyKey,deltaMoney,itemId,deltaQty,maxQty,playerMesh,reason})) {
      return { ok:false, error:"INVALID_TRANSACTION" };
    }
    if(isCollectingGrantReason(reason)){
      if(deltaMoney!==0||deltaQty!==1||!collectingGrantAllowed([],itemId,deltaQty,reason))return {ok:false,error:"INVALID_TRANSACTION"};
      idempotencyKey=collectingGrantKey(reason,idempotencyKey,playerId,itemId);
      if(reason==="pickup_wildlife_photo")maxQty=1;
    }
    const preparedMeta = prepareEconomyMeta(meta);
    if (!preparedMeta) return { ok:false, error:"INVALID_TRANSACTION" };
    const player = this.players.get(playerId);
    if (!player) return { ok: false, error: "PLAYER_NOT_FOUND" };
    if (!validWalletBalance(player.money)) return { ok:false, error:"INVALID_TRANSACTION" };

    const inv = this.inventory.get(playerId) || new Map();

    const existing = this.ledger.get(idempotencyKey);
    if (existing) {
      if(existing.playerId!==playerId || (existing.reason!=="tx" && existing.reason!==reason) || existing.itemId!==itemId)
        return {ok:false,error:"IDEMPOTENCY_CONFLICT"};
      return {
        ok: true,
        idempotentReplay: true,
        money: player.money,
        itemQuantity: itemId ? (inv.get(itemId) || 0) : null,
        ...(includeReceipt ? { details: economyReceiptDetails(existing.deltaMoney, existing.meta) } : {}),
      };
    }

    if (reason === "pickup_money") {
      const rows=Array.from(this.ledger.values()).filter(row=>row.playerId===playerId && row.reason===reason);
      const denied=cashPickupAllowance(rows,deltaMoney,preparedMeta.value,Date.now());
      if(denied)return denied;
    }

    if (isCollectingGrantReason(reason) && !collectingGrantAllowed([...inv].map(([itemId, quantity]) => ({itemId, quantity})), itemId, deltaQty, reason)) return {ok:false,error:"BAG_FULL"};
    const nextMoney = player.money + deltaMoney;
    if (!Number.isSafeInteger(nextMoney)) return { ok:false, error:"INVALID_TRANSACTION" };
    if (nextMoney < 0) {
      return { ok: false, error: "INSUFFICIENT_FUNDS" };
    }

    let nextQty = null;
    if (itemId) {
      const curQty = inv.get(itemId) ?? 0;
      nextQty = curQty + deltaQty;
      if (!validInventoryQuantity(curQty) || !Number.isSafeInteger(nextQty)) return { ok:false, error:"INVALID_TRANSACTION" };
      if (nextQty > maxQty) return { ok: false, error: "ALREADY_OWNED" };
      if (nextQty < 0) {
        return { ok: false, error: "INSUFFICIENT_ITEMS" };
      }
      if (!validInventoryQuantity(nextQty)) return { ok:false, error:"INVALID_TRANSACTION" };
    }

    player.money = nextMoney;
    recordEconomyStats(player,{deltaMoney,resprays:reason === "pay_n_spray" ? 1 : 0,
      finesPaid:reason === "police_fine" && deltaMoney < 0 ? -deltaMoney : 0});
    if (playerMesh) player.playerMesh = playerMesh;
    if (itemId) {
      if (!this.inventory.has(playerId)) this.inventory.set(playerId, inv);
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
      meta: preparedMeta.value,
      createdAt: Date.now(),
    });

    return {
      ok: true,
      idempotentReplay: false,
      ...(reason === "pay_n_spray" || reason === "police_fine" ? { statsCommitted: true } : {}),
      money: player.money,
      itemQuantity: nextQty,
      ...(includeReceipt ? { details: economyReceiptDetails(deltaMoney, preparedMeta.value) } : {}),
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

  async getNpcStates(playerId) {
    const map = this.npcStates.get(playerId);
    if (!map) return [];
    return Array.from(map.values()).map((state) => structuredClone(state));
  }

  async saveNpcState(playerId, state) {
    let map = this.npcStates.get(playerId);
    if (!map) {
      map = new Map();
      this.npcStates.set(playerId, map);
    }
    map.set(state.npcId, structuredClone(state));
  }

  async saveCrimeStats(playerId, snapshot) {
    return commitSessionCrimeStats(this, playerId, snapshot);
  }

  async getCrimeCounters(playerId) {
    return { ...(this.players.get(playerId)?.crimeCounters ?? {}) };
  }

  async bumpStats(playerId, deltas) {
    const player = this.players.get(playerId);
    if (!player || !deltas) return;
    player.stats = player.stats || {};
    for (const [key, n] of Object.entries(deltas)) {
      if (Number.isFinite(n) && n) player.stats[key] = (player.stats[key] || 0) + n;
    }
  }

  async getStats(playerId) {
    return { ...(this.players.get(playerId)?.stats ?? {}) };
  }

  async getLeaderboard(limit = 10) {
    return [...this.players.values()]
      .filter((player) => (player.crimePoints ?? 0) > 0 && !player.banned)
      .sort((a, b) => b.crimePoints - a.crimePoints)
      .slice(0, limit)
      .map((player) => ({
        username: player.username,
        points: player.crimePoints,
        money: player.money,
        kills: player.crimeCounters?.kills ?? 0,
        missions: player.crimeCounters?.missions ?? 0,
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
    // Each process runs the idempotent schema and migration files. PostgreSQL
    // IF NOT EXISTS does not serialize simultaneous CREATE TABLE statements.
    // Reserve one session for an advisory lock across the whole sequence.
    // Keep individual migrations' original transaction boundaries so a
    // rolling restart does not hold all table locks until the final file.
    const conn = await this.sql.reserve();
    try {
      await conn`SELECT pg_advisory_lock(741329013)`;
      const schemaPath = resolve(import.meta.dir, "schema.sql");
      const ddl = readFileSync(schemaPath, "utf8").replace(/\uFEFF/g, "");
      await conn.unsafe(ddl);

      const migrationsDir = resolve(import.meta.dir, "migrations");
      let files = [];
      try {
        files = readdirSync(migrationsDir).filter(f => f.endsWith(".sql")).sort();
      } catch {
        return;
      }
      for (const file of files) {
        const sql = readFileSync(resolve(migrationsDir, file), "utf8").replace(/\uFEFF/g, "");
        if (!sql.split(/\r?\n/).filter(line => !line.trim().startsWith("--")).join("\n").trim()) continue;
        await conn.unsafe(sql);
      }
    } finally {
      try { await conn`SELECT pg_advisory_unlock(741329013)`; }
      finally { conn.release(); }
    }
  }

  async close() {
    await this.closeChallengeLease?.();
    await drainDailyHeat(this.sql);
    await this.sql.close();
  }

  async loadOrCreatePlayer({ id, username, spawn, vehicleModel, regionId = DEFAULT_REGION_ID }) {
    const rows = await this.sql`
      INSERT INTO players (id, username, vehicle_model, pos_x, pos_z, heading)
      VALUES (${id}, ${username}, ${vehicleModel}, ${spawn.x}, ${spawn.z}, ${spawn.heading})
      ON CONFLICT (id) DO UPDATE
        SET username = EXCLUDED.username,
            updated_at = NOW()
      RETURNING id, username, money, vehicle_model, island_positions -> ${regionId}::text AS position, level, avatar, player_mesh, role, crime_points, crime_kills, crime_missions, crime_fares, crime_arrests, crime_escapes, crime_cars_stolen
    `;
    const r = rows[0];
    return {
      id: r.id,
      username: r.username,
      money: Number(r.money),
      vehicleModel: r.vehicle_model,
      ...(r.position ?? spawn),
      level: Number(r.level),
      crime: {
        points: Number(r.crime_points ?? 0),
        counters: {
          kills: Number(r.crime_kills ?? 0),
          missions: Number(r.crime_missions ?? 0),
          fares: Number(r.crime_fares ?? 0),
          arrests: Number(r.crime_arrests ?? 0),
          escapes: Number(r.crime_escapes ?? 0),
          carsStolen: Number(r.crime_cars_stolen ?? 0),
        },
      },
      avatar: r.avatar,
      playerMesh: r.player_mesh,
      role: r.role,
    };
  }

  async setPlayerMesh(playerId, playerMesh) {
    await this.sql`
      UPDATE players SET player_mesh = ${playerMesh}, updated_at = NOW()
      WHERE id = ${playerId}
    `;
  }

  async savePlayerCheckpoint(playerId, state) {
    await this.sql`
      UPDATE players
      SET island_positions = island_positions || jsonb_build_object(
            ${state.regionId ?? DEFAULT_REGION_ID}::text,
            jsonb_build_object('x', ${state.x}::float8, 'z', ${state.z}::float8, 'heading', ${state.heading}::float8,
              'interior', ${JSON.stringify(state.interior ?? null)}::jsonb)),
          pos_x = ${state.x},
          pos_z = ${state.z},
          heading = ${state.heading},
          vehicle_model = COALESCE(${state.vehicleModel ?? null}, vehicle_model),
          updated_at = NOW()
      WHERE id = ${playerId}
    `;
  }

  async getCrimeCounters(playerId) {
    const rows = await this.sql`
      SELECT crime_kills, crime_missions, crime_fares,
             crime_arrests, crime_escapes, crime_cars_stolen
      FROM players WHERE id = ${playerId}
    `;
    if (!rows.length) return {};
    const r = rows[0];
    return {
      kills: Number(r.crime_kills), missions: Number(r.crime_missions),
      fares: Number(r.crime_fares), arrests: Number(r.crime_arrests),
      escapes: Number(r.crime_escapes), carsStolen: Number(r.crime_cars_stolen),
    };
  }

  async bumpStats(playerId, deltas) {
    const entries = Object.entries(deltas || {}).filter(([, n]) => Number.isFinite(n) && n);
    if (!entries.length) return;
    // One UPDATE merging every delta into the JSONB blob.
    let expr = "stats";
    const params = [];
    for (const [key, n] of entries) {
      params.push(key, n);
      expr += ` || jsonb_build_object($${params.length - 1}::text, COALESCE((stats->>$${params.length - 1})::bigint, 0) + $${params.length}::bigint)`;
    }
    params.push(playerId);
    await this.sql.unsafe(
      `UPDATE players SET stats = ${expr}, updated_at = NOW() WHERE id = $${params.length}`,
      params,
    );
  }

  async getStats(playerId) {
    const rows = await this.sql`SELECT stats FROM players WHERE id = ${playerId}`;
    return rows.length ? (rows[0].stats ?? {}) : {};
  }

  async savePlayerCheckpointsBatch(entries = []) {
    if (!entries.length) return;
    const params = [];
    const tuples = [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const base = i * 6;
      tuples.push(`($${base + 1}::text, $${base + 2}::double precision, $${base + 3}::double precision, $${base + 4}::double precision, $${base + 5}::text, $${base + 6}::jsonb)`);
      params.push(e.playerId, e.x, e.z, e.heading, e.regionId ?? DEFAULT_REGION_ID, JSON.stringify(e.interior ?? null));
    }
    await this.sql.unsafe(
      `UPDATE players AS p
       SET island_positions = p.island_positions || jsonb_build_object(
             v.region_id, jsonb_build_object('x', v.pos_x, 'z', v.pos_z, 'heading', v.heading, 'interior', v.interior)),
           pos_x = v.pos_x, pos_z = v.pos_z, heading = v.heading, updated_at = NOW()
       FROM (VALUES ${tuples.join(",")}) AS v(id, pos_x, pos_z, heading, region_id, interior)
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

  async getResprayReceipt(playerId, idempotencyKey) {
    const [saved] = await this.sql`
      SELECT meta FROM economy_ledger
      WHERE player_id = ${playerId} AND idempotency_key = ${idempotencyKey} AND reason = 'pay_n_spray'
    `;
    let meta=saved?.meta;
    if(typeof meta==="string"){try{meta=JSON.parse(meta);}catch{return null;}}
    return meta && typeof meta==="object" && !Array.isArray(meta) ? meta : null;
  }

  async applyEconomyTx({
    playerId,
    idempotencyKey,
    deltaMoney = 0,
    itemId = null,
    deltaQty = 0,
    maxQty = Infinity,
    playerMesh = null,
    reason = "tx",
    meta = {},
    includeReceipt = false,
  }) {
    if (!validEconomyRequest({playerId,idempotencyKey,deltaMoney,itemId,deltaQty,maxQty,playerMesh,reason})) {
      return { ok:false, error:"INVALID_TRANSACTION" };
    }
    if(isCollectingGrantReason(reason)){
      if(deltaMoney!==0||deltaQty!==1||!collectingGrantAllowed([],itemId,deltaQty,reason))return {ok:false,error:"INVALID_TRANSACTION"};
      idempotencyKey=collectingGrantKey(reason,idempotencyKey,playerId,itemId);
      if(reason==="pickup_wildlife_photo")maxQty=1;
    }
    const preparedMeta = prepareEconomyMeta(meta);
    if (!preparedMeta) return { ok:false, error:"INVALID_TRANSACTION" };

    return await this.sql.begin(async (tx) => {
      const playerRows = await tx`
        SELECT money FROM players WHERE id = ${playerId} FOR UPDATE
      `;
      if (playerRows.length === 0) {
        return { ok: false, error: "PLAYER_NOT_FOUND" };
      }

      const curMoney = Number(playerRows[0].money);
      if (!validWalletBalance(curMoney)) return { ok:false, error:"INVALID_TRANSACTION" };
      const existing = await tx`
        SELECT player_id,reason,item_id,delta_money,meta FROM economy_ledger WHERE idempotency_key = ${idempotencyKey} LIMIT 1
      `;

      if (existing.length > 0) {
        if(existing[0].player_id!==playerId || (existing[0].reason!=="tx" && existing[0].reason!==reason) || existing[0].item_id!==itemId)
          return {ok:false,error:"IDEMPOTENCY_CONFLICT"};
        let itemQuantity = null;
        if (itemId) {
          const itemRows = await tx`
            SELECT quantity FROM inventory_items WHERE player_id = ${playerId} AND item_id = ${itemId}
          `;
          itemQuantity = itemRows.length ? Number(itemRows[0].quantity) : 0;
        }
        return { ok: true, idempotentReplay: true, money: curMoney, itemQuantity,
          ...(includeReceipt ? { details: economyReceiptDetails(existing[0].delta_money, existing[0].meta) } : {}),
        };
      }

      // The player row lock covers the rolling allowance across all room/server
      // instances. Unlike a room-local spawn epoch, these receipts survive restart.
      if (reason === "pickup_money") {
        const [{ now }] = await tx`SELECT clock_timestamp() AS now`;
        const rows=await tx`SELECT created_at AS "createdAt",delta_money AS "deltaMoney",meta
          FROM economy_ledger WHERE player_id=${playerId} AND reason='pickup_money'
          AND created_at > ${new Date(Number(new Date(now))-STREET_CASH_WINDOW_MS)}`;
        const denied=cashPickupAllowance(rows,deltaMoney,preparedMeta.value,Number(new Date(now)));
        if(denied)return denied;
      }

      if (isCollectingGrantReason(reason)) {
        const bagRows = await tx`SELECT item_id AS "itemId", quantity FROM inventory_items WHERE player_id = ${playerId} AND quantity > 0`;
        if (!collectingGrantAllowed(bagRows.map(row => ({itemId:row.itemId,quantity:Number(row.quantity)})), itemId, deltaQty, reason)) return {ok:false,error:"BAG_FULL"};
      }
      const nextMoney = curMoney + deltaMoney;
      if (!Number.isSafeInteger(nextMoney)) return { ok:false, error:"INVALID_TRANSACTION" };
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
        if (!validInventoryQuantity(curQty) || !Number.isSafeInteger(nextQty)) return { ok:false,error:"INVALID_TRANSACTION" };
        if (nextQty > maxQty) return { ok: false, error: "ALREADY_OWNED" };
        if (nextQty < 0) {
          return { ok: false, error: "INSUFFICIENT_ITEMS" };
        }
        if (!validInventoryQuantity(nextQty)) return { ok:false,error:"INVALID_TRANSACTION" };
        await tx`
          INSERT INTO inventory_items (player_id, item_id, quantity, updated_at)
          VALUES (${playerId}, ${itemId}, ${nextQty}, NOW())
          ON CONFLICT (player_id, item_id) DO UPDATE
            SET quantity = ${nextQty}, updated_at = NOW()
        `;
      }

      await tx`
        UPDATE players SET money = ${nextMoney}, player_mesh = COALESCE(${playerMesh}, player_mesh),
          stats = (CASE
            WHEN ${deltaMoney} > 0 THEN stats
              || jsonb_build_object('cashEarned', COALESCE((stats->>'cashEarned')::bigint, 0) + ${deltaMoney})
              || jsonb_build_object('biggestPayout', GREATEST(COALESCE((stats->>'biggestPayout')::bigint, 0), ${deltaMoney}))
            WHEN ${deltaMoney} < 0 THEN stats
              || jsonb_build_object('cashSpent', COALESCE((stats->>'cashSpent')::bigint, 0) - ${deltaMoney})
            ELSE stats
          END) || CASE WHEN ${reason} = 'pay_n_spray'
            THEN jsonb_build_object('resprays',COALESCE((stats->>'resprays')::bigint,0)+1)
            ELSE '{}'::jsonb END
          || CASE WHEN ${reason} = 'police_fine' AND ${deltaMoney} < 0
            THEN jsonb_build_object('finesPaid',COALESCE((stats->>'finesPaid')::bigint,0)-${deltaMoney})
            ELSE '{}'::jsonb END,
          updated_at = NOW() WHERE id = ${playerId}
      `;

      await tx`
        INSERT INTO economy_ledger (player_id, idempotency_key, delta_money, item_id, delta_qty, reason, meta)
        VALUES (${playerId}, ${idempotencyKey}, ${deltaMoney}, ${itemId}, ${deltaQty}, ${reason}, ${preparedMeta.json}::text::jsonb)
      `;

      return {
        ok: true,
        idempotentReplay: false,
        ...(reason === "pay_n_spray" || reason === "police_fine" ? { statsCommitted: true } : {}),
        money: nextMoney,
        itemQuantity: nextQty,
        ...(includeReceipt ? { details: economyReceiptDetails(deltaMoney, preparedMeta.value) } : {}),
      };
    });
  }

  async saveMissionProgress(playerId, missionId, status, progress = {}) {
    await this.sql`
      INSERT INTO mission_progress (player_id, mission_id, status, progress, updated_at)
      VALUES (${playerId}, ${missionId}, ${status}, ${JSON.stringify(progress)}::text::jsonb, NOW())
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

  async getNpcStates(playerId) {
    const rows = await this.sql`
      SELECT npc_relationship_state_object(state) AS state FROM npc_relationships WHERE player_id = ${playerId}
    `;
    return rows.flatMap(r => r.state && typeof r.state === "object" && !Array.isArray(r.state) ? [r.state] : []);
  }

  async saveNpcState(playerId, state) {
    await this.sql`
      INSERT INTO npc_relationships (player_id, npc_id, state, updated_at)
      VALUES (${playerId}, ${state.npcId}, ${JSON.stringify(state)}::text::jsonb, NOW())
      ON CONFLICT (player_id, npc_id) DO UPDATE
        SET state = EXCLUDED.state,
            updated_at = NOW()
    `;
  }

  async saveCrimeStats(playerId, snapshot) {
    return commitPgCrimeStats(this.sql, playerId, snapshot);
  }
  async getLeaderboard(limit = 10) {
    const rows = await this.sql`
      SELECT username, crime_points, money, crime_kills, crime_missions
      FROM players
      WHERE crime_points > 0 AND banned = FALSE
      ORDER BY crime_points DESC, username ASC
      LIMIT ${limit}
    `;
    return rows.map((r) => ({
      username: r.username,
      points: Number(r.crime_points),
      money: Number(r.money),
      kills: Number(r.crime_kills),
      missions: Number(r.crime_missions),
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

Object.assign(MemoryStore.prototype, memoryAccountMethods, memoryAnalyticsMethods, memoryDeviceMethods, memoryFeatureRequestMethods, memoryVehicleMethods, memoryChatMethods, memoryFriendMethods, memoryCollectibleMethods, memoryProfileMethods, memoryFridgeMethods, memoryCollectionDeliveryMethods, memoryEmailSuppressionMethods);
Object.assign(PostgresStore.prototype, pgAccountMethods, pgAnalyticsMethods, pgDeviceMethods, pgFeatureRequestMethods, pgVehicleMethods, pgChatMethods, pgFriendMethods, pgCollectibleMethods, pgChallengeEscrowMethods, pgProfileMethods, pgFridgeMethods, pgCompanionWardrobeMethods, pgCollectionDeliveryMethods, pgEmailSuppressionMethods);

export function createStore({ databaseUrl = "" } = {}) {
  if (databaseUrl) {
    return new PostgresStore(databaseUrl);
  }
  return new MemoryStore();
}
