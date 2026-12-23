// Feature requests, modeled on Waifu Dungeon's feature tree
// (routes/backend/features.js + public/features.html there): players submit
// bug / feature / QoL requests, upvote them, comment, and upvote comments;
// admins move status (Request -> Working on it -> Finished ...) or delete.
// Mixed into MemoryStore/PostgresStore like accounts-store.js.

export const FEATURE_CATEGORIES = ["bug", "feature", "QoL"];
export const FEATURE_STATUSES = [
  "Request",
  "Rejected",
  "Working on it",
  "Added partially",
  "Finished",
];

const iso = (v) => (v instanceof Date ? v.toISOString() : v ?? null);

function shapeAuthor(id, username, avatar) {
  return id ? { id, username: username || "Driver", avatar: avatar ?? null } : null;
}

export const memoryFeatureRequestMethods = {
  _initFeatureRequests() {
    this.featureRequests = new Map(); // id -> request (comments inline)
  },

  _shapeFeatureRequest(f, viewerId) {
    const author = f.createdBy ? this.players.get(f.createdBy) : null;
    return {
      id: f.id,
      category: f.category,
      status: f.status,
      title: f.title,
      textContent: f.textContent,
      amountOfUpvotes: f.upvotedBy.size,
      upvotedByMe: !!viewerId && f.upvotedBy.has(viewerId),
      createdBy: shapeAuthor(f.createdBy, author?.username, author?.avatar),
      createdDate: f.createdDate,
      modifiedDate: f.modifiedDate,
      comments: f.comments.map((c) => {
        const commenter = c.createdBy ? this.players.get(c.createdBy) : null;
        return {
          id: c.id,
          text: c.text,
          upvotes: c.upvotedBy.size,
          upvotedByMe: !!viewerId && c.upvotedBy.has(viewerId),
          createdBy: shapeAuthor(c.createdBy, commenter?.username, commenter?.avatar),
          createdDate: c.createdDate,
        };
      }),
    };
  },

  async listFeatureRequests({ sort = "newest", category = null, status = null, viewerId = null, limit = 200, offset = null } = {}) {
    // Legacy lists keep their insertion-order tie-breaker. Explicit paged
    // requests use the same date/id sort as PostgreSQL so page boundaries
    // are stable even when two records share a millisecond.
    let rows = [...this.featureRequests.values()].reverse();
    if (category) rows = rows.filter((f) => f.category === category);
    if (status) rows = rows.filter((f) => f.status === status);
    rows.sort((a, b) =>
      (sort === "popular" ? b.upvotedBy.size - a.upvotedBy.size : 0) ||
      b.createdDate.localeCompare(a.createdDate) ||
      (offset === null ? 0 : b.id.localeCompare(a.id)));
    const start = offset ?? 0;
    return rows.slice(start, start + limit).map((f) => this._shapeFeatureRequest(f, viewerId));
  },

  async createFeatureRequest({ title, textContent, category, createdBy }) {
    const now = new Date().toISOString();
    const f = {
      id: crypto.randomUUID(),
      category,
      status: "Request",
      title,
      textContent,
      createdBy,
      upvotedBy: new Set(),
      comments: [],
      createdDate: now,
      modifiedDate: now,
    };
    this.featureRequests.set(f.id, f);
    return this._shapeFeatureRequest(f, createdBy);
  },

  async toggleFeatureUpvote(id, playerId) {
    const f = this.featureRequests.get(id);
    if (!f) return null;
    if (f.upvotedBy.has(playerId)) f.upvotedBy.delete(playerId);
    else f.upvotedBy.add(playerId);
    f.modifiedDate = new Date().toISOString();
    return this._shapeFeatureRequest(f, playerId);
  },

  async addFeatureComment(id, { text, createdBy }) {
    const f = this.featureRequests.get(id);
    if (!f) return null;
    f.comments.push({
      id: crypto.randomUUID(),
      text,
      createdBy,
      upvotedBy: new Set(),
      createdDate: new Date().toISOString(),
    });
    f.modifiedDate = new Date().toISOString();
    return this._shapeFeatureRequest(f, createdBy);
  },

  async toggleFeatureCommentUpvote(id, commentId, playerId) {
    const f = this.featureRequests.get(id);
    const c = f?.comments.find((x) => x.id === commentId);
    if (!c) return null;
    if (c.upvotedBy.has(playerId)) c.upvotedBy.delete(playerId);
    else c.upvotedBy.add(playerId);
    return this._shapeFeatureRequest(f, playerId);
  },

  async setFeatureStatus(id, status, viewerId = null) {
    const f = this.featureRequests.get(id);
    if (!f) return null;
    f.status = status;
    f.modifiedDate = new Date().toISOString();
    return this._shapeFeatureRequest(f, viewerId);
  },

  async deleteFeatureRequest(id) {
    return this.featureRequests.delete(id);
  },
};

