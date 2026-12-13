import { GameRoom as SimulationRoom } from "../../shared/room.js";
import { MissionService } from "../services/mission-service.js";

export class GameRoom extends SimulationRoom {
  constructor(options = {}) {
    super({
      ...options,
      missions: new MissionService(options.store, options.regionId ?? "vice-key-1"),
    });
  }
}
