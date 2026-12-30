// Pure lot and building footprint projections used by placements, road
// furniture and collision. Does not build or resolve a world layout.
import { luxuryEstateFootprint, luxuryEstateSpec } from "./luxury-estates.js";
import { getMangroveAsset } from "./mangrove-assets.js";
import { getHarborAsset } from "./rust-harbor.js";
import { FERRIS_DECK } from "./island-math.js";
import { PRESETS, generateRecipeFromSeed } from "../buildings3d/recipes.js";
import { withShopMassing } from "./shop-massing.js";
import { buildStiltPlatform } from "./stilt-house-layout.js";
import { ENCLOSED_GARAGE_DIMS } from "./vehicle-ownership.js";
import { PARTIAL_OCEAN_VIEW, partialOceanViewBodyParts } from "./partial-ocean-view.js";
import { VACANCY_ISSUES, vacancyIssuesBodyParts } from "./vacancy-issues.js";
import { PALM_PENDING, palmPendingBodyParts } from "./palm-pending.js";
import { PAR_WARS, parWarsBodyParts } from "./par-wars.js";
import { SLIP_AND_SUE, slipAndSueBodyParts } from "./slip-and-sue.js";
import { GATOR_ENCOUNTER, gatorEncounterBodyParts } from "./gator-encounter.js";
import { SUNSHINE_STUNT_LOT, sunshineStuntBodyParts } from "./sunshine-stunt-lot.js";
import { PEEL_STOP, peelStopBodyParts } from "./peel-stop.js";
import { HURRICANE_PREP, hurricanePrepBodyParts } from "./hurricane-prep.js";
import { FLAMINGO_TURF, flamingoTurfBodyParts } from "./flamingo-turf.js";
import { FISHERMANS_TROPHY_WALL, fishermansTrophyBodyParts } from "./fishermans-trophy-wall.js";
import { ALMOST_NEW_AUTO, almostNewAutoBodyParts } from "./almost-new-auto.js";
import { WAVE_MALL, waveMallBodyParts } from "./wave-mall.js";
import { LEGAL_CATCH, legalCatchBodyParts } from "./legal-catch.js";
import { KNOT_YOUR_YACHT, knotYourYachtBodyParts } from "./knot-your-yacht.js";
import { GATOR_CROSSING, gatorCrossingBodyParts } from "./gator-crossing.js";
import { WRONG_TRAILER_RAMP, wrongTrailerRampBodyParts } from "./wrong-trailer-ramp.js";
import { FUTURE_LUXURY_CONDOS, futureLuxuryCondosBodyParts } from "./future-luxury-condos.js";
import { WALK_IT_OFF, walkItOffBodyParts } from "./walk-it-off.js";
import { DEFINITELY_YOURS, definitelyYoursBodyParts } from "./definitely-yours.js";
import { HUMAN_TOAST, humanToastBodyParts } from "./human-toast.js";
import { REFUND_PELICAN, refundPelicanBodyParts } from "./refund-pelican.js";
import { CHERRY_POPPERS, cherryPoppersBodyParts } from "./cherry-poppers.js";
import {COLLECTION_MUSEUM,collectionMuseumBody} from "./collection-museum.js";
import { PELICAN_BANK, pelicanBankBody } from "./pelican-bank.js";
import { luckyTideCasinoBody, luckyTideCasinoBodyParts } from "./lucky-tide-casino.js";
import { viceLandmarkFootprint } from "./vice-landmarks.js";
import { gatorGalsLayout, gatorGalsBodyParts } from "./gator-gals.js";
import { MELONS, melonsBodyParts } from "./melons.js";
import { TACO_TANTRUM, tacoTantrumBodyParts } from "./taco-tantrum.js";
import { LAST_STOP, lastStopBodyParts } from "./last-stop.js";
import { SUNBURN_DEPOT, sunburnDepotBodyParts } from "./sunburn-depot.js";
import { BAD_DECISIONS_DELI, badDecisionsDeliBodyParts } from "./bad-decisions-deli.js";
import { WHISPER_QUIET_AIRBOATS, whisperQuietAirboatsBodyParts } from "./whisper-quiet-airboats.js";
import { POND_HOPPER_AIR, pondHopperBodyParts } from "./pond-hopper-air.js";
import { NO_QUESTIONS_STORAGE, noQuestionsStorageBodyParts } from "./no-questions-storage.js";
import { SOFA_KING_TIRED, sofaKingTiredBodyParts } from "./sofa-king-tired.js";
import { BEIGE_COMPLIANCE, beigeComplianceBodyParts } from "./beige-compliance.js";
import { SUDDEN_FOAM, suddenFoamBodyParts } from "./sudden-foam.js";
import { suburbanBodyBounds, suburbanLayout, suburbanPartBoxes, suburbanYard } from "./florida-suburban.js";

