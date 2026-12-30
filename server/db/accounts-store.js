// Account/session/admin persistence methods, mixed into MemoryStore and PostgresStore.
// Internal "user" shape: { id, username, email, level, avatar, playerMesh, role, banned,
// banReason, money, createdAt, lastLoginAt }. Never contains password hashes.

import { normalizePlayerMesh } from "../../data/player-meshes.js";
import { compareUsers, normalizeUserSort } from "../../shared/admin-ui-state.js";

const lc = (s) => String(s || "").toLowerCase();

function publicFields(p, email) {
  return {
    id: p.id,
    username: p.username,
    email: email ?? null,
    level: p.level ?? 1,
    avatar: p.avatar ?? null,
    playerMesh: normalizePlayerMesh(p.playerMesh),
    role: p.role || "player",
    banned: !!p.banned,
    banReason: p.banReason ?? null,
    onboarded: !!p.onboarded,
    money: Number(p.money ?? 0),
    createdAt: p.createdAt ?? null,
    lastLoginAt: p.lastLoginAt ?? null,
    isTest: !!p.isTest,
    signupMethod: p.signupMethod ?? null,
    utmSource: p.utmSource ?? null,
    utmCampaign: p.utmCampaign ?? null,
    utmContent: p.utmContent ?? null,
    deviceType: p.deviceType ?? null,
    countryCode: p.countryCode ?? null,
    setupCompletedAt: p.setupCompletedAt ?? null,
    firstPlayAt: p.firstPlayAt ?? null,
    activatedAt: p.activatedAt ?? null,
    lastActiveAt: p.lastActiveAt ?? null,
    sessionCount: Number(p.sessionCount ?? 0),
    totalPlaySeconds: Number(p.totalPlaySeconds ?? 0),
    isImpersonation: !!p.isImpersonation,
  };
}

