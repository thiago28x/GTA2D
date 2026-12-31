import * as THREE from "three";
import { WORLD_CHAT_RADIUS } from "../shared/protocol.js";
import { isObjectVisible, projectOverlayPoint } from "./nametag.js";
import { placeTouchSpeech } from "./mobile-hud.js";

const MAX_LIVE_LINES = 20;
const MAX_OVERHEAD = 6;
const NPC_LINE_MS = 3400;
export const NPC_SPEECH_PRIMARY_RADIUS = 3;
const PRIMARY_EXIT_RADIUS = NPC_SPEECH_PRIMARY_RADIUS + .45;
const STREET_TALK_RADIUS = 14;
const ARRIVAL_GRACE_MS = 650;
const SWITCH_MARGIN = .5;

/**
 * One short-lived line per speaker. The one large ambient box is an output,
 * not a queue; the other speakers keep their own lines above their models.
 */
export function createWorldSpeech({ npcChat, resolveSpeaker, translate, onNpcVoice }) {
  const lines = new Map();
  const point = new THREE.Vector3();
  const active = [];
  const occupied = [];
  let layer = null;
  let primary = null;
  let focused = null;

  function remove(key, line) {
    line.el?.remove();
    if (focused === line) focused = null;
    lines.delete(key);
  }

  function clearPrimary() {
    if (primary) npcChat.hideAmbient();
    primary = null;
  }

  function clear() {
    for (const line of lines.values()) line.el?.remove();
    lines.clear();
    focused = null;
    active.length = 0;
    clearPrimary();
  }

  function publish(kind, message, radius, duration) {
    const now = performance.now();
    const text = typeof message.text === "string" ? message.text.trim() : "";
    if (message.speakerId == null || !text) return;
    const key = kind + ":" + message.speakerId;
    const previous = lines.get(key);
    if (message.id != null && previous?.message.id === message.id) return;
    if (previous) remove(key, previous);
    else if (lines.size >= MAX_LIVE_LINES) {
      const [oldKey, oldLine] = lines.entries().next().value;
      remove(oldKey, oldLine);
    }
    const line = { key, kind, message, text, radius, started:now, expires:now+duration };
    lines.set(key,line);
    return line;
  }

  function npc(message, radius, { overheadOnly = false } = {}) {
    const speakerId = "town_"+message.npcId;
    if (message.npcId == null || focused?.message.speakerId === speakerId ||
        message.kind==="ambient_life"&&(focused||npcChat.focused)) return;
    const previous=lines.get("npc:"+speakerId);
    // The local pickup hint and the authoritative reaction can describe the
    // same refusal. Do not redraw or extend that one line when both arrive.
    if (overheadOnly && message.kind==="reject" && previous?.overheadOnly && previous.message.kind==="reject" &&
      previous.expires>performance.now() && (!message.reason || !previous.message.reason ||
        message.reason===previous.message.reason)) return;
    const line = publish("npc", { ...message, speakerId }, radius, NPC_LINE_MS);
    if (line) line.overheadOnly=overheadOnly;
  }

  function companion(message,{primary=false}={}){
    const speakerId=message.actorId??(message.npcId!=null?"town_"+message.npcId:null);
    if(speakerId==null)return false;
    if(!primary && focused?.kind==="companion" && focused.message.speakerId===speakerId)return false;
    if(primary && focused)remove(focused.key,focused);
    const line=publish("companion",{...message,speakerId},7.5,primary?4200:2850);
    if(!line)return false;
    line.overheadOnly=!primary;line.direct=primary;line.remaining=[];
    if(primary)focused=line;
    return true;
  }
  function talk(npc, text, remaining = []) {
    if (focused) remove(focused.key,focused);
    const next = Array.isArray(remaining) ? remaining.filter(line=>typeof line==="string" && line.trim()) : [];
    const line = publish("npc", { speakerId:npc.id, npcId:npc.npcId ?? npc.id,
      name:npc.name, presetId:npc.bodyPreset ?? npc.presetId, portrait:npc.portrait,
      companionId:npc.companionId ?? null, jobId:npc.jobId ?? null, text },
      STREET_TALK_RADIUS,next.length ? 7000 : 4500);
    if (!line) return false;
    line.direct = true;
    line.remaining = next;
    focused = line;
    return true;
  }

  function dismiss() {
    const line = focused ?? primary;
    if (!line) return false;
    if (lines.get(line.key) === line) remove(line.key,line);
    // Don't instantly replace a dismissed box with another already-playing line.
    for (const activeLine of lines.values()) if (activeLine.kind === "npc") activeLine.overheadOnly = true;
    clearPrimary();
    return true;
  }

  function advance() {
    const line = focused;
    if (!line) return false;
    if (!line.remaining.length || line.expires <= performance.now()) return dismiss();
    line.text = line.remaining.shift();
    line.expires = performance.now() + (line.remaining.length ? 7000 : 4500);
    line.voiced = false;
    line.message.kind = "next";
    line.el?.remove();
    line.el = null;
    clearPrimary();
    return true;
  }

  function player(message) {
    publish("player", { ...message, speakerId:message.speakerNetId }, WORLD_CHAT_RADIUS,
      Math.min(6800, 3600 + (message.text?.length ?? 0)*24));
  }

  function showOverhead(line, width, height, touchBounds) {
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "world-speech-overlay";
      layer.setAttribute("aria-hidden", "true");
      document.body.appendChild(layer);
    }
    if (!line.el) {
      line.el = document.createElement("div");
      line.el.className = "world-speech-text";
      // Player chat is verbatim and never parsed as markup or as a locale key.
      line.el.textContent = line.kind === "npc" ? translate(line.text) : line.text.slice(0,140);
      layer.appendChild(line.el);
    }
    if (touchBounds) {
      const spot = placeTouchSpeech(line.screenX, line.screenY, width, height, touchBounds);
      if (!spot) { line.el.hidden = true; return false; }
      touchBounds.push(spot.bounds);
      line.el.hidden = false;
      line.el.style.transform = `translate3d(${spot.x}px,${spot.y}px,0) translate(-50%,-100%)`;
      return true;
    }
    const half = Math.min(120,width*.22);
    const x = Math.round(Math.max(half, Math.min(width-half,line.screenX)));
    let y = Math.round(line.screenY-7);
    // Avoid unreadable stacks when two heads are close together on screen.
    // Reserve space conservatively, without forcing a DOM layout every frame.
    for (const other of occupied) {
      if (Math.abs(x-other.x) < half*1.65 && Math.abs(y-other.y) < 38) y = other.y-38;
    }
    if (y < 28 || y > height) {
      line.el.hidden = true;
      return false;
    }
    occupied.push({x,y});
    line.el.hidden = false;
    line.el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-100%)`;
    return true;
  }

  function update(camera, origin, {enabled,allowNpc,allowCompanion=true,blockPrimary,blockAmbient,primaryAmbient=true,touchObstacles=null}) {
    if (!enabled) { clear(); return; }
    if (!lines.size && !primary) return;
    const touchBounds = touchObstacles?.();
    const now = performance.now(), width = window.innerWidth, height = window.innerHeight;
    active.length = 0;
    occupied.length = 0;
    let directInRange = null;
    for (const [key,line] of lines) {
      // Scenery jokes never compete with an active conversation or an
      // interaction using the same screen space. Don't replay them later.
      const muteRoutine=line.message.kind==="ambient_life" &&
        (focused||npcChat.focused||blockPrimary||blockAmbient||!allowNpc);
      if(line.expires<=now || line.kind==="companion" && !allowCompanion ||
         line.kind==="npc" && !line.direct && !allowNpc || muteRoutine){
        remove(key,line);
        continue;
      }
      // A new chat event can arrive just ahead of the matching world snapshot.
      const speaker = resolveSpeaker(line.kind,line.message);
      if (!speaker?.root) {
        if (line.resolved || now-line.started > ARRIVAL_GRACE_MS) remove(key,line);
        else if (line.el) line.el.hidden = true;
        continue;
      }
      line.resolved = true;
      speaker.root.getWorldPosition(point);
      line.distance = Math.hypot(point.x-origin.x,point.z-origin.z);
      if ((line.kind==="npc" || line.kind==="companion") && (line===focused || line===primary)) {
        const limit = line.wasPrimary ? PRIMARY_EXIT_RADIUS : NPC_SPEECH_PRIMARY_RADIUS;
        if (line.distance > limit) {
          // Demotion retains the exact line and its expiration; walking back
          // doesn't restart the conversation or replay the same voice cue.
          line.overheadOnly = true;
          if (line === focused) {
            focused = null;
            line.remaining.length = 0;
          }
        }
      }
      if (line.distance > line.radius || !isObjectVisible(speaker.root)) {
        if (line.el) line.el.hidden = true;
        continue;
      }
      if (line === focused && !line.overheadOnly) directInRange = line;
      point.y += speaker.height;
      if (!projectOverlayPoint(point,camera) || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) {
        if (line.el) line.el.hidden = true;
        continue;
      }
      line.screenX = (point.x+1)*width*.5;
      line.screenY = (1-point.y)*height*.5;
      active.push(line);
    }
    active.sort((a,b)=>a.distance-b.distance);

    const nearby = active.find(line=>line.kind==="npc" && !line.direct && !line.overheadOnly &&
      line.distance<=NPC_SPEECH_PRIMARY_RADIUS);
    const keep = primary && !primary.direct && !primary.overheadOnly && active.includes(primary) &&
      primary.distance<=PRIMARY_EXIT_RADIUS && (!nearby || primary.distance<=nearby.distance+SWITCH_MARGIN);
    let next = null;
    if (!npcChat.focused && !blockPrimary) {
      next = directInRange ?? (primaryAmbient && !blockAmbient ? (keep ? primary : nearby) : null);
    }
    if (!next) clearPrimary();
    else if (next !== primary || !npcChat.ambientVisible) {
      const { message } = next;
      if (npcChat.showLine({id:message.speakerId,name:message.name,presetId:message.presetId,
        portrait:message.portrait,companionId:message.companionId,jobId:message.jobId},
        next.text,next.expires-now,true,null,next.direct && (!touchObstacles || next.remaining.length) ? dismiss : null)) {
        next.wasPrimary = true;
        primary = next;
        if (!next.voiced) {
          next.voiced = true;
          onNpcVoice?.(message,next.distance);
        }
      } else clearPrimary();
    }

    let count = 0;
    for (const line of active) {
      if (line !== primary && count < MAX_OVERHEAD) {
        if (showOverhead(line,width,height,touchBounds)) count++;
      } else if (line.el) line.el.hidden = true;
    }
  }

  function clearNpc() {
    for (const [key,line] of lines) if (line.kind==="npc" || line.kind==="companion")remove(key,line);
    clearPrimary();
  }

  function clearPlayers() {
    for (const [key,line] of lines) if (line.kind === "player") remove(key,line);
    if (primary?.kind === "player") clearPrimary();
  }

  return {npc,companion,player,update,clear,clearNpc,clearPlayers,talk,advance,dismiss,
    get talking() { return Boolean(focused); },
    get companionTalking(){return focused?.kind==="companion";},
    get hasNext() { return Boolean(focused?.remaining.length); },
    get ambientVisible() { return Boolean(primary && !primary.direct && npcChat.ambientVisible); },
  };
}
