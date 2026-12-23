import { isPremiumVehicle } from "../shared/vehicle-catalog.js";
import { vehicleZoneWeight } from "../shared/vehicle-zones.js";
import { canEnableInTraffic } from "../shared/vehicle-traffic-overrides.js";

export function hasBaseTraffic(spec){
  return Boolean(spec?.pools?.includes("traffic")&&!isPremiumVehicle(spec.id));
}
export function trafficDraftSpawnWeight(spec,override,trialWeight,zoneId){
  const trial=trialWeight!==null&&trialWeight!==undefined;
  const granted=Boolean(override?.traffic||trial&&canEnableInTraffic(spec));
  if(!spec||!granted&&!hasBaseTraffic(spec))return 0;
  const rarity=trial?trialWeight:override?Number(override.weight)||0:Number(spec.rarityWeight)||0;
  if(!(rarity>0))return 0;
  // Use the current working entitlement, not the imported saved override.
  // An enabled formerly non-road car must retain its zone eligibility as
  // soon as the draft is written, without requiring a reload.
  const zoneSpec=granted&&!spec.pools?.includes("traffic")?{...spec,pools:[...(spec.pools??[]),"traffic"]}:spec;
  return rarity*vehicleZoneWeight(zoneSpec,zoneId);
}
export function setTrafficDraftWeight(overrides,spec,weight){
  if(!spec||!canEnableInTraffic(spec)&&!hasBaseTraffic(spec))return;
  if(!(weight>0)){
    if(hasBaseTraffic(spec))overrides[spec.id]={weight:0};
    else delete overrides[spec.id];
  }else{
    overrides[spec.id]=hasBaseTraffic(spec)?{weight}:{weight,traffic:true};
  }
}
