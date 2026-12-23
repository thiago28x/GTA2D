import { SEASONAL_CAR_OFFERS, SHOWROOM_CAR_OFFERS, SHOWROOM_CAR_EDITION } from "../../shared/seasonal-car-offers.js";
import { VEHICLE_SPECS, isPremiumVehicle } from "../../shared/vehicle-catalog.js";
import { getVehicleKind } from "../../shared/vehicle-ownership.js";

// Optional operational stops for new sales only; receipts and collection
// delivery keep working. Christmas timing never affects the stock showroom.
const pausedFlag=value=>/^(?:1|true|yes)$/i.test(value??"");
export function seasonalSalesPaused() {
  return pausedFlag(process.env.SEASONAL_CARS_PAUSED);
}
export function showroomSalesPaused() {
  return pausedFlag(process.env.SHOWROOM_CARS_PAUSED);
}
export function seasonalSaleError(offer,{now=Date.now(),paused,storageReady=true}={}) {
  if (!Number.isFinite(now)) return "VEHICLE_UNAVAILABLE";
  const permanent=offer.edition===SHOWROOM_CAR_EDITION;
  if (offer.endsAt&&now>=Date.parse(offer.endsAt)) return "SEASON_ENDED";
  if (offer.startsAt&&now<Date.parse(offer.startsAt)) return "SEASON_NOT_STARTED";
  if (paused??(permanent?showroomSalesPaused():seasonalSalesPaused())) return "SALES_PAUSED";
  if (!storageReady) return "POSTGRES_REQUIRED";
  if (!Object.hasOwn(VEHICLE_SPECS,offer.id)||getVehicleKind(offer.id)!=="car"
      ||isPremiumVehicle(offer.id)===permanent) return "VEHICLE_UNAVAILABLE";
  return null;
}
function publicOffers(offers,{now=Date.now(),storageReady=false,paused}={}) {
  return offers.map(offer=>{
    const unavailable=seasonalSaleError(offer,{now,storageReady,paused});
    return {...offer,available:!unavailable,unavailable};
  });
}
export function publicSeasonalCars(options) {
  return publicOffers(SEASONAL_CAR_OFFERS,options);
}
export function publicShowroomCars(options) {
  return publicOffers(SHOWROOM_CAR_OFFERS,options);
}
