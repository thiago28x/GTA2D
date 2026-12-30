import { GameRoom as SimulationRoom } from "../../shared/room.js";
import { MissionService } from "../services/mission-service.js";
import { NpcService } from "../../shared/npc-service.js";

import { listProperties } from "../../shared/property-catalog.js";
import { grantStoryProperty, ownsProperty } from "../db/properties.js";

export class GameRoom extends SimulationRoom {
  constructor(options = {}) {
    const region = options.regionId ?? "vice-key-1";
    const properties = listProperties(options.map, region);
    const grant = async (playerId, placementId) => {
      const store = options.store;
      if (!store?.housingPlaytest) return;
      const deed = properties.find(p => p.storyOnly && p.placementId === placementId);
      if (!deed) return; // A disabled/moved address must not break the original safehouse.
      if(!store.sql) {
        const progress=(await store.getMissionProgress(playerId)).find(p=>p.missionId==="pay_redban" && p.status==="succeeded");
        if(progress?.progress?.homeId===placementId && !progress.progress.housingIneligible)store.sessionHousing.grant(playerId,deed,"story");
        return;
      }
      const result = await grantStoryProperty(store.sql, playerId, deed);
      if (!result.ok) throw new Error(result.error);
    };
    super({
      ...options,
      missions: new MissionService(options.store, region, options.docksidePlaytest, options.map, grant),
      npcs: new NpcService(options.store, options.regionId ?? "vice-key-1", options.map ?? null,
        options.docksidePlaytest?.wakeUpBroke?.positions ?? null),
    });
    this.propertiesByDoor = new Map(properties.map(p => [p.doorId,p]));
  }

  // Each entrance is already its own player/visit instance. Never look up an
  // owner from a door or from client data: shared exteriors are not shared deeds.
  configurePropertyVisit(player, door, visit, {publish = true} = {}) {
    const property = this.propertiesByDoor.get(door.doorId);
    if (!property) return;
    if (this.store?.housingPlaytest) visit.propertyAccess = "tour"; // read-only while verifying
    if (!this.store?.sql && !this.store?.housingPlaytest) return;
    return Promise.resolve(this.store.sql ? ownsProperty(this.store.sql,player.id,property.id) : this.store.sessionHousing.owns(player.id,property.id)).then(owned => {
      if (this.players.get(player.id) !== player || player.interior !== visit) return;
      // An entrance lookup may finish after the same tour was upgraded by a purchase.
      if (visit.propertyAccess === "owner") return;
      if (!owned && !this.store.housingPlaytest) return; // original unowned visits unchanged when off
      visit.propertyAccess = owned ? "owner" : "tour";
      visit.property = {id:property.id,name:property.name,access:visit.propertyAccess};
      const resumed=owned && this.companions.resumeHome(player,visit);
      if(publish){
        this._sendInteriorState(player);
        if(resumed)this.companions.entered(player);
      }
    }).catch(error => console.warn("[housing] Could not verify a home visit:", error.message));
  }
}
