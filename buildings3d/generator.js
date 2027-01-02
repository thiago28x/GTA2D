import * as THREE from 'three';
import { capturePrivateBuildingResources } from './geometry.js';
import { createTVAntenna } from './props.js';
import { collectExteriorProps, mergeExteriorPropOffsets, parseExteriorDupId } from '../shared/exterior-furniture-layout.js';
import { buildBungalow } from "./archetypes/bungalow.js";
import { buildPorchCottage } from "./archetypes/porchCottage.js";
import { buildStiltHouse } from "./archetypes/stiltHouse.js";
import { buildRoadsideStand } from "./archetypes/roadsideStand.js";
import { buildCommercialHall } from "./archetypes/commercialHall.js";
import { buildMobileHome } from "./archetypes/mobileHome.js";
import { buildRedbanMarina } from "./archetypes/redbanMarina.js";
import { buildWhisperQuietAirboats } from "./archetypes/whisperQuietAirboats.js";
import { buildParkingLot } from "./archetypes/parkingLot.js";
import { buildCivicStation } from "./archetypes/civicStation.js";
import { buildMiamiHotel } from "./archetypes/miamiHotel.js";
import { buildWaterTower } from "./archetypes/waterTower.js";
import { buildLandmark } from "./archetypes/landmarks.js";
import { buildLuxuryEstate } from "./archetypes/luxuryEstate.js";
import { buildLegacyPlacedMansion } from "./archetypes/legacyPlacedMansions.js";
import { buildTrailerHome } from "./archetypes/trailers.js";
import { buildTravisMotorhome, buildPayNSpray } from "./archetypes/storyLocations.js";
import { buildAmmuNation } from "./archetypes/ammuNation.js";
import { buildDonutShop } from "./archetypes/donutShop.js";
import { buildTikiBar, buildNeonBar, buildFishBar } from "./archetypes/diveBars.js";
import { buildEnclosedGarage } from "./archetypes/enclosedGarage.js";
import { buildFishermansTrophyWall } from "./archetypes/fishermansTrophyWall.js";
import { buildWaveMall } from "./archetypes/waveMall.js";
import { buildGatorEncounter } from "./archetypes/gatorEncounter.js";
import { buildWrongTrailerRamp } from "./archetypes/wrongTrailerRamp.js";
import { buildFutureLuxuryCondos } from "./archetypes/futureLuxuryCondos.js";
import { buildWalkItOff } from "./archetypes/walkItOff.js";
import { buildDefinitelyYours } from "./archetypes/definitelyYours.js";
import { buildCherryPoppers } from "./archetypes/cherryPoppers.js";
import { buildSlipAndSue } from "./archetypes/slipAndSue.js";
import { buildSunshineStuntLot } from "./archetypes/sunshineStuntLot.js";
import { buildPondHopperAir } from "./archetypes/pondHopperAir.js";
import { buildHurricanePrep } from "./archetypes/hurricanePrep.js";
import { buildFlamingoTurf } from "./archetypes/flamingoTurf.js";
import { buildMidnightBar } from "./archetypes/midnightBar.js";
import { buildParWars } from "./archetypes/parWars.js";
import { buildPeelStop } from "./archetypes/peelStop.js";
import { buildBadCoconut, buildBurnNotice, buildLastResort } from "./archetypes/beachKiosks.js";
import { buildBluthsFrozenBanana } from "./archetypes/bluthsFrozenBanana.js";
import { buildGatorCrossing } from "./archetypes/gatorCrossing.js";
import { buildFloridaSuburban } from "./archetypes/floridaSuburban.js";
import {buildCollectionMuseum} from "./archetypes/collectionMuseum.js";
import { buildPelicanBank } from "./archetypes/pelicanBank.js";
import { buildLuckyTideCasino } from "./archetypes/luckyTideCasino.js";
import { buildViceLandmark } from "./archetypes/viceLandmarks.js";
import { buildGatorGals } from "./archetypes/gatorGals.js";
import { buildMelons } from "./archetypes/melons.js";
import { buildTacoTantrum } from "./archetypes/tacoTantrum.js";
import { buildThreeSips } from "./archetypes/threeSips.js";

