import { levelFromPoints } from "./crime-levels.js";
import { REGIONS } from "./regions.js";
import { playerAnalytics } from "./gameplay-profile.js";

// Storage boundary for the room's batched and final player state. Keep
// these separate from simulation and from transport account lifecycle.
/** Lifetime counter increment, batched and flushed with checkpoints. */
export function bumpPlayerStat(player, key, n = 1) {
  if (!player || !n) return;
  player.statDeltas = player.statDeltas || {};
  player.statDeltas[key] = (player.statDeltas[key] || 0) + n;
}

export function flushPlayerStats(room, player) {
  const deltas = player?.statDeltas;
  if (!deltas || !Object.keys(deltas).length || !room.store.bumpStats) return player?.statsSavePending ?? Promise.resolve();
  player.statDeltas = {};
  const previous = player.statsSavePending ?? Promise.resolve();
  const pending = previous.then(() => room.store.bumpStats(player.id, deltas))
    .catch((error) => {
      // Keep failed increments available for the next checkpoint/attempt.
      for (const [key, n] of Object.entries(deltas)) bumpPlayerStat(player, key, n);
      console.error("Stats save failed", error);
    });
  player.statsSavePending = pending;
  return pending;
}

// Retain only explicitly earned, unconfirmed events. The existing final-level
// receipt key also covers an event crossing several level thresholds at once.
export function queueLevelRewards(player, events) {
  for (const event of events) {
    if (event.kind !== "levelUp" || !event.cash) continue;
    player.pendingCrimeRewards ||= new Map();
    if (!player.pendingCrimeRewards.has(event.level)) {
      player.pendingCrimeRewards.set(event.level, { level: event.level, cash: event.cash });
    }
  }
}

function recordSettledUnlocks(room, player, level) {
  if (!room.store.recordAnalyticsEvent) return;
  for (const region of REGIONS) {
    if (region.minLevel !== level || region.minLevel <= 1) continue;
    player.analyticsPending = Promise.resolve(player.analyticsPending)
      .then(() => room.store.recordAnalyticsEvent({
        playerId: player.id,
        eventName: "island_unlocked",
        properties: { level },
        regionId: region.id,
        ...playerAnalytics(player),
      }))
      .catch(error => console.warn("[analytics] island_unlocked failed:", error?.message));
  }
}

export function persistPlayerCrime(room, player) {
  if (!player.crime) return Promise.resolve(true);
  const payload = {
    points: player.crime.points,
    level: levelFromPoints(player.crime.points),
    counters: { ...player.crime.counters },
  };
  const version = (player.crimeSaveVersion ?? 0) + 1;
  player.crimeSaveVersion = version;
  player.crimeDirty = true;

  const pending = Promise.resolve(player.crimeSavePending)
    .then(async () => {
      // Capture pending keys at execution. An older queued write may have
      // already confirmed some; never pay a reward whose level isn't in this
      // snapshot yet. A failed prior write is retained for the next snapshot.
      const levelRewards = [...(player.pendingCrimeRewards?.values() ?? [])]
        .filter(reward => reward.level <= payload.level);
      if (room.store.saveCrimeStats) {
        const result = await room.store.saveCrimeStats(player.id, { ...payload, levelRewards });
        if (result?.ok === false) throw Error(result.error || "Crime snapshot failed");
        if (Number.isFinite(result?.money)) player.money = result.money;
      } else if (levelRewards.length && room.store.applyEconomyTx) {
        // Compatibility for a session-only custom store with no snapshot
        // persistence. Actual Memory, Solo and PG all use atomic save above.
        for (const reward of levelRewards) {
          const result = await room.store.applyEconomyTx({
            playerId: player.id,
            idempotencyKey: `levelup:${player.id}:${reward.level}`,
            deltaMoney: reward.cash,
            reason: "level_up_bonus",
            meta: { level: reward.level },
          });
          if (!result?.ok) throw Error(result?.error || "Level bonus failed");
          if (Number.isFinite(result.money)) player.money = result.money;
        }
      } else if (levelRewards.length) {
        throw Error("Level rewards unavailable");
      }
      for (const reward of levelRewards) {
        if (player.pendingCrimeRewards?.get(reward.level) !== reward) continue;
        player.pendingCrimeRewards.delete(reward.level);
        // Report island unlock analytics only after the points/reward commit
        // is confirmed, including a safe replay after response loss.
        recordSettledUnlocks(room, player, reward.level);
      }
      if (player.crimeSaveVersion === version && !player.pendingCrimeRewards?.size) {
        player.crimeDirty = false;
      }
      return true;
    })
    .catch(error => {
      // A failed write leaves the latest snapshot and unconfirmed events
      // dirty, rather than committing a level without its earned bonus.
      console.error("Crime snapshot/reward save failed", error?.message);
      return false;
    });
  player.crimeSavePending = pending;
  player.crimeWriteInFlight = pending;
  if (player.pendingCrimeRewards?.size) player.levelUpPending = pending;
  pending.then(() => {
    if (player.crimeWriteInFlight === pending) player.crimeWriteInFlight = null;
  });
  return pending;
}

