import { levelFromPoints } from "./crime-levels.js";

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

export function persistPlayerCrime(room, player) {
  if (!player.crime || !room.store.saveCrimeStats) return Promise.resolve();
  const payload = {
    points: player.crime.points,
    level: levelFromPoints(player.crime.points),
    counters: { ...player.crime.counters },
  };
  player.crimeSavePending = Promise.resolve(player.crimeSavePending)
    .then(() => room.store.saveCrimeStats(player.id, payload))
    .catch((error) => console.error("Crime stats save failed", error));
  return player.crimeSavePending;
}

export function checkpointRoom(room) {
  if (room._checkpointInFlight) return room._checkpointInFlight;
  const operation = (async () => {
    try {
      const dirty = [];
      for (const player of room.players.values()) {
        if (!player.dirtyCheckpoint) continue;
        const at = player.pendingRespawn?.spawn ?? player.interior?.returnAnchor ?? player;
        dirty.push({
          regionId: room.regionId,
          playerId: player.id,
          x: at.x,
          z: at.z,
          heading: at.heading,
          _ref: player,
        });
      }
      for (const player of room.players.values()) void flushPlayerStats(room,player);
      if (dirty.length === 0) return;
      await room.store.savePlayerCheckpointsBatch(dirty);
      for (const saved of dirty) {
        const p = saved._ref;
        p.lastSavedX = saved.x;
        p.lastSavedZ = saved.z;
        // Never clear movement that happened while a database write was
        // pending. Compare the same authoritative position representation.
        const now = p.pendingRespawn?.spawn ?? p.interior?.returnAnchor ?? p;
        p.dirtyCheckpoint = now.x !== saved.x || now.z !== saved.z || now.heading !== saved.heading;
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

export async function checkpointDepartedPlayer(room, player, challengeDone) {
  // Capture the final pose before asynchronous settlement. The player is
  // already detached from simulation; the earlier periodic batch still
  // must finish before writing this position.
  const previousCheckpoint = room._checkpointInFlight;
  const pose = player.interior?.returnAnchor ?? player;
  const finalPose = { x: pose.x, z: pose.z, heading: pose.heading, regionId: room.regionId };
  const missionDone = Promise.resolve().then(() => room.missions?.detach(player));
  const outcomes = await Promise.allSettled([
    missionDone,
    challengeDone,
    Promise.resolve().then(() => room.npcs?.detach(player)),
    player.finePending,
    player.pickupPending,
    Promise.resolve(previousCheckpoint).then(() => room.store.savePlayerCheckpoint(player.id, finalPose)),
    (async () => {
      // Mission settlement can award job points, cash, stats and a level-up
      // during disconnect. Capture the resulting state, not the prior one.
      // A failure in one persistence domain must not skip the other writes.
      await Promise.allSettled([missionDone, player.pickupPending, challengeDone]);
      await Promise.all([player.levelUpPending, persistPlayerCrime(room, player)]);
      await flushPlayerStats(room, player);
      if (Object.keys(player.statDeltas ?? {}).length) await flushPlayerStats(room, player);
    })(),
  ]);
  // Wait for all writes even after one has failed. The caller serializes
  // reconnects behind this cleanup; early rejection could load stale data.
  const errors = outcomes.filter(result => result.status === "rejected").map(result => result.reason);
  if (errors.length) throw new AggregateError(errors, "Player persistence failed");
}