import { buildCluckTilDawn } from "./archetypes/cluckTilDawn.js";

import { buildCrustIssues } from "./archetypes/crustIssues.js";
import { buildBrainFreezeBureau } from "./archetypes/brainFreezeBureau.js";
import { buildLastStop } from "./archetypes/lastStop.js";
import { buildSunburnDepot } from "./archetypes/sunburnDepot.js";
import { buildLegalCatch } from "./archetypes/legalCatch.js";
import { buildBadDecisionsDeli } from "./archetypes/badDecisionsDeli.js";

import { buildPartialOceanView } from "./archetypes/partialOceanView.js";

import { buildVacancyIssues } from "./archetypes/vacancyIssues.js";

import { buildKnotYourYacht } from "./archetypes/knotYourYacht.js";
import { buildPalmPending } from "./archetypes/palmPending.js";
import { buildNoQuestionsStorage } from "./archetypes/noQuestionsStorage.js";
import { buildHumanToast } from "./archetypes/humanToast.js";
import { buildRefundPelican } from "./archetypes/refundPelican.js";
import { buildAlmostNewAuto } from "./archetypes/almostNewAuto.js";
import { buildSofaKingTired } from "./archetypes/sofaKingTired.js";
import { buildBeigeCompliance } from "./archetypes/beigeCompliance.js";
import { buildSuddenFoam } from "./archetypes/suddenFoam.js";

export { PALETTES, PRESETS, BUILDING_CATEGORIES, HOTEL_PALETTES, generateRecipeFromSeed } from "./recipes.js";

const ARCHETYPE_BUILDERS = {
  bungalow: buildBungalow,
  porchCottage: buildPorchCottage,
  stiltHouse: buildStiltHouse,
  roadsideStand: buildRoadsideStand,
  commercialHall: buildCommercialHall,
  palmPending: buildPalmPending,
  mobileHome: buildMobileHome,
  knotYourYacht: buildKnotYourYacht,
  redbanMarina: buildRedbanMarina,
  whisperQuietAirboats: buildWhisperQuietAirboats,
  parkingLot: buildParkingLot,
  civicStation: buildCivicStation,
  miamiHotel: buildMiamiHotel,
  waterTower: buildWaterTower,
  landmark: buildLandmark,
  mansion: (recipe,textures)=>recipe.legacyPlacedMansion
    ? buildLegacyPlacedMansion(recipe,textures) : buildLuxuryEstate(recipe,textures),
  trailerHome: buildTrailerHome,
  travisMotorhome: buildTravisMotorhome,
  payNSpray: buildPayNSpray,
  ammuNation: buildAmmuNation,
  donutShop: buildDonutShop,
  tikiBar: buildTikiBar,
  neonBar: buildNeonBar,
  fishBar: buildFishBar,
  enclosedGarage: buildEnclosedGarage,
  fishermansTrophyWall: buildFishermansTrophyWall,
  waveMall: buildWaveMall,
  wrongTrailerRamp: buildWrongTrailerRamp,
  futureLuxuryCondos: buildFutureLuxuryCondos,
  walkItOff: buildWalkItOff,
  definitelyYours: buildDefinitelyYours,
  cherryPoppers: buildCherryPoppers,
  partialOceanView: buildPartialOceanView,
  gatorEncounter: buildGatorEncounter,
  pondHopperAir: buildPondHopperAir,
  hurricanePrep: buildHurricanePrep,
  flamingoTurf: buildFlamingoTurf,
  midnightBar: buildMidnightBar,
  vacancyIssues: buildVacancyIssues,
  slipAndSue: buildSlipAndSue,
  sunshineStuntLot: buildSunshineStuntLot,
  peelStop: buildPeelStop,
  bluthsFrozenBanana: buildBluthsFrozenBanana,
  badCoconut: buildBadCoconut,
  burnNotice: buildBurnNotice,
  lastResort: buildLastResort,
  gatorCrossing: buildGatorCrossing,
  floridaSuburban: buildFloridaSuburban,
  gatorGals: buildGatorGals,
  pelicanBank: buildPelicanBank,
  luckyTideCasino: buildLuckyTideCasino,
  viceLandmark: buildViceLandmark,
  collectionMuseum:buildCollectionMuseum,
  melons: buildMelons,
  tacoTantrum: buildTacoTantrum,
  cluckTilDawn: buildCluckTilDawn,
  crustIssues: buildCrustIssues,
  threeSips: buildThreeSips,
  brainFreezeBureau: buildBrainFreezeBureau,
  lastStop: buildLastStop,
  sunburnDepot: buildSunburnDepot,
  legalCatch: buildLegalCatch,
  badDecisionsDeli: buildBadDecisionsDeli,
  parWars: buildParWars,
  noQuestionsStorage: buildNoQuestionsStorage,
  humanToast: buildHumanToast,
  refundPelican: buildRefundPelican,
  almostNewAuto: buildAlmostNewAuto,
  sofaKingTired: buildSofaKingTired,
  beigeCompliance: buildBeigeCompliance,
  suddenFoam: buildSuddenFoam,
};
// A procedural builder declares its private textures explicitly. Keep their
// ownership out of userData: editor clones share materials but are not owners.
// Disposing a detached owner releases only its declared textures, not the
// module-level textures/materials/geometries used by common props.
const proceduralTextures = new WeakMap();
const editorProceduralOwners=new WeakMap();
const retiredEditorOwners=new WeakSet();

