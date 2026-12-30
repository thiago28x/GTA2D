const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function buildJoinUrl(wsUrl, resumeRegionId) {
  if (!resumeRegionId) return wsUrl;
  const url = new URL(wsUrl);
  // Lobby tickets are single-use. Resume by region through normal admission.
  for (const key of ["ticket", "roomId", "spawnX", "spawnZ", "spawnHeading", "editorPlay"]) url.searchParams.delete(key);
  url.searchParams.set("regionId", resumeRegionId);
  return url.toString();
}

export function withSocketSession(wsUrl, token) {
  const url = new URL(wsUrl);
  // The session source is the authenticated account, not a pre-filled URL.
  url.searchParams.set("token", token);
  return url.toString();
}

export function resolveDefaultWsUrl(view = globalThis.window) {
  if (!view) return "ws://localhost:3001/ws";
  const location = view.location;
  const params = new URLSearchParams(location.search);
  let url;

  // Only a loopback page may request a loopback test endpoint. A public
  // game link must not control where the authenticated browser sends WS.
  const override = params.get("ws");
  if (override && !view.__GAME_CONFIG__?.missionStudio && LOOPBACK.has(location.hostname)) {
    try {
      const testUrl = new URL(override, location.href);
      if (LOOPBACK.has(testUrl.hostname) && ["ws:", "wss:"].includes(testUrl.protocol) &&
          !testUrl.username && !testUrl.password) url = testUrl;
    } catch { /* Use the normal development endpoint. */ }
  }
  if (!url && view.__GAME_CONFIG__?.apiUrl) {
    try {
      const configured = new URL(view.__GAME_CONFIG__.apiUrl);
      if (["http:", "https:"].includes(configured.protocol)) {
        configured.protocol = configured.protocol === "https:" ? "wss:" : "ws:";
        configured.pathname = (view.__GAME_CONFIG__?.missionStudioMount || "") + "/ws";
        configured.search = "";
        configured.hash = "";
        url = configured;
      }
    } catch { /* Use the page origin. */ }
  }
  if (!url) {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const host = location.port === "5173" ? `${location.hostname || "localhost"}:3001` : location.host;
    url = new URL(`${protocol}//${host}/ws`);
  }
  for (const key of ["ticket", "roomId", "regionId", "spawnX", "spawnZ", "spawnHeading", "editorPlay"]) {
    const value = params.get(key);
    if (value && !url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  url.searchParams.delete("token");
  url.hash = "";
  return url.toString();
}
