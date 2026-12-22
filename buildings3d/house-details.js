// Reuse the Building Preview's variation generator, without changing the dimensions
// of a building that was already fitted to its lot.
import {generateRecipeFromSeed} from "./recipes.js";
import { curatedHomePalettes, seedCuratedHome } from "./building-options.js";
import {varyPaletteAccents} from "./variations.js";
import {bayouAdditionForSeed} from "../shared/stilt-house-layout.js";

export const DETAILED_HOME_ARCHETYPES=new Set(["bungalow","porchCottage","stiltHouse","mobileHome","trailerHome","mansion"]);

export function detailHouseRecipe(base,seed=1) {
  if (base.npcProperty) return structuredClone(base); // Keep a named home recognizable.
  if (curatedHomePalettes(base)) {
    return seedCuratedHome({ ...structuredClone(base), features: { ...base.features, yardBase: false } }, seed);
  }
  const generated=generateRecipeFromSeed(seed,base.archetype);
  const recipe=structuredClone(base);
  recipe.seed=seed;
  if(generated.archetype===base.archetype){
    recipe.palette=varyPaletteAccents(generated.palette,seed);
    recipe.roofStyle=generated.roofStyle;
  } else if (recipe.palette) {
    recipe.palette=varyPaletteAccents(recipe.palette,seed);
  }
  const randomFeatures=generated.archetype===base.archetype?generated.features:{};
  recipe.features={...base.features,...randomFeatures,yardBase:false};
  if(base.archetype==="bungalow"){
    Object.assign(recipe.features,{doorAwning:true,tvAntenna:true,pottedShrubs:true,acUnit:true});
  }else if(base.archetype==="porchCottage"){
    Object.assign(recipe.features,{doorAwning:true,tvAntenna:false,acUnit:true});
  }
  if(["porchCottage","stiltHouse","mobileHome","trailerHome"].includes(base.archetype)
    && (base.archetype!=="trailerHome"||seed%3!==0)){
    recipe.details={roofAntenna:true,...(["porchCottage","stiltHouse"].includes(base.archetype)?{yardProps:true}:{}),
      ...(base.stilt?.variant==="bayouCabin"?{bayouAddition:bayouAdditionForSeed(seed)}:{})};
  }
  return recipe;
}
