// Gameplay sees the selected account. Session provenance belongs to auth,
// billing and analytics, never to the player used for simulation or UI.
export function gameplayProfile(user) {
  if (!user) return null;
  const { isImpersonation, impersonatedBy, ...profile } = user;
  return profile;
}

// Key by the actor, not account ID. A replacement session can join while
// the old session is still settling a mission or flushing events.
const adminSessions = new WeakSet();
export function bindPlayerAnalytics(player, session) {
  if (session.isImpersonation) adminSessions.add(player);
}

export function playerAnalytics(player) {
  return { isTest: !!player.isTest, isImpersonation: adminSessions.has(player) };
}