function groupResources(group){
  const result=new Set();
  group.traverse(obj=>{
    if(!obj.isMesh)return;
    if(obj.geometry)result.add(obj.geometry);
    for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])if(mat)result.add(mat);
  });
  return result;
}

// Only explicitly captured allocations and materials referencing the
// builder's own declared textures qualify. Never infer ownership from an
// arbitrary traversed material or a cached Mangrove/Rust shared primitive.
function registerEditorHouse(group,resources,textures){
  const live=groupResources(group);
  for(const r of [...resources])if(!live.has(r))resources.delete(r);
  for(const r of live){
    if(r.isMaterial&&[r.map,r.emissiveMap,r.normalMap,r.roughnessMap,r.metalnessMap,r.bumpMap,r.aoMap,r.alphaMap,r.lightMap].some(t=>textures.has(t)))resources.add(r);
  }
  editorProceduralOwners.set(group,{resources,textures,refs:1,pruned:false,skipped:new Set()});
}

// Editor record-local merged buffers are explicitly owned by batchEditableModel.
// Keep them in the same owner lifetime so a clone sharing its source's
// merged geometry cannot lose a GPU buffer before the last alias retires.
export function adoptProceduralHouseEditorBatchResources(group,resources){
  const state=editorProceduralOwners.get(group);
  if(!state)return false;
  for(const resource of resources??[])if(resource?.dispose)state.resources.add(resource);
  return true;
}

// Initial editor batches remove source mesh buffers before the first draw.
// Drop those never-uploaded allocations now. Later batch swaps keep the
// previously-rendered allocations for eventual retirement.
export function pruneUnrenderedProceduralHouseEditorResources(group){
  const state=editorProceduralOwners.get(group);
  if(!state||state.pruned||state.refs!==1)return 0;
  state.pruned=true;
  const live=groupResources(group);
  let removed=0;
  for(const resource of state.resources)if(!live.has(resource)){state.resources.delete(resource);removed++;}
  return removed;
}

export function retainProceduralHouseEditorResources(source,clone){
  const state=editorProceduralOwners.get(source);
  if(!state||!clone||retiredEditorOwners.has(clone))return false;
  if(editorProceduralOwners.has(clone))return editorProceduralOwners.get(clone)===state;
  editorProceduralOwners.set(clone,state);state.refs++;
  return true;
}

