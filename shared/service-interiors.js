import {fishPackingRoom} from "./service-room-fish-packing.js";
import {redbanRoom} from "./service-room-redban.js";
import {bobGarageRoom} from "./service-room-bob.js";
import {laurelRoom} from "./service-room-laurel.js";
import {baitRoom} from "./service-room-bait.js";

export const SERVICE_INTERIORS=Object.freeze({
  fishPacking:fishPackingRoom,
  redbanHangar:redbanRoom,
  bobGarage:bobGarageRoom,
  laurelLobby:laurelRoom,
  sundialBait:baitRoom,
});
export const isServiceInterior=type=>Object.hasOwn(SERVICE_INTERIORS,type);
