// Public merchandising projection. The real dealership, deed and HEAT routes
// remain authoritative; this endpoint never reads private wallets or creates orders.
import { listProperties } from "../../shared/property-catalog.js";
import { DEALERSHIP_CATALOG, extractDealershipsFromMap } from "../../shared/vehicle-ownership.js";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import { HOME_LISTINGS } from "../../shared/home-listings.js";
import { SLOTS } from "../../auto-shop/catalog.js";
import { heatCatalog } from "./heat-catalog.js";
import { publicSeasonalCars,publicShowroomCars } from "./seasonal-cars.js";
import { SHOWROOM_CAR_OFFERS } from "../../shared/seasonal-car-offers.js";

export const FEATURED_CARS = SHOWROOM_CAR_OFFERS.map(({id,paint})=>[id,paint]);
const FEATURED_ESTATES = ["mansion_maravilla", "mansion_tidelens", "mansion_aurelia"];
export function buildShowroomCatalog({map, packs, dailyHeat, checkoutEnabled, housingEnabled, premiumEnabled, commerceReady=Boolean(checkoutEnabled), seasonalCars=publicSeasonalCars(),showroomCars=publicShowroomCars()}) {
  const dealer = extractDealershipsFromMap(map)[0];
  const stockOffers=new Map(showroomCars.map(offer=>[offer.id,offer]));
  const cars = [...new Map([...FEATURED_CARS, ...DEALERSHIP_CATALOG.filter(c=>!FEATURED_CARS.some(([id])=>id===c.modelId)).map(c=>[c.modelId,c.defaultPaint])]).entries()].flatMap(([id,color]) => {
    const spec = VEHICLE_SPECS[id];
    if (!spec) return [];
    const retail = dealer && DEALERSHIP_CATALOG.find(c=>c.modelId===id);
    return [{ ...stockOffers.get(id),id, name:spec.name, color, speed:Math.round(spec.maxSpeed*3.6), acceleration:spec.accel,
      cashPrice:retail?.price ?? null, dealer:retail ? dealer.label : null }];
  });
  // Keep published address prices and storage in sync with the actual map.
  const homes = listProperties(map,"vice-key-1").filter(p=>!p.storyOnly).map(p=>({
    id:p.id, modelId:p.modelId, name:p.name, cashPrice:p.cashPrice, heatPrice:p.heatPrice,
    capacity:p.capacity, storageKind:p.storageKind, available:!!housingEnabled && (!p.heatPrice || !!premiumEnabled),
  }));
  const estates = FEATURED_ESTATES.flatMap(id => {
    const home = HOME_LISTINGS.find(h=>h.id===id);
    return home ? [{id, name:home.name, description:home.description}] : [];
  });
  const cosmetics = SLOTS.flatMap(slot=>slot.options.filter(part=>heatCatalog.has(slot.id+":"+part.id)).map(part=>({
    id:slot.id+":"+part.id, name:part.label, description:part.desc, kind:slot.id,
    heatPrice:heatCatalog.get(slot.id+":"+part.id), color:part.color, swatch:part.swatch
  })));
  return {cars, homes, estates, cosmetics, seasonalCars, packs, dailyHeat, checkoutEnabled:!!checkoutEnabled, commerceReady:!!commerceReady};
}
