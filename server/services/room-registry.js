import crypto from "crypto";
import { GameRoom } from "../world/room.js";
import { getRegionMapMtime } from "../world/map-loader.js";
import { NET_DEFAULTS } from "../../shared/protocol.js";
import {
  DEFAULT_REGION_ID,
  REGIONS,
  getRegion,
  isRegionUnlocked,
} from "../../shared/regions.js";

/**
 * Manages multiple in-memory GameRoom instances across the 10-island regions,
 * short-lived join tickets with slot reservation, FIFO auto-queueing under
 * live VPS capacity pressure, and automatic empty-room reaping.
 */
const QUEUE_RECONNECT_GRACE_MS = 30_000;

export class RoomRegistry {
  constructor({
    store,
    config,
    systemMonitor,
    layoutFactory,
    defaultRoomOptions = {},
    getPendingCountForRoom = null,
    getPendingCountsForLobby = null,
    enabledRegions = null,
    onRegionStatusChange = null,
    getRegionMapStatus = () => ({ok: true, revision: null}),
  }) {
    this.store = store;
    this.config = config;
    this.systemMonitor = systemMonitor;
    this.layoutFactory = layoutFactory;
    this.getRegionMapStatus = getRegionMapStatus;
    this.defaultRoomOptions = defaultRoomOptions;
    this.getPendingCountForRoom =
      typeof getPendingCountForRoom === "function" ? getPendingCountForRoom : () => 0;
    this.getPendingCountsForLobby=typeof getPendingCountsForLobby==="function"?getPendingCountsForLobby:null;
    this.onRegionStatusChange = typeof onRegionStatusChange === "function" ? onRegionStatusChange : null;

    this.enabledRegions = new Map();
    for (const r of REGIONS) {
      const flag = enabledRegions && typeof enabledRegions === "object" ? enabledRegions[r.id] : true;
      this.enabledRegions.set(r.id, flag !== false);
    }

    this.rooms = new Map(); // roomId -> { room, regionId, instanceNum, pinned, createdAt, emptySince }
    this.regionCounters = new Map(); // regionId -> last instanceNum
    this.tickets = new Map(); // ticketId -> { ticketId, playerId, roomId, regionId, expiresAt }
    this.playerTickets = new Map(); // playerId -> ticketId
    this.queue = []; // FIFO: [{ playerId, username, level, regionId, preferredRoomId, enqueuedAt, reason, notifyFn }]

    this.ticketTtlMs = Math.max(50, Number(config.ticketTtlMs ?? 30000));
    this.emptyRoomTtlMs = Math.max(50, Number(config.emptyRoomTtlMs ?? 180000));
    this.defaultRoomId = config.roomId || DEFAULT_REGION_ID;
    this.worldClockOffsetSec = 0;

    this._ticketTimer = null;
    this._reapTimer = null;
    this._processingQueue = false;
  }

  start() {
    if (!this._ticketTimer) {
      const ticketInterval = Math.min(5000, Math.max(50, Math.floor(this.ticketTtlMs / 3)));
      this._ticketTimer = setInterval(() => {
        this.sweepExpiredTickets();
        // Capacity can recover without any disconnect or ticket expiry.
        // Keep the FIFO moving on the existing bounded timer.
        if (this.queue.length) this.processQueue();
      }, ticketInterval);
      this._ticketTimer.unref?.();
    }
    if (!this._reapTimer) {
      const reapInterval = Math.min(15000, Math.max(50, Math.floor(this.emptyRoomTtlMs / 2)));
      this._reapTimer = setInterval(() => {
        this.reapEmptyRooms();
      }, reapInterval);
      this._reapTimer.unref?.();
    }
  }

  async stop() {
    if (this._ticketTimer) {
      clearInterval(this._ticketTimer);
      this._ticketTimer = null;
    }
    if (this._reapTimer) {
      clearInterval(this._reapTimer);
      this._reapTimer = null;
    }
    this.queue.length = 0;
    this.tickets.clear();
    this.playerTickets.clear();

    const stops = [];
    for (const entry of this.rooms.values()) {
      stops.push(entry.room.stop().catch(() => {}));
    }
    await Promise.all(stops);
    this.rooms.clear();
  }

  setPendingCountProvider(fn) {
    if (typeof fn === "function") this.getPendingCountForRoom = fn;
  }

