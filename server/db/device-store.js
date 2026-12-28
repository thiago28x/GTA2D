// Player device config storage: one row per account+device, upserted from
// the game client's device profile report. Mixed into MemoryStore /
// PostgresStore like analytics-store.js.
import { cleanDeviceProfile, devicePerfTier, deviceProfileKey } from "../../shared/device-profile.js";

function shapeSummary(rows) {
  // rows: [{perfTier, deviceType, platform, model, gpu, players, devices, avgFps}]
  const tiers = { potato: 0, mid: 0, flagship: 0, unknown: 0 };
  const byType = {};
  const models = new Map();
  let devices = 0, players = 0;
  for (const r of rows) {
    devices += r.devices;
    players += r.players;
    if (r.perfTier in tiers) tiers[r.perfTier] += r.players;
    const type = r.deviceType || "unknown";
    byType[type] = (byType[type] || 0) + r.players;
    const label = r.model || r.gpu || r.platform || "unknown";
    const m = models.get(label) || { label, players: 0, devices: 0, fpsSum: 0, fpsN: 0 };
    m.players += r.players;
    m.devices += r.devices;
    if (r.avgFps != null) { m.fpsSum += r.avgFps * r.devices; m.fpsN += r.devices; }
    models.set(label, m);
  }
  const topModels = [...models.values()]
    .sort((a, b) => b.players - a.players)
    .slice(0, 15)
    .map((m) => ({
      label: m.label, players: m.players, devices: m.devices,
      avgFps: m.fpsN ? Math.round((m.fpsSum / m.fpsN) * 10) / 10 : null,
    }));
  return { devices, players, tiers, byType, topModels };
}

export const memoryDeviceMethods = {
  _initDevices() {
    if (!this.playerDevices) this.playerDevices = new Map(); // playerId|key -> row
  },

  async recordPlayerDevice(playerId, rawProfile) {
    if (!playerId || !this.players.get(playerId)) return null;
    this._initDevices();
    const p = cleanDeviceProfile(rawProfile);
    const key = `${playerId}|${deviceProfileKey(p)}`;
    const now = new Date().toISOString();
    const existing = this.playerDevices.get(key);
    const row = {
      playerId, ...p,
      perfTier: devicePerfTier(p),
      sessionCount: (existing?.sessionCount || 0) + 1,
      firstSeenAt: existing?.firstSeenAt || now,
      lastSeenAt: now,
    };
    this.playerDevices.set(key, row);
    return row;
  },

  async getDeviceSummary({ days = 30 } = {}) {
    this._initDevices();
    const cutoff = Date.now() - days * 86400e3;
    const groups = new Map();
    for (const row of this.playerDevices.values()) {
      if (new Date(row.lastSeenAt).getTime() < cutoff) continue;
      const player = this.players.get(row.playerId);
      if (!player || player.isTest || player.role === "admin") continue;
      const gk = JSON.stringify([row.perfTier, row.deviceType, row.platform, row.model, row.gpu]);
      const g = groups.get(gk) || {
        perfTier: row.perfTier, deviceType: row.deviceType, platform: row.platform,
        model: row.model, gpu: row.gpu, playerIds: new Set(), devices: 0, fpsSum: 0, fpsN: 0,
      };
      g.playerIds.add(row.playerId);
      g.devices++;
      if (row.avgFps != null) { g.fpsSum += row.avgFps; g.fpsN++; }
      groups.set(gk, g);
    }
    const rows = [...groups.values()].map((g) => ({
      ...g, players: g.playerIds.size,
      avgFps: g.fpsN ? g.fpsSum / g.fpsN : null,
    }));
    return { days, ...shapeSummary(rows) };
  },
};

export const pgDeviceMethods = {
  async recordPlayerDevice(playerId, rawProfile) {
    if (!playerId) return null;
    const p = cleanDeviceProfile(rawProfile);
    const rows = await this.sql`
      INSERT INTO player_devices (
        player_id, device_key, model, platform, platform_version, browser,
        device_type, gpu, device_memory_gb, cpu_cores, screen_width,
        screen_height, device_pixel_ratio, touch, perf_tier, avg_fps,
        p95_frame_ms, quality_tier, pixel_scale
      ) VALUES (
        ${playerId}, ${deviceProfileKey(p)}, ${p.model}, ${p.platform},
        ${p.platformVersion}, ${p.browser}, ${p.deviceType}, ${p.gpu},
        ${p.deviceMemoryGb}, ${p.cpuCores}, ${p.screenWidth}, ${p.screenHeight},
        ${p.devicePixelRatio}, ${p.touch}, ${devicePerfTier(p)}, ${p.avgFps},
        ${p.p95FrameMs}, ${p.qualityTier}, ${p.pixelScale}
      )
      ON CONFLICT (player_id, device_key) DO UPDATE SET
        model = EXCLUDED.model, platform = EXCLUDED.platform,
        platform_version = EXCLUDED.platform_version, browser = EXCLUDED.browser,
        device_type = EXCLUDED.device_type, gpu = EXCLUDED.gpu,
        device_memory_gb = EXCLUDED.device_memory_gb, cpu_cores = EXCLUDED.cpu_cores,
        screen_width = EXCLUDED.screen_width, screen_height = EXCLUDED.screen_height,
        device_pixel_ratio = EXCLUDED.device_pixel_ratio, touch = EXCLUDED.touch,
        perf_tier = EXCLUDED.perf_tier,
        avg_fps = COALESCE(EXCLUDED.avg_fps, player_devices.avg_fps),
        p95_frame_ms = COALESCE(EXCLUDED.p95_frame_ms, player_devices.p95_frame_ms),
        quality_tier = COALESCE(EXCLUDED.quality_tier, player_devices.quality_tier),
        pixel_scale = COALESCE(EXCLUDED.pixel_scale, player_devices.pixel_scale),
        session_count = player_devices.session_count + 1,
        last_seen_at = NOW()
      RETURNING perf_tier
    `;
    return rows[0] ? { perfTier: rows[0].perf_tier } : null;
  },

  async getDeviceSummary({ days = 30 } = {}) {
    const rows = await this.sql`
      SELECT d.perf_tier, d.device_type, d.platform, d.model, d.gpu,
        COUNT(DISTINCT d.player_id)::int AS players,
        COUNT(*)::int AS devices,
        AVG(d.avg_fps) AS avg_fps
      FROM player_devices d
      JOIN players p ON p.id = d.player_id
      WHERE p.is_test = FALSE AND p.role <> 'admin'
        AND d.last_seen_at >= NOW() - (${days}::int * INTERVAL '1 day')
      GROUP BY d.perf_tier, d.device_type, d.platform, d.model, d.gpu
    `;
    return {
      days,
      ...shapeSummary(rows.map((r) => ({
        perfTier: r.perf_tier, deviceType: r.device_type, platform: r.platform,
        model: r.model, gpu: r.gpu, players: Number(r.players),
        devices: Number(r.devices),
        avgFps: r.avg_fps == null ? null : Number(r.avg_fps),
      }))),
    };
  },
};
