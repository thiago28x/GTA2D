// Friendships: one record per pair, requester -> addressee, pending until
// accepted. A request sent back to someone who already requested you
// auto-accepts. Mixed into MemoryStore/PostgresStore like chat-store.js.

export const MAX_FRIENDS = 100;
export const MAX_PENDING_OUTGOING = 50;

function shape(otherId, status, direction) {
  return { otherId, status, direction };
}

export const memoryFriendMethods = {
  _initFriends() {
    this.friendships = new Map(); // "requester|addressee" -> { requesterId, addresseeId, status }
  },

  async findUserByUsername(username) {
    const needle = String(username || "").trim().toLowerCase();
    if (!needle) return null;
    for (const p of this.players.values()) {
      if (String(p.username || "").toLowerCase() === needle) return this._userOf(p.id);
    }
    return null;
  },

  async listFriendships(userId) {
    const out = [];
    for (const f of this.friendships.values()) {
      if (f.requesterId === userId) {
        out.push(shape(f.addresseeId, f.status, f.status === "accepted" ? "accepted" : "outgoing"));
      } else if (f.addresseeId === userId) {
        out.push(shape(f.requesterId, f.status, f.status === "accepted" ? "accepted" : "incoming"));
      }
    }
    return out;
  },

  async sendFriendRequest(fromId, toId) {
    const mine = await this.listFriendships(fromId);
    const existing = mine.find((f) => f.otherId === toId);
    if (existing?.status === "accepted") return { ok: true, status: "accepted", already: true };
    if (existing?.direction === "outgoing") return { ok: true, status: "pending", already: true };
    if (existing?.direction === "incoming") {
      const rec = this.friendships.get(`${toId}|${fromId}`);
      if (rec) rec.status = "accepted";
      return { ok: true, status: "accepted" };
    }
    if (mine.filter((f) => f.status === "accepted").length >= MAX_FRIENDS) {
      return { ok: false, code: "FRIENDS_FULL", message: `Friend list is full (${MAX_FRIENDS}).` };
    }
    if (mine.filter((f) => f.direction === "outgoing").length >= MAX_PENDING_OUTGOING) {
      return { ok: false, code: "TOO_MANY_REQUESTS", message: "Too many pending friend requests." };
    }
    this.friendships.set(`${fromId}|${toId}`, { requesterId: fromId, addresseeId: toId, status: "pending" });
    return { ok: true, status: "pending" };
  },

  async respondFriendRequest(userId, otherId, accept) {
    const rec = this.friendships.get(`${otherId}|${userId}`);
    if (!rec || rec.status !== "pending") {
      return { ok: false, code: "NO_REQUEST", message: "No pending request from that player." };
    }
    if (accept) {
      const mine = await this.listFriendships(userId);
      if (mine.filter((f) => f.status === "accepted").length >= MAX_FRIENDS) {
        return { ok: false, code: "FRIENDS_FULL", message: `Friend list is full (${MAX_FRIENDS}).` };
      }
      rec.status = "accepted";
      return { ok: true, status: "accepted" };
    }
    this.friendships.delete(`${otherId}|${userId}`);
    return { ok: true, status: "declined" };
  },

  async removeFriend(userId, otherId) {
    const a = this.friendships.delete(`${userId}|${otherId}`);
    const b = this.friendships.delete(`${otherId}|${userId}`);
    return { ok: true, removed: a || b };
  },

  async areFriends(aId, bId) {
    const rec = this.friendships.get(`${aId}|${bId}`) || this.friendships.get(`${bId}|${aId}`);
    return rec?.status === "accepted";
  },
};

export const pgFriendMethods = {
  async findUserByUsername(username) {
    const needle = String(username || "").trim().toLowerCase();
    if (!needle) return null;
    const rows = await this.sql`
      SELECT id FROM players WHERE LOWER(username) = ${needle} LIMIT 1
    `;
    return rows.length ? this.getUserById(rows[0].id) : null;
  },

  async listFriendships(userId) {
    const rows = await this.sql`
      SELECT requester_id, addressee_id, status FROM friendships
      WHERE requester_id = ${userId} OR addressee_id = ${userId}
    `;
    return rows.map((r) => {
      const outgoing = r.requester_id === userId;
      return shape(
        outgoing ? r.addressee_id : r.requester_id,
        r.status,
        r.status === "accepted" ? "accepted" : outgoing ? "outgoing" : "incoming"
      );
    });
  },

  async sendFriendRequest(fromId, toId) {
    const mine = await this.listFriendships(fromId);
    const existing = mine.find((f) => f.otherId === toId);
    if (existing?.status === "accepted") return { ok: true, status: "accepted", already: true };
    if (existing?.direction === "outgoing") return { ok: true, status: "pending", already: true };
    if (existing?.direction === "incoming") {
      await this.sql`
        UPDATE friendships SET status = 'accepted', updated_at = NOW()
        WHERE requester_id = ${toId} AND addressee_id = ${fromId}
      `;
      return { ok: true, status: "accepted" };
    }
    if (mine.filter((f) => f.status === "accepted").length >= MAX_FRIENDS) {
      return { ok: false, code: "FRIENDS_FULL", message: `Friend list is full (${MAX_FRIENDS}).` };
    }
    if (mine.filter((f) => f.direction === "outgoing").length >= MAX_PENDING_OUTGOING) {
      return { ok: false, code: "TOO_MANY_REQUESTS", message: "Too many pending friend requests." };
    }
    await this.sql`
      INSERT INTO friendships (requester_id, addressee_id, status)
      VALUES (${fromId}, ${toId}, 'pending')
      ON CONFLICT (requester_id, addressee_id) DO NOTHING
    `;
    return { ok: true, status: "pending" };
  },

  async respondFriendRequest(userId, otherId, accept) {
    if (accept) {
      const mine = await this.listFriendships(userId);
      if (mine.filter((f) => f.status === "accepted").length >= MAX_FRIENDS) {
        return { ok: false, code: "FRIENDS_FULL", message: `Friend list is full (${MAX_FRIENDS}).` };
      }
      const rows = await this.sql`
        UPDATE friendships SET status = 'accepted', updated_at = NOW()
        WHERE requester_id = ${otherId} AND addressee_id = ${userId} AND status = 'pending'
        RETURNING status
      `;
      if (!rows.length) return { ok: false, code: "NO_REQUEST", message: "No pending request from that player." };
      return { ok: true, status: "accepted" };
    }
    const rows = await this.sql`
      DELETE FROM friendships
      WHERE requester_id = ${otherId} AND addressee_id = ${userId} AND status = 'pending'
      RETURNING status
    `;
    if (!rows.length) return { ok: false, code: "NO_REQUEST", message: "No pending request from that player." };
    return { ok: true, status: "declined" };
  },

  async removeFriend(userId, otherId) {
    const rows = await this.sql`
      DELETE FROM friendships
      WHERE (requester_id = ${userId} AND addressee_id = ${otherId})
         OR (requester_id = ${otherId} AND addressee_id = ${userId})
      RETURNING status
    `;
    return { ok: true, removed: rows.length > 0 };
  },

  async areFriends(aId, bId) {
    const rows = await this.sql`
      SELECT status FROM friendships
      WHERE (requester_id = ${aId} AND addressee_id = ${bId})
         OR (requester_id = ${bId} AND addressee_id = ${aId})
      LIMIT 1
    `;
    return rows[0]?.status === "accepted";
  },
};