  createRoom(regionId = DEFAULT_REGION_ID, { pinned = false, roomIdOverride = null } = {}) {
    const region = getRegion(regionId) || getRegion(DEFAULT_REGION_ID);
    const nextNum = (this.regionCounters.get(region.id) || 0) + 1;
    this.regionCounters.set(region.id, nextNum);

    let roomId = roomIdOverride;
    if (!roomId) {
      roomId = nextNum === 1 && !this.rooms.has(region.id) ? region.id : `${region.id}#${nextNum}`;
      while (this.rooms.has(roomId)) {
        const bump = (this.regionCounters.get(region.id) || nextNum) + 1;
        this.regionCounters.set(region.id, bump);
        roomId = `${region.id}#${bump}`;
      }
    }

    const mapStatus = this.getRegionMapStatus(region.id);
    const layout = this.layoutFactory ? this.layoutFactory(region.id, { pinned }) : { colliders: [], initialParkedVehicles: [] };
    const trafficCount =
      this.defaultRoomOptions.trafficCount !== undefined
        ? this.defaultRoomOptions.trafficCount
        : region.trafficCount;

    const room = new GameRoom({
      roomId,
      regionId: region.id,
      maxPlayers: this.config.maxPlayers || region.maxPlayers || 30,
      tickRate: this.config.tickRate,
      snapshotRate: this.config.snapshotRate,
      interestRadius: this.config.interestRadius,
      checkpointIntervalMs: this.config.checkpointIntervalMs,
      store: this.store,
      serverInstanceId: this.defaultRoomOptions.serverInstanceId,
      colliders: layout.colliders || [],
      buildingAnchors: layout.buildingAnchors || [],
      parkedVehicles: layout.initialParkedVehicles || [],
      trafficCount: layout.mapError ? 0 : trafficCount,
      map: layout.map || null,
      worldClockOffsetSec: this.worldClockOffsetSec,
      docksidePlaytest: layout.docksidePlaytest ?? null,
      reuseAmbientGeometry:layout.reuseAmbientGeometry===true&&!layout.mapError,
      canIdleWhenEmpty:this.defaultRoomOptions.pauseEmptySimulation===true ? ()=>{
        const entry=this.rooms.get(roomId);
        return entry?.room===room && !this.hasRoomWork(roomId,entry);
      } : null,
    });
    room.start();

    const entry = {
      room,
      regionId: region.id,
      instanceNum: nextNum,
      pinned: Boolean(pinned),
      mapMtimeMs: getRegionMapMtime(region.id),
      mapRevision: mapStatus.revision ?? null,
      mapError: layout.mapError ?? null,
      createdAt: Date.now(),
      emptySince: null,
    };
    this.rooms.set(roomId, entry);
    return entry;
  }

  hasRoomWork(roomId,entry,now=Date.now()) {
    return Boolean(entry.room.players.size || (entry.room.hasPendingWork?.() ?? entry.room.interactions?.hasPendingWork?.()) ||
      this.getActiveTicketsForRoom(roomId,now) || this.getPendingCountForRoom(roomId));
  }

  /**
   * Shift the shared server world clock across all rooms (and future rooms).
   */
  setWorldTime(normalizedTime, nowMs = Date.now()) {
    const value = Number(normalizedTime);
    if (!Number.isFinite(value)) return false;
    const wrapped = ((value % 1) + 1) % 1;
    const dayCycleSeconds = NET_DEFAULTS.DAY_CYCLE_SECONDS;
    const targetSec = wrapped * dayCycleSeconds;
    const baseMod = ((nowMs / 1000) % dayCycleSeconds + dayCycleSeconds) % dayCycleSeconds;
    this.worldClockOffsetSec = targetSec - baseMod;
    for (const entry of this.rooms.values()) {
      entry.room.setWorldTime(wrapped, nowMs);
    }
    return true;
  }

  /**
   * Rebuilds any empty (zero-player, zero-ticket, zero-pending) rooms for a region
   * when its map JSON file on disk has changed since the room was created.
   */
  refreshEmptyRoomsForRegion(regionId,{deferHealthyPinned=false}={}) {
    const mapStatus = this.getRegionMapStatus(regionId);
    // Don't discard a working room while an external edit is malformed.
    if (!mapStatus.ok) return 0;
    const latestMtime = getRegionMapMtime(regionId);
    const now = Date.now();
    const stale = [];
    for (const [roomId, entry] of this.rooms.entries()) {
      if (entry.regionId !== regionId) continue;
      if (mapStatus.revision != null ? entry.mapRevision === mapStatus.revision : entry.mapMtimeMs === latestMtime) continue;
      const busy=this.hasRoomWork(roomId,entry,now);
      // A healthy local pinned room can defer its expensive simulation
      // reconstruction until actual admission. Rescue rooms still rebuild
      // immediately and non-pinned stale rooms are retired as before.
      if (!busy && !(deferHealthyPinned && entry.pinned && !entry.mapError)) stale.push([roomId, entry]);
    }
    let rebuilt = 0;
    for (const [roomId, entry] of stale) {
      if (entry.pinned) {
        // Construct replacement before retiring the old room. A bad layout
        // must never orphan a pinned room (or crash the server's queue loop).
        try { this.createRoom(regionId, { pinned: true, roomIdOverride: roomId }); }
        catch (error) { console.warn("[room-map] Could not rebuild room:", error.message); continue; }
      } else this.rooms.delete(roomId);
      entry.room.stop().catch(() => {});
      rebuilt += 1;
    }
    return rebuilt;
  }

  getRoomEntry(roomId) {
    return this.rooms.get(roomId) || null;
  }