// The world anchor stays outside for map/legacy consumers. Private-room
// coordinates have their own namespace and must not be treated as street coordinates.
export function checkpointPose(player) {
  const visit = player.pendingRespawn ? null : player.interior;
  const at = player.pendingRespawn?.spawn ?? visit?.returnAnchor ?? player;
  const pos = visit?.position;
  return { x: at.x, z: at.z, heading: at.heading,
    interior: visit && pos ? { doorId: visit.doorId, type: visit.type,
      x: pos.x, z: pos.z, heading: pos.heading, elevY: pos.elevY ?? 0,
      viaGarage: Boolean(visit.enteredViaGarage) } : null };
}

export function checkpointRoom(room) {
  if (room._checkpointInFlight) return room._checkpointInFlight;
  const operation = (async () => {
    try {
      const dirty = [];
      for (const player of room.players.values()) {
        if (!player.dirtyCheckpoint) continue;
        dirty.push({
          regionId: room.regionId,
          playerId: player.id,
          ...checkpointPose(player),
          _ref: player,
        });
      }
      for (const player of room.players.values()) {
        void flushPlayerStats(room, player);
        if (player.crimeDirty && !player.crimeWriteInFlight) void persistPlayerCrime(room, player);
      }
      if (dirty.length === 0) return;
      await room.store.savePlayerCheckpointsBatch(dirty);
      for (const saved of dirty) {
        const p = saved._ref;
        p.lastSavedX = saved.x;
        p.lastSavedZ = saved.z;
        // Never clear movement that happened while a database write was
        // pending. Compare the same authoritative position representation.
        const now = checkpointPose(p);
        p.dirtyCheckpoint = now.x !== saved.x || now.z !== saved.z || now.heading !== saved.heading ||
          JSON.stringify(now.interior) !== JSON.stringify(saved.interior);
      }
    } catch (e) {
      console.error("[room] checkpointAll failed:", e);
    }
  })();
  room._checkpointInFlight = operation;
  operation.then(() => {
    if (room._checkpointInFlight === operation) room._checkpointInFlight = null;
  });
  return operation;
}

// Register async room actions synchronously, before the dispatch caller awaits
// them. Synchronous dialog/navigation actions retain their existing return type.
export function trackPlayerWork(room,player,work) {
  if (!player || !work || typeof work.then!=="function") return work;
  const pending=Promise.resolve(work);
  const own=player.pendingRoomActions ??= new Set();
  const all=room._pendingPlayerActions;
  own.add(pending);all.add(pending);
  const settled=()=>{own.delete(pending);all.delete(pending);};
  pending.then(settled,settled);
  return pending;
}

export async function checkpointDepartedPlayer(room, player, challengeDone) {
  // Capture the final pose before asynchronous settlement. The player is
  // already detached from simulation; the earlier periodic batch still
  // must finish before writing this position.
  const previousCheckpoint = room._checkpointInFlight;
  const finalPose = { ...checkpointPose(player), regionId: room.regionId };
  const missionDone = Promise.resolve().then(() => room.missions?.detach(player));
  // Actor is already removed and cannot enqueue a new action. Drain every
  // accepted transaction before a replacement connection reads its wallet,
  // inventory or counters, even if one action returns an unexpected error.
  const actionsDone=Promise.allSettled([...(player.pendingRoomActions??[])]);
  const actionErrors=actionsDone.then(results=>{
    const errors=results.filter(r=>r.status==="rejected").map(r=>r.reason);
    if(errors.length)throw new AggregateError(errors,"Player action persistence failed");
  });
  const outcomes = await Promise.allSettled([
    missionDone,
    challengeDone,
    Promise.resolve().then(() => room.npcs?.detach(player)),
    player.finePending,
    player.pickupPending,
    actionErrors,
    Promise.resolve(previousCheckpoint).then(() => room.store.savePlayerCheckpoint(player.id, finalPose)),
    (async () => {
      // Mission settlement can award job points, cash, stats and a level-up
      // during disconnect. Capture the resulting state, not the prior one.
      // A failure in one persistence domain must not skip the other writes.
      await Promise.allSettled([missionDone, player.pickupPending, player.finePending, challengeDone, actionsDone]);
      await Promise.allSettled([player.levelUpPending]);
      let saved = false;
      for (let attempt = 0; attempt < 3 && !saved; attempt++) {
        saved = await persistPlayerCrime(room, player);
      }
      await flushPlayerStats(room, player);
      if (Object.keys(player.statDeltas ?? {}).length) await flushPlayerStats(room, player);
      await player.analyticsPending;
      if (!saved) throw Error("Final crime snapshot/reward save failed");
    })(),
  ]);
  // Wait for all writes even after one has failed. The caller serializes
  // reconnects behind this cleanup; early rejection could load stale data.
  const errors = outcomes.filter(result => result.status === "rejected").map(result => result.reason);
  if (errors.length) throw new AggregateError(errors, "Player persistence failed");
}
