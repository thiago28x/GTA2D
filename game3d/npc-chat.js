/**
 * Ambient NPC speech bubble — approach anyone, press E, they talk.
 * First peek of the dating/interaction system.
 */
import { npcLabelForPreset, pickNpcLine } from "../shared/npc-lines.js";

export function createNpcChat() {
  const bubble = document.createElement("div");
  bubble.id = "npcChatBubble";
  bubble.hidden = true;
  document.body.appendChild(bubble);
  let timer = null;
  let lastLine = null;
  let currentNpcId = null;

  function hide() {
    bubble.hidden = true;
    currentNpcId = null;
    clearTimeout(timer);
  }

  function talkTo(npc) {
    const line = pickNpcLine(npc.presetId, currentNpcId === npc.id ? lastLine : null);
    lastLine = line;
    currentNpcId = npc.id;
    bubble.replaceChildren();
    const name = document.createElement("div");
    name.className = "npc-chat-name";
    name.textContent = npcLabelForPreset(npc.presetId);
    const text = document.createElement("div");
    text.className = "npc-chat-line";
    text.textContent = `“${line}”`;
    const hint = document.createElement("div");
    hint.className = "npc-chat-hint";
    hint.textContent = "♥ Dating coming soon";
    bubble.append(name, text, hint);
    bubble.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(hide, 4500);
    return true;
  }

  return { talkTo, hide, get visible() { return !bubble.hidden; } };
}