  getRoom(roomId) {
    return this.rooms.get(roomId)?.room || null;
  }

  getDefaultRoom() {
    return this.getRoom(this.defaultRoomId) || this.rooms.values().next().value?.room || null;
  }

  getActiveTicketsForRoom(roomId, now = Date.now()) {
    let count = 0;
    for (const t of this.tickets.values()) {
      if (t.roomId === roomId && t.expiresAt > now) count += 1;
    }
    return count;
  }

  getOccupiedCount(roomId, { excludePlayerId = null } = {}) {
    const entry = this.rooms.get(roomId);
    if (!entry) return 0;
    const room = entry.room;
    let activeCount = room.players.size;
    if (excludePlayerId && room.players.has(excludePlayerId)) {
      activeCount -= 1;
    }
    const pendingCount = this.getPendingCountForRoom(roomId, excludePlayerId);
    let ticketCount = 0;
    const now = Date.now();
    for (const t of this.tickets.values()) {
      if (t.roomId === roomId && t.expiresAt > now && t.playerId !== excludePlayerId) {
        ticketCount += 1;
      }
    }
    return activeCount + pendingCount + ticketCount;
  }

  hasRoomCapacity(roomId, { excludePlayerId = null } = {}) {
    const entry = this.rooms.get(roomId);
    if (!entry) return false;
    return this.getOccupiedCount(roomId, { excludePlayerId }) < entry.room.maxPlayers;
  }

  canJoinRoomMap(entry, mapStatus = null) {
    if (!entry) return false;
    mapStatus ??= this.getRegionMapStatus(entry.regionId);
    return mapStatus.ok && !entry.mapError &&
      (mapStatus.revision == null || entry.mapRevision === mapStatus.revision);
  }

  findJoinableRoom(regionId, preferredRoomId = null, { excludePlayerId = null, strictPreferredRoom = false } = {}) {
    const mapStatus = this.getRegionMapStatus(regionId);
    if (!mapStatus.ok) return null;
    this.refreshEmptyRoomsForRegion(regionId);
    if (preferredRoomId) {
      const pref = this.rooms.get(preferredRoomId);
      if (pref && pref.regionId === regionId && this.canJoinRoomMap(pref, mapStatus) && this.hasRoomCapacity(preferredRoomId, { excludePlayerId })) {
        return pref;
      }
      // Join-friend: that exact room or queue — never a different room.
      if (strictPreferredRoom) return null;
    }

    let best = null;
    let bestOccupied = -1;
    for (const entry of this.rooms.values()) {
      if (entry.regionId !== regionId || !this.canJoinRoomMap(entry, mapStatus)) continue;
      const occupied = this.getOccupiedCount(entry.room.roomId, { excludePlayerId });
      if (occupied >= entry.room.maxPlayers) continue;
      // Prefer the most populated non-full room so rooms stay consolidated
      if (occupied > bestOccupied) {
        bestOccupied = occupied;
        best = entry;
      }
    }
    return best;
  }

  tryAllocateRoom(regionId, preferredRoomId = null, { excludePlayerId = null, strictPreferredRoom = false } = {}) {
    const mapStatus = this.getRegionMapStatus(regionId);
    if (!mapStatus.ok) return { ok: false, code: "MAP_UNAVAILABLE", reason: mapStatus.reason };
    const admit = this.systemMonitor.canAdmitPlayer();
    if (!admit.ok) {
      return { ok: false, code: "SERVER_BUSY", reason: admit.reason };
    }

    const existing = this.findJoinableRoom(regionId, preferredRoomId, { excludePlayerId, strictPreferredRoom });
    if (existing) {
      existing.emptySince = null;
      return { ok: true, roomEntry: existing };
    }
    if (strictPreferredRoom && preferredRoomId) {
      const preferred = this.getRoomEntry(preferredRoomId);
      if (preferred && !this.canJoinRoomMap(preferred,mapStatus)) {
        return { ok: false, code: "MAP_UNAVAILABLE", reason: "This room uses an older map. Please rejoin from the lobby." };
      }
      return { ok: false, code: "ROOM_FULL", reason: "Your friend's room is full. You're in the queue for it." };
    }

    const spin = this.systemMonitor.canSpinRoom(this.rooms.size);
    if (!spin.ok) {
      return { ok: false, code: "CAPACITY_LIMIT", reason: spin.reason };
    }

    try {
      const created = this.createRoom(regionId);
      if (!this.canJoinRoomMap(created, mapStatus)) {
        this.rooms.delete(created.room.roomId);
        created.room.stop().catch(() => {});
        return { ok: false, code: "MAP_UNAVAILABLE", reason: "This island's map is unavailable. Please try again later." };
      }
      return { ok: true, roomEntry: created };
    } catch (error) {
      console.warn("[room-map] Could not allocate room:", error.message);
      return { ok: false, code: "MAP_UNAVAILABLE", reason: "This island's map is unavailable. Please try again later." };
    }
  }

