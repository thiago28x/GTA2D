import { encodeMessage, S2C, VEHICLE_STATE } from "./protocol.js";
import { getVehicleKind } from "./vehicle-ownership.js";

export const NPC_TRAFFIC_VOICE_EVENT = "npc_traffic_voice";
export const NPC_TRAFFIC_VOICE_RADIUS = 22;
const NPC_COOLDOWN_SECONDS = 1.2;
const LISTENER_COOLDOWN_SECONDS = 0.36;

export function createNpcTrafficVoiceEvents(room) {
  const nextNpcCue = new WeakMap();
  const nextListenerCue = new WeakMap();
  const candidates = [];

  function queue(cue, npc, vehicle) {
    const now = room.tickCount;
    const kind = getVehicleKind(vehicle.modelId);
    if (now < (nextNpcCue.get(npc) ?? 0) || (kind !== "car" && kind !== "truck" && kind !== "bike") ||
        (cue === "near" && (Math.abs(vehicle.speed) < 4 ||
          ![VEHICLE_STATE.DRIVEN, VEHICLE_STATE.TRAFFIC].includes(vehicle.state)))) return;
    candidates.push({ cue, npc, x: npc.x, z: npc.z });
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
        if (!prev || (item.cue === "hit" && prev.item.cue !== "hit") ||
            (item.cue === prev.item.cue && d < prev.d)) listeners.set(listener, { item, d });
      }
    }
    for (const [listener, { item }] of listeners) {
      const { cue, npc, x, z } = item;
      if (!item.payload) item.payload = encodeMessage({
        type: S2C.PLAYER_EVENT,
        event: NPC_TRAFFIC_VOICE_EVENT,
        cue, npcId: npc.id,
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
