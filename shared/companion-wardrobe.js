import {HOLIDAY_2026_SHOWROOM} from "./holiday-2026-catalog.js";
import {companionProfile} from "./companions.js";
import {NPC_PRESETS_BY_ID} from "../npcs3d/presets.js";
import {wardrobeAt} from "./home-wardrobe.js";

export const COMPANION_WARDROBE_ACTION="companion_wardrobe";
export const COMPANION_DRESSES=Object.freeze(HOLIDAY_2026_SHOWROOM.filter(item=>item.kind==="dress"));
export const isCompanionDress=id=>COMPANION_DRESSES.some(item=>item.id===id);
const fail=code=>({ok:false,code});

// Match the existing date threshold. Inviting a guest still requires 12 trust.
export function wardrobeContact(id,state){
  if(!state || state.npcId!==id || state.flags?.companionRide!==true ||
    !Number.isFinite(state.trust) || state.trust<8)return null;
  const profile=companionProfile(id),preset=NPC_PRESETS_BY_ID[profile?.presetId];
  return preset && !preset.storyline && ["woman","glam"].includes(preset.body)?profile:null;
}
function eligible(player,id){
  const contacts=player.npcs;
  return contacts?.ready && contacts.durableContacts?.has(id) && wardrobeContact(id,contacts.states.get(id));
}
export function companionOutfit(player,id){
  const outfitId=player.companionOutfits?.get(id);
  return isCompanionDress(outfitId) && eligible(player,id)?outfitId:null;
}
export async function loadCompanionOutfits(store,player){
  if(!store?.getCompanionOutfits)return;
  try{
    const rows=await store.getCompanionOutfits(player.id);
    player.companionOutfits=new Map(rows.map(row=>[row.contactId,row.outfitId]));
  }catch{
    // A cosmetic read must never block joining. Opening the wardrobe retries it.
    console.warn("[wardrobe] Could not load companion outfits");
  }
}

export async function interactCompanionWardrobe(store,player,visit,message){
  const {op,contactId,outfitId,revision,txId}=message;
  if(visit.propertyAccess!=="owner" || visit.property?.access!=="owner" || !visit.property.id ||
     (player.isImpersonation && (op!=="list" || !store.housingPlaytest)))return fail("PROPERTY_TOUR_READ_ONLY");
  if(!wardrobeAt(visit.type,visit.position))return fail("TOO_FAR");
  if(visit.busy || player.departing || player.vehicleId!=null || player.pendingRespawn || player.storyFreeze ||
     !player.npcs?.ready)return fail("RATE_LIMITED");
  if(typeof txId!=="string" || !txId || txId.length>64 || !["list","equip"].includes(op))return fail("INVALID_TRANSACTION");
  if(op==="equip"){
    if(typeof contactId!=="string" || contactId.length>240 || !eligible(player,contactId))return fail("WARDROBE_CONTACT");
    if(!Number.isSafeInteger(revision) || revision<0 || (outfitId!==null && !isCompanionDress(outfitId)))return fail("INVALID_TRANSACTION");
  }
  const now=Date.now();
  if(now<(player.nextWardrobeAt??0))return fail("RATE_LIMITED");
  player.nextWardrobeAt=now+180;
  visit.busy=true;
  try{
    const request={playerId:player.id,propertyId:visit.property.id,op,contactId,outfitId,revision,txId};
    let result;
    if(store.transactCompanionWardrobe)result=await store.transactCompanionWardrobe(request);
    else{
      // Offline sessions have no paid account grants.
      if(!store.sessionHousing?.owns(player.id,request.propertyId))return fail("PROPERTY_TOUR_READ_ONLY");
      result=op==="list"?{ok:true,owned:[],preferences:[]}:fail("WARDROBE_LOCKED");
    }
    if(!result.ok)return result;
    const owned=result.owned.filter(isCompanionDress),preferences=new Map(result.preferences.map(row=>[row.contactId,row]));
    const contacts=[];
    player.companionOutfits=new Map();
    for(const id of player.npcs.durableContacts){
      const profile=eligible(player,id);
      if(!profile)continue;
      const row=preferences.get(id),selected=owned.includes(row?.outfitId)?row.outfitId:null;
      if(selected)player.companionOutfits.set(id,selected);
      contacts.push({id,name:profile.name,presetId:profile.presetId,outfitId:selected,revision:row?.revision??0});
    }
    return {ok:true,owned,contacts,readOnly:Boolean(player.isImpersonation),idempotentReplay:!!result.idempotentReplay};
  }catch(error){
    console.warn("[wardrobe] Companion wardrobe unavailable",error?.code);
    return fail("TX_FAILED");
  }finally{visit.busy=false;}
}
