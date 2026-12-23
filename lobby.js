import { API_URL, getToken, redirectToLanding, requireAuth } from "./game3d/auth.js";
import { detectMissionLanguage } from "./game3d/vice-key-mission-i18n.js";
import { entryTranslator, entryUrl } from "./shared/entry-i18n.js";
import { REGIONS, getHighestUnlockedRegion } from "./shared/regions.js";
import { getAutoJoinRegion } from "./shared/auto-join.js";
import { createStandaloneUiClickPlayer, installUiClickSounds } from "./game3d/ui-sfx.js";

// Every lobby button and menu clicks, same sounds as in game.
installUiClickSounds(createStandaloneUiClickPlayer());

const STORAGE_TOKEN_KEY = "vk_token";
const STORAGE_LOBBY_MSG_KEY = "vk_lobby_msg";
const STORAGE_LAST_REGION_KEY = "vk_last_region";

function getLastPlayedRegionId() {
  try {
    return localStorage.getItem(STORAGE_LAST_REGION_KEY) || null;
  } catch {
    return null;
  }
}

const LANGUAGE_STORAGE_KEY = "turboViceLang.v2";
const LOCALE = { en: "en", pt: "pt-BR", es: "es", it: "it-IT" };
const COPY = {
  en: {
    rewardAdded: "Daily reward added", nextReward: "Next reward at {time}", heatBalance: "Balance",
    title: "Turbo Vice — Island Lobby & Auto-Queue", language: "Language", feature: "💡 Feature requests", logout: "Logout",
    dismiss: "Dismiss", progression: "10-Island Progression", selectIsland: "Select Your Island", loading: "Loading islands…",
    loadingList: "Loading available islands…", autoQueue: "Live Auto-Queue", island: "Island", queued: "In Queue",
    position: "Queue Position", wait: "Estimated Wait", cancelQueue: "Cancel Queue", dispatch: "Island dispatch and rooms",
    driver: "Driver", level: "Lv", healthy: "Healthy", elevated: "Elevated", saturated: "Saturated", critical: "Critical",
    connecting: "Connecting", health: "{players} players · {rooms} rooms", open: "{unlocked} of {total} open islands unlocked",
    none: "No islands are currently enabled.", last: "Last played", story: "Story", online: "{count} online",
    joining: "Dispatching…", play: "Play", playIsland: "Play {name}", finish: "Finish Vice Key", locked: "Locked",
    queuePosition: "#{position} of {total}", queueWait: "Waiting for room capacity…", joinFail: "Unable to join island.",
    offline: "Cannot reach the lobby server. Please try again.", leaveFail: "Failed to leave queue. Please try again.",
    expired: "Session expired. Please log in again.", login: "Please log in to play.", requestFail: "Lobby request failed.",
    anotherTab: "Lobby was opened in another tab. Refresh this page to reconnect here.",
  },
  pt: {
    rewardAdded: "Bônus diário recebido", nextReward: "Próximo bônus às {time}", heatBalance: "Saldo",
    title: "Turbo Vice — Lobby das ilhas e fila automática", language: "Idioma", feature: "💡 Sugerir recursos", logout: "Sair",
    dismiss: "Fechar", progression: "Progressão em 10 ilhas", selectIsland: "Escolha sua ilha", loading: "Carregando ilhas…",
    loadingList: "Carregando ilhas disponíveis…", autoQueue: "Fila automática ao vivo", island: "Ilha", queued: "Na fila",
    position: "Posição na fila", wait: "Espera estimada", cancelQueue: "Cancelar fila", dispatch: "Acesso às ilhas e salas",
    driver: "Motorista", level: "Nv", healthy: "Normal", elevated: "Movimentado", saturated: "Lotado", critical: "Crítico",
    connecting: "Conectando", health: "{players} jogadores · {rooms} salas", open: "{unlocked} de {total} ilhas abertas desbloqueadas",
    none: "Nenhuma ilha está disponível no momento.", last: "Última jogada", story: "História", online: "{count} online",
    joining: "Entrando…", play: "Jogar", playIsland: "Jogar em {name}", finish: "Conclua Vice Key", locked: "Bloqueada",
    queuePosition: "#{position} de {total}", queueWait: "Aguardando vaga na sala…", joinFail: "Não foi possível entrar na ilha.",
    offline: "Não foi possível conectar ao servidor do lobby. Tente novamente.", leaveFail: "Não foi possível sair da fila. Tente novamente.",
    expired: "Sua sessão expirou. Entre novamente.", login: "Entre na sua conta para jogar.", requestFail: "Falha na solicitação do lobby.",
    anotherTab: "O lobby foi aberto em outra aba. Atualize esta página para reconectar aqui.",
  },
  es: {
    rewardAdded: "Recompensa diaria recibida", nextReward: "Próxima recompensa a las {time}", heatBalance: "Saldo",
    title: "Turbo Vice — Sala de islas y cola automática", language: "Idioma", feature: "💡 Sugerir funciones", logout: "Cerrar sesión",
    dismiss: "Cerrar", progression: "Progresión de 10 islas", selectIsland: "Elige tu isla", loading: "Cargando islas…",
    loadingList: "Cargando islas disponibles…", autoQueue: "Cola automática en vivo", island: "Isla", queued: "En cola",
    position: "Posición en la cola", wait: "Espera estimada", cancelQueue: "Cancelar cola", dispatch: "Acceso a islas y salas",
    driver: "Conductor", level: "Nv", healthy: "Normal", elevated: "Con actividad", saturated: "Saturado", critical: "Crítico",
    connecting: "Conectando", health: "{players} jugadores · {rooms} salas", open: "{unlocked} de {total} islas abiertas desbloqueadas",
    none: "No hay islas disponibles en este momento.", last: "Última partida", story: "Historia", online: "{count} en línea",
    joining: "Entrando…", play: "Jugar", playIsland: "Jugar en {name}", finish: "Completa Vice Key", locked: "Bloqueada",
    queuePosition: "#{position} de {total}", queueWait: "Esperando un lugar en la sala…", joinFail: "No se pudo entrar en la isla.",
    offline: "No se pudo conectar con el servidor de la sala. Inténtalo de nuevo.", leaveFail: "No se pudo salir de la cola. Inténtalo de nuevo.",
    expired: "La sesión caducó. Vuelve a iniciar sesión.", login: "Inicia sesión para jugar.", requestFail: "Error en la solicitud de la sala.",
    anotherTab: "La sala se abrió en otra pestaña. Actualiza esta página para conectarte de nuevo.",
  },
  it: {
    rewardAdded: "Ricompensa giornaliera ricevuta", nextReward: "Prossima ricompensa alle {time}", heatBalance: "Saldo",
    title: "Turbo Vice — Lobby delle isole e coda automatica", language: "Lingua", feature: "💡 Richieste di funzionalità", logout: "Esci",
    dismiss: "Chiudi", progression: "Progressione in 10 isole", selectIsland: "Scegli la tua isola", loading: "Caricamento delle isole…",
    loadingList: "Caricamento delle isole disponibili…", autoQueue: "Coda automatica in diretta", island: "Isola", queued: "In coda",
    position: "Posizione in coda", wait: "Attesa stimata", cancelQueue: "Annulla coda", dispatch: "Accesso a isole e stanze",
    driver: "Pilota", level: "Lv", healthy: "Normale", elevated: "Affollato", saturated: "Saturo", critical: "Critico",
    connecting: "Connessione", health: "{players} giocatori · {rooms} stanze", open: "{unlocked} di {total} isole aperte sbloccate",
    none: "Al momento nessuna isola è attiva.", last: "Ultima partita", story: "Storia", online: "{count} online",
    joining: "Ingresso…", play: "Gioca", playIsland: "Gioca su {name}", finish: "Completa Vice Key", locked: "Bloccata",
    queuePosition: "#{position} di {total}", queueWait: "In attesa di un posto nella stanza…", joinFail: "Impossibile entrare nell'isola.",
    offline: "Impossibile raggiungere il server della lobby. Riprova.", leaveFail: "Impossibile uscire dalla coda. Riprova.",
    expired: "Sessione scaduta. Accedi di nuovo.", login: "Accedi per giocare.", requestFail: "Richiesta alla lobby fallita.",
    anotherTab: "La lobby è stata aperta in un'altra scheda. Aggiorna questa pagina per riconnetterti qui.",
  },
};
let savedLanguage;
try { savedLanguage = localStorage.getItem(LANGUAGE_STORAGE_KEY); } catch {}
let language = detectMissionLanguage({
  search: location.search, saved: savedLanguage,
  browser: navigator.languages?.length ? navigator.languages : [navigator.language],
  server: window.__GAME_CONFIG__?.lang,
});
const languages = document.getElementById("lobbyLanguages");
let extra = entryTranslator("lobby", language);
const t = (key, values = {}) => Object.hasOwn(COPY[language], key)
  ? COPY[language][key].replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match)
  : extra(key, values);
