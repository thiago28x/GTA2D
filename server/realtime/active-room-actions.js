import { C2S } from "../../shared/protocol.js";

const reportError = (type, error) => {
  // Packet bodies can include private player content. Log the action category
  // and exception class only, not the untrusted packet or payload.
  console.warn("[ws] Room action failed", type, error?.name ?? "Error");
};

/**
 * Dispatch the existing room action without awaiting ordinary movement/input.
 * Observe every returned promise, including companion, shop and interior
 * actions. Room-owned pending work and durability tracking stay in the room.
 * Return false for transport-level packets (chat/ping) or unknown types.
 */
export function dispatchActiveRoomAction(room, playerId, msg, devMode, onError = reportError) {
  try {
    let result;
    switch (msg.type) {
      case C2S.INPUT: result = room.enqueueInput(playerId, msg); break;
      case C2S.ATTACK: result = room.handleAttack(playerId, msg); break;
      case C2S.VEHICLE_ENTER: result = room.handleVehicleEnter(playerId, msg.vehicleId, msg.actionId); break;
      case C2S.VEHICLE_EXIT: result = room.handleVehicleExit(playerId, msg.actionId); break;
      case C2S.DEV_SPAWN_CAR:
        if (devMode) result = room.handleDevSpawnCar(playerId);
        break;
      case C2S.FOAM_REPAIR: result = room.handleRespray(playerId, "repair", msg); break;
      case C2S.RESPRAY_QUOTE:
      case C2S.RESPRAY_CONFIRM:
        result = room.handleRespray(playerId, msg.type === C2S.RESPRAY_QUOTE ? "quote" : "confirm", msg); break;
      case C2S.MISSION_ACTION: result = room.handleMissionAction(playerId, msg); break;
      case C2S.NPC_ACTION: result = room.handleNpcAction(playerId, msg); break;
      case C2S.INTERIOR_ENTER: result = room.handleInteriorEnter(playerId, msg.doorId, { viaGarage: Boolean(msg.viaGarage), bayIndex: msg.bayIndex ?? null }); break;
      case C2S.INTERIOR_MOVE: result = room.handleInteriorMove(playerId, msg); break;
      case C2S.INTERIOR_EXIT: result = room.handleInteriorExit(playerId, msg.visitId, { vehicleId: msg.vehicleId ?? null }); break;
      case C2S.INTERIOR_TRANSACT: result = room.handleInteriorTransact(playerId, msg); break;
      case C2S.PICKUP_CLAIM: result = room.handlePickupClaim(playerId, msg.pickupId); break;
      case C2S.COLLECTION_ACTION: result = room.handleCollectionAction(playerId, msg); break;
      case C2S.SHOP_BUY: result = room.handleShopBuy(playerId, msg); break;
      case C2S.PLAYER_ACTION: result = room.interactions?.handleAction(playerId, msg); break;
      default: return false;
    }
    if (result && typeof result.then === "function") {
      Promise.resolve(result).catch(error => onError(msg.type, error));
    }
  } catch (error) {
    onError(msg.type, error);
  }
  return true;
}
