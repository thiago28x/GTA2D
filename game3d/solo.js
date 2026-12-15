import { GameRoom } from "../shared/room.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { C2S, S2C, decodeMessage } from "../shared/protocol.js";
import { NpcService } from "../shared/npc-service.js";
import { NET_STATE } from "./net.js";

// Loop back the same input stream and snapshots without a socket or account.
export async function connectSolo(net, map, regionId) {
  const { colliders, initialParkedVehicles } = buildIslandStaticLayout({ map });
  let money = 500;
  const room = new GameRoom({
    map,
    regionId,
    colliders,
    parkedVehicles: initialParkedVehicles,
    maxPlayers: 1,
    npcs: new NpcService(null, regionId, map),
    store: {
      loadOrCreatePlayer: async ({ id, username, spawn }) => ({ id, username, ...spawn, money }),
      applyEconomyTx: async ({ deltaMoney }) => {
        money += deltaMoney;
        return { ok: true, money };
      },
      savePlayerCheckpoint: async () => {},
      savePlayerCheckpointsBatch: async () => {},
    },
  });
  const id = "solo";
  const { welcomePayload } = await room.addPlayer({
    id,
    username: "Driver",
    sendFn(raw) {
      const msg = decodeMessage(raw);
      if (msg.type === S2C.VEHICLE_META) net.onVehicleMeta(msg);
      if (msg.type === S2C.NPC_STATE) net.onNpcState(msg);
      if (msg.type === S2C.SNAPSHOT) {
        net.acknowledge(msg.self.lastSeq);
        net.onSnapshot(msg, net.predictedInputs());
      }
    },
  });
  net.playerId = id;
  net.netId = welcomePayload.netId;
  net.ws = {
    readyState: 1,
    close: () => room.stop(),
    send(raw) {
      const msg = decodeMessage(raw);
      switch (msg.type) {
        case C2S.INPUT:
          return room.enqueueInput(id, msg);
        case C2S.ATTACK:
          return room.handleAttack(id, msg);
        case C2S.VEHICLE_ENTER:
          return room.handleVehicleEnter(id, msg.vehicleId);
        case C2S.VEHICLE_EXIT:
          return room.handleVehicleExit(id);
        case C2S.NPC_ACTION:
          return room.handleNpcAction(id, msg);
      }
    },
  };
  net.soloRoom = room;
  net.state = NET_STATE.ONLINE;
  net.onWelcome(welcomePayload);
  net.onStatusChange({ status: "offline" });
  room.start();
  return room;
}
