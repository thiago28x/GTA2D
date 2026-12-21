/**
 * Ambient NPC speech bubble — approach anyone, press E, they talk.
 * First peek of the dating/interaction system.
 */
import { npcLabelForPreset, pickNpcLine } from "../shared/npc-lines.js";
import { portraitElement } from "./npc-ui.js";

export function createNpcChat({ getMeshPortrait } = {}) {
  const bubble = document.createElement("div");
  bubble.id = "npcChatBubble";
  bubble.hidden = true;
  document.body.appendChild(bubble);
  let timer = null;
  let lastLine = null;
  let currentNpcId = null;

  function hide() {
    bubble.hidden = true;
    bubble.replaceChildren();
    currentNpcId = null;
    clearTimeout(timer);
  }

  function talkTo(npc) {
    const line = pickNpcLine(npc.presetId, currentNpcId === npc.id ? lastLine : null);
    lastLine = line;
    currentNpcId = npc.id;
    const label = npcLabelForPreset(npc.presetId);
    const portrait = portraitElement({name: label, portrait: npc.portrait}, "npc-chat-portrait", null, () => getMeshPortrait?.(npc.id));
    const body = document.createElement("div");
    body.className = "npc-chat-body";
    const name = document.createElement("div");
    name.className = "npc-chat-name";
    name.textContent = label;
    const text = document.createElement("div");
    text.className = "npc-chat-line";
    text.textContent = line;
    body.append(name, text);
    bubble.replaceChildren(portrait, body);
    bubble.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(hide, 4500);
    return true;
  }

  return { talkTo, hide, get visible() { return !bubble.hidden; } };
}