const lobbyText = (data, fallback) => {
  const code = String(data?.error || data?.code || "").toLowerCase();
  if (code === "region_disabled") return t("regionDisabled");
  if (code === "unknown_region") return t("unknownRegion");
  if (code === "level_locked") return data.requiredLevel
    ? t("levelLocked", { level: data.requiredLevel }) : t("storyLocked");
  return t(code) || (language === "en" && (data?.message || data?.reason)) || t(fallback);
};
function queueText(reason) {
  if (!reason || language === "en") return reason || t("queueWait");
  if (reason.startsWith("Waiting in queue behind")) return t("queueEarlier");
  if (reason.startsWith("All rooms")) return t("queueCapacity");
  if (reason.startsWith("Your friend's room")) return t("queueFriend");
  return t("queueWait");
}

function renderStaticCopy() {
  document.documentElement.lang = LOCALE[language];
  document.title = t("title");
  const feedback = document.querySelector("[data-lobby-copy=feature]");
  feedback.href = entryUrl("features.html", language);
  document.getElementById("showroomLink").href = entryUrl("showroom.html", language);
  document.getElementById("heatHistory").href = entryUrl("/payments.html", language);
  for (const node of document.querySelectorAll("[data-lobby-placeholder]")) {
    node.placeholder = t(node.dataset.lobbyPlaceholder);
  }
  languages.setAttribute("aria-label", t("language"));
  for (const button of languages.querySelectorAll("[data-language]")) {
    button.setAttribute("aria-pressed", String(button.dataset.language === language));
  }
  for (const node of document.querySelectorAll("[data-lobby-copy]")) {
    node.textContent = t(node.dataset.lobbyCopy);
  }
  for (const node of document.querySelectorAll("[data-lobby-aria]")) {
    node.setAttribute("aria-label", t(node.dataset.lobbyAria));
  }
}