  revokePlayerTicket(playerId) {
    const prevId = this.playerTickets.get(playerId);
    if (prevId) {
      this.playerTickets.delete(playerId);
      this.tickets.delete(prevId);
    }
  }

  getPlayerTicket(playerId, now = Date.now()) {
    const ticketId = this.playerTickets.get(playerId);
    if (!ticketId) return null;
    const t = this.tickets.get(ticketId);
    const target=t&&this.rooms.get(t.roomId);
    if (!t || t.expiresAt <= now || !this.canJoinRoomMap(target) ||
        (t.spawnNearPlayerId&&!target.room.players.has(t.spawnNearPlayerId))) {
      this.revokePlayerTicket(playerId);
      return null;
    }
    return t;
  }

  issueTicket({ playerId, roomId, regionId, spawnNearPlayerId = null }) {
    this.revokePlayerTicket(playerId);
    const ticketId = crypto.randomBytes(18).toString("base64url");
    const expiresAt = Date.now() + this.ticketTtlMs;
    const record = { ticketId, playerId, roomId, regionId, expiresAt, spawnNearPlayerId };
    this.tickets.set(ticketId, record);
    this.playerTickets.set(playerId, ticketId);

    const entry = this.rooms.get(roomId);
    if (entry) entry.emptySince = null;
    return record;
  }

  consumeTicket(ticketId, playerId) {
    if (!ticketId || typeof ticketId !== "string") {
      return { ok: false, code: "INVALID_TICKET", message: "Missing join ticket." };
    }
    const record = this.tickets.get(ticketId);
    if (!record) {
      return { ok: false, code: "INVALID_TICKET", message: "Join ticket not found or already used." };
    }
    if (record.playerId !== playerId) {
      return { ok: false, code: "INVALID_TICKET", message: "Join ticket does not belong to this account." };
    }
    this.tickets.delete(ticketId);
    if (this.playerTickets.get(playerId) === ticketId) {
      this.playerTickets.delete(playerId);
    }
    if (record.expiresAt <= Date.now()) {
      this.processQueue();
      return { ok: false, code: "INVALID_TICKET", message: "Join ticket expired. Please rejoin from the lobby." };
    }
    const entry = this.rooms.get(record.roomId);
    if (!entry || (record.spawnNearPlayerId && !entry.room.players.has(record.spawnNearPlayerId))) {
      this.processQueue();
      return { ok: false, code: "INVALID_TICKET", message: "Target room is no longer active." };
    }
    if (!this.canJoinRoomMap(entry)) {
      this.processQueue();
      return { ok: false, code: "MAP_UNAVAILABLE", message: "This room uses an older map. Please rejoin from the lobby." };
    }
    entry.emptySince = null;
    return { ok: true, roomId: record.roomId, regionId: record.regionId, spawnNearPlayerId: record.spawnNearPlayerId ?? null };
  }

  sweepExpiredTickets() {
    const now = Date.now();
    let removed = 0;
    for (const [ticketId, record] of this.tickets.entries()) {
      if (record.expiresAt <= now) {
        this.tickets.delete(ticketId);
        if (this.playerTickets.get(record.playerId) === ticketId) {
          this.playerTickets.delete(record.playerId);
        }
        removed += 1;
      }
    }
    if (removed > 0) {
      this.processQueue();
    }
    return removed;
  }

  reapEmptyRooms() {
    const now = Date.now();
    const reaped = [];
    for (const [roomId, entry] of this.rooms.entries()) {
      if (entry.pinned) continue;
      const busy=this.hasRoomWork(roomId,entry,now);
      if (busy) {
        entry.emptySince = null;
        continue;
      }
      if (!entry.emptySince) {
        entry.emptySince = now;
        continue;
      }
      if (now - entry.emptySince >= this.emptyRoomTtlMs) {
        reaped.push(roomId);
      }
    }

    for (const roomId of reaped) {
      const entry = this.rooms.get(roomId);
      if (!entry) continue;
      this.rooms.delete(roomId);
      entry.room.stop().catch(() => {});
    }
    return reaped;
  }

  hasQueuedPlayersForRegion(regionId) {
    return this.queue.some((q) => q.regionId === regionId);
  }

  _queueMetaForIndex(idx) {
    const entry = this.queue[idx];
    const position = idx + 1;
    const queueLength = this.queue.length;
    let regionPosition = 0;
    let regionQueueLength = 0;
    for (let i = 0; i < this.queue.length; i++) {
      if (this.queue[i].regionId === entry.regionId) {
        regionQueueLength += 1;
        if (i <= idx) regionPosition = regionQueueLength;
      }
    }
    return {
      position,
      queueLength,
      regionPosition,
      regionQueueLength,
      estimatedWaitSec: Math.max(5, position * 12),
    };
  }

  isRegionEnabled(regionId) {
    return this.enabledRegions.get(regionId) !== false;
  }

