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
      control() {},
      get isVisible() { return false; },
    };
  }

  const privacy = document.getElementById("chatPrivacy");
  const blocked = document.getElementById("chatBlocked");
  const list = document.getElementById("chatBlocks");
  const status = document.getElementById("chatNotice");
  const rules = document.getElementById("chatRules");
  const agreementKey = () => "chat-rules-v1:" + net.playerId;
  let acceptedBy;
  function showComposer() {
    try {
      if (localStorage.getItem(agreementKey()) === "yes") acceptedBy = net.playerId;
    } catch {}
    rules.hidden = Boolean(net.playerId && acceptedBy === net.playerId);
    formEl.hidden = !rules.hidden;
  }
  document.getElementById("chatAgree").onclick = () => {
    if (!net.playerId) return;
    acceptedBy = net.playerId;
    try { localStorage.setItem(agreementKey(), "yes"); } catch {}
    showComposer();
  };
  showComposer();
  let friendsOnly = false;
  function send(action, fields) {
    if (!net.chatControl(action, fields)) status.textContent = "Chat offline.";
  }
  function button(label, click) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    el.onclick = click;
    return el;
  }
  privacy.onclick = () => send("privacy", { enabled: !friendsOnly });
  blocked.onclick = () => { list.hidden = !list.hidden; };

  function control({ notice, removed }) {
    if (notice) status.textContent = notice;
    if (removed) {
      for (const line of messagesEl.children) if (line.dataset.id === removed) line.remove();
    }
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

    line.dataset.id = msg.id;
    const nameEl = msg.id && msg.fromId && msg.fromId !== net.playerId
      ? button("", () => {
          const open = line.querySelector(".chat-actions");
          messagesEl.querySelector(".chat-actions")?.remove();
          if (open) return;
          const actions = document.createElement("div");
          actions.className = "chat-actions";
          actions.append(
            button("Report player & message", () => send("report", { messageId: msg.id })),
            button("Block in chat", () => send("block", { messageId: msg.id }))
          );
          line.append(actions);
          actions.scrollIntoView({ block: "nearest" });
        })
      : document.createElement("span");
    nameEl.className = "chat-name";
    nameEl.textContent = `${msg.username || "Player"}:`;

    const textEl = document.createElement("span");
    textEl.className = "chat-text";
    textEl.textContent = ` ${msg.text}`;

    if (msg.friendsOnly) line.append("[Friends] ");
    line.append(nameEl, textEl);
    messagesEl.appendChild(line);
    while (messagesEl.childElementCount > MAX_LINES) {
      seenIds.delete(messagesEl.firstElementChild.dataset.id);
      messagesEl.removeChild(messagesEl.firstElementChild);
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return true;
  }

  function addHistory(messages, settings = {}) {
    showComposer();
    messagesEl.replaceChildren();
    seenIds.clear();
    friendsOnly = settings.friendsOnly === true;
    privacy.disabled = false;
    privacy.setAttribute("aria-pressed", String(friendsOnly));
    document.getElementById("chatTitle").textContent = friendsOnly ? "Friends" : "Global";
    status.textContent = settings.notice || "Tap a name to report or block.";
    list.replaceChildren();
    for (const {id, username} of settings.blocked || []) {
      list.append(button("Unblock " + username, () => send("unblock", { target: id })));
    }
    blocked.hidden = !list.childElementCount;
    list.hidden = true;
    if (!Array.isArray(messages)) return;
    for (const msg of messages) addMessage(msg);
  }

  document.getElementById("chatClose")?.addEventListener("click", () => setVisible(false));

  formEl.addEventListener("submit", (e) => {
    e.preventDefault();
    if (formEl.hidden) return;
    const sent = net.sendChat(inputEl.value, friendsOnly);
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
    control,
    get isVisible() { return visible; },
  };
}
