/**
 * Auto-join eligibility for skipping the lobby island picker.
 *
 * Returns the island #1 region when ALL of the following hold:
 * - the user has already set up their 3D character (`onboarded`),
 * - island #1 is the ONLY enabled island unlocked for the user
 *   (low-level user, e.g. level 1-5: island #2 unlocks at level 6),
 * - nobody is queued and the server can admit players, and
 * - island #1 is ready to enter: either no room exists yet but the server
 *   can spin a fresh one, or an existing room still has free capacity
 *   (or a fresh room can be spun).
 *
 * The server remains the source of truth: callers still go through the
 * normal lobby join, which issues the game ticket or queues the player.
 */
export function getAutoJoinRegion({ user, regions, server } = {}) {
  if (!user || user.onboarded !== true) return null;
  if (!Array.isArray(regions) || regions.length === 0) return null;

  const level = Math.max(1, Math.floor(Number(user.level) || 1));
  const unlocked = regions.filter((r) => {
    if (!r || r.enabled === false) return false;
    if (typeof r.unlocked === "boolean") return r.unlocked;
    return level >= (Number(r.minLevel) || 1);
  });
  if (unlocked.length !== 1) return null;

  const only = unlocked[0];
  if (Number(only.index) !== 1) return null;

  const srv = server || {};
  if (Number(srv.queueLength || 0) > 0) return null;
  if (srv.canAdmitPlayer === false) return null;

  const activeRooms = Number(only.activeRooms || 0);
  if (activeRooms === 0) {
    return srv.canSpinRoom === false ? null : only;
  }

  const capacity = Number(only.capacity || 0);
  const occupied = Number(only.occupiedCount ?? only.playerCount ?? 0);
  if (capacity > 0 && occupied < capacity) return only;
  return srv.canSpinRoom === false ? null : only;
}