  getRegionStatuses() {
    const out = {};
    for (const r of REGIONS) {
      out[r.id] = this.isRegionEnabled(r.id);
    }
    return out;
  }

  getRegionListForAdmin() {
    const roomStats = this.getAllRoomStats();
    const roomsByRegion = new Map();
    for (const rs of roomStats) {
      let arr = roomsByRegion.get(rs.regionId);
      if (!arr) {
        arr = [];
        roomsByRegion.set(rs.regionId, arr);
      }
      arr.push(rs);
    }
    return REGIONS.map((reg) => {
      const rRooms = roomsByRegion.get(reg.id) || [];
      return {
        id: reg.id,
        index: reg.index,
        name: reg.name,
        minLevel: reg.minLevel,
        mapScale: reg.mapScale,
        enabled: this.isRegionEnabled(reg.id),
        activeRooms: rRooms.length,
        playerCount: rRooms.reduce((acc, r) => acc + r.players, 0),
        occupiedCount: rRooms.reduce((acc, r) => acc + r.occupied, 0),
      };
    });
  }

  setRegionEnabled(regionId, enabled) {
    const region = getRegion(regionId);
    if (!region) return null;
    const next = Boolean(enabled);
    this.enabledRegions.set(regionId, next);

    if (!next) {
      let removedFromQueue = false;
      for (let i = this.queue.length - 1; i >= 0; i--) {
        const entry = this.queue[i];
        if (entry.regionId !== regionId) continue;
        this.queue.splice(i, 1);
        removedFromQueue = true;
        try {
          entry.notifyFn({ type: "lobby_queue_left" });
          entry.notifyFn({
            type: "error",
            code: "REGION_DISABLED",
            message: `${region.name} is currently disabled.`,
          });
        } catch {}
      }
      if (removedFromQueue && this.queue.length > 0) {
        this._notifyQueuePositions();
      }

      for (const [ticketId, record] of this.tickets.entries()) {
        if (record.regionId === regionId) {
          this.tickets.delete(ticketId);
          if (this.playerTickets.get(record.playerId) === ticketId) {
            this.playerTickets.delete(record.playerId);
          }
        }
      }
    }

    this.onRegionStatusChange?.(regionId, next, this.getRegionStatuses());
    return this.getRegionListForAdmin().find((r) => r.id === regionId) || null;
  }

