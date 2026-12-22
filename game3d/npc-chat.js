import { gameText as t } from "./game-ui-locale.js";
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
  let isAmbientBubble = false;
  let onClose=null;

  function hide() {
    onClose?.();
    onClose=null;
    bubble.hidden = true;
    bubble.replaceChildren();
    bubble.classList.remove("ambient");
    currentNpcId = null;
    isAmbientBubble = false;
    clearTimeout(timer);
  }

  function renderBubble(npc, line, durationMs, ambient, nextClose=null) {
    onClose?.();
    onClose=nextClose;
    currentNpcId = npc.id;
    isAmbientBubble = ambient;
    const label = npc.name || t(npcLabelForPreset(npc.presetId));
    const portrait = portraitElement({name: label, portrait: npc.portrait}, "npc-chat-portrait", null, () => getMeshPortrait?.(npc.id));
    const body = document.createElement("div");
    body.className = "npc-chat-body";
    const name = document.createElement("div");
    name.className = "npc-chat-name";
    name.textContent = label;
    const text = document.createElement("div");
    text.className = "npc-chat-line";
    text.textContent = t(line);
    body.append(name, text);
    bubble.replaceChildren(portrait, body);
    bubble.classList.toggle("ambient", ambient);
    bubble.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(hide, durationMs);
    return true;
  }

  function talkTo(npc) {
    const line = pickNpcLine(npc.presetId, currentNpcId === npc.id ? lastLine : null);
    lastLine = line;
    return renderBubble(npc, line, 4500, false);
  }

  function showLine(npc, text, durationMs = 3400, ambient = true, onHide = null) {
    if (!npc || !text) return false;
    if (ambient && !bubble.hidden && !isAmbientBubble) return false;
    return renderBubble(npc, text, durationMs, ambient, onHide);
  }

  return {
    talkTo, showLine, hide,
    hideAmbient() { if (isAmbientBubble) hide(); },
    get visible() { return !bubble.hidden; },
    get ambientVisible() { return !bubble.hidden && isAmbientBubble; },
    get focused() { return !bubble.hidden && !isAmbientBubble; },
  };
}