// Parking and vehicle clearance use lot bounds. Foot traffic only collides
// with the oriented body, leaving the surrounding yard accessible.
export function getApproxBuildingSize(recipe, scale = 1.0) {
  const size = lotSize(recipe, scale);
  const arch = recipe?.archetype || "bungalow";
  const cfg = recipe?.[{
    bungalow: "mainWing", porchCottage: "cottage", mobileHome: "mobile",
    stiltHouse: "stilt", roadsideStand: "stand", miamiHotel: "hotel",
    commercialHall: "commercial", civicStation: "civic", ammuNation: "ammu", donutShop: "donut",
    travisMotorhome: "dimensions", payNSpray: "dimensions", brainFreezeBureau: "sherbetKiosk", threeSips: "coffeeWindow",
    tikiBar: "bar", neonBar: "bar", fishBar: "bar", midnightBar: "bar", cluckTilDawn: "cluck", crustIssues: "commercial",
  }[arch]];
  const factor = scale * (recipe?.modelScale ?? 1);
  let w = cfg?.width, d = cfg?.depth, z = 0;
  if (arch === "bluthsFrozenBanana") ({ bodyWidth: w, bodyDepth: d } = recipe.dimensions);
  if (recipe?.beachKiosk) ({ bodyWidth: w, bodyDepth: d, bodyOffsetZ: z } = recipe.beachKiosk);
  if (arch === "landmark" && recipe.landmark?.variant === "oceanView") [w,d] = [8.6,4.8];
  if (arch === "mansion") {
    const depth = { colonial:28, spanish:29, modern:30, mega:33 }[recipe.mansion?.variant] ?? 27;
    [w,d,z] = [12,8,6.2-depth/2];
  }
  if (["ammuNation", "donutShop", "tikiBar", "neonBar", "fishBar", "midnightBar", "cluckTilDawn"].includes(arch)) {
    // Body is the shop at the back of the parcel; the lot in front stays
    // drivable/parkable, so the collider must not cover the whole parcel.
    const lotDepth = cfg?.lotDepth || 14.8;
    z = -lotDepth / 2 + 0.3 + (d || 5.6) / 2;
  }
  if (arch === "crustIssues") z = -cfg.parking.depth / 2 + .3 + d / 2;
  if (arch === "threeSips") z = -(cfg.lotDepth - d) / 2 + .26;
  if (arch === "brainFreezeBureau") z = -(cfg.lotDepth - d) / 2 + .24;
  if (arch === "commercialHall" && cfg?.parking) {
    // Integrated lot in front: body (shop) sits at the back of the parcel.
    z = -(cfg.parking.depth || 9.4) / 2;
  }
  if (arch === "trailerHome") {
    [w,d] = ({
      singleWide:[9.6,3], doubleWide:[10,4.8], gulfstream:[8.3,2.8],
      airstream:[8,2.9], classC:[9,3.3], container:[8.5,3.9], teardrop:[5,2.7],
    })[recipe.trailer?.variant] ?? [9.6,3];
  }
  size.body = {
    halfW: w ? w*factor/2 : size.radiusX,
    halfD: d ? d*factor/2 : size.radiusZ,
    offsetZ: z*factor,
  };
  if (recipe?.beachKiosk) {
    size.shopDriveShape = size.body;
    size.skipLegacyParking = true;
  }
  if (arch === "bluthsFrozenBanana") {
    // The sign and open menu shutters affect the editor bounds, not the drive lane.
    const counterFront = 1.58;
    size.shopDriveShape = {
      halfW: size.body.halfW,
      halfD: (d / 2 + counterFront) * factor / 2,
      offsetZ: (counterFront - d / 2) * factor / 2,
    };
  }
  // Parking pads and decorative shop frontage are never solid parcel-sized obstacles.
  if (["ammuNation", "donutShop", "tikiBar", "neonBar", "fishBar", "midnightBar", "cluckTilDawn", "crustIssues", "threeSips", "brainFreezeBureau"].includes(arch)
      || arch === "roadsideStand" || (arch === "commercialHall" && cfg?.variant !== "boatShed")) {
    size.shopDriveShape = size.body;
    if (arch === "tikiBar") {
      // The octagonal raised deck, not the nominal recipe rectangle, protects the hut.
      const deckHalf = 5.9 * Math.cos(Math.PI / 8) * factor;
      size.shopDriveShape = { ...size.body, halfW: deckHalf, halfD: deckHalf };
    } else if (arch === "neonBar" || arch === "fishBar") {
      // The modeled wing is a real wall, but the empty corners around it are not.
      const wing = arch === "neonBar"
        ? { offsetX: w / 2 - 1.85, offsetZ: z + d / 2 + 1.2, halfW: 1.85, halfD: 2.3 }
        : { offsetX: -w / 2 - 0.6, offsetZ: z - 0.4, halfW: 2.2, halfD: 2.6 };
      size.shopDriveShape = { ...size.body, wings: [
        Object.fromEntries(Object.entries(wing).map(([k, v]) => [k, v * factor])),
      ] };
    }
  }
  const estate = luxuryEstateSpec(recipe);
  if (estate) {
    const { parts, halfW, halfD, offsetZ } = luxuryEstateFootprint(estate, factor);
    size.bodyParts = parts;
    size.body = { halfW, halfD, offsetZ };
  }
  if (arch === "floridaSuburban") {
    const layout = suburbanLayout(recipe);
    size.bodyParts = suburbanPartBoxes(layout, factor);
    const { minX, maxX, minZ, maxZ } = suburbanBodyBounds(layout);
    size.body = {
      halfW: Math.max(-minX, maxX) * factor, halfD: (maxZ-minZ) * factor / 2,
      offsetZ: (minZ+maxZ) * factor / 2,
    };
  }
  if (arch === "legalCatch") {
    size.bodyParts = legalCatchBodyParts(factor);
    const [{ halfW, halfD, z:offsetZ }] = size.bodyParts;
    size.body = { halfW, halfD, offsetZ };
  }
  if (arch === "partialOceanView") {
    size.bodyParts = partialOceanViewBodyParts(factor);
    const [{ halfW, halfD, z:offsetZ }] = size.bodyParts;
    size.body = { halfW, halfD, offsetZ };
  }
  if (arch === "vacancyIssues") {
    size.bodyParts = vacancyIssuesBodyParts(factor);
    const [{halfW,halfD,z:offsetZ}] = size.bodyParts;
    size.body = {halfW,halfD,offsetZ};
  }
  if (arch === "knotYourYacht") size.bodyParts = knotYourYachtBodyParts(factor);
  if (arch === "palmPending") size.bodyParts = palmPendingBodyParts(factor);
  if (arch === "parWars") size.bodyParts = parWarsBodyParts(factor);
  if (arch === "slipAndSue") size.bodyParts = slipAndSueBodyParts(factor);
  if (arch === "gatorEncounter") size.bodyParts = gatorEncounterBodyParts(factor);
  if (arch === "sunshineStuntLot") size.bodyParts = sunshineStuntBodyParts(factor);
  if (arch === "peelStop") size.bodyParts = peelStopBodyParts(factor);
  if (arch === "flamingoTurf") size.bodyParts = flamingoTurfBodyParts(factor);
  if (arch === "fishermansTrophyWall") size.bodyParts = fishermansTrophyBodyParts(factor);
  if (arch === "humanToast") size.bodyParts = humanToastBodyParts(factor);
  if (arch === "refundPelican") size.bodyParts = refundPelicanBodyParts(factor);
  if (arch === "almostNewAuto") size.bodyParts = almostNewAutoBodyParts(factor);
  if (arch === "sofaKingTired") size.bodyParts = sofaKingTiredBodyParts(factor);
  if (arch === "beigeCompliance") size.bodyParts = beigeComplianceBodyParts(factor);
  if (arch === "waveMall") size.bodyParts = waveMallBodyParts(factor);
  if (arch === "gatorCrossing") size.bodyParts = gatorCrossingBodyParts(factor);
  if (arch === "hurricanePrep") size.bodyParts = hurricanePrepBodyParts(factor);
  if (arch === "wrongTrailerRamp") size.bodyParts = wrongTrailerRampBodyParts(factor);
  if (arch === "futureLuxuryCondos") size.bodyParts = futureLuxuryCondosBodyParts(factor);
  if (arch === "walkItOff") size.bodyParts = walkItOffBodyParts(factor);
  if (arch === "definitelyYours") size.bodyParts = definitelyYoursBodyParts(factor);
  if (arch === "cherryPoppers") size.bodyParts = cherryPoppersBodyParts(factor);
  if (arch === "collectionMuseum") {
    const body=collectionMuseumBody(factor);size.bodyParts=[body];size.skipLegacyParking=true;
    size.body={halfW:body.halfW,halfD:body.halfD,offsetZ:body.z};
  }
  if (arch === "viceLandmark") {
    const {body,parts}=viceLandmarkFootprint(recipe.viceLandmark,factor);
    size.body=body;
    size.bodyParts=parts;
    size.skipLegacyParking=true;
  }
  if (arch === "luckyTideCasino") {
    const body=luckyTideCasinoBody(factor,recipe.casino);
    size.bodyParts=luckyTideCasinoBodyParts(factor,recipe.casino);
    size.skipLegacyParking=true;
    size.body={halfW:body.halfW,halfD:body.halfD,offsetZ:body.z};
  }
  if (arch === "pelicanBank") {
    const body=pelicanBankBody(factor);
    size.bodyParts=[body];
    size.skipLegacyParking=true;
    size.body={halfW:body.halfW,halfD:body.halfD,offsetZ:body.z};
  }
  if (arch === "gatorGals") {
    const layout = gatorGalsLayout(recipe);
    size.bodyParts = gatorGalsBodyParts(factor,layout);
    const {w,d,z} = layout.body;
    size.body = { halfW:w*factor/2, halfD:d*factor/2, offsetZ:z*factor };
  }
  if (arch === "melons") {
    size.bodyParts=melonsBodyParts(factor);
    const {w,d,z}=MELONS.body;
    size.body={halfW:w*factor/2,halfD:d*factor/2,offsetZ:z*factor};
  }
  if (arch === "tacoTantrum") {
    size.bodyParts=tacoTantrumBodyParts(factor);
    const {body,entry,kitchen}=TACO_TANTRUM;
    const back=body.z-body.d/2, front=entry.z+entry.d/2;
    const halfW=Math.max(-body.x+body.w/2,kitchen.x+kitchen.w/2);
    size.body={halfW:halfW*factor,halfD:(front-back)*factor/2,offsetZ:(front+back)*factor/2};
  }
  if (arch === "lastStop") size.bodyParts = lastStopBodyParts(factor);
  if (arch === "sunburnDepot") size.bodyParts = sunburnDepotBodyParts(factor);
  if (arch === "badDecisionsDeli") size.bodyParts = badDecisionsDeliBodyParts(factor);
  if (arch === "whisperQuietAirboats") size.bodyParts = whisperQuietAirboatsBodyParts(factor);
  if (arch === "pondHopperAir") size.bodyParts = pondHopperBodyParts(factor);
  if (recipe?.landmark?.variant === "ferrisPier") {
    // Keep the path across the deck open between the booths and wheel feet.
    const parts = [[.6, -2.7, 1.5, 1.3], [6.8, -2.7, 2.6, 2]];
    const { wheelX, footX, footZ } = FERRIS_DECK;
    for (const x of [wheelX-footX, wheelX+footX]) {
      for (const z of [-footZ, footZ]) parts.push([x, z, .94, .86]);
    }
    // Keep the low moving cars clear of pedestrians.
    parts.push([wheelX, 0, 9, 2.6]);
    size.bodyParts = parts.map(([x, z, w, d]) => ({
      x: x * factor, z: z * factor, halfW: w * factor / 2, halfD: d * factor / 2, heading: 0,
    }));
  }
  if (arch === "noQuestionsStorage") size.bodyParts = noQuestionsStorageBodyParts(factor);
  if (arch === "suddenFoam") size.bodyParts = suddenFoamBodyParts(factor);
  if (arch === "stiltHouse") {
    size.platform = buildStiltPlatform(recipe, scale);
  }
  if (arch === "miamiHotel" || (arch === "landmark" && recipe.landmark?.variant === "oceanView")) {
    // Hotel ground pads (plaza + sidewalk strip) are decorative: cars must
    // only collide with the building body plus its front steps/marquee,
    // not the whole pad. Lot radius stays for indexing/parking.
    size.shopDriveShape = {
      halfW: size.body.halfW,
      halfD: size.body.halfD + 0.6 * factor,
      offsetZ: 0.6 * factor,
    };
  }
  return size;
}