  requestJoin({
    playerId,
    username = "Driver",
    level = 1,
    storyArrivalAccess,
    regionId = DEFAULT_REGION_ID,
    preferredRoomId = null,
    spawnNearPlayerId = null,
    strictPreferredRoom = false,
    notifyFn = null,
    // HTTP and in-game friend joins may start before a lobby socket exists.
    // Such intents have reconnect grace until status polling or socket attach.
    queueAttached = true,
  }) {
    const targetRegionId = regionId || DEFAULT_REGION_ID;
    const region = getRegion(targetRegionId);
    if (!region) {
      return { ok: false, status: 400, code: "UNKNOWN_REGION", message: `Unknown island region '${targetRegionId}'.` };
    }
    if (!this.isRegionEnabled(targetRegionId)) {
      return {
        ok: false,
        status: 403,
        code: "REGION_DISABLED",
        message: `${region.name} is currently disabled.`,
      };
    }
    const storyGate = targetRegionId === "mangrove-bay-2" && storyArrivalAccess !== undefined;
    if (storyGate ? !storyArrivalAccess : !isRegionUnlocked(targetRegionId, level)) {
      return {
        ok: false,
        status: 403,
        code: "LEVEL_LOCKED",
        ...(storyGate ? {} : { requiredLevel: region.minLevel }),
        message: storyGate ? "Complete the Vice Key story to unlock Mangrove Bay." : `${region.name} unlocks at Level ${region.minLevel}.`,
      };
    }

    // Never mint/reuse a friend ticket into a room that no longer contains
    // that friend. Their current presence can change while an HTTP join
    // request is being authenticated.
    if (strictPreferredRoom && !this._friendRoomAvailable({preferredRoomId, regionId:targetRegionId,spawnNearPlayerId})) {
      return { ok:false, status:409, code:"friend_offline", message:"That friend is not in a game right now." };
    }
    const mapStatus = this.getRegionMapStatus(targetRegionId);
    if (!mapStatus.ok) return { ok: false, status: 503, code: "MAP_UNAVAILABLE", message: mapStatus.reason };
    const existingTicket = this.getPlayerTicket(playerId);
    if (
      existingTicket &&
      existingTicket.regionId === targetRegionId &&
      (!preferredRoomId || existingTicket.roomId === preferredRoomId) &&
      (existingTicket.spawnNearPlayerId ?? null) === spawnNearPlayerId &&
      this.canJoinRoomMap(this.rooms.get(existingTicket.roomId), mapStatus)
    ) {
      return {
        ok: true,
        status: "admitted",
        ticket: existingTicket.ticketId,
        roomId: existingTicket.roomId,
        regionId: existingTicket.regionId,
        expiresInMs: Math.max(0, existingTicket.expiresAt - Date.now()),
      };
    }

    // Changing destination/intent invalidates the previous reservation.
    if (existingTicket) this.revokePlayerTicket(playerId);
    // Preserve FIFO fairness; changing destination is a new queue request,
    // not an opportunity to inherit an earlier place on another island.
    let existingIdx = this.queue.findIndex((q) => q.playerId === playerId);
    if (existingIdx !== -1) {
      const old = this.queue[existingIdx];
      if ((old.detachedUntil&&old.detachedUntil<=Date.now()) ||
          old.regionId !== targetRegionId || old.preferredRoomId !== preferredRoomId ||
          old.spawnNearPlayerId !== spawnNearPlayerId || old.strictPreferredRoom !== strictPreferredRoom) {
        this.queue.splice(existingIdx, 1);
        existingIdx = -1;
        this._notifyQueuePositions();
      }
    }
    const hasAheadForRegion =
      existingIdx > 0
        ? this.queue.slice(0, existingIdx).some((q) => q.regionId === targetRegionId)
        : existingIdx === -1 && this.hasQueuedPlayersForRegion(targetRegionId);

    let queueReason = "Waiting in queue behind earlier players.";
    if (!hasAheadForRegion) {
      const alloc = this.tryAllocateRoom(targetRegionId, preferredRoomId, { excludePlayerId: playerId, strictPreferredRoom });
      if (alloc.ok) {
        if (existingIdx !== -1) {
          this.queue.splice(existingIdx, 1);
          this._notifyQueuePositions();
        }
        const ticket = this.issueTicket({
          playerId,
          roomId: alloc.roomEntry.room.roomId,
          regionId: targetRegionId,
          spawnNearPlayerId,
        });
        return {
          ok: true,
          status: "admitted",
          ticket: ticket.ticketId,
          roomId: ticket.roomId,
          regionId: ticket.regionId,
          expiresInMs: this.ticketTtlMs,
        };
      }
      if (alloc.code === "MAP_UNAVAILABLE") return { ok: false, status: 503, code: alloc.code, message: alloc.reason };
      queueReason = alloc.reason || "All rooms are currently at capacity.";
    }

    if (existingIdx !== -1) {
      const item = this.queue[existingIdx];
      item.regionId = targetRegionId;
      item.preferredRoomId = preferredRoomId;
      item.spawnNearPlayerId = spawnNearPlayerId;
      item.strictPreferredRoom = strictPreferredRoom;
      item.level = level;
      item.username = username;
      item.detachedUntil=queueAttached?null:Date.now()+QUEUE_RECONNECT_GRACE_MS;
      if (notifyFn) item.notifyFn = notifyFn;
      item.reason = queueReason;
      const meta = this._queueMetaForIndex(existingIdx);
      return {
        ok: true,
        status: "queued",
        regionId: targetRegionId,
        reason: queueReason,
        ...meta,
      };
    }

    this.queue.push({
      playerId,
      username,
      level,
      regionId: targetRegionId,
      preferredRoomId,
      spawnNearPlayerId,
      strictPreferredRoom,
      enqueuedAt: Date.now(),
      detachedUntil:queueAttached?null:Date.now()+QUEUE_RECONNECT_GRACE_MS,
      reason: queueReason,
      notifyFn: typeof notifyFn === "function" ? notifyFn : () => {},
    });
    const idx = this.queue.length - 1;
    const meta = this._queueMetaForIndex(idx);
    return {
      ok: true,
      status: "queued",
      regionId: targetRegionId,
      reason: queueReason,
      ...meta,
    };
  }

  getPlayerQueueState(playerId,{renewDetached=true}={}) {
    const idx=this.queue.findIndex(entry=>entry.playerId===playerId);
    if(idx===-1)return null;
    const item=this.queue[idx];
    if(item.detachedUntil&&item.detachedUntil<=Date.now()){
      this.cancelQueue(playerId);
      return null;
    }
    // HTTP fallback polling is also evidence that the queued user is here.
    if(item.detachedUntil&&renewDetached)item.detachedUntil=Date.now()+QUEUE_RECONNECT_GRACE_MS;
    return {ok:true,status:"queued",regionId:item.regionId,reason:item.reason,...this._queueMetaForIndex(idx)};
  }

  attachQueueNotifier(playerId, notifyFn) {
    if(typeof notifyFn!=="function")return;
    const state=this.getPlayerQueueState(playerId,{renewDetached:false});
    if(state){
      const item=this.queue.find(q=>q.playerId===playerId);
      item.notifyFn=notifyFn;
      item.detachedUntil=null;
      try{notifyFn({type:"lobby_queue_update",...state});}catch{}
      return;
    }
    const ticket=this.getPlayerTicket(playerId);
    if(ticket)try{notifyFn({type:"lobby_admitted",ticket:ticket.ticketId,roomId:ticket.roomId,
      regionId:ticket.regionId,expiresInMs:Math.max(0,ticket.expiresAt-Date.now())});}catch{}
  }

