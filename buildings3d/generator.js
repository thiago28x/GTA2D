import * as THREE from 'three';
import { createTVAntenna } from './props.js';
import { buildBungalow } from "./archetypes/bungalow.js";
import { buildPorchCottage } from "./archetypes/porchCottage.js";
import { buildStiltHouse } from "./archetypes/stiltHouse.js";
import { buildRoadsideStand } from "./archetypes/roadsideStand.js";
import { buildCommercialHall } from "./archetypes/commercialHall.js";
import { buildMobileHome } from "./archetypes/mobileHome.js";
import { buildRedbanMarina } from "./archetypes/redbanMarina.js";
import { buildParkingLot } from "./archetypes/parkingLot.js";
import { buildCivicStation } from "./archetypes/civicStation.js";
import { buildMiamiHotel } from "./archetypes/miamiHotel.js";
import { buildWaterTower } from "./archetypes/waterTower.js";
import { buildLandmark } from "./archetypes/landmarks.js";
import { buildMansion } from "./archetypes/mansions.js";
import { buildTrailerHome } from "./archetypes/trailers.js";
import { buildTravisMotorhome, buildPayNSpray } from "./archetypes/storyLocations.js";
import { buildAmmuNation } from "./archetypes/ammuNation.js";
import { buildDonutShop } from "./archetypes/donutShop.js";
import { buildTikiBar, buildNeonBar, buildFishBar } from "./archetypes/diveBars.js";
import { buildEnclosedGarage } from "./archetypes/enclosedGarage.js";
import { buildWaveMall } from "./archetypes/waveMall.js";
import { buildCherryPoppers } from "./archetypes/cherryPoppers.js";
import { buildMidnightBar } from "./archetypes/midnightBar.js";
import { buildFloridaSuburban } from "./archetypes/floridaSuburban.js";
import { buildGatorGals } from "./archetypes/gatorGals.js";
import { buildMelons } from "./archetypes/melons.js";
import { buildTacoTantrum } from "./archetypes/tacoTantrum.js";

export { PALETTES, PRESETS, BUILDING_CATEGORIES, HOTEL_PALETTES, generateRecipeFromSeed } from "./recipes.js";

const ARCHETYPE_BUILDERS = {
  bungalow: buildBungalow,
  porchCottage: buildPorchCottage,
  stiltHouse: buildStiltHouse,
  roadsideStand: buildRoadsideStand,
  commercialHall: buildCommercialHall,
  mobileHome: buildMobileHome,
  redbanMarina: buildRedbanMarina,
  parkingLot: buildParkingLot,
  civicStation: buildCivicStation,
  miamiHotel: buildMiamiHotel,
  waterTower: buildWaterTower,
  landmark: buildLandmark,
  mansion: buildMansion,
  trailerHome: buildTrailerHome,
  travisMotorhome: buildTravisMotorhome,
  payNSpray: buildPayNSpray,
  ammuNation: buildAmmuNation,
  donutShop: buildDonutShop,
  tikiBar: buildTikiBar,
  neonBar: buildNeonBar,
  fishBar: buildFishBar,
  enclosedGarage: buildEnclosedGarage,
  waveMall: buildWaveMall,
  cherryPoppers: buildCherryPoppers,
  midnightBar: buildMidnightBar,
  floridaSuburban: buildFloridaSuburban,
  gatorGals: buildGatorGals,
  melons: buildMelons,
  tacoTantrum: buildTacoTantrum,
};
/**
 * Unified entry point: dispatches to the recipe's isolated archetype builder
 * and returns { group, dispose }.
 */
export function buildProceduralHouse(recipe) {
  const archetype = recipe.archetype || "bungalow";
  const builder = ARCHETYPE_BUILDERS[archetype] || buildBungalow;
  const modelScale = recipe.modelScale ?? 1;
  if (!Number.isFinite(modelScale) || modelScale <= 0) {
    throw new RangeError(`Invalid building modelScale: ${modelScale}`);
  }
  const textures = [];

  const group = builder(recipe, textures);
  if (recipe.details?.roofAntenna) {
    // Find the native roof surface instead of assuming that every archetype has the same roof height.
    group.updateMatrixWorld(true);
    const ray=new THREE.Raycaster(new THREE.Vector3(.32,30,-.48),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(group,true).find(({object})=>!object.userData.groundPad);
    if (hit?.point.y>1.9) {
      const antenna=createTVAntenna();
      antenna.scale.setScalar(.67);
      antenna.rotation.y=(recipe.seed%13)*.18;
      antenna.position.copy(hit.point);
      antenna.userData.buildingProp = "roofAntenna";
      group.add(antenna);
    }
  }
  // Offsets are relative to the original placement in the prop parent's frame.
  // Apply before scaling or batching, both in the editor and in gameplay.
  if (recipe.propOffsets) group.traverse(part => {
    const id = part.userData.buildingProp;
    const offset = id && recipe.propOffsets[id];
    if (offset) {
      part.position.x += offset[0];
      part.position.z += offset[1];
    }
  });
  group.name = recipe.label || "ProceduralBuilding";
  group.scale.setScalar(modelScale);
  group.userData.modelScale = modelScale;
  group.userData.buildingCategory = recipe.category ?? null;
  group.userData.buildingArchetype = archetype;

  return {
    group,
    dispose() {
      group.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      textures.forEach((t) => t.dispose());
    },
  };
}
