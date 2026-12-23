import { bearer, err, json, readJson, privateHeaders } from "./util.js";
import { DEFAULT_REGION_ID } from "../../shared/regions.js";

/**
 * Lobby & Queue HTTP routes:
 * - GET  /lobby/status
 * - POST /lobby/join
 * - POST /lobby/leave-queue
 */
export function createLobbyRoutes({ auth, roomRegistry, notifyLobbyPlayer, getArrivalAccess, hasLobbyConnection }) {
  return async function handle(req, url, cors) {
    const p = url.pathname;
    if (p !== "/lobby/status" && p !== "/lobby/join" && p !== "/lobby/leave-queue") {
      return null;
    }

    cors=privateHeaders(cors);
    const user = await auth.authenticate(bearer(req));
    if (!user) return err(401, "unauthorized", "Not logged in.", cors);

    if (p === "/lobby/status") {
      if (req.method !== "GET") return err(405, "method_not_allowed", "Method not allowed.", cors);
      // Renew a fallback poll immediately after authentication, before
      // potentially slow story access, then fetch the newest state.
      roomRegistry.getPlayerQueueState(user.id);
      const access=await getArrivalAccess?.(user);
      const queue=roomRegistry.getPlayerQueueState(user.id);
      const ticket=roomRegistry.getPlayerTicket(user.id);
      const state=roomRegistry.getLobbyState(user.level,access);
      return json(
        {
          user,
          ...state,
          queue,
          activeTicket: ticket
            ? {
                ticket: ticket.ticketId,
                roomId: ticket.roomId,
                regionId: ticket.regionId,
                expiresInMs: Math.max(0, ticket.expiresAt - Date.now()),
              }
            : null,
        },
        200,
        {...cors,"Cache-Control":"private, no-store"}
      );
    }

    if (p === "/lobby/join") {
      if (req.method !== "POST") return err(405, "method_not_allowed", "Method not allowed.", cors);
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);

      if ((body.value.regionId!=null&&typeof body.value.regionId!=="string")||
          (body.value.roomId!=null&&typeof body.value.roomId!=="string"))
        return err(400,"bad_request","Invalid JSON body.",cors);
      const regionId=body.value.regionId?.trim()||DEFAULT_REGION_ID;
      const preferredRoomId=body.value.roomId?.trim()||null;

      const res = roomRegistry.requestJoin({
        playerId: user.id,
        username: user.username,
        level: user.level,
        storyArrivalAccess: await getArrivalAccess?.(user),
        regionId,
        preferredRoomId,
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

    if (p === "/lobby/leave-queue") {
      if (req.method !== "POST") return err(405, "method_not_allowed", "Method not allowed.", cors);
      return json(roomRegistry.cancelLobbyRequest(user.id),200,cors);
    }

    return null;
  };
}