function lotSize(recipe, scale) {
  const arch = recipe?.archetype || "bungalow";
  const effectiveScale = scale * (recipe?.modelScale ?? 1);
  if (arch === "threeSips") {
    const { lotWidth, lotDepth } = recipe.coffeeWindow;
    const w = lotWidth * effectiveScale, d = lotDepth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "brainFreezeBureau") {
    const { lotWidth, lotDepth } = recipe.sherbetKiosk;
    const w = lotWidth * effectiveScale, d = lotDepth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "gatorCrossing") {
    const w = GATOR_CROSSING.width * effectiveScale, d = GATOR_CROSSING.depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "hurricanePrep") {
    const w = HURRICANE_PREP.lotWidth * effectiveScale, d = HURRICANE_PREP.lotDepth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "flamingoTurf") {
    const w = FLAMINGO_TURF.lotWidth * effectiveScale, d = FLAMINGO_TURF.lotDepth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  const estate = luxuryEstateSpec(recipe);
  if (estate) {
    const [w, d] = estate.lot.map(n => n * effectiveScale);
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "floridaSuburban") {
    const {width, depth, centerZ} = suburbanYard(suburbanLayout(recipe));
    const w = width * effectiveScale, d = depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 + Math.abs(centerZ) * effectiveScale };
  }
  if (arch === "collectionMuseum") {
    const w=COLLECTION_MUSEUM.lotW*effectiveScale,d=COLLECTION_MUSEUM.lotD*effectiveScale;
    return {w,d,radiusX:w/2,radiusZ:d/2};
  }
  if (arch === "viceLandmark") {
    const [w,d]=recipe.viceLandmark.lot.map(n=>n*effectiveScale);
    return {w,d,radiusX:w/2,radiusZ:d/2};
  }
  if (arch === "luckyTideCasino") {
    const w=recipe.casino.lotWidth*effectiveScale,d=recipe.casino.lotDepth*effectiveScale;
    return {w,d,radiusX:w/2,radiusZ:d/2};
  }
  if (arch === "pelicanBank") {
    const w=PELICAN_BANK.lotW*effectiveScale,d=PELICAN_BANK.lotD*effectiveScale;
    return {w,d,radiusX:w/2,radiusZ:d/2};
  }
  if (arch === "cherryPoppers" || arch === "gatorGals") {
    const parcel = arch === "gatorGals" ? gatorGalsLayout(recipe) : CHERRY_POPPERS;
    const w = parcel.lotW * effectiveScale, d = parcel.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "melons") {
    const w=MELONS.lotW*effectiveScale, d=MELONS.lotD*effectiveScale;
    return {w,d,radiusX:w/2,radiusZ:d/2};
  }
  if (arch === "tacoTantrum") {
    const w=TACO_TANTRUM.lotW*effectiveScale, d=TACO_TANTRUM.lotD*effectiveScale;
    return {w,d,radiusX:w/2,radiusZ:d/2};
  }
  if (arch === "crustIssues") {
    const { lotWidth, depth } = recipe.commercial.parking;
    const w = lotWidth * effectiveScale, d = depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "lastStop") {
    const w = LAST_STOP.lotW * effectiveScale, d = LAST_STOP.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "sunburnDepot") {
    const w = SUNBURN_DEPOT.lotW * effectiveScale, d = SUNBURN_DEPOT.lotD * effectiveScale;
    return { w, d, radiusX:w/2, radiusZ:d/2 };
  }
  if (arch === "legalCatch") {
    const w = LEGAL_CATCH.lotW * effectiveScale, d = LEGAL_CATCH.lotD * effectiveScale;
    return { w, d, radiusX:w/2, radiusZ:d/2 };
  }
  if (arch === "badDecisionsDeli") {
    const w = BAD_DECISIONS_DELI.lotW * effectiveScale, d = BAD_DECISIONS_DELI.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "partialOceanView") {
    const w = PARTIAL_OCEAN_VIEW.lotW * effectiveScale, d = PARTIAL_OCEAN_VIEW.lotD * effectiveScale;
    return { w, d, radiusX:w/2, radiusZ:d/2 };
  }
  if (arch === "vacancyIssues") {
    const w = VACANCY_ISSUES.lotW * effectiveScale, d = VACANCY_ISSUES.lotD * effectiveScale;
    return { w, d, radiusX:w/2, radiusZ:d/2 };
  }
  if (arch === "knotYourYacht") {
    const w = KNOT_YOUR_YACHT.lotW * effectiveScale, d = KNOT_YOUR_YACHT.lotD * effectiveScale;
    return { w, d, radiusX:w/2, radiusZ:d/2 };
  }
  if (arch === "whisperQuietAirboats") {
    const w = WHISPER_QUIET_AIRBOATS.lotW * effectiveScale, d = WHISPER_QUIET_AIRBOATS.lotD * effectiveScale;
    return { w, d, radiusX:w/2, radiusZ:d/2 };
  }
  if (arch === "palmPending") {
    const w = PALM_PENDING.lotW * effectiveScale, d = PALM_PENDING.lotD * effectiveScale;
    return { w, d, radiusX:w/2, radiusZ:d/2 };
  }
  if (arch === "parWars") {
    const w = PAR_WARS.width * effectiveScale, d = PAR_WARS.depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "slipAndSue") {
    const w = SLIP_AND_SUE.width * effectiveScale, d = SLIP_AND_SUE.depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "gatorEncounter") {
    const w = GATOR_ENCOUNTER.width * effectiveScale, d = GATOR_ENCOUNTER.depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "sunshineStuntLot") {
    const w = SUNSHINE_STUNT_LOT.width * effectiveScale, d = SUNSHINE_STUNT_LOT.depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "pondHopperAir") {
    const w=POND_HOPPER_AIR.width*effectiveScale, d=POND_HOPPER_AIR.depth*effectiveScale;
    return { w,d,radiusX:w/2,radiusZ:d/2 };
  }
  if (arch === "wrongTrailerRamp") {
    const w = WRONG_TRAILER_RAMP.lotW * effectiveScale, d = WRONG_TRAILER_RAMP.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "futureLuxuryCondos") {
    const w = FUTURE_LUXURY_CONDOS.lotW * effectiveScale, d = FUTURE_LUXURY_CONDOS.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "walkItOff") {
    const w = WALK_IT_OFF.lotW * effectiveScale, d = WALK_IT_OFF.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "definitelyYours") {
    const w = DEFINITELY_YOURS.lotW * effectiveScale, d = DEFINITELY_YOURS.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "noQuestionsStorage") {
    const w = NO_QUESTIONS_STORAGE.lotW * effectiveScale, d = NO_QUESTIONS_STORAGE.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "humanToast") {
    const w = HUMAN_TOAST.lotW * effectiveScale, d = HUMAN_TOAST.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "refundPelican") {
    const w=REFUND_PELICAN.lotW*effectiveScale, d=REFUND_PELICAN.lotD*effectiveScale;
    return {w,d,radiusX:w/2,radiusZ:d/2};
  }
  if (arch === "almostNewAuto") {
    const w=ALMOST_NEW_AUTO.lotW*effectiveScale, d=ALMOST_NEW_AUTO.lotD*effectiveScale;
    return {w,d,radiusX:w/2,radiusZ:d/2};
  }
  if (arch === "sofaKingTired") {
    const w=SOFA_KING_TIRED.lotW*effectiveScale, d=SOFA_KING_TIRED.lotD*effectiveScale;
    return {w,d,radiusX:w/2,radiusZ:d/2};
  }
  if (arch === "beigeCompliance") {
    const w = BEIGE_COMPLIANCE.lotW * effectiveScale, d = BEIGE_COMPLIANCE.lotD * effectiveScale;
    return { w, d, radiusX:w/2, radiusZ:d/2 };
  }
  if (arch === "suddenFoam") {
    const w = SUDDEN_FOAM.lotW * effectiveScale, d = SUDDEN_FOAM.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "peelStop") {
    const w = PEEL_STOP.width * effectiveScale, d = PEEL_STOP.depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "fishermansTrophyWall") {
    const w = FISHERMANS_TROPHY_WALL.lotW * effectiveScale, d = FISHERMANS_TROPHY_WALL.lotD * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "waveMall") {
    const w = WAVE_MALL.width * effectiveScale, d = WAVE_MALL.depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (recipe?.beachKiosk) {
    const w = recipe.beachKiosk.width * effectiveScale, d = recipe.beachKiosk.depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2 };
  }
  if (arch === "travisMotorhome" || arch === "payNSpray" || arch === "bluthsFrozenBanana") {
    const { width, depth, bayHalfWidth } = recipe.dimensions;
    const w = width * effectiveScale, d = depth * effectiveScale;
    return { w, d, radiusX: w / 2, radiusZ: d / 2,
      ...(bayHalfWidth ? { bayHalfWidth: bayHalfWidth * effectiveScale } : {}) };
  }
  if (arch === "commercialHall") {
    const cfg = recipe.commercial || {};
    if (cfg.parking) {
      const lotW = cfg.parking.lotWidth || Math.max((cfg.width || 8.4) + 3, (cfg.parking.stalls || 5) * 2.6 + 1.6);
      const parcelD = (cfg.depth || 6.0) + (cfg.parking.depth || 9.4);
      return {
        w: (lotW + 0.5) * effectiveScale,
        d: (parcelD + 0.5) * effectiveScale,
        radiusX: (lotW * 0.5 + 0.25) * effectiveScale,
        radiusZ: (parcelD * 0.5 + 0.25) * effectiveScale,
      };
    }
    return {
      w: ((cfg.width || 8.4) + 1.8) * effectiveScale,
      d: ((cfg.depth || 6.0) + 1.2) * effectiveScale,
      radiusX: ((cfg.width || 8.4) * 0.5 + 0.8) * effectiveScale,
      radiusZ: ((cfg.depth || 6.0) * 0.5 + 0.4) * effectiveScale,
    };
  }
  if (arch === "mobileHome") {
    const cfg = recipe.mobile || {};
    return {
      w: (cfg.width || 6.6) * effectiveScale,
      d: ((cfg.depth || 2.85) + 1.1) * effectiveScale,
      radiusX: ((cfg.width || 6.6) * 0.5) * effectiveScale,
      radiusZ: ((cfg.depth || 2.85) * 0.5 + 0.5) * effectiveScale,
    };
  }
  if (arch === "civicStation") {
    const cfg = recipe.civic || {};
    return {
      w: ((cfg.width || 9.0) + 1.2) * effectiveScale,
      d: ((cfg.depth || 6.0) + 1.2) * effectiveScale,
      radiusX: ((cfg.width || 9.0) * 0.5 + 0.5) * effectiveScale,
      radiusZ: ((cfg.depth || 6.0) * 0.5 + 0.5) * effectiveScale,
    };
  }
  if (["ammuNation", "donutShop", "tikiBar", "neonBar", "fishBar", "midnightBar", "cluckTilDawn"].includes(arch)) {
    const cfg = recipe.ammu || recipe.donut || recipe.bar || recipe.cluck || {};
    const lotW = cfg.lotWidth || 14.6;
    const lotD = cfg.lotDepth || 14.8;
    return {
      w: (lotW + 0.5) * effectiveScale,
      d: (lotD + 0.5) * effectiveScale,
      radiusX: (lotW * 0.5 + 0.25) * effectiveScale,
      radiusZ: (lotD * 0.5 + 0.25) * effectiveScale,
    };
  }
  if (arch === "parkingLot") {
    const cfg = recipe.parking || {};
    return {
      w: ((cfg.width || 8.6) + 0.5) * effectiveScale,
      d: ((cfg.depth || 6.8) + 0.5) * effectiveScale,
      radiusX: ((cfg.width || 8.6) * 0.5 + 0.25) * effectiveScale,
      radiusZ: ((cfg.depth || 6.8) * 0.5 + 0.25) * effectiveScale,
      isFlat: true,
    };
  }
  if (arch === "miamiHotel") {
    const cfg = recipe.hotel || {};
    const width = cfg.width || 7;
    const depth = cfg.depth || 4.6;
    const radiusX = (width * 0.5 + 2.75) * effectiveScale;
    const radiusZ = (depth * 0.5 + 3.85) * effectiveScale;
    return { w: radiusX * 2, d: radiusZ * 2, radiusX, radiusZ };
  }
  if (arch === "landmark" && recipe.landmark?.variant === "oceanView") {
    const radiusX = 7.3 * effectiveScale;
    const radiusZ = 6.7 * effectiveScale;
    return { w: radiusX * 2, d: radiusZ * 2, radiusX, radiusZ };
  }
  if (arch === "enclosedGarage") {
    const dims = ENCLOSED_GARAGE_DIMS[recipe.variant || "single"] || ENCLOSED_GARAGE_DIMS.single;
    return {
      w: (dims.w + 0.6) * effectiveScale,
      d: (dims.d + 0.6) * effectiveScale,
      radiusX: ((dims.w + 0.6) * 0.5) * effectiveScale,
      radiusZ: ((dims.d + 0.6) * 0.5) * effectiveScale,
    };
  }
  if (arch === "bungalow") return { w: 9.2 * effectiveScale, d: 6.2 * effectiveScale, radiusX: 4.5 * effectiveScale, radiusZ: 3.3 * effectiveScale };
  if (arch === "stiltHouse") return { w: 6.8 * effectiveScale, d: 5.6 * effectiveScale, radiusX: 3.5 * effectiveScale, radiusZ: 2.9 * effectiveScale };
  if (arch === "roadsideStand") {
    const delta = recipe.shopMassing ? recipe.stand.width - recipe.shopMassing.originalWidth : 0;
    return { w: (4.6 + delta) * effectiveScale, d: 3.6 * effectiveScale,
      radiusX: (2.4 + delta / 2) * effectiveScale, radiusZ: 1.9 * effectiveScale };
  }
  return { w: 5.8 * effectiveScale, d: 5.4 * effectiveScale, radiusX: 3.0 * effectiveScale, radiusZ: 2.8 * effectiveScale };
}

