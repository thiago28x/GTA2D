import {collectionMuseumRoom,pawnShopRoom,outfittersRoom,fishMarketRoom} from "./service-room-collection.js";
import {fishPackingRoom} from "./service-room-fish-packing.js";
import {redbanRoom} from "./service-room-redban.js";
import {bobGarageRoom} from "./service-room-bob.js";
import {laurelRoom} from "./service-room-laurel.js";
import {baitRoom} from "./service-room-bait.js";
import {luckyTideCasinoRoom} from "./service-room-lucky-tide.js";

export const SERVICE_INTERIORS=Object.freeze({
  fishPacking:fishPackingRoom,
  redbanHangar:redbanRoom,
  bobGarage:bobGarageRoom,
  laurelLobby:laurelRoom,
  sundialBait:baitRoom,
  collectionMuseum:collectionMuseumRoom,
  pawnShop:pawnShopRoom,
  outfitters:outfittersRoom,
  fishMarket:fishMarketRoom,
  luckyTideCasino:luckyTideCasinoRoom,
});
export const isServiceInterior=type=>Object.hasOwn(SERVICE_INTERIORS,type);
