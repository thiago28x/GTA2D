// Friendships: one record per pair, requester -> addressee, pending until
// accepted. A request sent back to someone who already requested you
// auto-accepts. Mixed into MemoryStore/PostgresStore like chat-store.js.

export const MAX_FRIENDS = 100;
export const MAX_PENDING_OUTGOING = 50;

function shape(otherId, status, direction) {
  return { otherId, status, direction };
}

// Preserve accepted relationships if older releases inserted a reverse
// duplicate. Prefer an incoming pending row for a same-pair double invite.
function dedupeFriendships(entries) {
  const byOther = new Map();
  for (const entry of entries) {
    const prior = byOther.get(entry.otherId);
    if (!prior || (prior.status !== "accepted" &&
      (entry.status === "accepted" || entry.direction === "incoming"))) byOther.set(entry.otherId,entry);
  }
  return [...byOther.values()];
}
const full = entries => entries.filter(f => f.status === "accepted").length >= MAX_FRIENDS;
const fullResult = () => ({ok:false,code:"FRIENDS_FULL",message:`Friend list is full (${MAX_FRIENDS}).`});

function memoryList(store,userId) {
  const out = [];
  for (const f of store.friendships.values()) {
    if (f.requesterId === userId) out.push(shape(f.addresseeId, f.status, f.status === "accepted" ? "accepted" : "outgoing"));
    else if (f.addresseeId === userId) out.push(shape(f.requesterId, f.status, f.status === "accepted" ? "accepted" : "incoming"));
  }
  return dedupeFriendships(out);
}
function pgFriendShape(row,userId) {
  const outgoing=row.requester_id===userId;
  return shape(outgoing?row.addressee_id:row.requester_id,row.status,row.status==="accepted"?"accepted":outgoing?"outgoing":"incoming");
}
async function pgList(db,userId) {
  const rows=await db`SELECT requester_id,addressee_id,status FROM friendships
    WHERE requester_id=${userId} OR addressee_id=${userId}`;
  return dedupeFriendships(rows.map(row=>pgFriendShape(row,userId)));
}
// Every friendship mutation locks the two existing player rows in a
// deterministic order. Reverse invites and simultaneous accept/cap checks
// now serialize in both directions, including across server processes.
async function withPairLock(store,a,b,fn) {
  return store.sql.begin(async tx => {
    const rows=await tx`SELECT id FROM players WHERE id IN (${a},${b}) ORDER BY id FOR NO KEY UPDATE`;
    if (rows.length!==2) return {ok:false,code:"NO_REQUEST",message:"No pending request from that player."};
    return fn(tx);
  });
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

  async listFriendships(userId) { return memoryList(this,userId); },

  async listFriendProfiles(userId) {
    return memoryList(this,userId).flatMap(entry=>{
      const other=this.players.get(entry.otherId);
      return other?[{...entry,username:other.username,level:other.level??1}]:[];
    });
  },

  async sendFriendRequest(fromId, toId) {
    const mine = memoryList(this,fromId);
    const existing = mine.find(f => f.otherId === toId);
    if (existing?.status === "accepted") return {ok:true,status:"accepted",already:true};
    const reverse = this.friendships.get(`${toId}|${fromId}`);
    if (reverse?.status === "pending") {
      if (full(mine) || full(memoryList(this,toId))) return fullResult();
      reverse.status="accepted";
      this.friendships.delete(`${fromId}|${toId}`); // collapse a legacy reverse duplicate
      return {ok:true,status:"accepted"};
    }
    if (existing?.direction === "outgoing") return {ok:true,status:"pending",already:true};
    if (full(mine)) return fullResult();
    if (mine.filter(f => f.direction === "outgoing").length >= MAX_PENDING_OUTGOING)
      return {ok:false,code:"TOO_MANY_REQUESTS",message:"Too many pending friend requests."};
    this.friendships.set(`${fromId}|${toId}`,{requesterId:fromId,addresseeId:toId,status:"pending"});
    return {ok:true,status:"pending"};
  },

  async respondFriendRequest(userId, otherId, accept) {
    const rec=this.friendships.get(`${otherId}|${userId}`);
    if (!rec || rec.status!=="pending") return {ok:false,code:"NO_REQUEST",message:"No pending request from that player."};
    if (accept) {
      const mine=memoryList(this,userId), theirs=memoryList(this,otherId);
      const already=mine.some(f=>f.otherId===otherId&&f.status==="accepted");
      if (!already && (full(mine)||full(theirs))) return fullResult();
      rec.status="accepted";
      this.friendships.delete(`${userId}|${otherId}`);
      return {ok:true,status:"accepted"};
    }
    this.friendships.delete(`${otherId}|${userId}`);
    return {ok:true,status:"declined"};
  },

  async removeFriend(userId, otherId) {
    const a = this.friendships.delete(`${userId}|${otherId}`);
    const b = this.friendships.delete(`${otherId}|${userId}`);
    return { ok: true, removed: a || b };
  },

  async areFriends(aId, bId) {
    return this.friendships.get(`${aId}|${bId}`)?.status === "accepted" ||
      this.friendships.get(`${bId}|${aId}`)?.status === "accepted";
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

  async listFriendships(userId) { return pgList(this.sql,userId); },

  async listFriendProfiles(userId) {
    // This UI only needs names and levels. Do not load each full auth/user
    // profile (email, roles, analytics etc.) in a separate query.
    const rows=await this.sql`SELECT f.requester_id,f.addressee_id,f.status,p.username,p.level
      FROM friendships f JOIN players p ON p.id=CASE WHEN f.requester_id=${userId}
        THEN f.addressee_id ELSE f.requester_id END
      WHERE f.requester_id=${userId} OR f.addressee_id=${userId}`;
    return dedupeFriendships(rows.map(row=>({...pgFriendShape(row,userId),username:row.username,level:row.level??1})));
  },

  async sendFriendRequest(fromId,toId) {
    return withPairLock(this,fromId,toId,async tx => {
      const mine=await pgList(tx,fromId);
      const existing=mine.find(f=>f.otherId===toId);
      if (existing?.status==="accepted") return {ok:true,status:"accepted",already:true};
      const [reverse]=await tx`SELECT status FROM friendships WHERE requester_id=${toId} AND addressee_id=${fromId}`;
      if (reverse?.status==="pending") {
        if (full(mine)||full(await pgList(tx,toId))) return fullResult();
        await tx`UPDATE friendships SET status='accepted',updated_at=NOW()
          WHERE requester_id=${toId} AND addressee_id=${fromId}`;
        await tx`DELETE FROM friendships WHERE requester_id=${fromId} AND addressee_id=${toId}`;
        return {ok:true,status:"accepted"};
      }
      if (existing?.direction==="outgoing") return {ok:true,status:"pending",already:true};
      if (full(mine)) return fullResult();
      if (mine.filter(f=>f.direction==="outgoing").length>=MAX_PENDING_OUTGOING)
        return {ok:false,code:"TOO_MANY_REQUESTS",message:"Too many pending friend requests."};
      await tx`INSERT INTO friendships(requester_id,addressee_id,status)
        VALUES(${fromId},${toId},'pending') ON CONFLICT(requester_id,addressee_id) DO NOTHING`;
      return {ok:true,status:"pending"};
    });
  },

  async respondFriendRequest(userId,otherId,accept) {
    return withPairLock(this,userId,otherId,async tx=>{
      if (accept) {
        const mine=await pgList(tx,userId);
        const theirs=await pgList(tx,otherId);
        const already=mine.some(f=>f.otherId===otherId&&f.status==="accepted");
        if (!already && (full(mine)||full(theirs))) return fullResult();
        const rows=await tx`UPDATE friendships SET status='accepted',updated_at=NOW()
          WHERE requester_id=${otherId} AND addressee_id=${userId} AND status='pending' RETURNING status`;
        if (!rows.length) return {ok:false,code:"NO_REQUEST",message:"No pending request from that player."};
        await tx`DELETE FROM friendships WHERE requester_id=${userId} AND addressee_id=${otherId}`;
        return {ok:true,status:"accepted"};
      }
      const rows=await tx`DELETE FROM friendships WHERE requester_id=${otherId} AND addressee_id=${userId}
        AND status='pending' RETURNING status`;
      if (!rows.length) return {ok:false,code:"NO_REQUEST",message:"No pending request from that player."};
      return {ok:true,status:"declined"};
    });
  },

  async removeFriend(userId,otherId) {
    const result = await withPairLock(this,userId,otherId,async tx=>{
      const rows=await tx`DELETE FROM friendships
        WHERE (requester_id=${userId} AND addressee_id=${otherId})
           OR (requester_id=${otherId} AND addressee_id=${userId}) RETURNING status`;
      return {ok:true,removed:rows.length>0};
    });
    return result.ok ? result : {ok:true,removed:false};
  },

  async areFriends(aId, bId) {
    const rows = await this.sql`
      SELECT status FROM friendships
      WHERE status = 'accepted' AND ((requester_id = ${aId} AND addressee_id = ${bId})
         OR (requester_id = ${bId} AND addressee_id = ${aId}))
      LIMIT 1
    `;
    return rows[0]?.status === "accepted";
  },
};
