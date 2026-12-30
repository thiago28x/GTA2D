import { S2C, encodeMessage } from "../../shared/protocol.js";
import { createRateLimiter } from "./rate-limiter.js";

function offensive(text) {
  const normalized = text.normalize("NFKD").toLowerCase().replace(/[\p{M}\p{Cf}]/gu, "");
  return /\b(?:fuck(?:ing|er|ers)?|shit|bitch|asshole|cunt|nigg(?:er|a)s?|faggots?|kys|kill yourself|send nudes|porn|nudes|sexo|puta|porra|caralho|merda|vai se foder|se mata)\b/.test(normalized);
}

export function createChatSafety(store, sockets) {
  const limiter = createRateLimiter({ max: 12, windowMs: 10000 });
  // Order settings, history and delivery, including while database writes are pending.
  let pending = Promise.resolve();
  function queue(ws, task) {
    pending = pending.then(() => {
      if (sockets.get(ws.data.playerId)?.ws === ws) return task();
    }).catch(error => {
      console.warn("[chat]", error.message);
      notice(ws, "Chat unavailable. Try again.");
    });
    return pending;
  }
  function notice(ws, notice) {
    try { ws.send(encodeMessage({ type: S2C.CHAT_CONTROL, notice })); } catch {}
  }
  async function policy(id, peers) {
    const [rules, links] = await Promise.all([store.chatRules(id, peers), store.listFriendships(id)]);
    const blocked = new Set([...rules.hidden, ...rules.blocked.map(b => b.id)]);
    const friends = new Set(links.filter(f => f.status === "accepted" && !blocked.has(f.otherId)).map(f => f.otherId));
    const restricted = new Set(rules.privatePeers);
    return { ...rules, friends, allows: peer => peer === id || (!blocked.has(peer) &&
      (friends.has(peer) || (!rules.restricted && !restricted.has(peer)))) };
  }
  // Only accept reports and blocks for messages actually sent to this connection.
  function remember(ws, message) {
    const seen = ws.data.chatSeen ??= new Map();
    seen.set(message.id, { id: message.fromId, username: message.username });
    if (seen.size > 150) seen.delete(seen.keys().next().value);
  }
  async function history(ws, notice) {
    const id = ws.data.playerId;
    const rows = await store.listChatMessages(50);
    const rules = await policy(id, rows.map(m => m.fromId));
    const messages = [];
    for (const { audience, ...m } of rows) {
      if (!rules.allows(m.fromId) || offensive(m.text)) continue;
      if (audience && m.fromId !== id && !(audience.includes(id) && rules.friends.has(m.fromId))) continue;
      if (audience) m.friendsOnly = true;
      messages.push(m);
      remember(ws, m);
    }
    ws.send(encodeMessage({ type: S2C.CHAT_HISTORY, messages, blocked: rules.blocked,
      friendsOnly: rules.restricted, notice }));
  }
  function control(ws, msg) {
    const id = ws.data.playerId;
    if (!limiter.check(id)) return notice(ws, "Please wait before trying again.");
    return queue(ws, async () => {
      if (msg.action === "privacy" && typeof msg.enabled === "boolean") {
        await store.setChatPrivate(id, msg.enabled);
        return history(ws, msg.enabled ? "Only accepted friends can chat with you." : "Global chat enabled.");
      }
      if (msg.action === "unblock" && typeof msg.target === "string" && msg.target.length <= 128) {
        await store.setChatBlock(id, msg.target, null);
        return history(ws, "Player unblocked.");
      }
      const author = ws.data.chatSeen?.get(msg.messageId);
      if (!author?.id || author.id === id) return notice(ws, "Message unavailable.");
      if (msg.action === "report") {
        const ok = await store.reportChat(id, msg.messageId);
        return notice(ws, ok ? "Player and message reported for review." : "Message unavailable.");
      }
      if (msg.action === "block") {
        await store.setChatBlock(id, author.id, author.username);
        return history(ws, "Player blocked in chat.");
      }
    });
  }
  async function publish(ws, text, username, friendsOnly, prepare) {
    if (offensive(text)) return notice(ws, "Message blocked. Keep chat respectful.");
    const playerId = ws.data.playerId;
    const peers = [...sockets.keys()];
    const rules = await policy(playerId, peers);
    if (Boolean(friendsOnly) !== rules.restricted) return history(ws, "Check chat audience and send again.");
    const audience = rules.restricted ? [...rules.friends] : null;
    const message = await store.appendChatMessage({ playerId, username, text, audience });
    if (audience) message.friendsOnly = true;
    const deliver = prepare(message);
    for (const id of peers) {
      const entry = sockets.get(id);
      if (!entry || !rules.allows(id)) continue;
      try {
        deliver(id, entry);
        remember(entry.ws, message);
      } catch {}
    }
  }
  return { queue, history, control, publish };
}