export const memoryAccountMethods = {
  _initAccounts() {
    this.credentials = new Map(); // playerId -> { email, emailNorm, passwordHash }
    this.emailIndex = new Map(); // emailNorm -> playerId
    this.sessions = new Map(); // tokenHash -> { playerId, expiresAt, revoked }
    this.identityEmails = new Map(); // playerId -> verified provider email (or null)
    this.verifiedAdminSessions = new Map();
  },

  _userOf(id) {
    const p = this.players.get(id);
    if (!p) return null;
    return publicFields(p, this.credentials.get(id)?.email ?? this.identityEmails.get(id));
  },

  _usernameTaken(username, exceptId = null) {
    const u = lc(username);
    for (const p of this.players.values()) {
      if (p.id !== exceptId && lc(p.username) === u) return true;
    }
    return false;
  },

  async createAccount(a) {
    if (this.emailIndex.has(a.emailNorm)) return { ok: false, error: "EMAIL_TAKEN" };
    if (this._usernameTaken(a.username)) return { ok: false, error: "USERNAME_TAKEN" };
    this.players.set(a.id, {
      id: a.id,
      username: a.username,
      money: 500,
      vehicleModel: "redHatchback",
      x: -6,
      z: 2.2,
      heading: Math.PI / 2,
      level: a.level ?? 1,
      avatar: a.avatar,
      playerMesh: a.playerMesh,
      role: a.role || "player",
      banned: false,
      banReason: null,
      onboarded: false,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
      isTest: !!a.isTest,
      signupMethod: a.signupMethod ?? null,
      utmSource: a.attribution?.utmSource ?? null,
      utmMedium: a.attribution?.utmMedium ?? null,
      utmCampaign: a.attribution?.utmCampaign ?? null,
      utmContent: a.attribution?.utmContent ?? null,
      fbclid: a.attribution?.fbclid ?? null,
      referrerDomain: a.attribution?.referrerDomain ?? null,
      deviceType: a.attribution?.deviceType ?? null,
      countryCode: a.attribution?.countryCode ?? null,
      setupCompletedAt: null,
      firstPlayAt: null,
      activatedAt: null,
      lastActiveAt: null,
      sessionCount: 0,
      totalPlaySeconds: 0,
    });
    this.inventory.set(a.id, new Map());
    this.missions.set(a.id, new Map());
    this.credentials.set(a.id, { email: a.email, emailNorm: a.emailNorm, passwordHash: a.passwordHash });
    this.emailIndex.set(a.emailNorm, a.id);
    return { ok: true, user: this._userOf(a.id) };
  },

  async findAccountByIdentity(provider, providerSubject) {
    if (!this.identities) this.identities = new Map();
    const playerId = this.identities.get(`${provider}:${providerSubject}`);
    return playerId ? this._userOf(playerId) : null;
  },

  async findAccountByEmail(emailNorm) {
    const id = this.emailIndex.get(emailNorm);
    return id ? this._userOf(id) : null;
  },

  async linkIdentity({ playerId, provider, providerSubject, providerEmail, providerEmailVerified }) {
    if (!this.identities) this.identities = new Map();
    const key = `${provider}:${providerSubject}`;
    if (this.identities.has(key)) return {ok:this.identities.get(key) === playerId};
    this.identities.set(key, playerId);
    this.identityEmails.set(playerId, providerEmailVerified ? providerEmail : null);
    return { ok: true };
  },

  async createOAuthAccount(a) {
    if (!this.identities) this.identities = new Map();
    if (this.emailIndex.has(a.emailNorm)) return { ok: false, error: "EMAIL_TAKEN" };
    if (this._usernameTaken(a.username)) return { ok: false, error: "USERNAME_TAKEN" };
    this.players.set(a.id, {
      id: a.id,
      username: a.username,
      money: 500,
      vehicleModel: "redHatchback",
      x: -6,
      z: 2.2,
      heading: Math.PI / 2,
      level: a.level ?? 1,
      avatar: a.avatar,
      playerMesh: a.playerMesh,
      role: a.role || "player",
      banned: false,
      banReason: null,
      onboarded: false,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
      isTest: !!a.isTest,
      signupMethod: a.signupMethod ?? null,
      utmSource: a.attribution?.utmSource ?? null,
      utmMedium: a.attribution?.utmMedium ?? null,
      utmCampaign: a.attribution?.utmCampaign ?? null,
      utmContent: a.attribution?.utmContent ?? null,
      fbclid: a.attribution?.fbclid ?? null,
      referrerDomain: a.attribution?.referrerDomain ?? null,
      deviceType: a.attribution?.deviceType ?? null,
      countryCode: a.attribution?.countryCode ?? null,
      setupCompletedAt: null,
      firstPlayAt: null,
      activatedAt: null,
      lastActiveAt: null,
      sessionCount: 0,
      totalPlaySeconds: 0,
    });
    this.inventory.set(a.id, new Map());
    this.missions.set(a.id, new Map());
    this.emailIndex.set(a.emailNorm, a.id);
    this.identities.set(`${a.provider}:${a.providerSubject}`, a.id);
    this.identityEmails.set(a.id, a.providerEmailVerified ? a.email : null);
    return { ok: true, user: this._userOf(a.id) };
  },

  async getCredentialsByEmail(emailNorm) {
    const id = this.emailIndex.get(emailNorm);
    const credential = id && this.credentials.get(id);
    if (!credential) return null;
    return { user: this._userOf(id), passwordHash: credential.passwordHash };
  },

  async getUserById(id) {
    return this._userOf(id);
  },

  async touchLogin(id) {
    const p = this.players.get(id);
    if (p) p.lastLoginAt = new Date().toISOString();
  },

  async setRole(id, role) {
    const p = this.players.get(id);
    if (p) p.role = role;
  },

  async createSession({ playerId, tokenHash, expiresAt, isImpersonation = false, impersonatedBy = null }) {
    this.sessions.set(tokenHash, {
      playerId, expiresAt: expiresAt.getTime(), revoked: false,
      isImpersonation: !!isImpersonation, impersonatedBy,
    });
  },

  async getSessionUser(tokenHash, renewal) {
    const s = this.sessions.get(tokenHash);
    if (!s || s.revoked || s.expiresAt <= Date.now()) return null;
    const user = this._userOf(s.playerId);
    if (user) {
      user.isImpersonation = !!s.isImpersonation;
      if (!user.banned && !s.isImpersonation && renewal && s.expiresAt <= renewal.renewBefore) {
        s.expiresAt = renewal.expiresAt.getTime();
      }
    }
    return user;
  },

  async createVerifiedAdminSession({ tokenHash, email, sub, audience, expiresAt }) {
    const now = Date.now();
    for (const [hash, session] of this.verifiedAdminSessions) {
      if (session.expiresAt <= now) this.verifiedAdminSessions.delete(hash);
    }
    this.verifiedAdminSessions.set(tokenHash, { email, sub, audience, expiresAt: expiresAt.getTime() });
  },

  async getVerifiedAdminSession(tokenHash, now) {
    const session = this.verifiedAdminSessions.get(tokenHash);
    return session && session.expiresAt > now ? { ...session } : null;
  },

  async extendVerifiedAdminSession(tokenHash, now, expiresAt) {
    const session = this.verifiedAdminSessions.get(tokenHash);
    if (!session || session.expiresAt <= now) return false;
    session.expiresAt = Math.max(session.expiresAt, expiresAt.getTime());
    return true;
  },

  async removeVerifiedAdminSession(tokenHash) {
    this.verifiedAdminSessions.delete(tokenHash);
  },

  async revokeSession(tokenHash) {
    const s = this.sessions.get(tokenHash);
    if (!s || s.revoked) return false;
    s.revoked = true;
    return true;
  },

  async isSessionActive(tokenHash) {
    const s=this.sessions.get(tokenHash);
    const player=s && this.players.get(s.playerId);
    return !!player && !player.banned && !s.revoked && s.expiresAt>Date.now();
  },

  async getActiveSessionHashes(tokenHashes) {
    const active=new Set(),now=Date.now();
    for(const hash of tokenHashes){
      const session=this.sessions.get(hash),player=session&&this.players.get(session.playerId);
      if(player&&!player.banned&&!session.revoked&&session.expiresAt>now)active.add(hash);
    }
    return active;
  },

  async revokeSessions(playerId) {
    for (const s of this.sessions.values()) if (s.playerId === playerId) s.revoked = true;
  },

  async deleteAccount(playerId) {
    if (!this.players.has(playerId)) return false;
    const cred = this.credentials.get(playerId);
    if (cred?.emailNorm) this.emailIndex.delete(cred.emailNorm);
    this.credentials.delete(playerId);
    this.identityEmails.delete(playerId);
    for (const [tokenHash, s] of this.sessions.entries()) {
      if (s.playerId === playerId) this.sessions.delete(tokenHash);
    }
    this.players.delete(playerId);
    return true;
  },

  async deleteLocalUser(playerId) {
    return this.deleteAccount(playerId);
  },

  async listUsers({ q = "", limit = 50, offset = 0, sort } = {}) {
    const needle = lc(q);
    const all = [];
    for (const id of this.players.keys()) {
      const u = this._userOf(id);
      if (!this.credentials.has(id) && !this.identityEmails.has(id)) continue; // legacy guest rows without an account
      if (needle && !lc(u.username).includes(needle) && !lc(u.email).includes(needle)) continue;
      all.push(u);
    }
    all.sort((a, b) => compareUsers(a, b, sort));
    return { users: all.slice(offset, offset + limit), total: all.length };
  },

  async updateUser(id, patch) {
    const p = this.players.get(id);
    if (!p) return { ok: false, error: "NOT_FOUND" };
    if (patch.username !== undefined && this._usernameTaken(patch.username, id)) {
      return { ok: false, error: "USERNAME_TAKEN" };
    }
    for (const k of ["username", "level", "avatar", "playerMesh", "role", "money", "crimePoints"]) {
      if (patch[k] !== undefined) p[k] = patch[k];
    }
    return { ok: true, user: this._userOf(id) };
  },

  async completeSetup(id, { playerMesh, username, spawn, startingMoney }) {
    const p = this.players.get(id);
    if (!p) return { ok: false, error: "NOT_FOUND" };
    if (username !== undefined && this._usernameTaken(username, id)) {
      return { ok: false, error: "USERNAME_TAKEN" };
    }
    p.playerMesh = playerMesh;
    if (username !== undefined) p.username = username;
    if (spawn) {
      p.x = spawn.x;
      p.z = spawn.z;
      p.heading = spawn.heading;
    }
    if (p.isTest && p.onboarded !== true && Number.isSafeInteger(startingMoney) && startingMoney >= 0) {
      p.money = startingMoney;
    }
    p.onboarded = true;
    p.setupCompletedAt = p.setupCompletedAt || new Date().toISOString();
    return { ok: true, user: this._userOf(id) };
  },

  async setBan(id, banned, reason = null) {
    const p = this.players.get(id);
    if (!p) return false;
    p.banned = banned;
    p.banReason = banned ? reason : null;
    if (banned) await this.revokeSessions(id);
    return true;
  },
};

