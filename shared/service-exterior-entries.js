import {COLLECTION_MUSEUM} from "./collection-museum.js";
import {DEFINITELY_YOURS} from "./definitely-yours.js";
import {LUCKY_TIDE_CASINO} from "./lucky-tide-casino.js";
import {VICE_LANDMARKS} from "./vice-landmarks.js";
import {WAVE_MALL} from "./wave-mall.js";

const landmarkFront=p=>p.z+p.d/2;
// The offsets follow the actual glass/wood door planes in viceLandmarks.js.
const landmarkDoor={
  badInfluence:p=>({x:0,z:landmarkFront(p.main)+.43}),
  velvetHour:p=>({x:p.entryX,z:landmarkFront(p.rotunda)+.128}),
  matineeVice:p=>({x:p.lobby.x+.695,z:landmarkFront(p.lobby)+.071}),
  deepEndAquarium:p=>({x:p.entryRecess.x,z:landmarkFront(p.main)-p.entryRecess.d+.135}),
  clubMarea:p=>({x:0,z:landmarkFront(p.main)+.076}),
  splitDecisionLanes:p=>({x:0,z:landmarkFront(p.main)+.29}),
  santaPalomaChapel:p=>({x:p.main.x,z:landmarkFront(p.main)+.207}),
};
// Exact authored Vice Key venue placements, with matching model entrances.
// Explicit editor links on another instance of the same preset are safe;
// merely placing a decorative copy must not add a mission location.
export const SERVICE_EXTERIOR_LINKS = Object.freeze({
  redbanHangar: Object.freeze({siteId:"added-1-house-redban",presetKey:"redban"}),
  bobGarage: Object.freeze({siteId:"vk-lot-90",presetKey:"bobMechanicShop"}),
  fishPacking: Object.freeze({siteId:"vk-lot-91",presetKey:"viceFishPacking"}),
  laurelLobby: Object.freeze({siteId:"laurel-inn",presetKey:"colony_deco_street"}),
  sundialBait: Object.freeze({siteId:"vk-lot-198",presetKey:"baitShop"}),
  collectionMuseum:Object.freeze({siteId:"vk-collection-museum",presetKey:"collectionMuseum"}),
  pawnShop:Object.freeze({siteId:"vk-collection-pawn",presetKey:"definitelyYours"}),
  outfitters:Object.freeze({presetKey:"viceLaurelBoutique",allPlacements:true}),
  fishMarket:Object.freeze({presetKey:"viceNetMarket",allPlacements:true}),
  luckyTideCasino:Object.freeze({presetKey:"luckyTideCasino",allPlacements:true}),
  tidalWaveMall:Object.freeze({presetKey:"tidal_wave_mall",allPlacements:true}),
  ...Object.fromEntries(Object.keys(landmarkDoor).map(id=>[id,Object.freeze({presetKey:id,allPlacements:true})])),
});

// New personnel doors use these coordinates in both the actual exterior mesh
// and the shared runtime/editor doorstep transform. Model dimensions metres.
export const REDBAN_PERSONNEL_DOOR = Object.freeze({
  compoundX:-.6, compoundZ:1.5, x:-1.55, depth:7.6, yaw:0,
});
export const BOB_PERSONNEL_DOOR = Object.freeze({lateralFraction:-.43,yaw:0});
export const BAIT_PERSONNEL_DOOR = Object.freeze({z:0,yaw:-Math.PI/2});

export function serviceExteriorType(anchor) {
  return Object.entries(SERVICE_EXTERIOR_LINKS)
    .find(([,link])=>(link.allPlacements||anchor?.id===link.siteId)&&anchor?.presetKey===link.presetKey)?.[0]??null;
}

export function serviceDoorLocal(type, anchor, pad=1.15) {
  const scale = anchor.scale || 1;
  if(Object.hasOwn(landmarkDoor,type)){
    const spec=VICE_LANDMARKS[type],door=landmarkDoor[type](spec);
    // Approx size includes the preset's studio modelScale as well as the lot.
    const factor=anchor.bodyHalfW>0?2*anchor.bodyHalfW/spec.main.w:scale;
    return {x:door.x*factor,z:door.z*factor+pad,yaw:0};
  }
  if(type==="tidalWaveMall"){
    // The open mall plaza is approached from local +Z. Use the actual
    // scaled forecourt, not the middle of the curved solid retail shell.
    const factor=anchor.radiusX>0?2*anchor.radiusX/WAVE_MALL.width:scale;
    return {x:0,z:WAVE_MALL.entranceZ*WAVE_MALL.exteriorScale*factor+Math.min(pad,.84*factor),yaw:0};
  }
  if(type==="luckyTideCasino"){
    const spec=LUCKY_TIDE_CASINO;
    return {x:spec.canopyX*scale,z:(spec.offsetZ+spec.depth/2)*scale+pad,yaw:0};
  }
  if(type==="collectionMuseum")return {x:0,z:(COLLECTION_MUSEUM.offsetZ+COLLECTION_MUSEUM.depth/2)*scale+pad,yaw:0};
  if(type==="pawnShop")return {x:3.61*scale,z:(DEFINITELY_YOURS.bodyZ+DEFINITELY_YOURS.bodyD/2)*scale+pad,yaw:0};
  if(type==="outfitters"||type==="fishMarket")return {x:-anchor.bodyHalfW*.44,z:(anchor.bodyOffsetZ??0)+anchor.bodyHalfD+pad,yaw:0};
  if(type==="redbanHangar") {
    // The personnel door is on the gable wall beside (not on) the shutter.
    const entry=REDBAN_PERSONNEL_DOOR;
    return {x:(entry.compoundX+entry.x)*scale,z:(entry.compoundZ+entry.depth/2)*scale+pad,yaw:entry.yaw};
  }
  if(type==="bobGarage") {
    // Personnel door at the left end of the shed, avoiding the neighboring
    // fish-packing lot that crowds the old office approach.
    return {x:anchor.bodyHalfW*2*BOB_PERSONNEL_DOOR.lateralFraction,z:anchor.bodyHalfD+pad,yaw:0};
  }
  if(type==="fishPacking") {
    // The existing boat shed side-office front door, not either roll-up bay.
    return {x:anchor.bodyHalfW+.808*scale,z:anchor.bodyHalfD+.13*scale+pad,yaw:0};
  }
  if(type==="laurelLobby") {
    // The Laurel model’s double brass door sits at x=.67 model metres,
    // behind the shallow marquee. Use the same model scale as its body and
    // put the interaction in the open entrance aisle outside the collider.
    const modelScale=anchor.bodyHalfW/3.6;
    return {x:.67*modelScale,z:anchor.bodyHalfD+pad,yaw:0};
  }
  if(type==="sundialBait") {
    // Dedicated west-side pedestrian door keeps the walk-up counter and
    // the existing Dockside loading approach unchanged.
    return {x:-anchor.bodyHalfW-pad,z:BAIT_PERSONNEL_DOOR.z*scale,yaw:BAIT_PERSONNEL_DOOR.yaw};
  }
  return null;
}
