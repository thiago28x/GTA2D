import { SpatialGrid } from "../../shared/spatial-grid.js";
import { stepVehicle, DEFAULT_SPAWN_POINTS, DEFAULT_VEHICLE_SPEC } from "../../shared/vehicle-physics.js";
import {
  PROTOCOL_VERSION,
  NET_DEFAULTS,
  S2C,
  CAR_MODELS,
  sanitizeUsername,
  sanitizeInput,
  encodeMessage,
} from "../../shared/protocol.js";

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

export class GameRoom {
  constructor({
    roomId = "vice-key-1",
    maxPlayers = 25,
    tickRate = NET_DEFAULTS.TICK_RATE,
    snapshotRate = NET_DEFAULTS.SNAPSHOT_RATE,
    interestRadius = NET_DEFAULTS.INTEREST_RADIUS,
    checkpointIntervalMs = 30000,
    store,
    colliders = [],
  }) {
    this.roomId = roomId;
    this.maxPlayers = maxPlayers;
    this.tickRate = tickRate;
    this.snapshotRate = snapshotRate;
    this.interestRadius = interestRadius;
    this.checkpointIntervalMs = checkpointIntervalMs;
    this.store = store;
    this.colliders = colliders;

    this.players = new Map();
    this.grid = new SpatialGrid(NET_DEFAULTS.CELL_SIZE);
    this.worldTime = 11 / 24; // 11:00 AM
    this.tickCount = 0;
    this.lastTickMs = 0;
    this.spawnCursor = 0;

    this._tickTimer = null;
    this._snapshotTimer = null;
    this._checkpointTimer = null;
  }

  async addPlayer({ id, username, profile = {}, sendFn, closeFn }) {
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

    const idx = this.spawnCursor++;
    const spawn = DEFAULT_SPAWN_POINTS[idx % DEFAULT_SPAWN_POINTS.length];
    const vehicleModel = CAR_MODELS[idx % CAR_MODELS.length];
    const cleanName = sanitizeUsername(username);

    const saved = await this.store.loadOrCreatePlayer({
      id,
      username: cleanName,
      spawn,
      vehicleModel,
    });

    const player = {
      id: saved.id,
      username: saved.username,
      money: saved.money,
      level: saved.level ?? profile.level ?? 1,
      avatar: saved.avatar ?? profile.avatar ?? null,
      playerMesh: saved.playerMesh ?? profile.playerMesh ?? null,
      vehicleModel: saved.vehicleModel || vehicleModel,
      x: saved.x,
      z: saved.z,
      heading: saved.heading,
      speed: 0,
      lastSeq: 0,
      lastReceivedSeq: 0,
      inputQueue: [],
      sendFn: sendFn || (() => {}),
      closeFn: closeFn || (() => {}),
    };

    this.players.set(player.id, player);
    this.grid.upsert(player.id, player.x, player.z);

    return {
      ok: true,
      player,
      welcomePayload: {
        type: S2C.WELCOME,
        protocol: PROTOCOL_VERSION,
        roomId: this.roomId,
        playerId: player.id,
        username: player.username,
        level: player.level,
        avatar: player.avatar,
        playerMesh: player.playerMesh,
        vehicleModel: player.vehicleModel,
        money: player.money,
        tickRate: this.tickRate,
        snapshotRate: this.snapshotRate,
        interestRadius: this.interestRadius,
        worldTime: this.worldTime,
        self: {
          x: round3(player.x),
          z: round3(player.z),
          heading: round3(player.heading),
          speed: 0,
          lastSeq: 0,
        },
      },
    };
  }

  enqueueInput(playerId, rawInput) {
    const player = this.players.get(playerId);
    if (!player) return false;
    const input = sanitizeInput(rawInput);
    if (input.seq > 0 && input.seq <= player.lastReceivedSeq) {
      return false;
    }
    if (input.seq > 0) {
      player.lastReceivedSeq = input.seq;
    }
    if (player.inputQueue.length >= NET_DEFAULTS.MAX_INPUT_QUEUE) {
      player.inputQueue.shift();
    }
    player.inputQueue.push(input);
    return true;
  }