  detachQueueNotifier(playerId) {
    const item=this.queue.find(q=>q.playerId===playerId);
    if(!item)return;
    // Ordinary network loss is not an explicit cancellation. Keep the
    // position for a short reconnect grace, then retire it automatically.
    item.notifyFn=()=>{};
    item.detachedUntil=Date.now()+QUEUE_RECONNECT_GRACE_MS;
  }

  cancelLobbyRequest(playerId) {
    const removed=this.cancelQueue(playerId);
    const canceledTicket=Boolean(this.getPlayerTicket(playerId));
    if(canceledTicket)this.revokePlayerTicket(playerId);
    if(removed||canceledTicket)this.processQueue();
    // Consumed join tickets are already gone: never kick pending gameplay.
    return {ok:true,removed,canceledTicket};
  }

  cancelQueue(playerId) {
    const idx = this.queue.findIndex((q) => q.playerId === playerId);
    if (idx === -1) return false;
    this.queue.splice(idx, 1);
    this._notifyQueuePositions();
    return true;
  }

  _friendRoomAvailable(entry) {
    const room = this.rooms.get(entry.preferredRoomId);
    return !!room && room.regionId === entry.regionId &&
      (!entry.spawnNearPlayerId || room.room.players.has(entry.spawnNearPlayerId));
  }

