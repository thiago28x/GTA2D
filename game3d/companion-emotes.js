import {NPC_EMOTE_BY_ID} from "../shared/npc-emote-catalog.js";
import {applyNpcEmote} from "../npcs3d/emotes.js";

export function companionEmote(key,start,delay=0) {
  const clip=typeof key==="string" && Object.hasOwn(NPC_EMOTE_BY_ID,key) ? NPC_EMOTE_BY_ID[key] : null;
  return clip ? {clip,start:start+delay} : null;
}
export function activeCompanionEmote(emote,now,built,{seated=false,fit,weight}={}) {
  const t=now-(emote?.start??0);
  if(!emote || t<0 || t>=emote.clip.duration || !built?.parts || (seated && !emote.clip.seated))return false;
  applyNpcEmote(built,emote.clip,t,{seated,fit,weight});
  return true;
}
