import {collectionMuseumRoom,pawnShopRoom,outfittersRoom,fishMarketRoom} from "./service-room-collection.js";
import {fishPackingRoom} from "./service-room-fish-packing.js";
import {redbanRoom} from "./service-room-redban.js";
import {bobGarageRoom} from "./service-room-bob.js";
import {laurelRoom} from "./service-room-laurel.js";
import {baitRoom} from "./service-room-bait.js";
import {luckyTideCasinoRoom} from "./service-room-lucky-tide.js";
import {NIGHTLIFE_ROOMS} from "./landmark-nightlife-rooms.js";
import {ENTERTAINMENT_ROOMS} from "./landmark-entertainment-rooms.js";
import {AQUARIUM_CHAPEL_ROOMS} from "./landmark-aquarium-chapel-rooms.js";
import {CHAPEL_ROOMS} from "./landmark-chapel-rooms.js";
import {tidalWaveAeroPlan} from "./aero-wave-layout.js";

export const LANDMARK_INTERIORS=Object.freeze({...NIGHTLIFE_ROOMS,...ENTERTAINMENT_ROOMS,...AQUARIUM_CHAPEL_ROOMS,...CHAPEL_ROOMS,tidalWaveMall:tidalWaveAeroPlan});
export const isLandmarkInterior=type=>Object.hasOwn(LANDMARK_INTERIORS,type);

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
  ...LANDMARK_INTERIORS,
});
export const isServiceInterior=type=>Object.hasOwn(SERVICE_INTERIORS,type);
