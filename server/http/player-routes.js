import { bearer, err, json, privateHeaders, readJson } from "./util.js";
import { getRegion } from "../../shared/regions.js";
import { titleForLevel } from "../../shared/crime-levels.js";
import { cleanStats } from "../../shared/player-stats.js";

/**
 * Public player profile for the interaction panel:
 * - GET /players/:id/profile
 */
export function createPlayerRoutes({ auth, store, getPresence }) {
  return async function handle(req, url, cors) {
    // POST /api/device-profile — game client reports its device config
    // (model/GPU/RAM/screen + measured FPS) once per session.
    if (url.pathname === "/api/device-profile") {
      cors = privateHeaders(cors);
      if (req.method !== "POST") return err(405, "method_not_allowed", "Method not allowed.", cors);
      const user = await auth.authenticate(bearer(req));
      if (!user) return err(401, "unauthorized", "Not logged in.", cors);
      if (user.isImpersonation) return json({ ok: true, skipped: true }, 200, cors);
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
      const saved = await store.recordPlayerDevice(user.id, body.value || {});
      return json({ ok: !!saved, perfTier: saved?.perfTier ?? null }, 200, cors);
    }
    const match = url.pathname.match(/^\/players\/([^/]+)\/profile$/);
    if (!match) return null;
    cors=privateHeaders(cors);
    if (req.method !== "GET") return err(405, "method_not_allowed", "Method not allowed.", cors);
    const user = await auth.authenticate(bearer(req));
    if (!user) return err(401, "unauthorized", "Not logged in.", cors);
    let targetId;
    try { targetId=decodeURIComponent(match[1]); } catch {}
    if(!targetId || targetId.length>240 || targetId.includes("\0")) return err(404,"user_not_found","No such player.",cors);
    const target=await store.getPublicPlayerProfile(targetId,user.id);
    if (!target) return err(404, "user_not_found", "No such player.", cors);
    const counters=target.counters;
    const lifetime=cleanStats(target.lifetime);
    const presence = getPresence?.(targetId);
    const region = presence?.regionId ? getRegion(presence.regionId) : null;
    return json({
      userId: target.id,
      username: target.username,
      level: target.level ?? 1,
      title: titleForLevel(target.level ?? 1),
      playerMesh: target.playerMesh ?? null,
      stats: {
        kills: counters.kills ?? 0,
        carsStolen: counters.carsStolen ?? 0,
        missions: counters.missions ?? 0,
        fares: counters.fares ?? 0,
        escapes: counters.escapes ?? 0,
        arrests: counters.arrests ?? 0,
        ...lifetime,
      },
      online: Boolean(presence?.online),
      inGame: Boolean(presence?.inGame),
      regionName: region?.name ?? null,
      isFriend:target.isFriend,
      isSelf: target.id === user.id,
    }, 200, cors);
  };
}