export function proceduralHouseEditorResourceStats(group){
  const state=editorProceduralOwners.get(group);
  return state?{refs:state.refs,resources:state.resources.size,textures:state.textures.size}:null;
}

// True means this was a known opted-in editor owner (including an already
// retired owner), so callers must not run an arbitrary generic disposer.
// Batch resources are separately owned; skip any already-disposed shared list.
export function releaseProceduralHouseEditorResources(group,{skipResources=[]}={}){
  if(retiredEditorOwners.has(group))return true;
  const state=editorProceduralOwners.get(group);
  if(!state)return false;
  editorProceduralOwners.delete(group);retiredEditorOwners.add(group);
  proceduralTextures.delete(group);
  for(const resource of skipResources)state.skipped.add(resource);
  if(--state.refs!==0)return true;
  for(const resource of state.resources)if(!state.skipped.has(resource))resource.dispose();
  for(const texture of state.textures)if(!state.skipped.has(texture))texture.dispose();
  state.resources.clear();state.textures.clear();state.skipped.clear();
  return true;
}

export function releaseProceduralHouseTextures(group) {
  const textures=proceduralTextures.get(group);
  if (!textures || (editorProceduralOwners.get(group)?.refs ?? 1)>1) return 0;
  proceduralTextures.delete(group);
  const count=textures.size;
  for (const texture of textures) texture.dispose();
  textures.clear();
  return count;
}

/** Dispatch to the isolated archetype builder and return { group, dispose }. */
export function buildProceduralHouse(recipe,{trackEditorResources=false}={}) {
  const archetype = recipe.archetype || "bungalow";
  const builder = ARCHETYPE_BUILDERS[archetype] || buildBungalow;
  const modelScale = recipe.modelScale ?? 1;
  if (!Number.isFinite(modelScale) || modelScale <= 0) {
    throw new RangeError(`Invalid building modelScale: ${modelScale}`);
  }
  const textures = [];

  const captured = trackEditorResources ? capturePrivateBuildingResources(()=>builder(recipe,textures)) : null;
  const group = captured?.value ?? builder(recipe, textures);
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
  // Shared Model Editor offsets apply beneath per-placement map overrides.
  const propOffsets = mergeExteriorPropOffsets(recipe.presetKey, recipe.propOffsets);
  if (propOffsets) {
    const collected = collectExteriorProps(group);
    // Instantiate persisted duplicates (`<sourceId>__dupN`) before applying offsets.
    for (const [id, offset] of Object.entries(propOffsets)) {
      const dup = parseExteriorDupId(id);
      if (!dup || collected.has(id)) continue;
      const sourceParts = collected.get(dup.sourceId);
      if (!sourceParts) continue;
      const clones = [];
      for (const source of sourceParts) {
        if (!source.parent) continue;
        const clone = source.clone(true);
        clone.traverse(node => {
          if (node !== clone && node.userData?.buildingProp) delete node.userData.buildingProp;
        });
        clone.userData.buildingProp = id;
        clone.name = (source.name || dup.sourceId) + " copy";
        source.parent.add(clone);
        clones.push(clone);
      }
      if (clones.length) collected.set(id, clones);
    }
    for (const [id, parts] of collected) {
      const offset = propOffsets[id];
      if (!offset) continue;
      for (const part of parts) {
        part.position.x += offset[0];
        part.position.z += offset[1];
        if (offset[2]) part.rotation.y += offset[2];
      }
    }
  }
  group.name = recipe.label || "ProceduralBuilding";
  group.scale.setScalar(modelScale);
  group.userData.modelScale = modelScale;
  group.userData.buildingCategory = recipe.category ?? null;
  group.userData.buildingArchetype = archetype;

  const privateTextures=new Set(textures.filter(Boolean));
  proceduralTextures.set(group,privateTextures);
  if(captured)registerEditorHouse(group,captured.resources,privateTextures);
  return {
    group,
    dispose() {
      if(trackEditorResources){releaseProceduralHouseEditorResources(group);return;}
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
      releaseProceduralHouseTextures(group);
    },
  };
}
