import { SEASONAL_CAR_OFFERS } from "../../shared/seasonal-car-offers.js";
import { isPremiumVehicle } from "../../shared/vehicle-catalog.js";
import { getVehicleKind } from "../../shared/vehicle-ownership.js";

// Optional operational stop for new sales only; receipts and collection delivery
// continue to work after a pause/expiration. Not a dev-mode restriction.
export function seasonalSalesPaused() {
  return /^(?:1|true|yes)$/i.test(process.env.SEASONAL_CARS_PAUSED ?? "");
}
export function seasonalSaleError(offer,{now=Date.now(),paused=seasonalSalesPaused(),storageReady=true}={}) {
  if (!Number.isFinite(now)) return "VEHICLE_UNAVAILABLE";
  if (now>=Date.parse(offer.endsAt)) return "SEASON_ENDED";
  if (now<Date.parse(offer.startsAt)) return "SEASON_NOT_STARTED";
  if (paused) return "SALES_PAUSED";
  if (!storageReady) return "POSTGRES_REQUIRED";
  if (!isPremiumVehicle(offer.id) || getVehicleKind(offer.id)!=="car") return "VEHICLE_UNAVAILABLE";
  return null;
}
export function publicSeasonalCars({now=Date.now(),storageReady=false,paused=seasonalSalesPaused()}={}) {
  return SEASONAL_CAR_OFFERS.map(offer=>{
    const unavailable=seasonalSaleError(offer,{now,storageReady,paused});
    return {...offer,available:!unavailable,unavailable};
  });
}