  async removePlayer(playerId) {
    const player = this.players.get(playerId);
    if (!player) return false;

    this.players.delete(playerId);
    this.grid.remove(playerId);

    await this.store.savePlayerCheckpoint(playerId, {
      x: player.x,
      z: player.z,
      heading: player.heading,
      vehicleModel: player.vehicleModel,
    });
    return true;
  }

  step(dt) {
    const start = performance.now();
    const clampedDt = Math.max(0, Math.min(0.1, dt));
    this.tickCount += 1;
    this.worldTime = (this.worldTime + clampedDt / NET_DEFAULTS.DAY_CYCLE_SECONDS) % 1;

    for (const player of this.players.values()) {
      if (player.inputQueue.length > 0) {
        let budget = clampedDt * 1.5;
        while (player.inputQueue.length > 0 && budget > 0.0001) {
          const inp = player.inputQueue.shift();
          const stepDt = Math.min(inp.dt, budget);
          stepVehicle(player, inp, stepDt, this.colliders, DEFAULT_VEHICLE_SPEC);
          if (inp.seq > player.lastSeq) {
            player.lastSeq = inp.seq;
          }
          budget -= stepDt;
        }
      } else {
        stepVehicle(
          player,
          { up: false, down: false, left: false, right: false, brake: false },
          clampedDt,
          this.colliders,
          DEFAULT_VEHICLE_SPEC
        );
      }

      this.grid.upsert(player.id, player.x, player.z);
    }

    this.lastTickMs = performance.now() - start;
  }

  buildSnapshotFor(playerId) {
    const self = this.players.get(playerId);
    if (!self) return null;

    const nearbyIds = this.grid.queryRadius(self.x, self.z, this.interestRadius);
    const nearby = [];
    for (let i = 0; i < nearbyIds.length; i++) {
      const id = nearbyIds[i];
      if (id === playerId) continue;
      const other = this.players.get(id);
      if (!other) continue;
      nearby.push({
        id: other.id,
        username: other.username,
        level: other.level,
        avatar: other.avatar,
        playerMesh: other.playerMesh,
        vehicleModel: other.vehicleModel,
        x: round3(other.x),
        z: round3(other.z),
        heading: round3(other.heading),
        speed: round3(other.speed),
      });
    }

    return {
      type: S2C.SNAPSHOT,
      tick: this.tickCount,
      serverTime: Date.now(),
      worldTime: round3(this.worldTime),
      playerCount: this.players.size,
      self: {
        x: round3(self.x),
        z: round3(self.z),
        heading: round3(self.heading),
        speed: round3(self.speed),
        lastSeq: self.lastSeq,
        money: self.money,
        vehicleModel: self.vehicleModel,
      },
      players: nearby,
    };
  }

  broadcastSnapshots() {
    for (const player of this.players.values()) {
      const snap = this.buildSnapshotFor(player.id);
      if (!snap) continue;
      try {
        player.sendFn(encodeMessage(snap));
      } catch {
        // Ignore broken sockets; close event handles cleanup
      }
    }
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
      } catch {
        // Ignore broken sockets
      }
    }
  }

  async checkpointAll() {
    const saves = [];
    for (const player of this.players.values()) {
      saves.push(
        this.store.savePlayerCheckpoint(player.id, {
          x: player.x,
          z: player.z,
          heading: player.heading,
          vehicleModel: player.vehicleModel,
        })
      );
    }
    await Promise.all(saves);
  }

  start() {
    if (this._tickTimer) return;
    const fixedDt = 1 / this.tickRate;
    this._tickTimer = setInterval(() => this.step(fixedDt), Math.round(1000 / this.tickRate));
    this._snapshotTimer = setInterval(() => this.broadcastSnapshots(), Math.round(1000 / this.snapshotRate));
    this._checkpointTimer = setInterval(() => {
      this.checkpointAll().catch(() => {});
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
    await this.checkpointAll();
  }

  getStats() {
    return {
      roomId: this.roomId,
      players: this.players.size,
      maxPlayers: this.maxPlayers,
      tickCount: this.tickCount,
      lastTickMs: Number(this.lastTickMs.toFixed(3)),
      worldTime: round3(this.worldTime),
      interestRadius: this.interestRadius,
    };
  }
}
