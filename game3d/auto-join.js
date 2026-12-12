// Direct-to-game shortcut for low-level users who can only enter island #1.
// Checks lobby status, and when the user is onboarded, island #1 is their
// only unlocked island, and a room is ready, joins it immediately so the
// caller can go straight to game.html with the issued ticket.
// Returns { ticket, roomId, regionId } on admission, otherwise null
// (caller should fall back to the normal lobby flow).
import { getAutoJoinRegion } from "../shared/auto-join.js";

export async function tryAutoJoinIsland1({ token, apiUrl = "" } = {}) {
  if (!token) return null;
  const base = String(apiUrl || "").replace(/\/+$/, "");
  const headers = { Authorization: `Bearer ${token}` };
  try {
    const statusRes = await fetch(`${base}/lobby/status`, { headers });
    if (!statusRes.ok) return null;
    const status = await statusRes.json().catch(() => null);
    if (!status) return null;

    const region = getAutoJoinRegion({
      user: status.user,
      regions: status.regions,
      server: status.server,
    });
    if (!region) return null;

    const joinRes = await fetch(`${base}/lobby/join`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ regionId: region.id }),
    });
    if (!joinRes.ok) return null;
    const join = await joinRes.json().catch(() => null);
    if (!join || join.status !== "admitted" || !join.ticket) return null;
    return {
      ticket: join.ticket,
      roomId: join.roomId,
      regionId: join.regionId || region.id,
    };
  } catch {
    return null;
  }
}
