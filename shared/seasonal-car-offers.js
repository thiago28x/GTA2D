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
export const SEASONAL_CAR_OFFERS = Object.freeze(HOLIDAY_2026.filter(a=>a.kind==="car"&&Object.hasOwn(prices,a.id)).map(({id,name})=>{
  const {heatPrice,paint}=prices[id];
  return Object.freeze({id,name,heatPrice,paint,edition,
    startsAt:SEASONAL_CARS_STARTS_AT,endsAt:SEASONAL_CARS_ENDS_AT,
    // A price/model/window change invalidates outstanding confirmations.
    quoteVersion:[edition,id,heatPrice,paint,SEASONAL_CARS_STARTS_AT,SEASONAL_CARS_ENDS_AT].join("|"),
  });
}));
export function seasonalCarOffer(id) {
  return typeof id==="string" ? SEASONAL_CAR_OFFERS.find(offer=>offer.id===id) ?? SHOWROOM_CAR_OFFERS.find(offer=>offer.id===id) ?? null : null;
}

// The permanent showroom assortment has its own edition and native HEAT price.
// Bold curated paint matches real Vice Key photo art; regular owned vehicles can be resprayed.
// Ferrari-inspired Vice Rosa is always featured in hot Miami pink.
// All six featured stock cars retain their normal cash/traffic identities.
// One HEAT acquisition per SKU/account, independently of existing cash cars.
export const SHOWROOM_CAR_EDITION = "showroom-permanent";
export const SHOWROOM_CAR_OFFERS = Object.freeze([
  ["redWedgeSuper","Linguini Countash",1800,"#ffd026"],
  ["r34Skyline","Nissin Skyline R34",800,"#1780f7"],
  ["classicMuscle","Chevre Camero SS",500,"#ff8a19"],
  ["redHatchback","Folkswagen Gulf",200,"#11d8c1"],
  ["testarossaVice","Fettuccine Vice Rosa",1200,"#ff54a4"],
  ["bugattiHypercar","Baguette Chirp",2800,"#762cf7"],
].map(([id,name,heatPrice,paint])=>Object.freeze({id,name,heatPrice,paint,edition:SHOWROOM_CAR_EDITION,
  startsAt:null,endsAt:null,quoteVersion:[SHOWROOM_CAR_EDITION,id,heatPrice,paint].join("|")})));
