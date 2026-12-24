import {companionAvailable,companionProfile} from "./companions.js";

export const COMPANION_LOCATE_EVENT="companion_locate";

// A one-shot sighting, not a location subscription, or a way to query
// a stranger's roster. Return no coordinate unless this single live
// NPC is currently available on the public side of this room.
export function locateCompanion(room,player,contactId,currentContactId=null){
  const unavailable={reason:"unavailable"};
  if(!player.npcs?.ready || typeof contactId!=="string" || contactId.length>240)return unavailable;
  const profile=companionProfile(contactId);
  if(!profile || room.npcs?.stateFor(player,contactId)?.flags?.companionRide!==true)return unavailable;
  if(profile.regionId!==room.regionId)return {reason:"other_island"};
  if(currentContactId===contactId)return {reason:"with_you"};
  if(!companionAvailable(room,profile))return {reason:"after_dark"};
  let match=null;
  for(const person of room.police.people.npcs){
    if(person.companionId!==contactId)continue;
    if(match || person.companionClaim)return unavailable;
    match=person;
  }
  if(!match || match.companionHidden || match.dead || match.leavingForDawn || match._dayPresetId ||
    match.inVehicle || match.reaction || match.ejection || !Number.isFinite(match.x) || !Number.isFinite(match.z))
    return unavailable;
  return {reason:"sighting",point:{x:match.x,z:match.z}};
}
