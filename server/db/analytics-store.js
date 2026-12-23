// Lean ads/funnel analytics: attribution on players, play_sessions, and a
// small allowlist of server-side events. Mixed into MemoryStore/PostgresStore
// like accounts-store.js. Test users, admins and login-as impersonation are
// excluded from every summary number.

export const ANALYTICS_EVENTS = new Set([
  "setup_completed",
  "first_play",
  "mission_completed",
  "mission_failed",
  "island_unlocked",
  "vehicle_purchased",
  "property_purchased",
  "purchase_completed",
]);

const MAX_SESSION_SECONDS = 4 * 3600; // crashed tabs must not inflate playtime
const TZ = "America/Sao_Paulo";

const clean = (v, max = 120) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s || null;
};

/** Normalize untrusted attribution sent by the landing page at signup. */
export function cleanAttribution(raw = {}) {
  const a = raw && typeof raw === "object" ? raw : {};
  let referrerDomain = clean(a.referrerDomain ?? a.referrer_domain, 120);
  if (referrerDomain) {
    try {
      referrerDomain = new URL(
        referrerDomain.includes("://") ? referrerDomain : `https://${referrerDomain}`
      ).hostname.slice(0, 120) || null;
    } catch {
      referrerDomain = null;
    }
  }
  const device = clean(a.deviceType ?? a.device_type, 20)?.toLowerCase();
  const countryRaw = clean(a.countryCode ?? a.country_code, 120)?.toUpperCase() ?? "";
  const country = countryRaw.length === 2 ? countryRaw : null;
  return {
    utmSource: clean(a.utmSource ?? a.utm_source),
    utmMedium: clean(a.utmMedium ?? a.utm_medium),
    utmCampaign: clean(a.utmCampaign ?? a.utm_campaign),
    utmContent: clean(a.utmContent ?? a.utm_content),
    fbclid: clean(a.fbclid, 255),
    referrerDomain,
    deviceType: ["mobile", "desktop", "tablet"].includes(device) ? device : null,
    countryCode: country && /^[A-Z]{2}$/.test(country) ? country : null,
  };
}

export function deviceTypeFromUserAgent(ua = "") {
  const s = String(ua);
  if (/iPad|Tablet/i.test(s)) return "tablet";
  if (/Mobi|Android|iPhone/i.test(s)) return "mobile";
  return s ? "desktop" : null;
}

const dayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
});
export const spDay = (date) => dayFmt.format(new Date(date));
const addDays = (day, n) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

function shapeRow(r) {
  const n = (v) => Number(v ?? 0);
  return {
    // PG DATE may arrive as string or Date (midnight UTC); take the date part as-is.
    date: typeof r.date === "string" ? r.date.slice(0, 10) : new Date(r.date).toISOString().slice(0, 10),
    utmSource: r.utm_source ?? r.utmSource ?? null,
    utmCampaign: r.utm_campaign ?? r.utmCampaign ?? null,
    utmContent: r.utm_content ?? r.utmContent ?? null,
    signups: n(r.signups),
    setupDone: n(r.setup_done ?? r.setupDone),
    played: n(r.played),
    activated: n(r.activated),
    d1: n(r.d1),
    d1Eligible: n(r.d1_eligible ?? r.d1Eligible),
    d7: n(r.d7),
    d7Eligible: n(r.d7_eligible ?? r.d7Eligible),
    sessions: n(r.sessions),
    sessionSeconds: n(r.session_seconds ?? r.sessionSeconds),
    avgSessionMinutes: n(r.sessions) ? Math.round((n(r.session_seconds ?? r.sessionSeconds) / n(r.sessions) / 60) * 10) / 10 : 0,
  };
}

function totalsOf(rows) {
  const t = {
    signups: 0, setupDone: 0, played: 0, activated: 0,
    d1: 0, d1Eligible: 0, d7: 0, d7Eligible: 0, sessions: 0, sessionSeconds: 0,
  };
  for (const r of rows) for (const k of Object.keys(t)) t[k] += r[k] || 0;
  t.avgSessionMinutes = t.sessions ? Math.round((t.sessionSeconds / t.sessions / 60) * 10) / 10 : 0;
  return t;
}

