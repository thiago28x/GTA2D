// Validated, seekable scene data. No gameplay state or browser dependencies.
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import { DIRECTOR_PLAYER_PRESET } from "./director-scenes.js";
import { NPC_EMOTE_BY_ID } from "../shared/npc-emote-catalog.js";

const id = value => typeof value === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(value);
const finite = n => typeof n === "number" && Number.isFinite(n);
const coord = n => finite(n) && Math.abs(n) <= 5000;
const point = (v,size) => Array.isArray(v) && v.length === size && [...v].every(coord);
const mix = (a,b,t) => a+(b-a)*t;
const angle = (a,b,t) => a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const need = (ok,message) => {if (!ok) throw Error("Director: "+message);};

function shot(raw) {
  need(raw && point(raw.eye,3) && point(raw.target,3), "camera needs eye and target [x,y,z]");
  need(Math.hypot(...raw.eye.map((v,i)=>v-raw.target[i]))>.1, "camera eye and target must differ");
  const fov=raw.fov??42;
  need(finite(fov) && fov>=15 && fov<=100, "camera fov must be 15–100");
  return {eye:[...raw.eye],target:[...raw.target],fov};
}

function before(track,at) {
  for(let i=track.length-1;i>=0;i--) if(track[i].at<=at) return track[i];
  return null;
}
function transform(actor,at) {
  const m=before(actor.moves,at);
  if(!m) return {x:actor.x,z:actor.z,heading:actor.heading,walking:false};
  const u=m.seconds===0 ? 1 : Math.min(1,(at-m.at)/m.seconds);
  const t=u*u*(3-2*u);
  return {x:mix(m.from.x,m.x,t),z:mix(m.from.z,m.z,t),
    heading:angle(m.from.heading,m.heading,t),walking:m.walks && u<1};
}

export function compileDirectorScene(raw) {
  need(raw?.version===1 && id(raw.id) && id(raw.regionId),"scene needs version 1, id, and regionId");
  const {duration,venue}=raw;
  need(finite(duration) && duration>=1 && duration<=120,"duration must be 1–120 seconds");
  need(venue && ((typeof venue.doorId==="string" && /^door:[a-z0-9_-]{1,120}$/i.test(venue.doorId) && venue.street==null) ||
      (venue.doorId==null && point(venue.street,2))),"venue needs one authored doorId or street [x,z]");
  const location=venue.doorId ? {doorId:venue.doorId} : {street:[...venue.street]};
  need(raw.hour==null || finite(raw.hour) && raw.hour>=0 && raw.hour<24,"invalid hour");
  need(Array.isArray(raw.actors) && raw.actors.length>=1 && raw.actors.length<=16,"cast must have 1–16 actors");
  const actors=new Map();
  for(const a of raw.actors) {
    need(a && id(a.id) && !actors.has(a.id),"actor ids must be valid and unique");
    need(typeof a.preset==="string" && (a.preset===DIRECTOR_PLAYER_PRESET || Object.hasOwn(NPC_PRESETS_BY_ID,a.preset)) && coord(a.x) &&
      coord(a.z) && coord(a.heading??0),"actor "+a.id+" needs a known preset and valid x, z, heading");
    actors.set(a.id,{id:a.id,preset:a.preset,x:a.x,z:a.z,heading:a.heading??0,moves:[],speeches:[],gestures:[]});
  }
  const cameras=[{at:0,...shot(raw.camera)}];
  const cues=raw.cues??[];
  need(Array.isArray(cues) && cues.length<=180,"cues must be an array of at most 180 items");
  for(const c of cues) need(c && finite(c.at) && c.at>=0 && c.at<duration,"cue time must fall inside the scene");
  for(const c of [...cues].sort((a,b)=>a.at-b.at)) {
    if(c.type==="camera") { cameras.push({at:c.at,...shot(c)}); continue; }
    const actor=actors.get(c.actor);
    need(actor,"unknown actor "+c.actor);
    const span=(seconds,instant=false)=>{
      need(finite(seconds) && (instant ? seconds>=0 : seconds>0) && c.at+seconds<=duration+1e-8,
        c.type+" exceeds scene duration or has invalid length");
      return seconds;
    };
    if(c.type==="say") {
      const text=typeof c.text==="string" ? c.text.trim() : "";
      need(text.length && text.length<=100,"speech must contain 1–100 characters");
      actor.speeches.push({at:c.at,seconds:span(c.seconds),text});
    } else if(c.type==="emote") {
      const clip=typeof c.clip==="string" && Object.hasOwn(NPC_EMOTE_BY_ID,c.clip) ? NPC_EMOTE_BY_ID[c.clip] : null;
      need(clip,"unknown emote "+c.clip);
      actor.gestures.push({at:c.at,seconds:span(c.seconds??clip.duration),clip});
    } else if(c.type==="move" || c.type==="face") {
      const from=transform(actor,c.at);
      const x=c.type==="face" ? from.x : c.x, z=c.type==="face" ? from.z : c.z;
      const walks=x!==from.x || z!==from.z;
      const heading=c.heading??(walks ? Math.atan2(x-from.x,z-from.z) : from.heading);
      need(coord(x) && coord(z) && coord(heading) && (c.type!=="face" || c.heading!=null),"invalid move or facing");
      actor.moves.push({at:c.at,seconds:span(c.seconds??0,true),x,z,heading,from,walks});
    } else need(false,"unknown cue "+c.type);
  }
  const cast=[...actors.values()];
  return {
    id:raw.id,regionId:raw.regionId,duration,venue:location,hour:raw.hour??null,hideCrowd:raw.hideCrowd===true,
    cast:cast.map(({id,preset,x,z})=>({id,preset,x,z})),
    frame(at) {
      const t=Math.max(0,Math.min(duration,at));
      return {camera:before(cameras,t),actors:cast.map(a=>{
        const speech=before(a.speeches,t), gesture=before(a.gestures,t);
        return {...transform(a,t),text:speech && t<speech.at+speech.seconds ? speech.text : "",
          emote:gesture && t<gesture.at+gesture.seconds ? gesture.clip : null,
          emoteTime:gesture ? (t-gesture.at)*gesture.clip.duration/gesture.seconds : 0};
      })};
    },
  };
}