  // A friendship removed by either participant also removes any outstanding
  // friend-join privilege between them. Normal region tickets are unchanged.
  revokeFriendAccess(a, b) {
    const between = (playerId, friendId) => (playerId === a && friendId === b) ||
      (playerId === b && friendId === a);
    let changed = false;
    for (const ticket of this.tickets.values()) {
      if (between(ticket.playerId, ticket.spawnNearPlayerId)) {
        this.revokePlayerTicket(ticket.playerId);
        changed = true;
      }
    }
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const item = this.queue[i];
      if (!between(item.playerId, item.spawnNearPlayerId)) continue;
      this.queue.splice(i, 1);
      changed = true;
      try {
        item.notifyFn({type:"lobby_queue_left"});
        item.notifyFn({type:"error",code:"friend_offline",message:"That friend is not in a game right now."});
      } catch {}
    }
    if (changed) {
      this._notifyQueuePositions();
      this.processQueue();
    }
  }

  _notifyQueuePositions() {
    // One pass for regional totals, one for positions. Do not rescan the
    // queue for every waiting player.
    const totals = new Map(), positions = new Map();
    for (const entry of this.queue) totals.set(entry.regionId, (totals.get(entry.regionId) || 0) + 1);
    for (let i = 0; i < this.queue.length; i++) {
      const entry = this.queue[i];
      const regionPosition = (positions.get(entry.regionId) || 0) + 1;
      positions.set(entry.regionId, regionPosition);
      try {
        entry.notifyFn({
          type: "lobby_queue_update",
          regionId: entry.regionId,
          reason: entry.reason,
          position: i + 1,
          queueLength: this.queue.length,
          regionPosition,
          regionQueueLength: totals.get(entry.regionId),
          estimatedWaitSec: Math.max(5, (i + 1) * 12),
        });
      } catch {}
    }
  }

  processQueue() {
    if (this._processingQueue || this.queue.length === 0) return [];
    this._processingQueue = true;
    const admitted = [];
    try {
      const blockedRegions = new Set();
      const blockedRooms = new Set();
      let queueChanged = false;
      let i = 0;
      while (i < this.queue.length) {
        const entry = this.queue[i];
        if(entry.detachedUntil&&entry.detachedUntil<=Date.now()){
          this.queue.splice(i,1);queueChanged=true;continue;
        }
        if (entry.strictPreferredRoom && !this._friendRoomAvailable(entry)) {
          this.queue.splice(i, 1);
          queueChanged = true;
          try {
            entry.notifyFn({type:"lobby_queue_left"});
            entry.notifyFn({type:"error",code:"friend_offline",message:"That friend is not in a game right now."});
          } catch {}
          continue;
        }
        if (blockedRegions.has(entry.regionId) ||
            (entry.strictPreferredRoom && blockedRooms.has(entry.preferredRoomId))) {
          i += 1;
          continue;
        }
        const alloc = this.tryAllocateRoom(entry.regionId, entry.preferredRoomId, {
          excludePlayerId: entry.playerId,
          strictPreferredRoom: entry.strictPreferredRoom === true,
        });
        if (!alloc.ok) {
          if (entry.strictPreferredRoom && alloc.code === "MAP_UNAVAILABLE") {
            this.queue.splice(i, 1);
            queueChanged = true;
            try {
              entry.notifyFn({ type: "lobby_queue_left" });
              entry.notifyFn({ type: "error", code: alloc.code, message: alloc.reason });
            } catch {}
            continue;
          }
          entry.reason = alloc.reason || entry.reason;
          if (entry.strictPreferredRoom && alloc.code === "ROOM_FULL") {
            // A full friend's room must not block an ordinary region join
            // that can use a different available room.
            blockedRooms.add(entry.preferredRoomId);
          } else blockedRegions.add(entry.regionId);
          i += 1;
          continue;
        }

        this.queue.splice(i, 1);
        queueChanged = true;
        const ticket = this.issueTicket({
          playerId: entry.playerId,
          roomId: alloc.roomEntry.room.roomId,
          regionId: entry.regionId,
          spawnNearPlayerId: entry.spawnNearPlayerId ?? null,
        });
        const payload = {
          type: "lobby_admitted",
          ticket: ticket.ticketId,
          roomId: ticket.roomId,
          regionId: ticket.regionId,
          expiresInMs: this.ticketTtlMs,
        };
        admitted.push({ playerId: entry.playerId, ...payload });
        try {
          entry.notifyFn(payload);
        } catch {}
      }

      if (queueChanged && this.queue.length > 0) {
        this._notifyQueuePositions();
      }
    } finally {
      this._processingQueue = false;
    }
    return admitted;
  }

  getMaxTickMs() {
    let maxMs = 0;
    for (const entry of this.rooms.values()) {
      if (entry.room.lastTickMs > maxMs) {
        maxMs = entry.room.lastTickMs;
      }
    }
    return maxMs;
  }

  getTotalPlayers() {
    let total = 0;
    for (const entry of this.rooms.values()) {
      total += entry.room.players.size;
    }
    return total;
  }

  getAllRoomStats() {
    const list = [];
    const now = Date.now();
    for (const entry of this.rooms.values()) {
      const stats = entry.room.getStats();
      const reservedTickets = this.getActiveTicketsForRoom(entry.room.roomId, now);
      const occupied = this.getOccupiedCount(entry.room.roomId);
      list.push({
        ...stats,
        pinned: entry.pinned,
        instanceNum: entry.instanceNum,
        reservedTickets,
        occupied,
      });
    }
    return list;
  }

  createLobbyOverview() {
    // Count reservations once, not once for every room and every viewer.
    const now=Date.now();
    const ticketsByRoom=new Map();
    for(const ticket of this.tickets.values()){
      if(ticket.expiresAt<=now)continue;
      ticketsByRoom.set(ticket.roomId,(ticketsByRoom.get(ticket.roomId)||0)+1);
    }
    const pending=this.getPendingCountsForLobby?.();
    const roomStats=Array.from(this.rooms.values(),({room})=>({
      roomId:room.roomId,regionId:room.regionId,players:room.players.size,
      occupied:room.players.size+(ticketsByRoom.get(room.roomId)||0)+
        (pending?(pending.get(room.roomId)||0):this.getPendingCountForRoom(room.roomId)),
      maxPlayers:room.maxPlayers,lastTickMs:Number(room.lastTickMs.toFixed(3)),
      worldTime:Math.round(room.getWorldTime(now)*1000)/1000,
    }));
    const vps=this.systemMonitor.getMetrics(this.rooms.size);
    const totalsByRegion=new Map();
    let totalPlayers=0;
    for(const rs of roomStats){
      totalPlayers+=rs.players;
      let totals=totalsByRegion.get(rs.regionId);
      if(!totals){totals={activeRooms:0,playerCount:0,occupiedCount:0,capacity:0};totalsByRegion.set(rs.regionId,totals);}
      totals.activeRooms++;
      totals.playerCount+=rs.players;
      totals.occupiedCount+=rs.occupied;
      totals.capacity+=rs.maxPlayers;
    }
    return {
      regions:REGIONS.filter(reg=>this.isRegionEnabled(reg.id)).map(reg=>({
        ...reg,enabled:true,...(totalsByRegion.get(reg.id)??{activeRooms:0,playerCount:0,occupiedCount:0,capacity:0}),
      })),
      rooms:roomStats.filter(r=>this.isRegionEnabled(r.regionId)),
      server:{
        status:vps.status,totalPlayers,activeRooms:this.rooms.size,maxRooms:vps.maxRoomsHard,
        recommendedMaxRooms:vps.recommendedMaxRooms,queueLength:this.queue.length,
        canAdmitPlayer:vps.canAdmitPlayer.ok,canSpinRoom:vps.canSpinRoom.ok,cpuPct:vps.cpuPct,
        rssMb:vps.rssMb,memoryBudgetMb:vps.memoryBudgetMb,
      },
    };
  }

  getLobbyState(playerLevel = 1, storyArrivalAccess, overview=this.createLobbyOverview()) {
    const lvl=Math.max(1,Math.floor(Number(playerLevel)||1));
    return {
      regions:overview.regions.map(reg=>({
        ...reg,...(reg.id==="mangrove-bay-2"&&storyArrivalAccess!==undefined
          ? {unlocked:storyArrivalAccess,storyGate:true}:{unlocked:lvl>=reg.minLevel}),
      })),
      rooms:overview.rooms,
      server:overview.server,
    };
  }
}