export const memoryAnalyticsMethods = {
  _initAnalytics() {
    this.analyticsEvents = [];
    this.playSessions = new Map(); // id -> session row
  },

  async recordAnalyticsEvent({ playerId, eventName, properties = {}, regionId = null, isTest = false, isImpersonation = false }) {
    if (!ANALYTICS_EVENTS.has(eventName) || !playerId) return false;
    this.analyticsEvents.push({
      playerId, eventName, properties, regionId,
      isTest: !!isTest, isImpersonation: !!isImpersonation,
      createdAt: new Date().toISOString(),
    });
    return true;
  },

  async startPlaySession({ playerId, regionId = null, isImpersonation = false }) {
    const p = this.players.get(playerId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.playSessions.set(id, {
      id, playerId, startedAt: now, endedAt: null, durationSeconds: null,
      endReason: null, startRegionId: regionId, endRegionId: null,
      isTest: !!p?.isTest, isImpersonation: !!isImpersonation,
    });
    let firstPlay = false;
    if (p && !isImpersonation) {
      firstPlay = !p.firstPlayAt;
      p.firstPlayAt = p.firstPlayAt || now;
      p.lastActiveAt = now;
      p.sessionCount = (p.sessionCount || 0) + 1;
      if (firstPlay) {
        await this.recordAnalyticsEvent({ playerId, eventName: "first_play", regionId, isTest: p.isTest });
      }
    }
    return { sessionId: id, firstPlay };
  },

  async endPlaySession({ sessionId, regionId = null, endReason = "disconnect" }) {
    const s = this.playSessions.get(sessionId);
    if (!s || s.endedAt) return false;
    const now = Date.now();
    s.endedAt = new Date(now).toISOString();
    s.durationSeconds = Math.min(MAX_SESSION_SECONDS, Math.max(0, Math.round((now - Date.parse(s.startedAt)) / 1000)));
    s.endReason = endReason;
    s.endRegionId = regionId;
    const p = this.players.get(s.playerId);
    if (p && !s.isImpersonation) {
      p.totalPlaySeconds = (p.totalPlaySeconds || 0) + s.durationSeconds;
      p.lastActiveAt = s.endedAt;
    }
    return true;
  },

  async markActivated(playerId, { isImpersonation = false } = {}) {
    const p = this.players.get(playerId);
    if (!p || isImpersonation || p.activatedAt) return false;
    p.activatedAt = new Date().toISOString();
    return true;
  },

  async getAnalyticsSummary({ days = 30 } = {}) {
    const now=Date.now();
    const since=now-days*86400_000;
    const today=spDay(now),d1Cutoff=addDays(today,-1),d7Cutoff=addDays(today,-8);
    const groups=new Map(),cohort=[],cohortIds=new Set();
    const identities=new Set(this.identities?.values()??[]);
    const recent={signups1h:0,signups24h:0,signups7d:0,activated24h:0};
    for(const p of this.players.values()){
      if(!p.createdAt||p.isTest||p.role==="admin")continue;
      if(!this.credentials?.has(p.id)&&!identities.has(p.id))continue;
      const created=Date.parse(p.createdAt);
      if(!Number.isFinite(created))continue;
      const age=now-created;
      if(age<3600_000)recent.signups1h++;
      if(age<86400_000)recent.signups24h++;
      if(age<7*86400_000)recent.signups7d++;
      if(p.activatedAt&&now-Date.parse(p.activatedAt)<86400_000)recent.activated24h++;
      if(created>=since){cohort.push(p);cohortIds.add(p.id);}
    }

    // Scan sessions once rather than scanning every historical session for
    // each account. An unfinished session still counts for retention, but
    // only completed durations count toward time/mean-session metrics.
    const byPlayer=new Map();
    for(const session of this.playSessions.values()){
      if(session.isTest||session.isImpersonation||!cohortIds.has(session.playerId))continue;
      const started=Date.parse(session.startedAt);
      if(!Number.isFinite(started))continue;
      let aggregate=byPlayer.get(session.playerId);
      if(!aggregate){aggregate={days:new Set(),count:0,seconds:0};byPlayer.set(session.playerId,aggregate);}
      aggregate.days.add(spDay(started));
      if(session.durationSeconds!=null){aggregate.count++;aggregate.seconds+=session.durationSeconds;}
    }

    for(const p of cohort){
      const date=spDay(p.createdAt);
      // Attribution values may contain the old "|" separator; structured
      // keys distinguish those cohorts like the PostgreSQL GROUP BY does.
      const key=JSON.stringify([date,p.utmSource??null,p.utmCampaign??null,p.utmContent??null]);
      let g=groups.get(key);
      if(!g){
        g={date,utmSource:p.utmSource??null,utmCampaign:p.utmCampaign??null,utmContent:p.utmContent??null,
          signups:0,setupDone:0,played:0,activated:0,d1:0,d1Eligible:0,d7:0,d7Eligible:0,sessions:0,sessionSeconds:0};
        groups.set(key,g);
      }
      g.signups++;
      if(p.setupCompletedAt||p.onboarded)g.setupDone++;
      if(p.firstPlayAt)g.played++;
      if(p.activatedAt)g.activated++;
      const aggregate=byPlayer.get(p.id);
      if(date<=d1Cutoff){
        g.d1Eligible++;
        if(aggregate?.days.has(addDays(date,1)))g.d1++;
      }
      if(date<=d7Cutoff){
        g.d7Eligible++;
        if(aggregate&&[6,7,8].some(n=>aggregate.days.has(addDays(date,n))))g.d7++;
      }
      if(aggregate){g.sessions+=aggregate.count;g.sessionSeconds+=aggregate.seconds;}
    }
    const rows=[...groups.values()].map(shapeRow).sort((a,b)=>b.date.localeCompare(a.date)||b.signups-a.signups);
    return {days,timezone:TZ,totals:totalsOf(rows),rows,recent};
  },
};

export const pgAnalyticsMethods = {
  async recordAnalyticsEvent({ playerId, eventName, properties = {}, regionId = null, isTest = false, isImpersonation = false }) {
    if (!ANALYTICS_EVENTS.has(eventName) || !playerId) return false;
    await this.sql`
      INSERT INTO analytics_events (player_id, event_name, properties, region_id, is_test, is_impersonation)
      VALUES (${playerId}, ${eventName}, ${JSON.stringify(properties || {})}, ${regionId}, ${!!isTest}, ${!!isImpersonation})
    `;
    return true;
  },

  async startPlaySession({ playerId, regionId = null, isImpersonation = false }) {
    return this.sql.begin(async tx => {
      const [row] = await tx`
        SELECT first_play_at, is_test FROM players WHERE id = ${playerId} FOR NO KEY UPDATE
      `;
      if (!row) return { sessionId: null, firstPlay: false };
      const isTest = !!row.is_test;
      const firstPlay = !row.first_play_at && !isImpersonation;
      const [inserted] = await tx`
        INSERT INTO play_sessions (player_id, start_region_id, is_test, is_impersonation)
        VALUES (${playerId}, ${regionId}, ${isTest}, ${!!isImpersonation})
        RETURNING id
      `;
      if (!isImpersonation) {
        await tx`
          UPDATE players SET first_play_at = COALESCE(first_play_at, NOW()),
            last_active_at = GREATEST(last_active_at, NOW()), session_count = session_count + 1, updated_at = NOW()
          WHERE id = ${playerId}
        `;
        if (firstPlay) await tx`
          INSERT INTO analytics_events (player_id, event_name, region_id, is_test)
          VALUES (${playerId}, 'first_play', ${regionId}, ${isTest})
        `;
      }
      return { sessionId: inserted.id, firstPlay };
    });
  },

  async endPlaySession({ sessionId, regionId = null, endReason = "disconnect" }) {
    if (!sessionId) return false;
    return this.sql.begin(async tx => {
      const [row] = await tx`
        UPDATE play_sessions SET ended_at = NOW(),
          duration_seconds = LEAST(${MAX_SESSION_SECONDS},
            GREATEST(0, EXTRACT(EPOCH FROM (NOW() - started_at))::int)),
          end_reason = ${endReason}, end_region_id = ${regionId}
        WHERE id = ${sessionId} AND ended_at IS NULL
        RETURNING player_id, duration_seconds, is_impersonation
      `;
      if (!row) return false;
      if (!row.is_impersonation) {
        await tx`
          UPDATE players SET total_play_seconds = total_play_seconds + ${Number(row.duration_seconds)},
            last_active_at = GREATEST(last_active_at, NOW()), updated_at = NOW()
          WHERE id = ${row.player_id}
        `;
      }
      return true;
    });
  },

  async markActivated(playerId, { isImpersonation = false } = {}) {
    if (isImpersonation) return false;
    const rows = await this.sql`
      UPDATE players SET activated_at = NOW(), updated_at = NOW()
      WHERE id = ${playerId} AND activated_at IS NULL
      RETURNING id
    `;
    return rows.length > 0;
  },

  async getAnalyticsSummary({ days = 30 } = {}) {
    const rows = await this.sql.unsafe(
      `WITH cohort AS (
         SELECT p.*,
           (p.created_at AT TIME ZONE '${TZ}')::date AS signup_date,
           (NOW() AT TIME ZONE '${TZ}')::date AS today
         FROM players p
         WHERE p.is_test = FALSE AND p.role <> 'admin'
           AND p.created_at >= NOW() - ($1::int * INTERVAL '1 day')
           AND (EXISTS (SELECT 1 FROM auth_credentials c WHERE c.player_id = p.id)
             OR EXISTS (SELECT 1 FROM auth_identities i WHERE i.player_id = p.id))
       )
       SELECT
         c.signup_date AS date,
         c.utm_source, c.utm_campaign, c.utm_content,
         COUNT(*)::int AS signups,
         COUNT(*) FILTER (WHERE c.setup_completed_at IS NOT NULL OR c.onboarded)::int AS setup_done,
         COUNT(*) FILTER (WHERE c.first_play_at IS NOT NULL)::int AS played,
         COUNT(*) FILTER (WHERE c.activated_at IS NOT NULL)::int AS activated,
         COUNT(*) FILTER (WHERE c.signup_date <= c.today - 1)::int AS d1_eligible,
         COUNT(*) FILTER (WHERE c.signup_date <= c.today - 1 AND sess.d1)::int AS d1,
         COUNT(*) FILTER (WHERE c.signup_date <= c.today - 8)::int AS d7_eligible,
         COUNT(*) FILTER (WHERE c.signup_date <= c.today - 8 AND sess.d7)::int AS d7,
         COALESCE(SUM(sess.n), 0)::int AS sessions,
         COALESCE(SUM(sess.seconds), 0)::bigint AS session_seconds
       FROM cohort c
       LEFT JOIN LATERAL (
         SELECT COUNT(*) FILTER (WHERE duration_seconds IS NOT NULL)::int AS n,
           COALESCE(SUM(duration_seconds), 0)::bigint AS seconds,
           BOOL_OR((s.started_at AT TIME ZONE '${TZ}')::date = c.signup_date + 1) AS d1,
           BOOL_OR((s.started_at AT TIME ZONE '${TZ}')::date BETWEEN c.signup_date + 6 AND c.signup_date + 8) AS d7
         FROM play_sessions s
         WHERE s.player_id = c.id AND s.is_test = FALSE AND s.is_impersonation = FALSE
       ) sess ON TRUE
       GROUP BY c.signup_date, c.utm_source, c.utm_campaign, c.utm_content
       ORDER BY c.signup_date DESC, signups DESC`,
      [days]
    );
    const shaped = rows.map(shapeRow);
    const recentRows = await this.sql`
      SELECT
        COUNT(*) FILTER (WHERE p.created_at >= NOW() - INTERVAL '1 hour')::int AS signups_1h,
        COUNT(*) FILTER (WHERE p.created_at >= NOW() - INTERVAL '24 hours')::int AS signups_24h,
        COUNT(*) FILTER (WHERE p.created_at >= NOW() - INTERVAL '7 days')::int AS signups_7d,
        COUNT(*) FILTER (WHERE p.activated_at >= NOW() - INTERVAL '24 hours')::int AS activated_24h
      FROM players p
      WHERE p.is_test = FALSE AND p.role <> 'admin'
        AND (EXISTS (SELECT 1 FROM auth_credentials c WHERE c.player_id = p.id)
          OR EXISTS (SELECT 1 FROM auth_identities i WHERE i.player_id = p.id))
    `;
    const r = recentRows[0] || {};
    const recent = {
      signups1h: Number(r.signups_1h || 0),
      signups24h: Number(r.signups_24h || 0),
      signups7d: Number(r.signups_7d || 0),
      activated24h: Number(r.activated_24h || 0),
    };
    return { days, timezone: TZ, totals: totalsOf(shaped), rows: shaped, recent };
  },
};
