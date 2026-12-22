import { gameText as t } from "./game-ui-locale.js";
/**
 * Existing portrait dialogue surface, shared by world speech and companion dialogue.
 */
import { npcLabelForPreset } from "../shared/npc-lines.js";
import { portraitElement } from "./npc-ui.js";

export function createNpcChat({ getMeshPortrait } = {}) {
  const bubble = document.createElement("div");
  bubble.id = "npcChatBubble";
  bubble.hidden = true;
  document.body.appendChild(bubble);
  let timer = null;
  let isAmbientBubble = false;
  let onClose=null;

  function hide() {
    onClose?.();
    onClose=null;
    bubble.hidden = true;
    bubble.replaceChildren();
    bubble.classList.remove("ambient");
    isAmbientBubble = false;
    clearTimeout(timer);
  }

  function renderBubble(npc, line, durationMs, ambient, nextClose=null, dismiss=null) {
    onClose?.();
    onClose=nextClose;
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
    if (dismiss) {
      const close = document.createElement("button");
      close.type = "button";
      close.className = "npc-dialogue-close npc-chat-close";
      close.textContent = "\u00d7";
      close.setAttribute("aria-label",t("Close dialogue"));
      close.addEventListener("click",dismiss);
      bubble.append(close);
    }
    bubble.classList.toggle("ambient", ambient);
    bubble.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(hide, durationMs);
    return true;
  }

  function showLine(npc, text, durationMs = 3400, ambient = true, onHide = null, dismiss = null) {
    if (!npc || !text) return false;
    if (ambient && !bubble.hidden && !isAmbientBubble) return false;
    return renderBubble(npc, text, durationMs, ambient, onHide, dismiss);
  }

  return {
    showLine, hide,
    hideAmbient() { if (isAmbientBubble) hide(); },
    get visible() { return !bubble.hidden; },
    get ambientVisible() { return !bubble.hidden && isAmbientBubble; },
    get focused() { return !bubble.hidden && !isAmbientBubble; },
  };
}
