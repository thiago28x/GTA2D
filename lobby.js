import { API_URL, getToken, redirectToLanding, requireAuth } from "./game3d/auth.js";
import { detectMissionLanguage } from "./game3d/vice-key-mission-i18n.js";
import { entryTranslator, entryUrl } from "./shared/entry-i18n.js";
import { REGIONS } from "./shared/regions.js";
import { createLobbyDispatch, isLobbyAdmission, regionUnlocked, islandCardKey, friendCardKey } from "./shared/lobby-client-state.js";
import { getAutoJoinRegion } from "./shared/auto-join.js";
import { detectMissionLanguage } from "./game3d/vice-key-mission-i18n.js";
import { entryTranslator, entryUrl } from "./shared/entry-i18n.js";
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
    anotherTab: "Lobby was opened in another tab. Refresh this page to reconnect here.", cancelling: "Cancelling…", story_crossing_only: "Continue the story to reach this island.",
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
    anotherTab: "O lobby foi aberto em outra aba. Atualize esta página para reconectar aqui.", cancelling: "Cancelando…", story_crossing_only: "Continue a história para chegar a esta ilha.",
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
    anotherTab: "La sala se abrió en otra pestaña. Actualiza esta página para conectarte de nuevo.", cancelling: "Cancelando…", story_crossing_only: "Continúa la historia para llegar a esta isla.",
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
    anotherTab: "La lobby è stata aperta in un'altra scheda. Aggiorna questa pagina per riconnetterti qui.", cancelling: "Annullamento…", story_crossing_only: "Continua la storia per raggiungere quest’isola.",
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
    token,
    user: initialUser,
    selectedRegionId: null,
    visibleRegions: [],
    lobbyLoaded: false,
    regionStatsById: new Map(),
    server: null,
    dispatch:createLobbyDispatch(),
    snapshotVersion:0,
    socketFresh:false,
    dispatchTimer:null,
    statusRequest:null,
    dispatchTargetRegion:null,
    lastObservedTicket:null,
    ignoreTicketForFriend:null,
    pendingHttpIntent:null,
    ws: null,
    reconnectDelayMs: 1500,
    reconnectTimer: null,
    unloading: false,
  };

  function userLevel() {
    return normalizeLevel(state.user?.level);
  }

  function isRegionUnlockedForUser(region) {
    return regionUnlocked(region&&state.regionStatsById.get(region.id)||region,userLevel());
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

  let heatWallet,heatPending=false;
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
    if(heatPending||state.unloading||document.hidden)return;
    heatPending=true;
    try {
      const { ok, data } = await apiJson("/api/shop/wallet");
      if (!ok || !data.dailyReward || !Number.isFinite(Number(data.balance))) return;
      heatWallet = data;
      renderHeat();
    } catch {
      // The lobby remains playable if the wallet service is unavailable.
    } finally {heatPending=false;}
  }

  function renderPlayerInfo() {
    const lvl = userLevel();
    const cash = state.user?.money ?? state.user?.cash ?? 0;
    dom.playerName.textContent = state.user?.username || t("driver");
    dom.playerLevel.textContent = `${t("level")} ${lvl}`;
    dom.playerCash.textContent = formatCash(cash);
  }

  function renderServerHealth() {
    const srv = state.socketFresh ? state.server : null;
    const rawStatus = String(srv?.status || "").toLowerCase();
    const statusKey = ["healthy", "elevated", "saturated", "critical"].includes(rawStatus) ? rawStatus : "healthy";
    const label = t(srv ? statusKey : "connecting");

    dom.serverHealthBadge.className = `health-badge${srv ? ` status-${statusKey}` : ""}`;
    dom.serverHealthLabel.textContent = label;

    const totalPlayers = Number(srv?.totalPlayers ?? 0);
    const activeRooms = Number(srv?.activeRooms ?? 0);
    dom.serverHealthMeta.textContent = t("health", { players: totalPlayers, rooms: activeRooms });
  }

  let islandRenderKey=null;
  function renderIslandGrid() {
    const lastPlayedRegionId=getLastPlayedRegionId();
    const key=state.lobbyLoaded?islandCardKey({language,regions:state.visibleRegions,selectedRegionId:state.selectedRegionId,lastPlayedRegionId,
      phase:state.dispatch.phase,queueRegionId:state.dispatch.queue?.regionId,playerLevel:userLevel()}):"loading:"+language;
    if(key===islandRenderKey)return;
    islandRenderKey=key;
    const focused=dom.islandGrid.contains(document.activeElement)?document.activeElement.dataset.regionId:null;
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
      card.disabled = !unlocked||!state.dispatch.canJoin;
      card.dataset.regionId=baseRegion.id;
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
        const playBtn = el("span", "btn btn-primary island-play-btn", t(state.dispatch.phase==="joining"&&selected?"joining":state.dispatch.queue?.regionId===baseRegion.id?"queued":"play"));
        playBtn.setAttribute("aria-hidden", "true");
        footer.append(playBtn);
      } else {
        footer.append(el("span", "island-state-tag", live.storyGate ? t("finish") : `${t("locked")} · ${t("level")} ${baseRegion.minLevel}`));
      }

      card.append(top, footer);

      if (unlocked) {
        card.setAttribute("aria-label", t("playIsland", { name: baseRegion.name }));
        card.addEventListener("click", () => {
          if(!state.dispatch.canJoin)return;
          state.selectedRegionId = baseRegion.id;
          renderIslandGrid();
          requestJoin(baseRegion.id, null);
        });
      }

      return card;
    });

    dom.unlockSummary.textContent = t("open", { unlocked: unlockedCount, total: regions.length });
    dom.islandGrid.replaceChildren(...cards);
    if(focused)cards.find(card=>card.dataset.regionId===focused&&!card.disabled)?.focus({preventScroll:true});
  }

  function renderQueuePanel() {
    const q = state.dispatch.queue;
    dom.cancelQueueBtn.disabled=!state.dispatch.canCancel;
    dom.cancelQueueBtn.textContent=t(state.dispatch.phase==="cancelling"?"cancelling":"cancelQueue");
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
    if(payload.server){state.server=payload.server;state.socketFresh=true;}

    const selected = getSelectedVisibleRegion();
    if (!selected || !isRegionUnlockedForUser(selected)) {
      state.selectedRegionId = pickDefaultVisibleRegionId(
        state.selectedRegionId || requestedRegionParam || getLastPlayedRegionId()
      );
    }

    renderServerHealth();
    renderIslandGrid();
  }

  function renderDispatch(){
    renderIslandGrid();renderQueuePanel();renderLobbyFriends();
  }
  function clearDispatchTimer(){if(state.dispatchTimer){clearTimeout(state.dispatchTimer);state.dispatchTimer=null;}}
  function handleQueueUpdate(msg){
    if(!state.dispatch.queueUpdate(msg))return false;
    if(state.dispatch.phase!=="cancelling")clearDispatchTimer();
    state.selectedRegionId=msg.regionId;renderDispatch();return true;
  }
  function clearQueuePanel(){
    if(state.dispatch.queueLeft()){clearDispatchTimer();renderDispatch();}
  }
  function admit(body,{explicit=false}={}){
    if(!explicit){
      const target=state.dispatch.phase==="joining"?state.dispatchTargetRegion:state.dispatch.phase==="queued"?state.dispatch.queue?.regionId:requestedRegionParam;
      if(target&&body?.regionId!==target)return false;
      if(state.dispatch.phase==="joining"&&state.ignoreTicketForFriend&&body?.ticket===state.ignoreTicketForFriend)return false;
    }
    if(!state.dispatch.admit(body))return false;
    stopLobby();redirectToGame(body);return true;
  }
  function failJoin(message){
    if(state.unloading||state.dispatch.phase==="superseded")return;
    state.dispatch.failJoin();clearDispatchTimer();renderDispatch();
    if(message)showAlert(message);
  }
  function failCancel(message){
    state.dispatch.cancelFailed();clearDispatchTimer();renderDispatch();
    if(message)showAlert(message);
  }
  function stopLobby(){
    if(state.unloading)return;
    state.unloading=true;clearDispatchTimer();
    if(state.reconnectTimer){clearTimeout(state.reconnectTimer);state.reconnectTimer=null;}
    state.statusRequest?.controller.abort();friendsRequest?.abort();
    if(state.ws){try{state.ws.close();}catch{}state.ws=null;}
  }
  function sessionCurrent(){
    if(state.unloading)return false;
    if(getToken()===state.token)return true;
    stopLobby();redirectToLanding(t("login"),false);return false;
  }
  function expireSession(){
    if(state.unloading)return;
    const clear=getToken()===state.token;stopLobby();redirectToLanding(t("expired"),clear);
  }
  async function apiJson(path,options={}){
    if(!sessionCurrent())throw new DOMException("Session changed","AbortError");
    const headers={Authorization:"Bearer "+state.token,...(options.headers||{})};
    const timeout=AbortSignal.timeout(10000);
    const signal=options.signal?AbortSignal.any([options.signal,timeout]):timeout;
    const res=await fetch(API_URL+path,{...options,headers,signal,cache:"no-store"});
    let data;
    try{data=await res.json();}catch(error){if(res.ok)throw error;data={};}
    if(!sessionCurrent())throw new DOMException("Session changed","AbortError");
    if(res.status===401){expireSession();throw new DOMException("Session expired","AbortError");}
    if(res.ok&&(!data||typeof data!=="object"||Array.isArray(data)))throw new Error("Invalid response");
    return {ok:res.ok,status:res.status,data:data??{}};
  }
  function handleHttpJoinResponse(res,fallback="joinFail"){
    if(state.unloading||state.dispatch.phase==="superseded")return;
    if(!res.ok){
      if(res.status===403&&res.data?.error==="unauthorized"){expireSession();return;}
      failJoin(lobbyText(res.data,fallback));return;
    }
    const body=res.data;
    if(body.status==="admitted"&&isLobbyAdmission(body)){admit(body,{explicit:true});return;}
    if(body.status==="queued"&&handleQueueUpdate(body))return;
    failJoin(t(fallback));
  }
  async function syncLobbyStatus({recover=false}={}){
    if(!sessionCurrent()||state.dispatch.phase==="superseded")return false;
    if(state.statusRequest){if(!recover)return state.statusRequest.promise;state.statusRequest.controller.abort();}
    const controller=new AbortController(),request={controller,promise:null};
    const revision=state.dispatch.revision,snapshotVersion=state.snapshotVersion;
    state.statusRequest=request;
    request.promise=(async()=>{
      try{
        const res=await apiJson("/lobby/status",{method:"GET",signal:controller.signal});
        if(!res.ok||state.statusRequest!==request)return false;
        if(state.snapshotVersion===snapshotVersion)applyLobbyState(res.data);
        const activeTicket=res.data.activeTicket;
        state.lastObservedTicket=isLobbyAdmission(activeTicket)?activeTicket.ticket:null;
        if(state.dispatch.revision!==revision||state.pendingHttpIntent!==null&&!recover)return true;
        // Never resume an earlier region's ticket contrary to a direct
        // selection, nor use a known stale ticket for a new friend request.
        const target=state.dispatch.phase==="joining"?state.dispatchTargetRegion:state.dispatch.phase==="queued"?state.dispatch.queue?.regionId:state.dispatch.phase==="idle"?requestedRegionParam:null;
        const allowTicket=(!target||activeTicket?.regionId===target)&&
          !(state.dispatch.phase==="joining"&&state.ignoreTicketForFriend&&activeTicket?.ticket===state.ignoreTicketForFriend);
        const outcome=state.dispatch.reconcile({...res.data,activeTicket:allowTicket?activeTicket:null},{recover});
        if(outcome==="admission"){admit(activeTicket);return true;}
        if(outcome==="queue"){if(state.dispatch.phase!=="cancelling")clearDispatchTimer();state.selectedRegionId=state.dispatch.queue?.regionId??state.selectedRegionId;}
        if(outcome==="left"||outcome==="not-joined")clearDispatchTimer();
        renderDispatch();
        if(recover&&state.dispatch.phase==="cancelling")failCancel(t("leaveFail"));
        else if(recover&&outcome==="not-joined")showAlert(t("joinFail"));
        return true;
      }catch{return false;}
      finally{if(state.statusRequest===request)state.statusRequest=null;}
    })();
    return request.promise;
  }
  function armDispatchTimeout(){
    clearDispatchTimer();
    state.dispatchTimer=setTimeout(async()=>{
      state.dispatchTimer=null;
      const ok=await syncLobbyStatus({recover:true});
      if(state.unloading)return;
      if(ok){if(state.dispatch.busy)armDispatchTimeout();return;}
      if(state.dispatch.phase==="cancelling")failCancel(t("leaveFail"));
      else if(state.dispatch.phase==="joining")failJoin(t("offline"));
    },10000);
  }
  async function requestJoin(regionId,roomId=null){
    if(!sessionCurrent()||!state.dispatch.beginJoin())return;
    hideAlert();state.selectedRegionId=regionId;state.dispatchTargetRegion=regionId;state.ignoreTicketForFriend=null;renderDispatch();
    const ws=state.ws;
    if(ws&&ws.readyState===WebSocket.OPEN){
      const payload={type:"lobby_join",regionId};if(roomId)payload.roomId=roomId;
      try{ws.send(JSON.stringify(payload));armDispatchTimeout();return;}
      catch{} // The server may have seen the send. Reconcile before retrying.
      if(!(await syncLobbyStatus({recover:true}))&&!state.unloading)failJoin(t("offline"));
      return;
    }
    const intent=state.dispatch.intent;state.pendingHttpIntent=intent;
    try{
      const res=await apiJson("/lobby/join",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({regionId,roomId})});
      if(intent===state.dispatch.intent)handleHttpJoinResponse(res);
    }catch{
      if(intent===state.dispatch.intent&&!state.unloading&&!(await syncLobbyStatus({recover:true})))failJoin(t("offline"));
    }finally{if(state.pendingHttpIntent===intent)state.pendingHttpIntent=null;}
  }
  async function cancelQueue(){
    if(!sessionCurrent()||!state.dispatch.beginCancel())return;
    renderDispatch();
    const ws=state.ws;
    if(ws&&ws.readyState===WebSocket.OPEN){
      try{ws.send(JSON.stringify({type:"lobby_leave_queue"}));armDispatchTimeout();return;}
      catch{}
    }
    const intent=state.dispatch.intent;state.pendingHttpIntent=intent;
    try{
      const res=await apiJson("/lobby/leave-queue",{method:"POST"});
      if(intent!==state.dispatch.intent)return;
      if(!res.ok||res.data?.ok!==true){failCancel(t("leaveFail"));return;}
      clearQueuePanel();
    }catch{
      if(intent===state.dispatch.intent&&!state.unloading){
        await syncLobbyStatus({recover:true});
        if(state.dispatch.phase==="cancelling")failCancel(t("leaveFail"));
      }
    }finally{if(state.pendingHttpIntent===intent)state.pendingHttpIntent=null;}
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
    if(!sessionCurrent()||state.dispatch.phase==="superseded"||state.ws)return;
    const activeToken=state.token;

    let ws;
    try {
      ws = new WebSocket(deriveLobbyWsUrl(activeToken));
    } catch {
      scheduleWsReconnect();
      return;
    }
    state.ws=ws;
    const connectTimeout=setTimeout(()=>{
      if(state.ws===ws&&ws.readyState===WebSocket.CONNECTING){try{ws.close();}catch{}}
    },10000);
    ws.addEventListener("open",()=>{
      clearTimeout(connectTimeout);
      if(state.ws!==ws||!sessionCurrent())return;
      state.reconnectDelayMs=1500;
      void syncLobbyStatus();
    });

    ws.addEventListener("message", (event) => {
      if(state.ws!==ws||!sessionCurrent())return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== "string") return;

      if(msg.type==="lobby_state"){
        state.snapshotVersion++;applyLobbyState(msg);
      } else if (msg.type === "lobby_queue_update") {
        handleQueueUpdate(msg);
      } else if (msg.type === "lobby_admitted") {
        admit(msg);
      } else if (msg.type === "lobby_queue_left") {
        clearQueuePanel();
      } else if (msg.type === "error") {
        const message=lobbyText(msg,"requestFail");
        if(state.dispatch.phase==="joining")failJoin(message);
        else if(state.dispatch.phase==="cancelling")failCancel(message);
        else showAlert(message);
      }
    });

    ws.addEventListener("close",event=>{
      clearTimeout(connectTimeout);
      if(state.ws!==ws)return;
      state.ws=null;state.socketFresh=false;renderServerHealth();
      if(state.unloading)return;
      if(event.code===4001){expireSession();return;}
      if(event.code===4002){
        clearDispatchTimer();state.dispatch.supersede();state.statusRequest?.controller.abort();
        renderDispatch();showAlert(t("anotherTab"));return;
      }
      // A response may have been lost during disconnect. Read the
      // authoritative queue/ticket before offering another dispatch.
      if(state.dispatch.busy)armDispatchTimeout();
      scheduleWsReconnect();
    });

    ws.addEventListener("error", () => {
      // Close handler handles cleanup and backoff reconnect.
    });
  }

  async function logout(){
    if(state.unloading)return;
    dom.logoutBtn.disabled=true;stopLobby();
    try{
      if(getToken()===state.token)await fetch(API_URL+"/auth/logout",{method:"POST",headers:{Authorization:"Bearer "+state.token},signal:AbortSignal.timeout(5000)});
    }catch{}
    finally{
      try{if(getToken()===state.token)localStorage.removeItem(STORAGE_TOKEN_KEY);}catch{}
      location.href=entryUrl("landing.html",language);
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

  window.addEventListener("pagehide",stopLobby);
  window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});
  window.addEventListener("storage",event=>{
    if(event.key===STORAGE_TOKEN_KEY&&event.newValue!==state.token)sessionCurrent();
  });

  // --- Friends: presence + join straight from the lobby ---
  const friendsListEl = document.getElementById("lobbyFriendsList");
  let friendsData,friendsRequest=null,friendRenderKey=null,friendFormBusy=false;
  const busyFriends=new Set();
  function renderLobbyFriends() {
    if (!friendsListEl || !friendsData) return;
    const key=friendCardKey({language,data:friendsData,phase:state.dispatch.phase,busyIds:busyFriends});
    if(key===friendRenderKey)return;
    friendRenderKey=key;
    const focused=friendsListEl.contains(document.activeElement)?document.activeElement.dataset.friendAction:null;
    const { friends = [], incoming = [] } = friendsData;
    const rows = [];
    for (const person of incoming) {
      const row = el("div", "lobby-friend-row");
      const id = el("div", "lobby-friend-id");
      id.append(el("b", "", person.username), el("span", "", t("wants")));
      const accept = el("button", "btn btn-pink lobby-friend-btn", t("accept"));
      accept.type="button";accept.dataset.friendAction="accept:"+person.userId;accept.disabled=busyFriends.has(person.userId);
      accept.addEventListener("click",async()=>{
        if(busyFriends.has(person.userId)||!sessionCurrent())return;
        busyFriends.add(person.userId);renderLobbyFriends();
        try {
          const res = await apiJson("/friends/respond", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: person.userId, accept: true }),
          });
          if (!res.ok) showAlert(lobbyText(res.data, "acceptFail"));
          else await refreshLobbyFriends(true);
        }catch{if(!state.unloading)showAlert(t("acceptFail"));}
        finally{busyFriends.delete(person.userId);renderLobbyFriends();}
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
        join.type="button";join.dataset.friendAction="join:"+person.userId;join.disabled=!state.dispatch.canJoin;
        join.addEventListener("click",async()=>{
          if(!sessionCurrent()||!state.dispatch.beginJoin())return;
          hideAlert();state.dispatchTargetRegion=null;state.ignoreTicketForFriend=state.lastObservedTicket;
          const intent=state.dispatch.intent;state.pendingHttpIntent=intent;renderDispatch();
          try{
            const res=await apiJson("/friends/join",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({userId:person.userId})});
            if(intent===state.dispatch.intent)handleHttpJoinResponse(res,"joinFriendFail");
          }catch{
            if(intent===state.dispatch.intent&&!state.unloading&&!(await syncLobbyStatus({recover:true})))failJoin(t("joinFriendFail"));
          }finally{if(state.pendingHttpIntent===intent)state.pendingHttpIntent=null;}
        });
        row.append(join);
      }
      rows.push(row);
    }
    friendsListEl.replaceChildren(...(rows.length
      ? rows
      : [el("div", "lobby-friend-empty", t("noFriends"))]));
    if(focused)Array.from(friendsListEl.querySelectorAll("button")).find(b=>b.dataset.friendAction===focused&&!b.disabled)?.focus({preventScroll:true});
  }
  async function refreshLobbyFriends(force=false){
    if(!friendsListEl||state.unloading||document.hidden)return;
    if(friendsRequest){if(!force)return;friendsRequest.abort();}
    const controller=new AbortController();friendsRequest=controller;
    try{
      const res=await apiJson("/friends",{signal:controller.signal});
      if(!res.ok||friendsRequest!==controller)return;
      friendsData=res.data;renderLobbyFriends();
    }catch{}finally{if(friendsRequest===controller)friendsRequest=null;}
  }
  document.getElementById("lobbyFriendForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = document.getElementById("lobbyFriendInput");
    const username = input.value.trim();
    if(!username||friendFormBusy||!sessionCurrent())return;
    friendFormBusy=true;const submit=event.currentTarget.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
    try {
      const res = await apiJson("/friends/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      if (res.ok) {
        if(input.value.trim()===username)input.value="";
        showAlert(res.data.status === "accepted"
          ? t("newFriend", { name: res.data.username })
          : t("sent", { name: res.data.username }), { info: true });
        void refreshLobbyFriends(true);
      } else {
        showAlert(lobbyText(res.data, "sendFail"));
      }
    }catch{if(!state.unloading)showAlert(t("sendFail"));}
    finally{friendFormBusy=false;if(submit)submit.disabled=false;}
  });
  refreshLobbyFriends();
  setInterval(()=>{if(!state.unloading&&!document.hidden)void refreshLobbyFriends();},15000);
  setInterval(()=>{
    if(state.unloading||document.hidden||state.dispatch.phase==="superseded")return;
    if(!state.ws||state.ws.readyState!==WebSocket.OPEN)void syncLobbyStatus();
  },5000);

  renderPlayerInfo();
  renderServerHealth();
  renderIslandGrid();

  void refreshHeat();
  document.addEventListener("visibilitychange", () => {
    if(!document.hidden&&!state.unloading){void refreshHeat();void refreshLobbyFriends();if(state.dispatch.phase!=="superseded")void syncLobbyStatus();}
  });
  await syncLobbyStatus();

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
    state.dispatch.canJoin&&!state.unloading&&state.lobbyLoaded &&
    (!requestedRegionParam || requestedRegionParam === autoRegion.id)
  ) {
    state.selectedRegionId = autoRegion.id;
    await requestJoin(autoRegion.id, null);
  }

  if(!state.unloading)connectLobbyWs();
}

initLobby();
