/**
 * Very simple global chat window — one channel for all rooms and islands.
 *
 * Messages travel over the existing game WebSocket:
 *   out: { type: C2S.CHAT, text }   -> sent by net.sendChat()
 *   in:  { type: S2C.CHAT, id, fromId, username, text, time }
 *   in:  { type: S2C.CHAT_HISTORY, messages: [...] }  replayed on join
 *
 * History is persisted server-side and replayed on every join, so chat
 * survives reconnects and island travel; message ids dedupe the overlap.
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
      addHistory() {},
      get isVisible() { return false; },
    };
  }

  let visible = !windowEl.hidden;
  const seenIds = new Set();

  function setVisible(next) {
    visible = Boolean(next);
    windowEl.hidden = !visible;
    document.body.classList.toggle("chat-open", visible);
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
    if (!msg || !msg.text) return false;
    if (msg.id) {
      if (seenIds.has(msg.id)) return false;
      seenIds.add(msg.id);
    }
    const line = document.createElement("div");
    line.className = "chat-line" + (msg.fromId && msg.fromId === net.playerId ? " own" : "");

    if (msg.time) {
      const timeEl = document.createElement("span");
      timeEl.className = "chat-time";
      timeEl.textContent = new Date(msg.time).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      line.appendChild(timeEl);
    }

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
    return true;
  }

  function addHistory(messages) {
    if (!Array.isArray(messages)) return;
    for (const msg of messages) addMessage(msg);
  }

  document.getElementById("chatClose")?.addEventListener("click", () => setVisible(false));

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
    addHistory,
    get isVisible() { return visible; },
  };
}
