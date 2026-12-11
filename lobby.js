import { API_URL, getToken, redirectToLanding, requireAuth } from "./game3d/auth.js";
import { REGIONS, getHighestUnlockedRegion } from "./shared/regions.js";

const STORAGE_TOKEN_KEY = "vk_token";
const STORAGE_LOBBY_MSG_KEY = "vk_lobby_msg";

const HEALTH_LABELS = {
  healthy: "Healthy",
  elevated: "Elevated",
  saturated: "Saturated",
  critical: "Critical",
};

const dom = {
  playerName: document.getElementById("playerName"),
  playerLevel: document.getElementById("playerLevel"),
  playerCash: document.getElementById("playerCash"),
  serverHealthBadge: document.getElementById("serverHealthBadge"),
  serverHealthLabel: document.getElementById("serverHealthLabel"),
  serverHealthMeta: document.getElementById("serverHealthMeta"),
  logoutBtn: document.getElementById("logoutBtn"),
  alertBanner: document.getElementById("alertBanner"),
  alertText: document.getElementById("alertText"),
  alertCloseBtn: document.getElementById("alertCloseBtn"),
  unlockSummary: document.getElementById("unlockSummary"),
  islandGrid: document.getElementById("islandGrid"),
  queuePanel: document.getElementById("queuePanel"),
  queueTargetIsland: document.getElementById("queueTargetIsland"),
  queuePosition: document.getElementById("queuePosition"),
  queueWait: document.getElementById("queueWait"),
  queueReason: document.getElementById("queueReason"),
  cancelQueueBtn: document.getElementById("cancelQueueBtn"),
  selectedKicker: document.getElementById("selectedKicker"),
  selectedName: document.getElementById("selectedName"),
  selectedLevelBadge: document.getElementById("selectedLevelBadge"),
  selectedTagline: document.getElementById("selectedTagline"),
  selectedHousing: document.getElementById("selectedHousing"),
  selectedVehicles: document.getElementById("selectedVehicles"),
  selectedPlayers: document.getElementById("selectedPlayers"),
  selectedRoomsCount: document.getElementById("selectedRoomsCount"),
  playIslandBtn: document.getElementById("playIslandBtn"),
  roomsCountBadge: document.getElementById("roomsCountBadge"),
  roomsList: document.getElementById("roomsList"),
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function normalizeLevel(rawLevel) {
  return Math.max(1, Math.floor(Number(rawLevel) || 1));
}

function formatCash(rawCash) {
  const amount = Math.max(0, Math.floor(Number(rawCash) || 0));
  return `$${amount.toLocaleString()}`;
}

function getRegionMeta(regionId) {
  return REGIONS.find((r) => r.id === regionId) || null;
}

function deriveLobbyWsUrl(token) {
  const u = new URL(API_URL, location.href);
  u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
  u.pathname = "/ws/lobby";
  u.search = "";
  u.searchParams.set("token", token);
  return u.toString();
}

function consumeRedirectMessage() {
  try {
    const msg = sessionStorage.getItem(STORAGE_LOBBY_MSG_KEY);
    if (msg) {
      sessionStorage.removeItem(STORAGE_LOBBY_MSG_KEY);
      return msg;
    }
  } catch {}
  return "";
}

function showAlert(message, { info = false } = {}) {
  if (!message) return;
  dom.alertText.textContent = String(message);
  dom.alertBanner.classList.toggle("is-info", Boolean(info));
  dom.alertBanner.hidden = false;
}

function hideAlert() {
  dom.alertBanner.hidden = true;
  dom.alertText.textContent = "";
}

function redirectToGame({ ticket, roomId, regionId }) {
  const url =
    `game.html?ticket=${encodeURIComponent(ticket)}` +
    `&roomId=${encodeURIComponent(roomId)}` +
    `&regionId=${encodeURIComponent(regionId)}`;
  location.href = url;
}

async function initLobby() {
  const { token, user: initialUser } = await requireAuth();

  const state = {
    token: getToken() || token,
    user: initialUser,
    selectedRegionId: null,
    visibleRegions: [],
    lobbyLoaded: false,
    regionStatsById: new Map(),
    rooms: [],
    server: null,
    queue: null,
    joining: false,
    ws: null,
    reconnectDelayMs: 1500,
    reconnectTimer: null,
    unloading: false,
  };

  function userLevel() {
    return normalizeLevel(state.user?.level);
  }

  function isRegionUnlockedForUser(region) {
    return Boolean(region) && userLevel() >= region.minLevel;
  }

  function getSelectedVisibleRegion() {
    return state.visibleRegions.find((r) => r.id === state.selectedRegionId) || null;
  }

  function pickDefaultVisibleRegionId(preferredId = null) {
    if (preferredId) {
      const pref = state.visibleRegions.find((r) => r.id === preferredId);
      if (pref && isRegionUnlockedForUser(pref)) return pref.id;
    }
    const unlocked = state.visibleRegions.filter((r) => isRegionUnlockedForUser(r));
    if (unlocked.length > 0) return unlocked[unlocked.length - 1].id;
    return state.visibleRegions[0]?.id || null;
  }

  const requestedRegionParam = new URLSearchParams(location.search).get("regionId");

  const initialBannerMsg = consumeRedirectMessage();
  if (initialBannerMsg) {
    showAlert(initialBannerMsg);
  }

  function renderPlayerInfo() {
    const lvl = userLevel();
    const cash = state.user?.money ?? state.user?.cash ?? 0;
    dom.playerName.textContent = state.user?.username || "Driver";
    dom.playerLevel.textContent = `Lv ${lvl}`;
    dom.playerCash.textContent = formatCash(cash);
  }

  function renderServerHealth() {
    const srv = state.server;
    const rawStatus = String(srv?.status || "").toLowerCase();
    const statusKey = HEALTH_LABELS[rawStatus] ? rawStatus : "healthy";
    const label = srv ? HEALTH_LABELS[statusKey] : "Connecting";

    dom.serverHealthBadge.className = `health-badge${srv ? ` status-${statusKey}` : ""}`;
    dom.serverHealthLabel.textContent = label;

    const totalPlayers = Number(srv?.totalPlayers ?? 0);
    const activeRooms = Number(srv?.activeRooms ?? 0);
    dom.serverHealthMeta.textContent = `${totalPlayers} players · ${activeRooms} rooms`;
  }

  function renderIslandGrid() {
    if (!state.lobbyLoaded) {
      dom.unlockSummary.textContent = "Loading islands…";
      dom.islandGrid.replaceChildren(el("div", "room-empty", "Loading available islands…"));
      return;
    }

    const regions = state.visibleRegions;
    if (regions.length === 0) {
      dom.unlockSummary.textContent = "0 islands open";
      dom.islandGrid.replaceChildren(el("div", "room-empty", "No islands are currently enabled."));
      return;
    }

    const lvl = userLevel();
    let unlockedCount = 0;
    const cards = regions.map((baseRegion) => {
      const live = state.regionStatsById.get(baseRegion.id) || baseRegion;
      const unlocked = lvl >= baseRegion.minLevel;
      if (unlocked) unlockedCount += 1;

      const selected = state.selectedRegionId === baseRegion.id;
      const playerCount = Number(live?.playerCount ?? 0);
      const activeRooms = Number(live?.activeRooms ?? 0);

      const card = el(
        "button",
        `island-card${selected ? " is-selected" : ""}${unlocked ? "" : " is-locked"}`
      );
      card.type = "button";
      card.disabled = !unlocked;
      card.setAttribute("aria-pressed", selected ? "true" : "false");

      const top = el("div", "island-top");
      const nameWrap = el("div", "island-name-wrap");
      nameWrap.append(
        el("span", "island-index", `#${baseRegion.index}`),
        el("span", "island-name", baseRegion.name)
      );
      const badge = el("span", "lv-badge", `Lv ${baseRegion.minLevel}+`);
      top.append(nameWrap, badge);

      const tagline = el("p", "island-tagline", baseRegion.tagline);

      const tiers = el("div", "island-tiers");
      const housingRow = el("div", "island-tier-row");
      housingRow.append(el("strong", null, "Housing: "), document.createTextNode(baseRegion.housingStyle));
      const vehicleRow = el("div", "island-tier-row");
      vehicleRow.append(el("strong", null, "Rides: "), document.createTextNode(baseRegion.vehicleTier));
      tiers.append(housingRow, vehicleRow);

      const footer = el("div", "island-footer");
      footer.append(
        el("span", "island-pop", `${playerCount} online · ${activeRooms} ${activeRooms === 1 ? "room" : "rooms"}`),
        el("span", "island-state-tag", unlocked ? (selected ? "Selected" : "Unlocked") : `Locked · Lv ${baseRegion.minLevel}`)
      );

      card.append(top, tagline, tiers, footer);

      if (unlocked) {
        card.addEventListener("click", () => {
          state.selectedRegionId = baseRegion.id;
          renderIslandGrid();
          renderSelectedIsland();
          renderRooms();
        });
      }

      return card;
    });

    dom.unlockSummary.textContent = `${unlockedCount} of ${regions.length} open islands unlocked`;
    dom.islandGrid.replaceChildren(...cards);
  }

  function renderSelectedIsland() {
    const region = getSelectedVisibleRegion();
    if (!region) {
      dom.selectedKicker.textContent = state.lobbyLoaded ? "No Islands" : "Loading";
      dom.selectedName.textContent = state.lobbyLoaded ? "No open islands" : "Connecting…";
      dom.selectedLevelBadge.textContent = "—";
      dom.selectedTagline.textContent = state.lobbyLoaded
        ? "All islands are currently disabled by an administrator."
        : "Fetching active islands from the server…";
      dom.selectedHousing.textContent = "—";
      dom.selectedVehicles.textContent = "—";
      dom.selectedPlayers.textContent = "0";
      dom.selectedRoomsCount.textContent = "0";
      dom.playIslandBtn.textContent = state.lobbyLoaded ? "Unavailable" : "Loading…";
      dom.playIslandBtn.disabled = true;
      return;
    }

    const live = state.regionStatsById.get(region.id) || region;
    const unlocked = isRegionUnlockedForUser(region);

    dom.selectedKicker.textContent = `Island #${region.index}`;
    dom.selectedName.textContent = region.name;
    dom.selectedLevelBadge.textContent = `Lv ${region.minLevel}+`;
    dom.selectedTagline.textContent = region.tagline;
    dom.selectedHousing.textContent = region.housingStyle;
    dom.selectedVehicles.textContent = region.vehicleTier;
    dom.selectedPlayers.textContent = String(Number(live?.playerCount ?? 0));
    dom.selectedRoomsCount.textContent = String(Number(live?.activeRooms ?? 0));

    dom.playIslandBtn.textContent = state.joining ? "Dispatching..." : `Play on ${region.name}`;
    dom.playIslandBtn.disabled = state.joining || !unlocked;
  }

  function renderRooms() {
    const region = getSelectedVisibleRegion();
    if (!region) {
      dom.roomsCountBadge.textContent = "0 active";
      dom.roomsList.replaceChildren(
        el("div", "room-empty", state.lobbyLoaded ? "No open islands available." : "Loading rooms…")
      );
      return;
    }
    const unlocked = isRegionUnlockedForUser(region);
    const regionRooms = state.rooms.filter((r) => r.regionId === region.id);

    dom.roomsCountBadge.textContent = `${regionRooms.length} active`;

    if (regionRooms.length === 0) {
      dom.roomsList.replaceChildren(
        el("div", "room-empty", `No active rooms on ${region.name} yet. Hit Play to spin up a fresh room!`)
      );
      return;
    }

    const rows = regionRooms.map((room) => {
      const players = Number(room.players ?? 0);
      const occupied = Number(room.occupied ?? players);
      const maxPlayers = Number(room.maxPlayers ?? region.maxPlayers ?? 30);
      const isFull = occupied >= maxPlayers;

      const row = el("div", "room-row");
      const info = el("div", "room-info");
      info.append(
        el("div", "room-id", room.roomId),
        el("div", "room-occ", `${players} / ${maxPlayers} drivers`)
      );

      row.append(info);

      if (isFull) {
        row.append(el("span", "full-badge", "Full"));
      } else {
        const joinBtn = el("button", "btn btn-teal btn-small", "Join Room");
        joinBtn.type = "button";
        joinBtn.disabled = state.joining || !unlocked;
        joinBtn.addEventListener("click", () => {
          requestJoin(region.id, room.roomId);
        });
        row.append(joinBtn);
      }

      return row;
    });

    dom.roomsList.replaceChildren(...rows);
  }

  function renderQueuePanel() {
    const q = state.queue;
    if (!q) {
      dom.queuePanel.hidden = true;
      return;
    }

    const region = getRegionMeta(q.regionId);
    const targetName = region ? `#${region.index} ${region.name}` : q.regionId || "Island";
    const pos = Math.max(1, Number(q.position ?? 1));
    const total = Math.max(pos, Number(q.queueLength ?? pos));
    const waitSec = Math.max(1, Number(q.estimatedWaitSec ?? 5));

    dom.queueTargetIsland.textContent = targetName;
    dom.queuePosition.textContent = `#${pos} of ${total}`;
    dom.queueWait.textContent = `~${waitSec}s`;
    dom.queueReason.textContent = q.reason || "Waiting for room capacity...";
    dom.queuePanel.hidden = false;
  }

  function applyLobbyState(payload) {
    if (!payload || typeof payload !== "object") return;
    if (payload.user) {
      state.user = payload.user;
      renderPlayerInfo();
    }
    if (Array.isArray(payload.regions)) {
      state.lobbyLoaded = true;
      state.visibleRegions = payload.regions.filter((reg) => reg && reg.id && reg.enabled !== false);
      state.regionStatsById.clear();
      for (const reg of state.visibleRegions) {
        state.regionStatsById.set(reg.id, reg);
      }
    }
    if (Array.isArray(payload.rooms)) {
      state.rooms = payload.rooms;
    }
    if (payload.server) {
      state.server = payload.server;
    }

    const selected = getSelectedVisibleRegion();
    if (!selected || !isRegionUnlockedForUser(selected)) {
      state.selectedRegionId = pickDefaultVisibleRegionId(
        state.selectedRegionId || requestedRegionParam
      );
    }

    renderServerHealth();
    renderIslandGrid();
    renderSelectedIsland();
    renderRooms();
  }

  function handleQueueUpdate(msg) {
    state.queue = {
      position: msg.position,
      queueLength: msg.queueLength,
      regionPosition: msg.regionPosition,
      regionQueueLength: msg.regionQueueLength,
      estimatedWaitSec: msg.estimatedWaitSec,
      regionId: msg.regionId,
      reason: msg.reason,
    };
    renderQueuePanel();
  }

  function clearQueuePanel() {
    state.queue = null;
    renderQueuePanel();
  }

  function setJoining(flag) {
    state.joining = flag;
    renderSelectedIsland();
    renderRooms();
  }

  async function apiJson(path, options = {}) {
    const activeToken = getToken() || state.token;
    const headers = {
      Authorization: `Bearer ${activeToken}`,
      ...(options.headers || {}),
    };
    const res = await fetch(`${API_URL}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function handleHttpJoinResponse(res) {
    if (!res.ok) {
      if (res.status === 401 || res.status === 403 && res.data?.error === "unauthorized") {
        redirectToLanding("Session expired. Please log in again.", true);
        return;
      }
      showAlert(res.data?.message || res.data?.error || "Unable to join island.");
      return;
    }

    const body = res.data || {};
    if (body.status === "admitted" && body.ticket) {
      redirectToGame(body);
      return;
    }
    if (body.status === "queued") {
      handleQueueUpdate(body);
    }
  }

  async function requestJoin(regionId, roomId = null) {
    if (state.joining) return;
    hideAlert();

    const ws = state.ws;
    if (ws && ws.readyState === WebSocket.OPEN) {
      const payload = { type: "lobby_join", regionId };
      if (roomId) payload.roomId = roomId;
      ws.send(JSON.stringify(payload));
      return;
    }

    setJoining(true);
    try {
      const res = await apiJson("/lobby/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regionId, roomId }),
      });
      handleHttpJoinResponse(res);
    } catch {
      showAlert("Cannot reach the lobby server. Please try again.");
    } finally {
      setJoining(false);
    }
  }

  async function cancelQueue() {
    const ws = state.ws;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "lobby_leave_queue" }));
      clearQueuePanel();
      return;
    }

    dom.cancelQueueBtn.disabled = true;
    try {
      await apiJson("/lobby/leave-queue", { method: "POST" });
      clearQueuePanel();
    } catch {
      showAlert("Failed to leave queue. Please try again.");
    } finally {
      dom.cancelQueueBtn.disabled = false;
    }
  }

  async function fetchInitialLobbyStatus() {
    try {
      const res = await apiJson("/lobby/status", { method: "GET" });
      if (res.ok && res.data) {
        applyLobbyState(res.data);
      } else if (res.status === 401) {
        redirectToLanding("Session expired. Please log in again.", true);
      }
    } catch {
      // WebSocket connection or retry will populate once reachable.
    }
  }

  function scheduleWsReconnect() {
    if (state.unloading || state.reconnectTimer) return;
    const delay = state.reconnectDelayMs;
    state.reconnectDelayMs = Math.min(15000, Math.round(state.reconnectDelayMs * 1.8));
    state.reconnectTimer = setTimeout(() => {
      state.reconnectTimer = null;
      connectLobbyWs();
    }, delay);
  }

  function connectLobbyWs() {
    if (state.unloading) return;
    const activeToken = getToken() || state.token;
    if (!activeToken) {
      redirectToLanding("Please log in to play.");
      return;
    }

    let ws;
    try {
      ws = new WebSocket(deriveLobbyWsUrl(activeToken));
    } catch {
      scheduleWsReconnect();
      return;
    }
    state.ws = ws;

    ws.addEventListener("open", () => {
      state.reconnectDelayMs = 1500;
    });

    ws.addEventListener("message", (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== "string") return;

      if (msg.type === "lobby_state") {
        applyLobbyState(msg);
      } else if (msg.type === "lobby_queue_update") {
        handleQueueUpdate(msg);
      } else if (msg.type === "lobby_admitted") {
        if (msg.ticket) redirectToGame(msg);
      } else if (msg.type === "lobby_queue_left") {
        clearQueuePanel();
      } else if (msg.type === "error") {
        showAlert(msg.message || msg.code || "Lobby request failed.");
      }
    });

    ws.addEventListener("close", (event) => {
      if (state.ws === ws) state.ws = null;
      if (state.unloading) return;
      if (event.code === 4001) {
        redirectToLanding("Session expired. Please log in again.", true);
        return;
      }
      if (event.code === 4002) {
        showAlert("Lobby was opened in another tab. Refresh this page to reconnect here.");
        return;
      }
      scheduleWsReconnect();
    });

    ws.addEventListener("error", () => {
      // Close handler handles cleanup and backoff reconnect.
    });
  }

  async function logout() {
    dom.logoutBtn.disabled = true;
    const activeToken = getToken() || state.token;
    try {
      if (activeToken) {
        await fetch(`${API_URL}/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      }
    } catch {
      // Always clear local token and leave even if network request fails.
    } finally {
      try {
        localStorage.removeItem(STORAGE_TOKEN_KEY);
      } catch {}
      state.unloading = true;
      location.href = "landing.html";
    }
  }

  dom.alertCloseBtn.addEventListener("click", hideAlert);
  dom.playIslandBtn.addEventListener("click", () => {
    if (!state.selectedRegionId) return;
    requestJoin(state.selectedRegionId, null);
  });
  dom.cancelQueueBtn.addEventListener("click", cancelQueue);
  dom.logoutBtn.addEventListener("click", logout);

  window.addEventListener("beforeunload", () => {
    state.unloading = true;
    if (state.reconnectTimer) {
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }
    if (state.ws) {
      try { state.ws.close(); } catch {}
    }
  });

  renderPlayerInfo();
  renderServerHealth();
  renderIslandGrid();
  renderSelectedIsland();
  renderRooms();

  await fetchInitialLobbyStatus();
  connectLobbyWs();
}

initLobby();
