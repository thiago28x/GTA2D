import { bearer, err, json } from "./util.js";
import { getRegion } from "../../shared/regions.js";
import { titleForLevel } from "../../shared/crime-levels.js";
import { cleanStats } from "../../shared/player-stats.js";

/**
 * Public player profile for the interaction panel:
 * - GET /players/:id/profile
 */
export function createPlayerRoutes({ auth, store, getPresence }) {
  return async function handle(req, url, cors) {
    const match = url.pathname.match(/^\/players\/([^/]+)\/profile$/);
    if (!match) return null;
    if (req.method !== "GET") return err(405, "method_not_allowed", "Method not allowed.", cors);
    const user = await auth.authenticate(bearer(req));
    if (!user) return err(401, "unauthorized", "Not logged in.", cors);
    const targetId = decodeURIComponent(match[1]);
    const target = await store.getUserById(targetId);
    if (!target || target.banned) return err(404, "user_not_found", "No such player.", cors);
    const counters = (await store.getCrimeCounters?.(targetId)) || {};
    const lifetime = cleanStats(await store.getStats?.(targetId));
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
      isFriend: target.id === user.id ? false : await store.areFriends(user.id, target.id),
      isSelf: target.id === user.id,
    }, 200, cors);
  };
}
