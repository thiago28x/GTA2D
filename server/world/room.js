import { GameRoom as SimulationRoom } from "../../shared/room.js";
import { MissionService } from "../services/mission-service.js";
import { NpcService } from "../../shared/npc-service.js";

export class GameRoom extends SimulationRoom {
  constructor(options = {}) {
    super({
      ...options,
      missions: new MissionService(options.store, options.regionId ?? "vice-key-1", options.docksidePlaytest, options.map),
      npcs: new NpcService(options.store, options.regionId ?? "vice-key-1", options.map ?? null,
        options.docksidePlaytest?.wakeUpBroke?.positions ?? null, options.docksidePlaytest?.live === true),
    });
  }
}
