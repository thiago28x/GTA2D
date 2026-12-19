// Global chat persistence: one shared channel for every room and island.
// Messages are stored so history survives reconnects, island travel and
// server restarts (Postgres mode); the last N are replayed on join.
// Username is snapshotted at send time so renames/deletes don't rewrite
// history. Mixed into MemoryStore/PostgresStore like feature-requests-store.js.

const MEMORY_CHAT_CAP = 500;

function shapeChatMessage(id, fromId, username, text, time) {
  return { id, fromId, username: username || "Player", text, time };
}

export const memoryChatMethods = {
  _initChat() {
    this.chatMessages = []; // chronological, capped
  },

  async appendChatMessage({ playerId, username, text }) {
    const message = shapeChatMessage(
      crypto.randomUUID(),
      playerId,
      username,
      text,
      Date.now()
    );
    this.chatMessages.push(message);
    if (this.chatMessages.length > MEMORY_CHAT_CAP) {
      this.chatMessages.splice(0, this.chatMessages.length - MEMORY_CHAT_CAP);
    }
    return message;
  },

  async listChatMessages(limit = 50) {
    return this.chatMessages.slice(-Math.max(0, limit));
  },
};

export const pgChatMethods = {
  async appendChatMessage({ playerId, username, text }) {
    const rows = await this.sql`
      INSERT INTO chat_messages (player_id, username, text)
      VALUES (${playerId}, ${username}, ${text})
      RETURNING id, created_at
    `;
    return shapeChatMessage(
      rows[0].id,
      playerId,
      username,
      text,
      new Date(rows[0].created_at).getTime()
    );
  },

  async listChatMessages(limit = 50) {
    const rows = await this.sql`
      SELECT id, player_id, username, text, created_at
      FROM chat_messages
      ORDER BY created_at DESC, id DESC
      LIMIT ${Math.max(0, Math.floor(limit))}
    `;
    return rows
      .reverse()
      .map((r) =>
        shapeChatMessage(r.id, r.player_id, r.username, r.text, new Date(r.created_at).getTime())
      );
  },
};
