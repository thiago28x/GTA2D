import { encodeMessage, S2C, VEHICLE_STATE } from "./protocol.js";
import { getVehicleKind } from "./vehicle-ownership.js";

// Keep the original cosmetic event envelope compatible with older clients.
export const NPC_TRAFFIC_VOICE_EVENT = "npc_traffic_voice";
export const NPC_TRAFFIC_VOICE_RADIUS = 22;
const NPC_COOLDOWN_SECONDS = 1.2;
const LISTENER_COOLDOWN_SECONDS = 0.36;
const PRIORITY = { near: 0, alarm: 1, stolen: 2, hit: 3, riderLaunch: 4 };

export function createNpcTrafficVoiceEvents(room) {
  const nextNpcCue = new WeakMap();
  const nextListenerCue = new WeakMap();
  const candidates = [];

  function queue(cue, npc, vehicle) {
    const now = room.tickCount;
    if (now < (nextNpcCue.get(npc) ?? 0)) return;
    if (vehicle) {
      const kind = getVehicleKind(vehicle.modelId);
      if ((kind !== "car" && kind !== "truck" && kind !== "bike") ||
          (cue === "near" && (Math.abs(vehicle.speed) < 4 ||
            ![VEHICLE_STATE.DRIVEN, VEHICLE_STATE.TRAFFIC].includes(vehicle.state)))) return;
    }
    const { x, z } = cue === "riderLaunch" && vehicle ? vehicle : npc;
    candidates.push({ cue, npc, x, z });
  }

  function flush() {
    if (!candidates.length) return;
    const now = room.tickCount;
    const listeners = new Map();
    for (const item of candidates) {
      for (const id of room.grid.queryRadius(item.x, item.z, NPC_TRAFFIC_VOICE_RADIUS)) {
        const listener = room.players.get(id);
        if (!listener?.sendFn || listener.interior || listener.pendingRespawn ||
            now < (nextListenerCue.get(listener) ?? 0)) continue;
        const d = (listener.x - item.x) ** 2 + (listener.z - item.z) ** 2;
        const prev = listeners.get(listener);
        if (!prev || PRIORITY[item.cue] > PRIORITY[prev.item.cue] ||
            (item.cue === prev.item.cue && d < prev.d)) listeners.set(listener, { item, d });
      }
    }
    for (const [listener, { item }] of listeners) {
      const { cue, npc, x, z } = item;
      if (!item.payload) item.payload = encodeMessage({
        type: S2C.PLAYER_EVENT,
        event: NPC_TRAFFIC_VOICE_EVENT,
        cue, npcId: npc.id, presetId: npc.presetId,
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
      });
      try { listener.sendFn(item.payload); } catch { continue; }
      nextNpcCue.set(npc, now + Math.ceil(room.tickRate * NPC_COOLDOWN_SECONDS));
      nextListenerCue.set(listener, now + Math.ceil(room.tickRate * LISTENER_COOLDOWN_SECONDS));
    }
    candidates.length = 0;
  }

  return { queue, flush };
}
