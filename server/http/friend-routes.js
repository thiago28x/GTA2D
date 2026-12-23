import { bearer, err, json, readJson, privateHeaders } from "./util.js";
import { getRegion } from "../../shared/regions.js";

/**
 * Friend routes (all require auth):
 * - GET  /friends          friends + pending requests, with live presence
 * - POST /friends/request  { username } or { userId }
 * - POST /friends/respond  { userId, accept }
 * - POST /friends/remove   { userId }
 * - POST /friends/join     { userId } -> lobby-join ticket into the
 *                          friend's room, spawning next to them
 *
 * getPresence(playerId) -> { online, inGame, roomId, regionId } | null
 */
export function createFriendRoutes({ auth, store, roomRegistry, getPresence, getArrivalAccess, notifyLobbyPlayer, hasLobbyConnection }) {
  function describe(entry) {
    const presence = entry.status === "accepted" ? getPresence?.(entry.otherId) : null;
    const region = presence?.regionId ? getRegion(presence.regionId) : null;
    return {
      userId: entry.otherId,
      username:entry.username,
      level:entry.level??1,
      status: entry.status,
      direction: entry.direction,
      online: Boolean(presence?.online),
      inGame: Boolean(presence?.inGame),
      regionId: presence?.regionId ?? null,
      regionName: region?.name ?? null,
      joinable: Boolean(presence?.inGame && presence?.roomId && presence?.regionId),
    };
  }

  return async function handle(req, url, cors) {
    const p = url.pathname;
    if (!p.startsWith("/friends")) return null;
    if (!["/friends", "/friends/request", "/friends/respond", "/friends/remove", "/friends/join"].includes(p)) {
      return null;
    }

    cors=privateHeaders(cors);
    const user = await auth.authenticate(bearer(req));
    if (!user) return err(401, "unauthorized", "Not logged in.", cors);

    if (p === "/friends") {
      if (req.method !== "GET") return err(405, "method_not_allowed", "Method not allowed.", cors);
      const entries=await store.listFriendProfiles(user.id);
      const described=entries.map(describe);
      const byName = (a, b) => a.username.localeCompare(b.username);
      return json({
        friends: described.filter((d) => d.status === "accepted")
          .sort((a, b) => Number(b.online) - Number(a.online) || byName(a, b)),
        incoming: described.filter((d) => d.direction === "incoming").sort(byName),
        outgoing: described.filter((d) => d.direction === "outgoing").sort(byName),
      },200,{...cors,"Cache-Control":"private, no-store"});
    }

    if (req.method !== "POST") return err(405, "method_not_allowed", "Method not allowed.", cors);
    const body = await readJson(req);
    if (body.bad || (body.value.userId!=null&&typeof body.value.userId!=="string")||
        (body.value.username!=null&&typeof body.value.username!=="string"))
      return err(400,"bad_request","Invalid JSON body.",cors);

    if (p === "/friends/request") {
      let target = null;
      if (body.value?.userId) target = await store.getUserById(body.value.userId);
      else if (body.value?.username) target = await store.findUserByUsername(body.value.username);
      if (!target) return err(404, "user_not_found", "No player with that name.", cors);
      if (target.id === user.id) return err(400, "self", "You can't add yourself.", cors);
      if (target.banned) return err(404, "user_not_found", "No player with that name.", cors);
      const res = await store.sendFriendRequest(user.id, target.id);
      if (!res.ok) return err(409, res.code, res.message, cors);
      return json({ ok: true, status: res.status, username: target.username }, 200, cors);
    }

    const otherId=body.value.userId||"";
    if (!otherId) return err(400, "bad_request", "userId is required.", cors);

    if (p === "/friends/respond") {
      if (typeof body.value.accept !== "boolean") return err(400,"bad_request","Invalid JSON body.",cors);
      const res = await store.respondFriendRequest(user.id, otherId, body.value.accept);
      if (!res.ok) return err(409, res.code, res.message, cors);
      return json({ ok: true, status: res.status }, 200, cors);
    }

    if (p === "/friends/remove") {
      const res = await store.removeFriend(user.id, otherId);
      roomRegistry.revokeFriendAccess(user.id, otherId);
      return json({ ok: true, removed: res.removed }, 200, cors);
    }

    if (p === "/friends/join") {
      // Resolve potentially slow account/story access first. Recheck the
      // actual relationship immediately before reservation, not before
      // an unrelated awaited read during which that friendship may vanish.
      const storyArrivalAccess=await getArrivalAccess?.(user);
      if (!(await store.areFriends(user.id, otherId))) {
        return err(403, "not_friends", "You can only join friends.", cors);
      }
      const presence = getPresence?.(otherId);
      if (!presence?.inGame || !presence.roomId || !presence.regionId) {
        return err(409, "friend_offline", "That friend is not in a game right now.", cors);
      }
      if (presence.roomId && getPresence?.(user.id)?.roomId === presence.roomId) {
        return err(409, "already_together", "You're already in the same room.", cors);
      }
      const res = roomRegistry.requestJoin({
        playerId: user.id,
        username: user.username,
        level: user.level,
        storyArrivalAccess,
        regionId: presence.regionId,
        preferredRoomId: presence.roomId,
        spawnNearPlayerId: otherId,
        strictPreferredRoom: true,
        queueAttached: Boolean(hasLobbyConnection?.(user.id)),
        notifyFn: (payload) => notifyLobbyPlayer?.(user.id, payload),
      });
      if (!res.ok) {
        const out = { error: res.code, message: res.message };
        if (res.requiredLevel !== undefined) out.requiredLevel = res.requiredLevel;
        return json(out, res.status || 400, cors);
      }
      return json(res, 200, cors);
    }

    return null;
  };
}
