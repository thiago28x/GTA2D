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
    this.chatRestricted = new Set();
    this.chatBlocks = new Map();
    this.chatReports = new Map();
    this.chatMessages = []; // chronological, capped
  },

  async appendChatMessage({ playerId, username, text, audience = null }) {
    const message = shapeChatMessage(
      crypto.randomUUID(),
      playerId,
      username,
      text,
      Date.now()
    );
    this.chatMessages.push({ ...message, audience });
    if (this.chatMessages.length > MEMORY_CHAT_CAP) {
      this.chatReports.delete(this.chatMessages.shift().id);
    }
    return message;
  },

  async listChatMessages(limit = 50) {
    return this.chatMessages.slice(-Math.max(0, limit));
  },

  async chatRules(id, peers) {
    const blocked = [...(this.chatBlocks.get(id)?.values() || [])];
    return { blocked, restricted: this.chatRestricted.has(id),
      hidden: peers.filter(peer => this.chatBlocks.get(peer)?.has(id)),
      privatePeers: peers.filter(peer => this.chatRestricted.has(peer)) };
  },
  async setChatPrivate(id, enabled) {
    if (enabled) this.chatRestricted.add(id);
    else this.chatRestricted.delete(id);
  },
  async setChatBlock(id, target, username) {
    if (!this.chatBlocks.has(id)) this.chatBlocks.set(id, new Map());
    if (username) this.chatBlocks.get(id).set(target, { id: target, username });
    else this.chatBlocks.get(id).delete(target);
  },
  async reportChat(id, messageId) {
    if (!this.chatMessages.some(m => m.id === messageId)) return false;
    if (!this.chatReports.has(messageId)) this.chatReports.set(messageId, new Set());
    this.chatReports.get(messageId).add(id);
    return true;
  },
  async listChatReports() {
    return this.chatMessages.filter(m => this.chatReports.has(m.id)).slice(0, 50)
      .map(({id, fromId, username, text, time}) =>
        ({id, fromId, username, text, time, count: this.chatReports.get(id).size}));
  },
  async resolveChatReport(id, remove) {
    if (!this.chatReports.delete(id)) return false;
    if (remove) this.chatMessages = this.chatMessages.filter(m => m.id !== id);
    return true;
  },
};

export const pgChatMethods = {
  async chatRules(id, peers) {
    const [blocks, restricted] = await Promise.all([
      this.sql`SELECT owner_id, target_id, username FROM chat_blocks WHERE owner_id=${id} OR target_id=${id}`,
      this.sql`SELECT player_id FROM chat_friends_only WHERE player_id=${id} OR player_id IN
        (SELECT jsonb_array_elements_text(${JSON.stringify(peers)}::text::jsonb))`
    ]);
    return {
      blocked: blocks.filter(b => b.owner_id === id).map(b => ({id:b.target_id, username:b.username})),
      restricted: restricted.some(r => r.player_id === id),
      hidden: blocks.filter(b => b.target_id === id).map(b => b.owner_id),
      privatePeers: restricted.map(r => r.player_id)
    };
  },
  async setChatPrivate(id, enabled) {
    if (enabled) await this.sql`INSERT INTO chat_friends_only VALUES (${id}) ON CONFLICT DO NOTHING`;
    else await this.sql`DELETE FROM chat_friends_only WHERE player_id=${id}`;
  },
  async setChatBlock(id, target, username) {
    if (username) await this.sql`INSERT INTO chat_blocks VALUES (${id}, ${target}, ${username}) ON CONFLICT DO NOTHING`;
    else await this.sql`DELETE FROM chat_blocks WHERE owner_id=${id} AND target_id=${target}`;
  },
  async reportChat(id, messageId) {
    const rows = await this.sql`INSERT INTO chat_reports(message_id, reporter_id)
      SELECT id, ${id} FROM chat_messages WHERE id=${messageId}
      ON CONFLICT(message_id, reporter_id) DO UPDATE SET reporter_id=excluded.reporter_id RETURNING message_id`;
    return rows.length > 0;
  },
  async listChatReports() {
    return await this.sql`SELECT m.id, m.player_id AS "fromId", m.username, m.text,
      extract(epoch FROM m.created_at)*1000 AS time, count(*)::int AS count
      FROM chat_reports r JOIN chat_messages m ON m.id=r.message_id
      GROUP BY m.id ORDER BY min(r.created_at) LIMIT 50`;
  },
  async resolveChatReport(id, remove) {
    const rows = remove
      ? await this.sql`DELETE FROM chat_messages WHERE id=${id} AND EXISTS
          (SELECT 1 FROM chat_reports WHERE message_id=${id}) RETURNING id`
      : await this.sql`DELETE FROM chat_reports WHERE message_id=${id} RETURNING message_id`;
    return rows.length > 0;
  },

  async appendChatMessage({ playerId, username, text, audience = null }) {
    const rows = await this.sql`
      INSERT INTO chat_messages (player_id, username, text, audience)
      VALUES (${playerId}, ${username}, ${text}, ${audience ? JSON.stringify(audience) : null}::text::jsonb)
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
      SELECT id, player_id, username, text, audience, created_at
      FROM chat_messages
      ORDER BY created_at DESC, id DESC
      LIMIT ${Math.max(0, Math.floor(limit))}
    `;
    return rows
      .reverse()
      .map((r) =>
        ({ ...shapeChatMessage(r.id, r.player_id, r.username, r.text, new Date(r.created_at).getTime()),
          audience: r.audience })
      );
  },
};