// One canonical provider email in account views. A scalar lookup keeps
// pagination and totals correct even if a player has multiple identities.
const ACCOUNT_EMAIL = `COALESCE(c.email,(SELECT i.provider_email FROM auth_identities i
  WHERE i.player_id=p.id AND i.provider_email_verified AND i.provider_email IS NOT NULL
  ORDER BY i.linked_at DESC,i.id DESC LIMIT 1))`;
const USER_COLS = `p.id, p.username, p.level, p.avatar, p.player_mesh, p.role, p.banned,
  p.ban_reason, p.onboarded, p.money, p.created_at, p.last_login_at, ${ACCOUNT_EMAIL} AS email,
  p.is_test, p.signup_method, p.utm_source, p.utm_campaign, p.utm_content,
  p.device_type, p.country_code, p.setup_completed_at, p.first_play_at,
  p.activated_at, p.last_active_at, p.session_count, p.total_play_seconds`;

function rowToUser(r) {
  return {
    id: r.id,
    username: r.username,
    email: r.email ?? null,
    level: Number(r.level),
    avatar: r.avatar,
    playerMesh: normalizePlayerMesh(r.player_mesh),
    role: r.role,
    banned: !!r.banned,
    banReason: r.ban_reason,
    onboarded: !!r.onboarded,
    money: Number(r.money),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
    lastLoginAt: r.last_login_at ? new Date(r.last_login_at).toISOString() : null,
    isTest: !!r.is_test,
    signupMethod: r.signup_method ?? null,
    utmSource: r.utm_source ?? null,
    utmCampaign: r.utm_campaign ?? null,
    utmContent: r.utm_content ?? null,
    deviceType: r.device_type ?? null,
    countryCode: r.country_code ?? null,
    setupCompletedAt: r.setup_completed_at ? new Date(r.setup_completed_at).toISOString() : null,
    firstPlayAt: r.first_play_at ? new Date(r.first_play_at).toISOString() : null,
    activatedAt: r.activated_at ? new Date(r.activated_at).toISOString() : null,
    lastActiveAt: r.last_active_at ? new Date(r.last_active_at).toISOString() : null,
    sessionCount: Number(r.session_count ?? 0),
    totalPlaySeconds: Number(r.total_play_seconds ?? 0),
    isImpersonation: !!r.is_impersonation,
  };
}

