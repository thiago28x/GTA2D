import {buildNpc} from "../npcs3d/builders.js";
import {isCompanionDress} from "../shared/companion-wardrobe.js";

let factory,loading;
// Load art only for an equipped actor. On a slow connection keep displaying
// the original rig until the next render can replace it with the dressed one.
export function readyOutfit(id){
  if(!id || !isCompanionDress(id))return null;
  if(!loading)loading=import("../npcs3d/holiday-dresses.js").then(mod=>{
    factory=mod.buildHolidayDress;
  }).catch(()=>console.warn("[wardrobe] Dress art unavailable"));
  return factory?id:null;
}
export function buildCompanionLook(presetId,outfitId,options){
  if(factory && isCompanionDress(outfitId)){
    try{
      const fitted=factory(outfitId,{...options,wearer:presetId});
      if(fitted)return fitted;
    }catch{ /* A retired or incompatible rig keeps its normal look. */ }
  }
  return buildNpc(presetId,options);
}
