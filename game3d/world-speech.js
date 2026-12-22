import * as THREE from "three";
import { WORLD_CHAT_RADIUS } from "../shared/protocol.js";
import { isObjectVisible, projectOverlayPoint } from "./nametag.js";

const MAX_LIVE_LINES = 20;
const MAX_OVERHEAD = 6;
const NPC_LINE_MS = 3400;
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

  function remove(key, line) {
    line.el?.remove();
    lines.delete(key);
  }

  function clearPrimary() {
    if (primary) npcChat.hideAmbient();
    primary = null;
  }

  function clear() {
    for (const line of lines.values()) line.el?.remove();
    lines.clear();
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
    lines.set(key, { kind, message, text, radius, started:now, expires:now+duration });
  }

  function npc(message, radius) {
    publish("npc", { ...message, speakerId:"town_"+message.npcId }, radius, NPC_LINE_MS);
  }

  function player(message) {
    publish("player", { ...message, speakerId:message.speakerNetId }, WORLD_CHAT_RADIUS,
      Math.min(6800, 3600 + (message.text?.length ?? 0)*24));
  }

  function showOverhead(line, width, height) {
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

  function update(camera, origin, { enabled, allowNpc, blockPrimary }) {
    if (!enabled) { clear(); return; }
    if (!lines.size && !primary) return;
    const now = performance.now(), width = window.innerWidth, height = window.innerHeight;
    active.length = 0;
    occupied.length = 0;
    for (const [key,line] of lines) {
      if (line.expires <= now || (line.kind === "npc" && !allowNpc)) {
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
      if (line.distance > line.radius || !isObjectVisible(speaker.root)) {
        if (line.el) line.el.hidden = true;
        continue;
      }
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

    let next = blockPrimary || npcChat.focused ? null : active.find(line=>line.kind==="npc");
    if (next && primary && active.includes(primary) && primary.distance <= next.distance+SWITCH_MARGIN) next = primary;
    if (!next) clearPrimary();
    else if (next !== primary || !npcChat.ambientVisible) {
      const { message } = next;
      if (npcChat.showLine({id:message.speakerId,name:message.name,presetId:message.presetId},
        next.text,next.expires-now,true)) {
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
        if (showOverhead(line,width,height)) count++;
      } else if (line.el) line.el.hidden = true;
    }
  }

  function clearNpc() {
    for (const [key,line] of lines) if (line.kind === "npc") remove(key,line);
    clearPrimary();
  }

  return { npc, player, update, clear, clearNpc };
}