export const pgAccountMethods = {
  async createAccount(a) {
    try {
      await this.sql.begin(async (tx) => {
        await tx`
          INSERT INTO players (id, username, level, avatar, player_mesh, role,
            is_test, signup_method, utm_source, utm_medium, utm_campaign,
            utm_content, fbclid, referrer_domain, device_type, country_code)
          VALUES (${a.id}, ${a.username}, ${a.level ?? 1}, ${a.avatar}, ${a.playerMesh}, ${a.role || "player"},
            ${!!a.isTest}, ${a.signupMethod ?? null},
            ${a.attribution?.utmSource ?? null}, ${a.attribution?.utmMedium ?? null},
            ${a.attribution?.utmCampaign ?? null}, ${a.attribution?.utmContent ?? null},
            ${a.attribution?.fbclid ?? null}, ${a.attribution?.referrerDomain ?? null},
            ${a.attribution?.deviceType ?? null}, ${a.attribution?.countryCode ?? null})
        `;
        await tx`
          INSERT INTO auth_credentials (player_id, email, email_normalized, password_hash)
          VALUES (${a.id}, ${a.email}, ${a.emailNorm}, ${a.passwordHash})
        `;
      });
    } catch (e) {
      const msg = `${e?.message || ""} ${e?.constraint || ""}`.toLowerCase();
      if (msg.includes("auth_credentials") || msg.includes("email")) return { ok: false, error: "EMAIL_TAKEN" };
      if (msg.includes("username") || msg.includes("duplicate") || msg.includes("unique")) {
        return { ok: false, error: "USERNAME_TAKEN" };
      }
      throw e;
    }
    return { ok: true, user: await this.getUserById(a.id) };
  },

  async findAccountByIdentity(provider, providerSubject) {
    const rows = await this.sql.unsafe(
      `SELECT ${USER_COLS} FROM auth_identities i
       JOIN players p ON p.id = i.player_id
       LEFT JOIN auth_credentials c ON c.player_id = p.id
       WHERE i.provider = $1 AND i.provider_subject = $2`,
      [provider, providerSubject]
    );
    return rows.length ? rowToUser(rows[0]) : null;
  },

  async findAccountByEmail(emailNorm) {
    const rows = await this.sql.unsafe(
      `SELECT ${USER_COLS} FROM auth_credentials c
       JOIN players p ON p.id = c.player_id
       WHERE c.email_normalized = $1`,
      [emailNorm]
    );
    return rows.length ? rowToUser(rows[0]) : null;
  },

  async linkIdentity({ playerId, provider, providerSubject, providerEmail, providerEmailVerified }) {
    const [inserted] = await this.sql`
      INSERT INTO auth_identities (player_id, provider, provider_subject, provider_email, provider_email_verified)
      VALUES (${playerId}, ${provider}, ${providerSubject}, ${providerEmail || null}, ${Boolean(providerEmailVerified)})
      ON CONFLICT (provider, provider_subject) DO NOTHING RETURNING player_id
    `;
    if (inserted) return {ok:true};
    const [existing] = await this.sql`SELECT player_id FROM auth_identities WHERE provider=${provider} AND provider_subject=${providerSubject}`;
    return {ok:existing?.player_id === playerId};
  },

  async createOAuthAccount(a) {
    try {
      await this.sql.begin(async (tx) => {
        await tx`
          INSERT INTO players (id, username, level, avatar, player_mesh, role,
            is_test, signup_method, utm_source, utm_medium, utm_campaign,
            utm_content, fbclid, referrer_domain, device_type, country_code)
          VALUES (${a.id}, ${a.username}, ${a.level ?? 1}, ${a.avatar}, ${a.playerMesh}, ${a.role || "player"},
            ${!!a.isTest}, ${a.signupMethod ?? null},
            ${a.attribution?.utmSource ?? null}, ${a.attribution?.utmMedium ?? null},
            ${a.attribution?.utmCampaign ?? null}, ${a.attribution?.utmContent ?? null},
            ${a.attribution?.fbclid ?? null}, ${a.attribution?.referrerDomain ?? null},
            ${a.attribution?.deviceType ?? null}, ${a.attribution?.countryCode ?? null})
        `;
        await tx`
          INSERT INTO auth_identities (player_id, provider, provider_subject, provider_email, provider_email_verified)
          VALUES (${a.id}, ${a.provider}, ${a.providerSubject}, ${a.email}, ${Boolean(a.providerEmailVerified)})
        `;
      });
    } catch (e) {
      const msg = `${e?.message || ""} ${e?.constraint || ""}`.toLowerCase();
      if (msg.includes("auth_identities")) return { ok: false, error: "IDENTITY_TAKEN" };
      if (msg.includes("username") || msg.includes("duplicate") || msg.includes("unique")) {
        return { ok: false, error: "USERNAME_TAKEN" };
      }
      throw e;
    }
    return { ok: true, user: await this.getUserById(a.id) };
  },

  async getCredentialsByEmail(emailNorm) {
    const rows = await this.sql.unsafe(
      `SELECT ${USER_COLS}, c.password_hash FROM auth_credentials c
       JOIN players p ON p.id = c.player_id WHERE c.email_normalized = $1`,
      [emailNorm]
    );
    if (!rows.length) return null;
    return { user: rowToUser(rows[0]), passwordHash: rows[0].password_hash };
  },

  async getUserById(id) {
    const rows = await this.sql.unsafe(
      `SELECT ${USER_COLS} FROM players p LEFT JOIN auth_credentials c ON c.player_id = p.id WHERE p.id = $1`,
      [id]
    );
    return rows.length ? rowToUser(rows[0]) : null;
  },

  async touchLogin(id) {
    await this.sql`UPDATE players SET last_login_at = NOW() WHERE id = ${id}`;
  },

  async setRole(id, role) {
    await this.sql`UPDATE players SET role = ${role} WHERE id = ${id}`;
  },

  async createSession({ playerId, tokenHash, expiresAt, isImpersonation = false, impersonatedBy = null }) {
    await this.sql`
      INSERT INTO auth_sessions (player_id, token_hash, expires_at, is_impersonation, impersonated_by_player_id)
      VALUES (${playerId}, ${tokenHash}, ${expiresAt}, ${!!isImpersonation}, ${impersonatedBy})
    `;
  },

  async getSessionUser(tokenHash, renewal) {
    const rows = await this.sql.unsafe(
      `SELECT ${USER_COLS}, s.is_impersonation, s.expires_at AS session_expires_at FROM auth_sessions s
       JOIN players p ON p.id = s.player_id
       LEFT JOIN auth_credentials c ON c.player_id = p.id
       WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW()`,
      [tokenHash]
    );
    if (!rows.length) return null;
    const user = rowToUser(rows[0]);
    if (!user.banned && !user.isImpersonation && renewal &&
        new Date(rows[0].session_expires_at) <= renewal.renewBefore) {
      const updated = await this.sql`
        UPDATE auth_sessions SET expires_at = GREATEST(expires_at, ${renewal.expiresAt})
        WHERE token_hash = ${tokenHash} AND revoked_at IS NULL AND NOT is_impersonation AND expires_at > NOW()
        RETURNING token_hash
      `;
      if (!updated.length) return null;
    }
    return user;
  },

  async createVerifiedAdminSession({ tokenHash, email, sub, audience, expiresAt }) {
    await this.sql.begin(async (tx) => {
      await tx`DELETE FROM verified_admin_sessions WHERE expires_at <= NOW()`;
      await tx`
        INSERT INTO verified_admin_sessions (token_hash, google_email, google_subject, google_audience, expires_at)
        VALUES (${tokenHash}, ${email}, ${sub}, ${audience}, ${expiresAt})
      `;
    });
  },

  async getVerifiedAdminSession(tokenHash, now) {
    const [row] = await this.sql`
      SELECT google_email, google_subject, google_audience, expires_at
      FROM verified_admin_sessions WHERE token_hash = ${tokenHash} AND expires_at > ${now}
    `;
    return row ? {
      email: row.google_email, sub: row.google_subject, audience: row.google_audience,
      expiresAt: new Date(row.expires_at).getTime(),
    } : null;
  },

  async extendVerifiedAdminSession(tokenHash, now, expiresAt) {
    const rows = await this.sql`
      UPDATE verified_admin_sessions SET expires_at = GREATEST(expires_at, ${expiresAt})
      WHERE token_hash = ${tokenHash} AND expires_at > ${now} AND expires_at > NOW()
      RETURNING token_hash
    `;
    return rows.length > 0;
  },

  async removeVerifiedAdminSession(tokenHash) {
    await this.sql`DELETE FROM verified_admin_sessions WHERE token_hash = ${tokenHash}`;
  },

  async revokeSession(tokenHash) {
    const rows=await this.sql`UPDATE auth_sessions SET revoked_at=NOW() WHERE token_hash=${tokenHash}
      AND revoked_at IS NULL RETURNING token_hash`;
    return rows.length>0;
  },

  async isSessionActive(tokenHash) {
    const [row]=await this.sql`SELECT 1 FROM auth_sessions s JOIN players p ON p.id=s.player_id
      WHERE s.token_hash=${tokenHash} AND s.revoked_at IS NULL AND s.expires_at>NOW() AND NOT p.banned`;
    return !!row;
  },

  async getActiveSessionHashes(tokenHashes) {
    const hashes=[...new Set(tokenHashes)],active=new Set();
    for(let i=0;i<hashes.length;i+=128){
      const batch=hashes.slice(i,i+128);
      const placeholders=batch.map((_,index)=>"$"+(index+1)).join(",");
      const rows=await this.sql.unsafe(`SELECT s.token_hash FROM auth_sessions s JOIN players p ON p.id=s.player_id
        WHERE s.token_hash IN (${placeholders}) AND s.revoked_at IS NULL AND s.expires_at>NOW() AND NOT p.banned`,batch);
      for(const row of rows)active.add(row.token_hash);
    }
    return active;
  },

  async revokeSessions(playerId) {
    await this.sql`UPDATE auth_sessions SET revoked_at = NOW() WHERE player_id = ${playerId} AND revoked_at IS NULL`;
  },

  async listUsers({ q = "", limit = 50, offset = 0, sort } = {}) {
    const like = `%${String(q).toLowerCase().replace(/[%_\\]/g, "")}%`;
    const orderBy = {
      "online-desc": "p.last_login_at DESC NULLS LAST,p.id",
      "online-asc": "p.last_login_at ASC NULLS LAST,p.id",
      "signup-desc": "p.created_at DESC,p.id",
      "signup-asc": "p.created_at ASC,p.id",
    }[normalizeUserSort(sort)];
    const where = `WHERE (c.player_id IS NOT NULL OR EXISTS (
      SELECT 1 FROM auth_identities i WHERE i.player_id=p.id))
      AND (LOWER(p.username) LIKE $1 OR LOWER(${ACCOUNT_EMAIL}) LIKE $1)`;
    return this.sql.begin(async tx => {
      await tx`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`;
      const rows = await tx.unsafe(
        `SELECT ${USER_COLS} FROM players p LEFT JOIN auth_credentials c ON c.player_id = p.id
         ${where} ORDER BY ${orderBy} LIMIT $2 OFFSET $3`,
        [like, limit, offset]
      );
      const cnt = await tx.unsafe(
        `SELECT COUNT(*)::int AS n FROM players p LEFT JOIN auth_credentials c ON c.player_id = p.id ${where}`,
        [like]
      );
      return { users: rows.map(rowToUser), total: Number(cnt[0].n) };
    });
  },

  async updateUser(id, patch) {
    try {
      const rows = await this.sql`
        UPDATE players SET
          username = COALESCE(${patch.username ?? null}, username),
          level = COALESCE(${patch.level ?? null}, level),
          avatar = COALESCE(${patch.avatar ?? null}, avatar),
          player_mesh = COALESCE(${patch.playerMesh ?? null}, player_mesh),
          role = COALESCE(${patch.role ?? null}, role),
          money = COALESCE(${patch.money ?? null}, money),
          crime_points = COALESCE(${patch.crimePoints ?? null}, crime_points),
          updated_at = NOW()
        WHERE id = ${id} RETURNING id
      `;
      if (!rows.length) return { ok: false, error: "NOT_FOUND" };
    } catch (e) {
      if (/unique|duplicate/i.test(String(e?.message))) return { ok: false, error: "USERNAME_TAKEN" };
      throw e;
    }
    return { ok: true, user: await this.getUserById(id) };
  },

  async setBan(id, banned, reason = null) {
    return this.sql.begin(async tx=>{
      const rows = await tx`
        UPDATE players SET banned = ${banned}, ban_reason = ${banned ? reason : null},
          banned_at = ${banned ? new Date() : null}, updated_at = NOW()
        WHERE id = ${id} RETURNING id
      `;
      if (!rows.length) return false;
      if (banned) {
        await tx`UPDATE auth_sessions SET revoked_at=NOW() WHERE player_id=${id} AND revoked_at IS NULL`;
        await tx`UPDATE waifu_requests SET status='failed' WHERE player_id=${id} AND status='pending'`;
      }
      return true;
    });
  },

  async completeSetup(id, { playerMesh, username, spawn }) {
    try {
      const rows = await this.sql`
        UPDATE players SET
          player_mesh = ${playerMesh},
          username = COALESCE(${username ?? null}, username),
          pos_x = COALESCE(${spawn?.x ?? null}, pos_x),
          pos_z = COALESCE(${spawn?.z ?? null}, pos_z),
          heading = COALESCE(${spawn?.heading ?? null}, heading),
          onboarded = TRUE,
          setup_completed_at = COALESCE(setup_completed_at, NOW()),
          updated_at = NOW()
        WHERE id = ${id} RETURNING id
      `;
      if (!rows.length) return { ok: false, error: "NOT_FOUND" };
    } catch (e) {
      if (/unique|duplicate/i.test(String(e?.message))) return { ok: false, error: "USERNAME_TAKEN" };
      throw e;
    }
    return { ok: true, user: await this.getUserById(id) };
  },

  async deleteLocalUser(id) {
    return this.sql.begin(async (tx) => {
      const player = await tx`SELECT id FROM players WHERE id = ${id} FOR UPDATE`;
      if (!player.length) return false;
      // Preserve balanced ledger entries without retaining an account owner.
      await tx`UPDATE economy_accounts SET owner_type = 'system', owner_player_id = NULL,
        account_key = 'deleted-player-' || id::text WHERE owner_player_id = ${id}`;
      await tx`DELETE FROM seasonal_car_request_keys WHERE player_id = ${id}`;
      await tx`DELETE FROM seasonal_car_receipts WHERE player_id = ${id}`;
      await tx`DELETE FROM housing_purchase_receipts WHERE player_id = ${id}`;
      await tx`DELETE FROM heat_payment_events WHERE order_id IN (SELECT id FROM payment_orders WHERE player_id = ${id})`;
      await tx`DELETE FROM payment_orders WHERE player_id = ${id}`;
      await tx`DELETE FROM player_entitlements WHERE player_id = ${id}`;
      await tx`DELETE FROM discord_links WHERE player_id = ${id}`;
      await tx`DELETE FROM item_instances WHERE owner_player_id = ${id}`;
      await tx`DELETE FROM owned_vehicles WHERE owner_player_id = ${id}`;
      await tx`DELETE FROM owned_properties WHERE owner_player_id = ${id}`;
      await tx`DELETE FROM players WHERE id = ${id}`;
      return true;
    });
  },

  async deleteAccount(id) {
    return this.sql.begin(async (tx) => {
      await tx`UPDATE auth_sessions SET revoked_at = NOW() WHERE player_id = ${id} AND revoked_at IS NULL`;
      const rows = await tx`DELETE FROM players WHERE id = ${id} RETURNING id`;
      return rows.length > 0;
    });
  },
};
