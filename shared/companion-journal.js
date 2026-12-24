import {COMPANION_VENUES} from "./date-venues.js";
import {personalityForCompanion} from "./date-social.js";

// Do not store arbitrary strings, prompts, or transcripts. Each note is a
// fitted, authored preference. History retains at most the three newest dates.
export const DISCOVERY_TOPICS=Object.freeze(["food","pastime","spot"]);
const knownTopic=id=>DISCOVERY_TOPICS.includes(id);
const validVenue=id=>typeof id==="string" && Object.hasOwn(COMPANION_VENUES,id);
const knownActivity=id=>["coffee","meal","sip","toast","dance","browse"].includes(id);
export const COMPANION_JOURNAL_LIMIT=3;

export function companionNotes(profile,flags) {
  const found=Array.isArray(flags?.companionNotes)?flags.companionNotes.filter(knownTopic):[];
  const p=personalityForCompanion(profile);
  const values={food:p.favorite,pastime:p.topic,spot:p.venue};
  return Object.fromEntries(DISCOVERY_TOPICS.filter(key=>found.includes(key)).map(key=>[key,values[key]]));
}
export function discoverCompanionNote(flags,topic) {
  if(!knownTopic(topic))return null;
  const notes=Array.isArray(flags?.companionNotes)?flags.companionNotes.filter(knownTopic):[];
  if(notes.includes(topic))return null;
  return {...flags,companionNotes:[...new Set([...notes,topic])]};
}
export function companionHistory(flags) {
  const list=Array.isArray(flags?.companionHistory)?flags.companionHistory:[];
  return list.filter(entry=>entry && validVenue(entry.venue) && knownActivity(entry.activity) &&
    Number.isSafeInteger(entry.at) && entry.at>=0 && typeof entry.id==="string" && entry.id.length<80)
    .slice(0,COMPANION_JOURNAL_LIMIT).map(({id,venue,activity,at,warm})=>({id,venue,activity,at,warm:warm===true}));
}
export function addCompanionMemory(flags,{id,venue,activity,at,warm,discovered=[]}) {
  const list=companionHistory(flags);
  let result=flags;
  if(validVenue(venue) && knownActivity(activity) && typeof id==="string" && id.length<80 &&
    Number.isSafeInteger(at) && at>=0 && !list.some(m=>m.id===id)) {
    result={...result,companionHistory:[{id,venue,activity,at,warm:warm===true},...list].slice(0,COMPANION_JOURNAL_LIMIT)};
  }
  for(const key of discovered)result=discoverCompanionNote(result,key)??result;
  return result;
}