export function recipeSignText(recipe) {
  return (
    recipe?.commercial?.signText ||
    recipe?.ammu?.signText ||
    recipe?.donut?.signText ||
    recipe?.bar?.signText ||
    recipe?.burger?.signText ||
    recipe?.melons?.signText ||
    recipe?.tacos?.signText ||
    recipe?.stand?.signText ||
    recipe?.civic?.signText ||
    recipe?.marina?.signText ||
    recipe?.signText ||
    null
  );
}

export function getAssetApproxSize(assetType, seed = 1, scale = 1.0, shopMassing) {
  const harbor = getHarborAsset(assetType) ?? getMangroveAsset(assetType);
  if (harbor) {
    const w = harbor.w * scale, d = harbor.d * scale;
    const radiusX = w / 2, radiusZ = d / 2;
    return {
      w, d, radiusX, radiusZ, body: { halfW: radiusX, halfD: radiusZ, offsetZ: 0 },
      roofColor: harbor.color, archetype: "rustHarbor", isFlat: Boolean(harbor.flat),
    };
  }
  if (typeof assetType !== "string" || !assetType.startsWith("house:")) {
    return { w: 5.8 * scale, d: 5.4 * scale, radiusX: 3.0 * scale, radiusZ: 2.8 * scale, roofColor: "#318264", archetype: null };
  }
  const key = assetType.slice("house:".length).replace(/^detailed_/, "");
  const randomType = {
    random: "bungalow", randomShop: "roadsideStand", randomCommercial: "commercialHall",
    randomStilt: "stiltHouse", randomTrailer: "mobileHome",
  }[key];
  const recipe = withShopMassing(PRESETS[key] || generateRecipeFromSeed(seed || 1, randomType), assetType, shopMassing);
  const sz = getApproxBuildingSize(recipe, scale);
  return {
    ...sz,
    roofColor: recipe?.palette?.roof || "#318264",
    archetype: recipe?.archetype || "bungalow",
    presetKey: PRESETS[key] ? key : null,
    category: recipe?.category || null,
    signText: recipeSignText(recipe),
  };
}