renderStaticCopy();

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
  return `$${amount.toLocaleString(LOCALE[language])}`;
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
  try {
    if (regionId) localStorage.setItem(STORAGE_LAST_REGION_KEY, regionId);
  } catch {}
  const url =
    `game.html?ticket=${encodeURIComponent(ticket)}` +
    `&roomId=${encodeURIComponent(roomId)}` +
    `&regionId=${encodeURIComponent(regionId)}&lang=${LOCALE[language]}` +
    (hasWaifuTarget() ? "&waifu=1" : "");
  location.href = url;
}

function hasWaifuTarget() {
  if (new URLSearchParams(location.search).get("waifu")==="1") return true;
  try { return Boolean(sessionStorage.getItem("tv-waifu-target")); } catch { return false; }
}

async function initLobby() {
  if (new URLSearchParams(location.search).get("waifu")==="1" && location.hash.startsWith("#waifu=")) {
    try { sessionStorage.setItem("tv-waifu-target",decodeURIComponent(location.hash.slice(7)).slice(0,240)); } catch {}
    history.replaceState(history.state,"",location.pathname+location.search);
  }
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
    const live = region && state.regionStatsById.get(region.id);
    return !!region && (live?.storyGate ? live.unlocked : userLevel() >= region.minLevel);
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

  let heatWallet;
  function renderHeat() {
    if (!heatWallet) return;
    const { dailyReward, balance } = heatWallet;
    const locale = LOCALE[language];
    const time = new Date(dailyReward.nextAt).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
    document.getElementById("heatAward").textContent = "+" + dailyReward.amount + " Heat";
    document.getElementById("heatReset").textContent = t("nextReward", { time });
    document.getElementById("heatTotal").textContent = t("heatBalance") + " · " + balance.toLocaleString(locale) + " Heat";
    document.getElementById("dailyHeat").hidden = false;
  }

  async function refreshHeat() {
    try {
      const { ok, data } = await apiJson("/api/shop/wallet");
      if (!ok || !data.dailyReward) return;
      heatWallet = data;
      renderHeat();
    } catch {
      // The lobby remains playable if the wallet service is unavailable.
    }
  }

  function renderPlayerInfo() {
    const lvl = userLevel();
    const cash = state.user?.money ?? state.user?.cash ?? 0;
    dom.playerName.textContent = state.user?.username || t("driver");
    dom.playerLevel.textContent = `${t("level")} ${lvl}`;
    dom.playerCash.textContent = formatCash(cash);
  }

  function renderServerHealth() {
    const srv = state.server;
    const rawStatus = String(srv?.status || "").toLowerCase();
    const statusKey = ["healthy", "elevated", "saturated", "critical"].includes(rawStatus) ? rawStatus : "healthy";
    const label = t(srv ? statusKey : "connecting");

    dom.serverHealthBadge.className = `health-badge${srv ? ` status-${statusKey}` : ""}`;
    dom.serverHealthLabel.textContent = label;

    const totalPlayers = Number(srv?.totalPlayers ?? 0);
    const activeRooms = Number(srv?.activeRooms ?? 0);
    dom.serverHealthMeta.textContent = t("health", { players: totalPlayers, rooms: activeRooms });
  }

  function renderIslandGrid() {
    if (!state.lobbyLoaded) {
      dom.unlockSummary.textContent = t("loading");
      dom.islandGrid.replaceChildren(el("div", "room-empty", t("loadingList")));
      return;
    }

    const regions = state.visibleRegions;
    if (regions.length === 0) {
      dom.unlockSummary.textContent = t("open", { unlocked: 0, total: 0 });
      dom.islandGrid.replaceChildren(el("div", "room-empty", t("none")));
      return;
    }

    const lastPlayedRegionId = getLastPlayedRegionId();
    let unlockedCount = 0;
    const cards = regions.map((baseRegion) => {
      const live = state.regionStatsById.get(baseRegion.id) || baseRegion;
      const unlocked = isRegionUnlockedForUser(baseRegion);
      if (unlocked) unlockedCount += 1;

      const selected = state.selectedRegionId === baseRegion.id;
      const playerCount = Number(live?.playerCount ?? 0);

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
      if (baseRegion.id === lastPlayedRegionId) {
        nameWrap.append(el("span", "last-played-pill", t("last")));
      }
      const badge = el("span", "lv-badge", live.storyGate ? t("story") : `${t("level")} ${baseRegion.minLevel}+`);
      top.append(nameWrap, badge);

      const footer = el("div", "island-footer");
      footer.append(
        el("span", "island-pop", t("online", { count: playerCount }))
      );

      if (unlocked) {
        // Visual only: the whole card is the button, clicking anywhere plays.
        const playBtn = el("span", "btn btn-primary island-play-btn", t(state.joining && selected ? "joining" : "play"));
        playBtn.setAttribute("aria-hidden", "true");
        footer.append(playBtn);
      } else {
        footer.append(el("span", "island-state-tag", live.storyGate ? t("finish") : `${t("locked")} · ${t("level")} ${baseRegion.minLevel}`));
      }

      card.append(top, footer);

      if (unlocked) {
        card.setAttribute("aria-label", t("playIsland", { name: baseRegion.name }));
        card.addEventListener("click", () => {
          if (state.joining) return;
          state.selectedRegionId = baseRegion.id;
          renderIslandGrid();
          requestJoin(baseRegion.id, null);
        });
      }

      return card;
    });

    dom.unlockSummary.textContent = t("open", { unlocked: unlockedCount, total: regions.length });
    dom.islandGrid.replaceChildren(...cards);
  }

  function renderQueuePanel() {
    const q = state.queue;
    if (!q) {
      dom.queuePanel.hidden = true;
      return;
    }

    const region = getRegionMeta(q.regionId);
    const targetName = region ? `#${region.index} ${region.name}` : q.regionId || t("island");
    const pos = Math.max(1, Number(q.position ?? 1));
    const total = Math.max(pos, Number(q.queueLength ?? pos));
    const waitSec = Math.max(1, Number(q.estimatedWaitSec ?? 5));

    dom.queueTargetIsland.textContent = targetName;
    dom.queuePosition.textContent = t("queuePosition", { position: pos, total });
    dom.queueWait.textContent = `~${waitSec}s`;
    dom.queueReason.textContent = queueText(q.reason);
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
        state.selectedRegionId || requestedRegionParam || getLastPlayedRegionId()
      );
    }

    renderServerHealth();
    renderIslandGrid();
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
    renderIslandGrid();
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
        redirectToLanding(t("expired"), true);
        return;
      }
      showAlert(lobbyText(res.data, "joinFail"));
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
      showAlert(t("offline"));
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
      showAlert(t("leaveFail"));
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
        redirectToLanding(t("expired"), true);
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
      redirectToLanding(t("login"));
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
        showAlert(lobbyText(msg, "requestFail"));
      }
    });

    ws.addEventListener("close", (event) => {
      if (state.ws === ws) state.ws = null;
      if (state.unloading) return;
      if (event.code === 4001) {
        redirectToLanding(t("expired"), true);
        return;
      }
      if (event.code === 4002) {
        showAlert(t("anotherTab"));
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
      location.href = entryUrl("landing.html", language);
    }
  }

  languages.addEventListener("click", (event) => {
    const next = event.target.closest("[data-language]")?.dataset.language;
    if (!Object.hasOwn(LOCALE, next)) return;
    language = next;
    extra = entryTranslator("lobby", language);
    try { localStorage.setItem(LANGUAGE_STORAGE_KEY, next); } catch {}
    const url = new URL(location.href);
    url.searchParams.set("lang", LOCALE[next]);
    history.replaceState(history.state, "", url);
    renderStaticCopy();
    renderHeat();
    renderPlayerInfo();
    renderServerHealth();
    renderIslandGrid();
    renderQueuePanel();
    renderLobbyFriends();
  });

  dom.alertCloseBtn.addEventListener("click", hideAlert);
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

  // --- Friends: presence + join straight from the lobby ---
  const friendsListEl = document.getElementById("lobbyFriendsList");
  let friendsData;
  function renderLobbyFriends() {
    if (!friendsListEl || !friendsData) return;
    const { friends = [], incoming = [] } = friendsData;
    const rows = [];
    for (const person of incoming) {
      const row = el("div", "lobby-friend-row");
      const id = el("div", "lobby-friend-id");
      id.append(el("b", "", person.username), el("span", "", t("wants")));
      const accept = el("button", "btn btn-pink lobby-friend-btn", t("accept"));
      accept.type = "button";
      accept.addEventListener("click", async () => {
        accept.disabled = true;
        try {
          const res = await apiJson("/friends/respond", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: person.userId, accept: true }),
          });
          if (!res.ok) showAlert(lobbyText(res.data, "acceptFail"));
          else void refreshLobbyFriends();
        } catch {
          showAlert(t("acceptFail"));
        } finally {
          accept.disabled = false;
        }
      });
      row.append(id, accept);
      rows.push(row);
    }
    for (const person of friends) {
      const row = el("div", `lobby-friend-row${person.online ? " is-online" : ""}`);
      const id = el("div", "lobby-friend-id");
      const status = person.joinable
        ? t("inGame", { region: person.regionName || t("playing") })
        : person.online ? t("inLobby") : t("friendOffline");
      id.append(el("b", "", person.username), el("span", "", `${t("level")} ${person.level} · ${status}`));
      row.append(id);
      if (person.joinable) {
        const join = el("button", "btn btn-pink lobby-friend-btn", t("join"));
        join.type = "button";
        join.addEventListener("click", async () => {
          join.disabled = true;
          try {
            const res = await apiJson("/friends/join", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: person.userId }),
            });
            if (res.ok && res.data.status === "admitted" && res.data.ticket) {
              redirectToGame(res.data);
              return;
            }
            const queued = res.ok && res.data.status === "queued";
            showAlert(queued ? queueText(res.data.reason) : lobbyText(res.data, "joinFriendFail"));
          } catch {
            showAlert(t("joinFriendFail"));
          } finally {
            join.disabled = false;
          }
        });
        row.append(join);
      }
      rows.push(row);
    }
    friendsListEl.replaceChildren(...(rows.length
      ? rows
      : [el("div", "lobby-friend-empty", t("noFriends"))]));
  }
  async function refreshLobbyFriends() {
    if (!friendsListEl || state.unloading) return;
    try {
      const res = await apiJson("/friends");
      if (!res.ok) return;
      friendsData = res.data;
      renderLobbyFriends();
    } catch {}
  }
  document.getElementById("lobbyFriendForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = document.getElementById("lobbyFriendInput");
    const username = input.value.trim();
    if (!username) return;
    try {
      const res = await apiJson("/friends/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      if (res.ok) {
        input.value = "";
        showAlert(res.data.status === "accepted"
          ? t("newFriend", { name: res.data.username })
          : t("sent", { name: res.data.username }), { info: true });
        void refreshLobbyFriends();
      } else {
        showAlert(lobbyText(res.data, "sendFail"));
      }
    } catch {
      showAlert(t("sendFail"));
    }
  });
  refreshLobbyFriends();
  setInterval(refreshLobbyFriends, 15000);

  renderPlayerInfo();
  renderServerHealth();
  renderIslandGrid();

  void refreshHeat();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refreshHeat();
  });
  await fetchInitialLobbyStatus();

  // Skip the island picker when the user already set up their 3D character,
  // can only access island #1 (low level), and a room there is free/empty/
  // ready: join island #1 directly. The server still issues the ticket, or
  // queues the player (handled by handleHttpJoinResponse) if it filled up.
  const autoRegion = getAutoJoinRegion({
    user: state.user,
    regions: state.visibleRegions,
    server: state.server,
  });
  if (
    autoRegion &&
    state.lobbyLoaded &&
    (!requestedRegionParam || requestedRegionParam === autoRegion.id)
  ) {
    state.selectedRegionId = autoRegion.id;
    await requestJoin(autoRegion.id, null);
  }

  connectLobbyWs();
}

initLobby();
