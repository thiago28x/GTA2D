// Authoritative limited-edition vehicle offer definitions. Clients may use these
// to show price while the network loads, but only the server knows availability.
// A sold vehicle remains owned and playable after the offer window.
import { HOLIDAY_2026 } from "./holiday-2026-catalog.js";

export const SEASONAL_CARS_STARTS_AT = "2026-12-22T00:00:00.000Z";
export const SEASONAL_CARS_ENDS_AT = "2027-01-01T00:00:00.000Z";
const edition = "christmas-2026";
const prices = Object.freeze({
  "xmas-countash-noel": {heatPrice:2800,paint:"#a5122c"},
  "xmas-skyline-arctic": {heatPrice:1200,paint:"#9bd3df"},
  "xmas-mistletoe-lowrider": {heatPrice:800,paint:"#10604a"},
  "xmas-santas-getaway": {heatPrice:500,paint:"#9b3441"},
});
export const SEASONAL_CAR_OFFERS = Object.freeze(HOLIDAY_2026.filter(a=>a.kind==="car").map(({id,name})=>{
  const {heatPrice,paint}=prices[id];
  return Object.freeze({id,name,heatPrice,paint,edition,
    startsAt:SEASONAL_CARS_STARTS_AT,endsAt:SEASONAL_CARS_ENDS_AT,
    // A price/model/window change invalidates outstanding confirmations.
    quoteVersion:[edition,id,heatPrice,paint,SEASONAL_CARS_STARTS_AT,SEASONAL_CARS_ENDS_AT].join("|"),
  });
}));
export function seasonalCarOffer(id) {
  return typeof id==="string" ? SEASONAL_CAR_OFFERS.find(offer=>offer.id===id) ?? null : null;
}