function shapePgFeature(r, comments) {
  return {
    id: r.id,
    category: r.category,
    status: r.status,
    title: r.title,
    textContent: r.text_content,
    amountOfUpvotes: Number(r.upvotes ?? 0),
    upvotedByMe: !!r.upvoted_by_me,
    createdBy: shapeAuthor(r.created_by, r.author_username, r.author_avatar),
    createdDate: iso(r.created_at),
    modifiedDate: iso(r.updated_at),
    comments,
  };
}

// Per-feature row lock, shared by all mutation paths below. Database row
// locks serialize across server processes without blocking other features.
async function lockFeature(tx, id) {
  const rows = await tx`SELECT id FROM feature_requests WHERE id = ${id}::uuid FOR UPDATE`;
  return rows.length > 0;
}

export const pgFeatureRequestMethods = {
  async _featureRows(where, params, db = this.sql) {
    return db.unsafe(
      `SELECT f.id, f.category, f.status, f.title, f.text_content, f.created_by,
              f.created_at, f.updated_at,
              p.username AS author_username, p.avatar AS author_avatar,
              (SELECT COUNT(*) FROM feature_request_upvotes u WHERE u.feature_id = f.id) AS upvotes,
              EXISTS (SELECT 1 FROM feature_request_upvotes u
                      WHERE u.feature_id = f.id AND u.player_id = $1) AS upvoted_by_me
       FROM feature_requests f
       LEFT JOIN players p ON p.id = f.created_by
       ${where}`,
      params
    );
  },

  async _shapePgFeatures(rows, viewerId, db = this.sql) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const inList = ids.map((_, i) => `$${i + 2}::uuid`).join(", ");
    const commentRows = await db.unsafe(
      `SELECT c.id, c.feature_id, c.text, c.created_by, c.created_at,
              p.username AS author_username, p.avatar AS author_avatar,
              (SELECT COUNT(*) FROM feature_request_comment_upvotes u WHERE u.comment_id = c.id) AS upvotes,
              EXISTS (SELECT 1 FROM feature_request_comment_upvotes u
                      WHERE u.comment_id = c.id AND u.player_id = $1) AS upvoted_by_me
       FROM feature_request_comments c
       LEFT JOIN players p ON p.id = c.created_by
       WHERE c.feature_id IN (${inList})
       ORDER BY c.created_at ASC`,
      [viewerId, ...ids]
    );
    const byFeature = new Map(ids.map((id) => [id, []]));
    for (const c of commentRows) {
      byFeature.get(c.feature_id)?.push({
        id: c.id,
        text: c.text,
        upvotes: Number(c.upvotes ?? 0),
        upvotedByMe: !!c.upvoted_by_me,
        createdBy: shapeAuthor(c.created_by, c.author_username, c.author_avatar),
        createdDate: iso(c.created_at),
      });
    }
    return rows.map((r) => shapePgFeature(r, byFeature.get(r.id) || []));
  },

  async _getFeatureRequest(id, viewerId = null, db = this.sql) {
    const rows = await this._featureRows("WHERE f.id = $2::uuid", [viewerId, id], db);
    const [feature] = await this._shapePgFeatures(rows, viewerId, db);
    return feature ?? null;
  },

  async listFeatureRequests({ sort = "newest", category = null, status = null, viewerId = null, limit = 200, offset = 0 } = {}) {
    const order = sort === "popular" ? "upvotes DESC, f.created_at DESC, f.id DESC" : "f.created_at DESC, f.id DESC";
    const rows = await this._featureRows(
      `WHERE ($2::text IS NULL OR f.category = $2) AND ($3::text IS NULL OR f.status = $3)
       ORDER BY ${order} LIMIT $4 OFFSET $5`,
      [viewerId, category, status, limit, offset ?? 0]
    );
    return this._shapePgFeatures(rows, viewerId);
  },

  async createFeatureRequest({ title, textContent, category, createdBy }) {
    const rows = await this.sql`
      INSERT INTO feature_requests (category, title, text_content, created_by)
      VALUES (${category}, ${title}, ${textContent}, ${createdBy})
      RETURNING id
    `;
    return this._getFeatureRequest(rows[0].id, createdBy);
  },

  async toggleFeatureUpvote(id, playerId) {
    return this.sql.begin(async tx => {
      if (!await lockFeature(tx, id)) return null;
      const removed = await tx`
        DELETE FROM feature_request_upvotes
        WHERE feature_id = ${id}::uuid AND player_id = ${playerId}
        RETURNING feature_id
      `;
      if (!removed.length) {
        await tx`
          INSERT INTO feature_request_upvotes (feature_id, player_id)
          VALUES (${id}::uuid, ${playerId})
        `;
      }
      await tx`UPDATE feature_requests SET updated_at = clock_timestamp() WHERE id = ${id}::uuid`;
      // Read the exact committed transition while this feature is locked.
      // A second tab's toggle can only advance after this transaction.
      return this._getFeatureRequest(id, playerId, tx);
    });
  },

  async addFeatureComment(id, { text, createdBy }) {
    return this.sql.begin(async tx => {
      if (!await lockFeature(tx, id)) return null;
      await tx`
        INSERT INTO feature_request_comments (feature_id, created_by, text, created_at)
        VALUES (${id}::uuid, ${createdBy}, ${text}, clock_timestamp())
      `;
      await tx`UPDATE feature_requests SET updated_at = clock_timestamp() WHERE id = ${id}::uuid`;
      return this._getFeatureRequest(id, createdBy, tx);
    });
  },

  async toggleFeatureCommentUpvote(id, commentId, playerId) {
    return this.sql.begin(async tx => {
      // Always lock the parent first, then verify/lock the scoped comment.
      // A vote on another feature's comment must not mutate its vote.
      if (!await lockFeature(tx, id)) return null;
      const comments = await tx`
        SELECT id FROM feature_request_comments
        WHERE id = ${commentId}::uuid AND feature_id = ${id}::uuid
        FOR UPDATE
      `;
      if (!comments.length) return null;
      const removed = await tx`
        DELETE FROM feature_request_comment_upvotes
        WHERE comment_id = ${commentId}::uuid AND player_id = ${playerId}
        RETURNING comment_id
      `;
      if (!removed.length) {
        await tx`
          INSERT INTO feature_request_comment_upvotes (comment_id, player_id)
          VALUES (${commentId}::uuid, ${playerId})
        `;
      }
      return this._getFeatureRequest(id, playerId, tx);
    });
  },

  async setFeatureStatus(id, status, viewerId = null) {
    return this.sql.begin(async tx => {
      const rows = await tx`
        UPDATE feature_requests SET status = ${status}, updated_at = clock_timestamp()
        WHERE id = ${id}::uuid
        RETURNING id
      `;
      if (!rows.length) return null;
      return this._getFeatureRequest(id, viewerId, tx);
    });
  },

  async deleteFeatureRequest(id) {
    const rows = await this.sql`
      DELETE FROM feature_requests WHERE id = ${id}::uuid RETURNING id
    `;
    return rows.length > 0;
  },
};
