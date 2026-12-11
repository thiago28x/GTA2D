/**
 * Very simple global chat window.
 *
 * Messages travel over the existing game WebSocket:
 *   out: { type: C2S.CHAT, text }   -> sent by net.sendChat()
 *   in:  { type: S2C.CHAT, fromId, username, text, time }
 *
 * The window is toggled with the C key (wired in main.js) and is rendered
 * semi-transparently so the game stays visible underneath.
 */

const MAX_LINES = 120;

export function createChat({ net }) {
  const windowEl = document.getElementById("chatWindow");
  const formEl = document.getElementById("chatForm");
  const inputEl = document.getElementById("chatInput");
  const messagesEl = document.getElementById("chatMessages");

  if (!windowEl || !formEl || !inputEl || !messagesEl) {
    return {
      toggle() {},
      setVisible() {},
      addMessage() {},
      get isVisible() { return false; },
    };
  }

  let visible = !windowEl.hidden;

  function setVisible(next) {
    visible = Boolean(next);
    windowEl.hidden = !visible;
    if (visible) {
      // Stay unfocused so pressing C again reliably hides the window
      // (while focused, C is a normal character used for typing messages).
      messagesEl.scrollTop = messagesEl.scrollHeight;
    } else {
      try { inputEl.blur(); } catch {}
    }
  }

  function toggle() {
    setVisible(!visible);
  }

  function addMessage(msg) {
    if (!msg || !msg.text) return;
    const line = document.createElement("div");
    line.className = "chat-line" + (msg.fromId && msg.fromId === net.playerId ? " own" : "");

    const nameEl = document.createElement("span");
    nameEl.className = "chat-name";
    nameEl.textContent = `${msg.username || "Player"}:`;

    const textEl = document.createElement("span");
    textEl.className = "chat-text";
    textEl.textContent = ` ${msg.text}`;

    line.append(nameEl, textEl);
    messagesEl.appendChild(line);
    while (messagesEl.childElementCount > MAX_LINES) {
      messagesEl.removeChild(messagesEl.firstElementChild);
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  formEl.addEventListener("submit", (e) => {
    e.preventDefault();
    const sent = net.sendChat(inputEl.value);
    if (sent) {
      inputEl.value = "";
      inputEl.blur();
    }
  });

  return {
    toggle,
    setVisible,
    addMessage,
    get isVisible() { return visible; },
  };
}
