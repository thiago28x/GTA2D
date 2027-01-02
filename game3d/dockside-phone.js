import { createPhotoGallery } from "./photo-gallery.js";
import { collectingItemName } from "./collecting-ui-copy.js";
import { loadDocksideProfile } from "./dockside-session.js";
import { createWaifuApp } from "./waifu-app.js";
import { waifuText } from "./waifu-copy.js";
import { consumeNativePendingWaifuNpc } from "../shared/platform-runtime.js";
import {homeGuestText} from "./home-guest-copy.js";
import { createRealEstateApp } from "./real-estate-app.js";
import { gamePage } from "./mobile-orientation.js";
import { isFeatureEnabled } from "../shared/platform-runtime.js";
import { DOCKSIDE_MISSION, docksideText } from "../shared/dockside-playtest.js";
import { viceKeyText } from "./vice-key-mission-i18n.js";
import { missionFailureText, sortMissionsForList } from "./mission-ui.js";
import { HUD_TIER, TOAST_PRIORITY } from "./hud-director.js";
const t = (key, vars) => viceKeyText(docksideText(key, vars));
// Phone chrome follows the game language without rewriting mission dialogue.
const phoneLabels = {
  "Hide message": ["Ocultar mensagem", "Ocultar mensaje", "Nascondi messaggio"],
  "Phone": ["Celular", "Teléfono", "Telefono"], "Close phone": ["Fechar celular", "Cerrar teléfono", "Chiudi telefono"],
  "Apps": ["Apps", "Apps", "App"],
  "Back to apps": ["Voltar aos apps", "Volver a Apps", "Torna alle app"],
  "On this device · Latest 60": ["Neste dispositivo · Últimas 60", "En este dispositivo · Últimas 60", "Su questo dispositivo · Ultime 60"],
  "Photo storage details": ["Detalhes do armazenamento", "Detalles del almacenamiento", "Dettagli archiviazione"],
  "Gallery": ["Galeria", "Galería", "Galleria"],
  "Photo": ["Foto", "Foto", "Foto"],
  "Camera": ["Câmera", "Cámara", "Fotocamera"],
  "Bag": ["Mochila", "Mochila", "Borsa"],
  "Back to gallery": ["Voltar à galeria", "Volver a la galería", "Torna alla galleria"],
  "Loading photos…": ["Carregando fotos…", "Cargando fotos…", "Caricamento foto…"],
  "Saved on this device only. Clearing browser data removes photos. Latest 60 kept.": ["Salvas apenas neste dispositivo. Limpar os dados do navegador apaga as fotos. Últimas 60 mantidas.", "Guardadas solo en este dispositivo. Borrar los datos del navegador elimina las fotos. Se conservan las últimas 60.", "Salvate solo su questo dispositivo. Cancellare i dati del browser elimina le foto. Si conservano le ultime 60."],
  "No photos yet. Use Phone → Camera to take a photo.": ["Nenhuma foto ainda. Use Celular → Câmera para tirar uma foto.", "Aún no hay fotos. Usa Teléfono → Cámara para tomar una foto.", "Nessuna foto. Usa Telefono → Fotocamera per scattare una foto."],
  "Local photo storage is unavailable in this browser.": ["O armazenamento local de fotos não está disponível neste navegador.", "El almacenamiento local de fotos no está disponible en este navegador.", "L’archiviazione locale delle foto non è disponibile in questo browser."],
  "Showroom": ["Vitrine", "Exposición", "Showroom"],
  "Homes": ["Imóveis", "Viviendas", "Case"],
  "REAL ESTATE": ["IMÓVEIS À VENDA", "VIVIENDAS EN VENTA", "CASE IN VENDITA"],
  "Taxi Jobs": ["Corridas de Táxi", "Viajes en taxi", "Corse in taxi"],
  "TAXI DISPATCH": ["CENTRAL DE TÁXI", "CENTRAL DE TAXIS", "CENTRALE TAXI"],
  "On shift": ["Em serviço", "De turno", "In turno"],
  "Off shift": ["Fora de serviço", "Fuera de turno", "Fuori turno"],
  "End shift": ["Encerrar turno", "Terminar turno", "Termina turno"],
  "Start fare": ["Iniciar corrida", "Empezar viaje", "Inizia corsa"],
  "Your assigned cab stays with you between fares. End your shift to return it.": ["Seu táxi fica com você entre as corridas. Encerre o turno para devolvê-lo.", "Tu taxi se queda contigo entre viajes. Termina el turno para devolverlo.", "Il tuo taxi assegnato resta con te tra una corsa e l'altra. Termina il turno per restituirlo."],
  "Phone apps": ["Apps do celular", "Apps del teléfono", "App del telefono"], "Messages": ["Mensagens", "Mensajes", "Messaggi"], "Missions": ["Missões", "Misiones", "Missioni"],
  "In progress": ["Em andamento", "En curso", "In corso"], "Saving payout": ["Salvando pagamento", "Guardando pago", "Salvataggio pagamento"],
  "Completed": ["Concluída", "Completada", "Completata"], "Locked": ["Bloqueada", "Bloqueada", "Bloccata"],
  "Failed": ["Falhou", "Fallida", "Fallita"], "Dropped": ["Abandonada", "Abandonada", "Abbandonata"], "On a job": ["Ocupado", "En otra misión", "In un lavoro"],
  "Available": ["Disponível", "Disponible", "Disponibile"], "Incoming": ["Nova mensagem", "Mensaje entrante", "Nuovo messaggio"],
  "NEW MESSAGE": ["NOVA MENSAGEM", "NUEVO MENSAJE", "NUOVO MESSAGGIO"], "Text message": ["Mensagem de texto", "Mensaje de texto", "Messaggio di testo"],
  "Accept": ["Aceitar", "Aceptar", "Accetta"], "Ignore": ["Ignorar", "Ignorar", "Ignora"],
  "Accept · E": ["Aceitar · E", "Aceptar · E", "Accetta · E"], "Ignore · Esc": ["Ignorar · Esc", "Ignorar · Esc", "Ignora · Esc"],
  "Starting mission…": ["Iniciando missão…", "Iniciando misión…", "Avvio missione…"], "Start mission": ["Iniciar missão", "Iniciar misión", "Inizia missione"],
  "Resume mission": ["Retomar missão", "Continuar misión", "Riprendi missione"], "Restart from beginning": ["Reiniciar do começo", "Reiniciar desde el principio", "Ricomincia da capo"],
  "Mission unavailable.": ["Missão indisponível.", "Misión no disponible.", "Missione non disponibile."],
  "Finish or abandon the current mission first.": ["Termine ou abandone a missão atual primeiro.", "Termina o abandona la misión actual primero.", "Completa o abbandona la missione attuale prima."],
  "Try again": ["Tentar de novo", "Reintentar", "Riprova"], "Replay mission": ["Repetir missão", "Repetir misión", "Ripeti missione"],
  "INBOX": ["CAIXA DE ENTRADA", "BANDEJA DE ENTRADA", "POSTA IN ARRIVO"], "MISSION LOG": ["REGISTRO DE MISSÕES", "REGISTRO DE MISIONES", "REGISTRO MISSIONI"],
  "No messages yet.": ["Nenhuma mensagem por enquanto.", "Todavía no hay mensajes.", "Ancora nessun messaggio."],
  "No missions available right now.": ["Nenhuma missão disponível agora.", "No hay misiones disponibles ahora.", "Nessuna missione disponibile al momento."],
  "Get out of the car to accept this mission.": ["Saia do carro para aceitar a missão.", "Bájate del auto para aceptar la misión.", "Scendi dall'auto per accettare questa missione."],
  "NEW": ["NOVA", "NUEVO", "NUOVA"], "Restart story playtest": ["Reiniciar teste da história", "Reiniciar prueba de la historia", "Riavvia playtest storia"],
};
function phoneLanguage() {
  let saved;
  try { saved = localStorage.getItem("turboViceLang.v2"); } catch {}
  const normalize = (candidate) => /^(pt|es|it|en)(?:[-_]|$)/i.exec(candidate ?? "")?.[1].toLowerCase();
  const chosen = normalize(new URLSearchParams(location.search).get("lang")) || normalize(saved);
  const browser = navigator.languages?.map(normalize).find(Boolean) ?? normalize(navigator.language);
  return chosen || (browser !== "en" && browser) || normalize(window.__GAME_CONFIG__?.lang) || browser;
}

export function createDocksidePhone({ action, missionAction, missionResetLabel, onMissionNavigate, canUse, canAccept, canPresentMissionOffer = () => true, beforeReplay, profileId, onNewMessage, propertyService, waifuOptions, getPortrait = null, onInviteHome, homeInviteProblem, onCamera, onBag, photoStore, hudDirector = null, noticeDock = null }) {
  let locale = phoneLanguage();
  const ui = (copy) => phoneLabels[copy]?.[locale === "pt" ? 0 : locale === "es" ? 1 : locale === "it" ? 2 : -1] || copy;
  const storageKey = "tv-dockside-sms-v1:" + profileId;
  const el = (tag, className, text = "") => {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  };
  const button = (className, text) => {
    const node = el("button", className, text);
    node.type = "button";
    return node;
  };
  const icons = {
    taxi: '<path d="m5 10 2-5h10l2 5M3 10h18v8H3zM7 18v3m10-3v3M7 14h2m6 0h2M10 5V3h4v2"/>',
    gallery: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',
    camera: '<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="4"/><path d="M8 6l2-3h4l2 3"/>',
    bag: '<rect x="5" y="6" width="14" height="15" rx="3"/><path d="M9 6V4a3 3 0 0 1 6 0v2M5 13h14M10 13v3h4v-3"/><path d="M3 11v7m18-7v7"/>',
    phone: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M11 18h2"/>',
    inbox: '<path d="M20 11.5a7 7 0 0 1-7 7H8l-4 2v-7a7 7 0 0 1 7-7h2a7 7 0 0 1 7 5Z"/><path d="M9 12h6"/>',
    missions: '<rect x="5" y="6" width="14" height="14" rx="2"/><path d="M9 6V4h6v2m-6 6h6m-6 4h4"/>',
    arrow: '<path d="m9 6 6 6-6 6"/>',
    close: '<path d="m7 7 10 10M17 7 7 17"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    showroom: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M8 8V5h8v3M3 12h18M11 12v3h2v-3"/>',
    home: '<path d="m3 11 9-7 9 7M5.5 9v11h13V9M10 20v-6h4v6"/>',
    search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/>',
    heart: '<path d="M12 20 4.7 13a4.5 4.5 0 0 1 6.4-6.4l.9.9.9-.9a4.5 4.5 0 0 1 6.4 6.4Z"/>',
    back: '<path d="m14 6-6 6 6 6"/>',
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = icons[name]; // Only fixed, authored SVG.
    return svg;
  }
  const pill = button("dockside-sms-pill", "");
  pill.append(icon("phone"), el("span", "", ui("Phone")), el("kbd", "", "P"));
  pill.hidden = true;
  pill.setAttribute("aria-expanded", "false");
  pill.setAttribute("aria-controls", "vice-key-phone");
  const replay = button("dockside-sms-pill dockside-replay-pill", t("dockside.replay"));
  replay.hidden = true;
  const panel = el("section", "dockside-phone");
  panel.id = "vice-key-phone";
  panel.hidden = true;
  panel.setAttribute("aria-label", ui("Phone"));
  if (noticeDock) {
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
  }
  panel.innerHTML = '<div class="dockside-screen"><div class="dockside-status"><span>VICE MOBILE</span><i class="dockside-notch"></i><span>● LTE</span></div><header class="dockside-top"><div class="dockside-heading"><h2></h2></div></header><nav class="dockside-tabs" aria-label="Phone apps"></nav><div class="dockside-body"></div></div>';
  const header = panel.querySelector("header");
  const title = header.querySelector("h2");
  const tabs = panel.querySelector("nav");
  const body = panel.querySelector(".dockside-body");
  const exit = button("dockside-icon-button", "");
  exit.setAttribute("aria-label", ui("Close phone"));
  exit.append(icon("close"));
  const appsBack = button("dockside-apps-back", "");
  appsBack.append(icon("back"), el("span", "", ui("Apps")));
  appsBack.setAttribute("aria-label", ui("Back to apps"));
  appsBack.onclick = () => goHome("apps", true);
  header.prepend(appsBack);
  header.append(exit);
  tabs.setAttribute("aria-label", ui("Phone apps"));
  const inboxTab = button("", ui("Messages")), missionsTab = button("", ui("Missions"));
  inboxTab.prepend(icon("inbox")); missionsTab.prepend(icon("missions"));
  const taxiTab = button("", ui("Taxi Jobs"));
  taxiTab.prepend(icon("taxi"));
  taxiTab.hidden = true;
  const homesTab = button("", ui("Homes"));
  homesTab.prepend(icon("home"));
  const showroomTab = button("dockside-showroom-link", ui("Showroom"));
  showroomTab.prepend(icon("showroom"));
  showroomTab.hidden = !isFeatureEnabled("externalStore");
  showroomTab.onclick = () => {
    if (!isFeatureEnabled("externalStore")) return;
    const url = new URL("/showroom.html", location.origin);
    url.searchParams.set("lang", locale);
    url.searchParams.set("from", "game");
    url.hash="christmas";
    gamePage().open(url.href, "_blank", "noopener,noreferrer");
  };
  const cameraTab=button("", ui("Camera"));cameraTab.prepend(icon("camera"));
  cameraTab.hidden=!onCamera;cameraTab.onclick=()=>{close();onCamera?.();};
  const bagTab=button("", ui("Bag"));bagTab.prepend(icon("bag"));
  bagTab.hidden=!onBag;bagTab.onclick=()=>{close();onBag?.();};
  const galleryTab=button("", ui("Gallery"));galleryTab.prepend(icon("gallery"));
  galleryTab.hidden=!photoStore;
  const gallery=photoStore?createPhotoGallery({store:photoStore,el,button,ui,itemName:collectingItemName}):null;
  let galleryMounted=false;
  tabs.append(inboxTab, missionsTab, bagTab, taxiTab, homesTab, cameraTab, galleryTab, showroomTab);
  let realEstate, waifuApp, waifuTarget=null, waifuMounted=false, wantWaifu=false, waifuAlertTimer;
  let companionContacts=[];
  // Home invitations use gameplay contacts, not mission readiness or AI texting.
  const hasWaifus=()=>Boolean(onInviteHome) || companionContacts.length>0 || waifuApp?.status?.enabled;
  let waifuAlertNpc=null, pendingWaifuNpc=null, waifuUnread=false;
  const waifuAlert=button("waifu-toast","");
  waifuAlert.hidden=true;
  waifuAlert.onclick=()=>{
    waifuAlert.hidden=true;
    hudDirector?.dismissToast("waifu-alert");
    openWaifus(waifuAlertNpc);
  };
  (noticeDock ?? document.body).append(waifuAlert);
  const mobilePhone = document.getElementById("mobilePhone");
  if (mobilePhone) {
    mobilePhone.textContent = ui("Phone");
    mobilePhone.setAttribute("aria-label", ui("Phone"));
    mobilePhone.setAttribute("aria-controls", panel.id);
    mobilePhone.setAttribute("aria-expanded", "false");
  }
  document.body.append(pill, replay, panel);
  if (waifuOptions) waifuApp=createWaifuApp({...waifuOptions,el,button,onInviteHome,homeInviteProblem,
    onOpenNotification(npc) {
      wantWaifu=true;
      pendingWaifuNpc=typeof npc==="string" && npc.length<=240 ? npc : null;
    },
    onStatus(before,after) {
      const unread=Boolean(after.threads?.some(t=>t.unread&&!t.muted));
      mobilePhone?.classList.toggle("waifu-unread",unread);
      const changed=waifuUnread!==unread || before?.enabled!==after.enabled;
      waifuUnread=unread;
      if (before?.enabled!==after.enabled) waifuOptions.onAvailability?.();
      if (changed && (tab==="inbox" || tab==="waifus")) {key="";render();}
    },
    onAlert(npc,message) {
      if (!canUse() || dialogueOpen() || !waifuOptions.canAlert() || stage!=="closed" || document.hidden) return;
      waifuAlertNpc=npc;waifuAlert.textContent=message;
      if (hudDirector) {
        hudDirector.enqueueToast({
          id: "waifu-alert",
          priority: TOAST_PRIORITY.AMBIENT,
          durationMs: 4000,
          requeueOnInterrupt: false,
          isValid: () => Boolean(waifuOptions.canAlert() && canUse() && !dialogueOpen() && stage === "closed" && !document.hidden),
          show: () => { waifuAlert.hidden = false; },
          hide: () => { waifuAlert.hidden = true; },
        });
      } else {
        waifuAlert.hidden=false;
        clearTimeout(waifuAlertTimer);
        waifuAlertTimer=setTimeout(()=>{waifuAlert.hidden=true;},4000);
      }
    },
  });

  window.addEventListener("turbo-language-change", (event) => {
    locale = event.detail.language;
    pill.querySelector("span").textContent = ui("Phone");
    panel.setAttribute("aria-label", ui("Phone"));
    exit.setAttribute("aria-label", ui("Close phone"));
    labelReceiptDismiss();
    tabs.setAttribute("aria-label", ui("Phone apps"));
    inboxTab.lastChild.textContent = ui("Messages");
    missionsTab.lastChild.textContent = ui("Missions");
    taxiTab.lastChild.textContent = ui("Taxi Jobs");
    appsBack.querySelector("span").textContent = ui("Apps");
    appsBack.setAttribute("aria-label", ui("Back to apps"));
    homesTab.lastChild.textContent = ui("Homes");
    showroomTab.lastChild.textContent = ui("Showroom");
    cameraTab.lastChild.textContent = ui("Camera");
    bagTab.lastChild.textContent = ui("Bag");
    galleryTab.lastChild.textContent = ui("Gallery");
    if(galleryMounted){gallery.unmount();galleryMounted=false;}
    if (mobilePhone) {
      mobilePhone.textContent = ui("Phone");
      mobilePhone.setAttribute("aria-label", ui("Phone"));
    }
    realEstate?.setLanguage(locale);
    waifuApp?.setLanguage(locale);
    key = "";
    render();
  });

  let state = null, stage = "closed", tab = "apps", selected = null, incoming = null;
  let key = "", latestReceiptId, receiptTimer, submitting = null, lastError = "";
  let delayedOfferSound = null;
  let phonePending=null,phoneTimer=null;
  const messages = new Map();
  let seen = new Set();
  try { seen = new Set((sessionStorage.getItem(storageKey) || "").split("|").filter(Boolean)); } catch {}
  const catalog = () => state?.catalog || [];
  const currentOffer = () => state?.offer;
  const offerCanNotify = (offer) => canPresentMissionOffer() ||
    (state?.run?.missionId === offer.missionId && ["failed", "abandoned"].includes(state.run.status));
  const card = (id) => catalog().find((item) => item.id === id);
  function writeSeen(id) {
    if (!id) return;
    if (delayedOfferSound === id) delayedOfferSound = null;
    seen.add(id);
    try { sessionStorage.setItem(storageKey, [...seen].slice(-60).join("|")); } catch {}
  }
  function status(entry) {
    if (state?.run?.missionId === entry.id && state.run.status === "active") return "active";
    if (entry.rewardPending) return "reward_pending";
    if (entry.completed) return "completed";
    if (entry.blocked) return "locked";
    if (state?.run?.missionId === entry.id && ["failed", "abandoned"].includes(state.run.status)) return state.run.status;
    if (state?.run?.status === "active") return "busy";
    return "available";
  }
  function contactPortrait(contact) {
    if (contact?.portrait) return contact.portrait;
    const presetId = contact?.bodyPreset ?? contact?.presetId;
    if (!presetId) return null;
    try { return (getPortrait ?? waifuOptions?.getPortrait)?.(presetId) ?? null; }
    catch { return null; }
  }
  function portrait(name, src) {
    const wrap = el("span", "dockside-avatar");
    if (src) {
      const img = el("img", "");
      img.alt = "";
      img.src = src;
      img.addEventListener("error", () => { wrap.textContent = (name?.[0] || "V").toUpperCase(); }, { once: true });
      wrap.append(img);
    } else wrap.textContent = (name?.[0] || "V").toUpperCase();
    return wrap;
  }
  function row(name, summary, meta, src, click, unread = false) {
    const control = button("dockside-list-row", "");
    const captions = el("span", "dockside-row-copy");
    captions.append(el("strong", "", name), el("small", "", summary));
    control.append(portrait(name, src), captions);
    if (meta) control.append(el("span", "dockside-row-meta" + (unread ? " is-unread" : ""), meta));
    control.append(icon("arrow"));
    control.onclick = click;
    return control;
  }
  function confirmMenu() {
    if (!canUse() || stage === "closed") return;
    if (stage === "incoming") return readIncoming();
    const target = stage === "detail" ? body.querySelector(".dockside-actions .is-primary")
      : document.activeElement?.closest(".dockside-list-row, [data-home-invite]");
    if (target && body.contains(target) && !target.disabled) target.click();
  }
  function addActions(...buttons) {
    const actions = el("div", "dockside-actions");
    actions.append(...buttons);
    body.append(actions);
  }
  function change(next, { focus = false } = {}) {
    const priorFocus = document.activeElement;
    stage = next;
    key = "";
    lastError = "";
    panel.dataset.stage = stage;
    panel.hidden = stage === "closed";
    hudDirector?.setLock("phone", HUD_TIER.PHONE, stage !== "closed");
    pill.setAttribute("aria-expanded", String(!panel.hidden));
    mobilePhone?.setAttribute("aria-expanded", String(!panel.hidden));
    if (panel.hidden) {
      if(galleryMounted){gallery.unmount();galleryMounted=false;}
      if (panel.dataset.app === "homes") realEstate?.unmount();
      if (waifuMounted) {waifuMounted=false;waifuApp?.unmount();}
      if (panel.contains(priorFocus)) document.getElementById("gameCanvas")?.focus({ preventScroll: true });
      return;
    }
    render();
    if (focus) ((tab === "apps" ? tabs : body).querySelector("button:not([disabled]):not([hidden])") || exit).focus({ preventScroll: true });
  }
  function close() {
    if (stage === "incoming") writeSeen(incoming);
    incoming = null;
    change("closed");
    updatePill();
  }
  // Dialogue-forced close: an unanswered offer stays unseen so it pops
  // again after the conversation instead of being silently swallowed.
  function closeForDialogue() {
    incoming = null;
    receipt.hidden = true;
    clearTimeout(receiptTimer);
    change("closed");
    updatePill();
  }
  function goHome(next = tab, focus = false) {
    tab = next;
    selected = null;
    change("menu", { focus });
  }
  // An open NPC dialogue owns the screen (Thiago, 2026-12-22): the phone
  // never opens or pops over it. Incoming offers/texts wait silently and
  // surface once the dialogue closes (refreshAvailability runs per frame).
  const dialogueOpen = () => document.body.classList.contains("npc-dialogue-open");
  function show() {
    if (!canUse() || dialogueOpen() || stage !== "closed") return;
    goHome(tab, [pill, mobilePhone].includes(document.activeElement));
  }
  function openProperty(id) {
    if (!propertyService || !canUse() || dialogueOpen()) return false;
    goHome("homes", true);
    return realEstate?.showAddress(id) ?? false;
  }
  function openWaifus(npc=null) {
    if ((!hasWaifus() && (!waifuApp || waifuApp.status?.enabled===false)) || !canUse() || dialogueOpen()) return false;
    waifuTarget=typeof npc==="string" && npc.length<=240 ? npc : null;waifuAlert.hidden=true;
    if (waifuMounted) {waifuMounted=false;waifuApp.unmount();}
    goHome("waifus",true);
    return true;
  }
  function openDetail(entry, messageId, focus = true) {
    if (messageId) writeSeen(messageId);
    tab = messageId ? "inbox" : "missions";
    selected = { missionId: entry?.id, messageId };
    change("detail", { focus });
    updatePill();
  }
  const statusLabels = {
    active: "In progress", reward_pending: "Saving payout", completed: "Completed", locked: "Locked",
    failed: "Failed", abandoned: "Dropped", busy: "On a job", available: "Available",
  };
  function accept(offer) {
    if (!offer || offer.id !== currentOffer()?.id || !canUse() || !canAccept() || !action(offer.id)) {
      lastError = canAccept() ? t("dockside.sendFailed") : ui("Get out of the car to accept this mission.");
      key = "";
      render();
      return;
    }
    submitting = offer.missionId;
    writeSeen(offer.id);
    // Accepting a mission closes the phone: the player goes straight to
    // the objective (often an NPC conversation) with a clean screen.
    close();
  }
  function requestMission(verb,entry) {
    if(phonePending||!entry||!canUse())return;
    const requestId=globalThis.crypto?.randomUUID?.()??("phone-"+Date.now()+"-"+Math.random().toString(36).slice(2));
    const offer=currentOffer();
    if(!missionAction(verb,entry.id,{requestId})){
      lastError=t("dockside.sendFailed");key="";render();return;
    }
    phonePending={requestId,missionId:entry.id,verb,offerId:offer?.missionId===entry.id?offer.id:null};
    lastError="";key="";render();
    clearTimeout(phoneTimer);
    phoneTimer=setTimeout(()=>{
      phonePending=null;lastError=t("dockside.sendFailed");key="";render();
    },6000);
  }
  function readIncoming() {
    const offer = currentOffer();
    if (!offer || incoming !== offer.id) return goHome();
    const entry = card(offer.missionId);
    if (!entry) return goHome();
    openDetail(entry, offer.id, false);
    incoming = null;
    accept(offer);
  }
  function refreshTabs() {
    inboxTab.hidden = !state?.ready && !hasWaifus();
    missionsTab.hidden = !state?.ready;
    taxiTab.hidden = !state?.ready || !state.taxiJobs;
  }
  function render() {
    if (stage === "closed") return;
    const launcherOpen = stage === "menu" && tab === "apps";
    tabs.hidden = !launcherOpen;
    body.hidden = launcherOpen;
    appsBack.hidden = launcherOpen || stage === "incoming";
    refreshTabs();
    if (launcherOpen) {
      if (galleryMounted) { gallery.unmount(); galleryMounted = false; }
      realEstate?.unmount();
      if (waifuMounted) { waifuMounted = false; waifuApp?.unmount(); }
      panel.dataset.app = "apps";
      title.textContent = ui("Apps");
      key = "";
      body.replaceChildren();
      for (const app of tabs.children) app.removeAttribute("aria-pressed");
      return;
    }
    const galleryOpen=stage==="menu" && tab==="gallery" && gallery;
    galleryTab.setAttribute("aria-pressed",String(Boolean(galleryOpen)));
    if(!galleryOpen&&galleryMounted){gallery.unmount();galleryMounted=false;key="";}
    if(galleryOpen){
      realEstate?.unmount();
      if(waifuMounted){waifuMounted=false;waifuApp?.unmount();}
      panel.dataset.app="gallery";title.textContent=ui("Gallery");
      refreshTabs();
      for(const other of [inboxTab,missionsTab,taxiTab,homesTab])other.setAttribute("aria-pressed","false");
      if(!galleryMounted){galleryMounted=true;key="";body.scrollTo(0,0);gallery.mount(body);}
      return;
    }
    const homesOpen = stage === "menu" && tab === "homes";
    // Mission updates can arrive while the player types or scrolls.
    if (homesOpen && body.querySelector(".vice-homes")) {

      refreshTabs();
      return;
    }
    const waifusOpen=stage==="menu" && tab==="waifus";
    if (waifusOpen) {
      const textEnabled=waifuApp?.status?.enabled;
      const waifuTitle=waifuText(locale,textEnabled?"inbox":"savedContacts");
      if (waifuMounted && textEnabled) {title.textContent=waifuTitle;refreshTabs();return;}
      if (waifuMounted) {waifuMounted=false;waifuApp?.unmount();}
      realEstate?.unmount();
      panel.dataset.app="waifus";title.textContent=waifuTitle;
      refreshTabs();inboxTab.setAttribute("aria-pressed","true");
      missionsTab.setAttribute("aria-pressed","false");taxiTab.setAttribute("aria-pressed","false");homesTab.setAttribute("aria-pressed","false");
      if (textEnabled) {
        body.scrollTo(0,0);waifuMounted=true;waifuApp.mount(body,waifuTarget);
      } else {
        // Gameplay contacts come from NPC_STATE, even in solo and when AI
        // texting is off or its separate endpoint is still loading.
        const list=el("div","dockside-list");
        const needHome=companionContacts.length && homeInviteProblem?.(companionContacts[0])==="home_not_owner";
        for (const contact of companionContacts) {
          const card=el("div","dockside-from");
          const hearts=Math.min(5,Math.max(0,Math.round(Number(contact.hearts)||0)));
          const details=el("div","");
          const rating=el("small","","♥".repeat(hearts)+"♡".repeat(5-hearts));
          rating.setAttribute("aria-label",waifuText(locale,"hearts",{n:hearts}));
          details.append(el("strong","",contact.name),rating);
          card.append(portrait(contact.name,contactPortrait(contact)),details);
          if(onInviteHome){
            const invite=button("dockside-btn",homeGuestText("invite",locale));
            const blocked=homeInviteProblem?.(contact);
            invite.disabled=Boolean(blocked);
            invite.dataset.homeInvite="";
            invite.onclick=()=>onInviteHome(contact.id);
            if(blocked && !needHome)details.append(el("small","",homeGuestText(blocked,locale)));
            card.append(invite);
          }
          list.append(card);
        }
        body.replaceChildren(el("p","dockside-note",companionContacts.length ? waifuText(locale,"savedOnly") : homeGuestText("home_empty_contacts",locale)));
        if(needHome)body.append(el("p","dockside-note",homeGuestText("home_not_owner",locale)));
        body.append(list);
      }
      return;
    }
    if (waifuMounted) {waifuMounted=false;waifuApp?.unmount();}
    realEstate?.unmount();
    panel.dataset.app = homesOpen ? "homes" : "";
    const offer = currentOffer();
    const message = messages.get(stage === "incoming" ? incoming : selected?.messageId);
    const entry = card(stage === "incoming" ? message?.missionId : selected?.missionId) || message?.entry;
    const run = state?.run;
    const signature = JSON.stringify([stage, tab, state?.taxiJobs, selected, incoming, entry, offer, run?.missionId, run?.status, run?.failureReason,
      run?.objective?.label, lastError, submitting, phonePending?.requestId, catalog(), [...messages.keys()], [...seen]]);
    if (key === signature) return;
    key = signature;
    body.replaceChildren();
    body.scrollTo(0, 0);
    inboxTab.setAttribute("aria-pressed", String(tab === "inbox"));
    missionsTab.setAttribute("aria-pressed", String(tab === "missions"));
    taxiTab.setAttribute("aria-pressed", String(tab === "taxi"));
    homesTab.setAttribute("aria-pressed", String(homesOpen));
    refreshTabs();
    if (stage === "incoming" || stage === "detail") {
      const from = message?.sender || entry?.giver?.name || "Vice Mobile";
      const name = message?.text ? from : entry?.title || from;
      const image = message?.portrait || entry?.giver?.portrait;

      title.textContent = stage === "incoming" ? ui("Incoming") : message ? from : name;
      const fromRow = el("div", "dockside-from");
      const profile = el("div", "");
      profile.append(el("strong", "", stage === "incoming" ? from : name),
        el("small", "", stage === "incoming" ? name : message ? ui("Text message") : ui(statusLabels[status(entry)])));
      fromRow.append(portrait(from, image), profile);
      body.append(fromRow);
      const copy = el("div", "dockside-thread");
      copy.append(el("span", "", stage === "incoming" ? entry?.preview || entry?.briefing || t("phone.preview")
        : message?.text || entry?.blocked || entry?.briefing || ""));
      body.append(copy);
      if (stage === "incoming") {
        const read = button("is-primary", ui(noticeDock ? "Accept" : "Accept · E"));
        read.onclick = readIncoming;
        const ignore = button("", ui(noticeDock ? "Ignore" : "Ignore · Esc"));
        ignore.onclick = close;
        addActions(read, ignore);
        return;
      }
      const note = el("p", "dockside-note", lastError || (phonePending&&phonePending.missionId===entry?.id?ui("Starting mission…"):null) || (entry && ({
        active: run?.objective?.label || t("phone.accepted"),
        failed: entry.id === DOCKSIDE_MISSION && run?.failureReason === "timeout"
          ? t("dockside.timeout") : missionFailureText(run?.failureReason),
        reward_pending: t("dockside.pending"),
        completed: entry.noPayout || !entry.rewardCash ? ui("Completed") : t("dockside.paid", { cash: "$" + entry.rewardCash }),
      }[status(entry)])) || (submitting === entry?.id ? ui("Starting mission…") : ""));
      note.setAttribute("role", "status");
      if (!lastError && entry && status(entry)==="completed") note.classList.add("is-mission-complete");
      body.append(note);
      const back = button("", ui(tab === "inbox" ? "Messages" : tab === "taxi" ? "Taxi Jobs" : "Missions"));
      back.prepend(icon("back"));
      back.onclick = () => goHome(tab, true);
      if (message?.app === "taxi" && state?.taxiJobs) {
        const openJobs = button("is-primary", ui("Taxi Jobs"));
        openJobs.onclick = () => goHome("taxi", true);
        addActions(openJobs, back);
      } else if (entry && !entry.story && status(entry)==="active") {
        const resume=button("is-primary is-mission-action",ui("Resume mission"));
        const restart=button("is-mission-action",ui("Restart from beginning"));
        resume.disabled=restart.disabled=!!phonePending;
        resume.onclick=()=>requestMission("phone_resume",entry);
        restart.onclick=()=>requestMission("phone_restart",entry);
        addActions(resume,restart,back);
      } else if (entry && !entry.story && !entry.blocked && ["available", "failed", "abandoned"].includes(status(entry))) {
        const failed=["failed","abandoned"].includes(status(entry));
        const play=button("is-primary is-mission-action",ui(failed?"Try again":entry.taxiJob?"Start fare":"Start mission"));
        play.disabled=submitting===entry.id||!!phonePending;
        play.onclick=()=>requestMission(failed?"phone_restart":"phone_start",entry);
        addActions(play,back);
      } else if (entry && !entry.story && status(entry) === "completed" && !entry.firstClearOnly && !beforeReplay) {
        const play = button("is-primary is-mission-action", ui("Replay mission"));
        play.disabled=!!phonePending;
        play.onclick = () => requestMission("phone_start",entry);
        addActions(play, back);
      } else addActions(back);
      if (missionResetLabel && tab === "missions" && entry && !entry.story && !entry.blocked && !entry.rewardPending) {
        const reset = button("is-mission-action", missionResetLabel);
        reset.disabled = !!phonePending;
        reset.onclick = () => {
          if (run?.status === "active" &&
              !window.confirm("Replace your current run with a playtest of " + entry.title + " from the beginning? Progress won't be saved.")) return;
          requestMission("phone_reset", entry);
        };
        addActions(reset);
      }
      return;
    }
    if (homesOpen) {

      title.textContent = "Vice Homes";
      realEstate ??= createRealEstateApp({ locale, profileId, el, button, icon, propertyService });
      realEstate.mount(body);
      return;
    }

    title.textContent = ui(tab === "inbox" ? "Messages" : tab === "taxi" ? "Taxi Jobs" : "Missions");
    const items = tab === "inbox" ? [...messages.values()].reverse()
      : sortMissionsForList(catalog().filter((item) => !!item.taxiJob === (tab === "taxi")), run);
    const caption = el("p", "dockside-list-caption", ui(tab === "inbox" ? "INBOX" : tab === "taxi" ? "TAXI DISPATCH" : "MISSION LOG"));
    body.append(caption);
    if (tab==="inbox" && hasWaifus()) {
      const unread=waifuApp?.status?.threads?.some(t=>t.unread&&!t.muted);
      body.append(row(waifuText(locale,"waifus"),waifuText(locale,waifuApp?.status?.enabled?"inbox":"savedContacts"),unread?waifuText(locale,"new"):"",null,()=>openWaifus(),unread));
    }
    if (tab === "taxi" && state?.taxiJobs) {
      body.append(el("div", "dockside-thread", ui(state.taxiJobs.onShift ? "On shift" : "Off shift")));
      if (state.taxiJobs.onShift) {
        body.append(el("p", "dockside-list-caption", ui("Your assigned cab stays with you between fares. End your shift to return it.")));
        const endShift = button("", ui("End shift"));
        endShift.disabled = ["active", "reward_pending"].includes(run?.status);
        endShift.onclick = () => canUse() && missionAction("end_shift", "");
        addActions(endShift);
      }
    }
    if (!items.length) {
      body.append(el("div", "dockside-empty", ui(tab === "inbox" ? "No messages yet." : "No missions available right now.")));
      return;
    }
    const list = el("div", "dockside-list");
    for (const item of items) {
      if (tab !== "inbox") {
        const missionStatus=status(item);
        const itemRow=row(item.title, item.giver?.name || "Vice Key", ui(statusLabels[missionStatus]),
          item.giver?.portrait, () => openDetail(item));
        itemRow.dataset.missionStatus=missionStatus;
        list.append(itemRow);
      } else {
        const m = card(item.missionId) || item.entry;
        const unread = !seen.has(item.id);
        list.append(row(item.sender || m?.giver?.name || "Vice Mobile", item.text || m?.preview || m?.title || "",
          unread ? ui("NEW") : "", item.portrait || m?.giver?.portrait, () => openDetail(m, item.id), unread));
      }
    }
    body.append(list);
  }

  // The brief SMS handset stays non-modal. Only its collapse control is
  // interactive, and dismissing it never removes the thread from Messages.
  const receipt = el("section", "dockside-phone dockside-respray-sms");
  receipt.dataset.stage = "incoming";
  receipt.hidden = true;
  receipt.setAttribute("role", "status");
  const receiptScreen = el("div", "dockside-screen");
  const receiptHeader = el("div", "dockside-status");
  const receiptHeaderText = el("span", "dockside-receipt-header-label", "VICE MOBILE · MESSAGE");
  const receiptDismiss = button("dockside-receipt-dismiss", "");
  receiptDismiss.append(el("kbd", "", "Esc"), icon("down"));
  function labelReceiptDismiss() {
    const label = ui("Hide message");
    receiptDismiss.title = label;
    receiptDismiss.setAttribute("aria-label", label);
  }
  labelReceiptDismiss();
  receiptHeader.append(receiptHeaderText, receiptDismiss);
  const receiptBody = el("div", "dockside-body");
  const receiptFrom = el("div", "dockside-from");
  const receiptAvatar = el("span", "dockside-receipt-avatar");
  const receiptName = el("strong", "dockside-receipt-name");
  receiptFrom.append(receiptAvatar, receiptName);
  const receiptCopy = el("div", "dockside-thread");
  receiptBody.append(receiptFrom, receiptCopy);
  receiptScreen.append(receiptHeader, receiptBody);
  receipt.append(receiptScreen);
  (noticeDock ?? document.body).append(receipt);
  let activeReceiptToastId = null;
  function dismissReceipt() {
    if (receipt.hidden) return false;
    clearTimeout(receiptTimer);
    if (activeReceiptToastId) hudDirector?.dismissToast(activeReceiptToastId);
    activeReceiptToastId = null;
    receipt.hidden = true;
    if (document.activeElement === receiptDismiss) receiptDismiss.blur();
    return true;
  }
  receiptDismiss.addEventListener("click", dismissReceipt);
  function showReceipt(sender, text, { avatar = null, toastId = "sms:receipt", dedupeKey = null, priority = TOAST_PRIORITY.AMBIENT, durationMs = 6500, header = "VICE MOBILE · MESSAGE" } = {}) {
    const populate = () => {
      receiptHeaderText.textContent = header;
      receiptAvatar.replaceChildren(portrait(sender, avatar));
      receiptName.textContent = sender;
      receiptCopy.textContent = text;
    };
    if (hudDirector) {
      hudDirector.enqueueToast({
        id: toastId,
        dedupeKey: dedupeKey ?? toastId,
        priority,
        durationMs,
        show: () => {
          activeReceiptToastId = toastId;
          populate();
          receipt.hidden = false;
        },
        hide: () => {
          if (activeReceiptToastId === toastId) {
            receipt.hidden = true;
            activeReceiptToastId = null;
          }
        },
      });
      return;
    }
    clearTimeout(receiptTimer);
    populate();
    receipt.hidden = false;
    receiptTimer = setTimeout(() => { receipt.hidden = true; }, durationMs);
  }
  function receiveText(message, { silent = false } = {}) {
    if (!message?.id || !message.text || message.id === latestReceiptId || messages.has(message.id)) return;
    latestReceiptId = message.id;
    const sender = message.sender || "Travis";
    const isSilent = Boolean(silent || message.historical);
    messages.set(message.id, { ...message, sender });
    if (isSilent) {
      seen.add(message.id);
    } else if (!seen.has(message.id)) {
      onNewMessage?.();
      // Historical/reloaded SMS stay silent; live SMS queue through the HUD Director.
      if (hudDirector || (stage === "closed" && !dialogueOpen())) {
        showReceipt(sender, message.text, {
          avatar: message.portrait || null,
          toastId: "sms:" + message.id,
          priority: TOAST_PRIORITY.AMBIENT,
          durationMs: 7000,
        });
      }
    }
    if (stage === "detail" && selected?.messageId === message.id) writeSeen(message.id);
    updatePill();
    render();
  }
  let lastMissionTipKey = "";
  function receiveMissionUpdate({ missionId, sender, portrait: avatar, title: missionTitle, text, requirement = "", key: tipKey = "", silent = false } = {}) {
    if (!missionId || !text) return;
    const fullText = requirement ? `${text} · ${requirement}` : text;
    const dedupe = tipKey || `${missionId}:${fullText}`;
    if (dedupe === lastMissionTipKey) return;
    lastMissionTipKey = dedupe;
    const msgId = `mission-tip:${missionId}`;
    const from = sender || missionTitle || "Vice Mobile";
    messages.set(msgId, {
      id: msgId,
      missionId,
      sender: from,
      portrait: avatar || null,
      text: fullText,
    });
    // Keep the inbox clean: mission tips update in place without faking unread spam.
    seen.add(msgId);
    if (silent) hudDirector?.dismissToast(msgId);
    if (!silent) {
      showReceipt(from, fullText, {
        avatar: avatar || null,
        toastId: msgId,
        dedupeKey: msgId,
        priority: TOAST_PRIORITY.OBJECTIVE,
        durationMs: 5500,
        header: missionTitle ? `VICE MOBILE · ${missionTitle.toUpperCase()}` : "VICE MOBILE · MISSION",
      });
    }
    render();
  }
  function updatePill() {
    // Pill stays hidden (Thiago, 2026-12-19): it overlapped the weapon HUD
    // and isn't needed — the phone opens with P, and incoming texts still
    // pop up on their own. Element kept so aria/focus wiring stays intact.
    pill.hidden = true;
    pill.classList.toggle("has-sms", [...messages.keys()].some((id) => !seen.has(id)));
  }
  async function replayPlaytest() {
    if (replay.disabled || !beforeReplay) return;
    replay.disabled = true;
    try {
      await loadDocksideProfile({ fresh: true });
      sessionStorage.removeItem(storageKey);
      await beforeReplay();
      const next = new URL("./game.html", location.href);
      next.searchParams.set("playtest", "dockside");
      gamePage().location.replace(next.href);
    } catch {
      replay.disabled = false;
      if (stage === "closed") show();
      lastError = t("dockside.sendFailed");
      render();
    }
  }
  function refreshAvailability() {
    if (!waifuAlert.hidden && (!waifuOptions?.canAlert() || !canUse() || dialogueOpen())) waifuAlert.hidden=true;
    if (wantWaifu && waifuApp?.status) {
      if (!waifuApp.status.enabled) wantWaifu=false;
      else if (waifuOptions?.canAlert() && openWaifus(pendingWaifuNpc)) {wantWaifu=false;pendingWaifuNpc=null;return;}
    }
    const offer = currentOffer();
    const canPopPhone = hudDirector ? hudDirector.canPresent(HUD_TIER.PHONE) : !dialogueOpen();
    if (state?.ready && offer && messages.has(offer.id) && !seen.has(offer.id)
        && stage === "closed" && canUse() && canAccept() && canPopPhone && offerCanNotify(offer)) {
      receipt.hidden = true;
      incoming = offer.id;
      change("incoming");
      if (delayedOfferSound === offer.id) {
        delayedOfferSound = null;
        onNewMessage?.();
      }
    }
  }
  pill.onclick = () => stage === "closed" ? show() : close();
  exit.onclick = close;
  if (mobilePhone) mobilePhone.onclick = () => stage === "closed" ? show() : close();
  if (waifuApp) {
    waifuApp.setLanguage(locale);
    waifuApp.init();
    wantWaifu=new URLSearchParams(location.search).get("waifu")==="1";
    if (wantWaifu) try {
      pendingWaifuNpc=sessionStorage.getItem("tv-waifu-target");
      sessionStorage.removeItem("tv-waifu-target");
    } catch {}
    const nativeNpc=consumeNativePendingWaifuNpc();
    if (nativeNpc) {
      wantWaifu=true;pendingWaifuNpc=nativeNpc;
    }
    window.addEventListener("turbovice:waifu-open",event=>{
      const npc=event?.detail?.npc;
      wantWaifu=true;
      pendingWaifuNpc=typeof npc==="string" && npc.length<=240 ? npc : null;
    });
    navigator.serviceWorker?.addEventListener("message",event=>{
      if (event.origin===location.origin && event.data?.type==="turbovice-waifu-open") {
        wantWaifu=true;pendingWaifuNpc=event.data.npc;
      }
    });
  }
  galleryTab.onclick = () => goHome("gallery",true);
  homesTab.onclick = () => goHome("homes");
  replay.onclick = replayPlaytest;
  taxiTab.onclick = () => goHome("taxi");
  inboxTab.onclick = () => goHome("inbox", true);
  missionsTab.onclick = () => goHome("missions", true);
  const heldPhoneKeys = new Set();
  const isTextInput = (target) => target instanceof HTMLElement &&
    (target.isContentEditable || target.closest("input, textarea, select, [role=textbox]"));
  const ownKey = (event, key) => {
    heldPhoneKeys.add(key);
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (event.repeat && heldPhoneKeys.has(key)) return ownKey(event, key);
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (key === "escape" && stage === "menu" && tab === "homes" && realEstate?.backToListings()) {
      ownKey(event, key);
      return;
    }
    if (isTextInput(event.target)) return;
    if (key === "escape" && stage === "closed" && !receipt.hidden) {
      ownKey(event, key);
      if (!event.repeat) dismissReceipt();
      return;
    }
    const target = event.target;
    if ((key === "enter" || key === " ") && target instanceof HTMLButtonElement &&
        (panel.contains(target) || target === pill || target === replay || target === mobilePhone || target === receiptDismiss)) {
      ownKey(event, key);
      if (!event.repeat) target.click();
      return;
    }
    if (stage === "closed") {
      if (key !== "p" || !canUse()) return;
      ownKey(event, key);
      if (!event.repeat) show();
    } else if (key === "p" && canUse()) {
      ownKey(event, key);
      if (!event.repeat) close();
    }
    // Movement, F, pointer input and unowned keys still go straight to gameplay.
  }, true);
  window.addEventListener("keyup", (event) => {
    if (heldPhoneKeys.delete(event.key.toLowerCase())) event.stopImmediatePropagation();
  }, true);
  window.addEventListener("blur", () => heldPhoneKeys.clear());
  return {
    show, close, closeForDialogue, confirmMenu, openWaifus, openProperty,
    get waifusEnabled() { return Boolean(waifuApp?.status?.enabled); },
    setCompanionContacts(contacts) {
      companionContacts=contacts;
      waifuApp?.setContacts(contacts);
      if (tab==="inbox" || tab==="waifus") {key="";render();}
    },
    refreshHomeInvite() {
      if(stage==="menu" && tab==="waifus"){
        if(waifuMounted)waifuApp?.refreshHomeInvite();
        else render();
      }
    },
    refreshWaifuContacts:()=>waifuApp?.refreshContacts(),
    refreshProperties: () => realEstate?.refreshStatus(),
    get isOpen() { return stage !== "closed"; },
    receiveText,
    receiveMissionUpdate,
    refreshAvailability,
    resetPlaytest() {
      close();
      messages.clear();
      lastMissionTipKey = "";
      submitting = null;phonePending=null;clearTimeout(phoneTimer);
      clearTimeout(receiptTimer);
      receipt.hidden = true;
      latestReceiptId = null;
      delayedOfferSound = null;
    },
    update(next) {
      const previous = state;
      state = next;
      if (!state?.ready && previous?.ready && tab !== "homes" && tab !== "waifus" && tab !== "gallery") close();
      if (tab === "taxi" && !state?.taxiJobs) {
        if (stage === "closed") tab = "missions";
        else goHome(state?.ready ? "missions" : "homes");
      }
      for (const entry of catalog()) {
        // Rehydrate seen offers after reconnect from the live localized catalog.
        for (const id of seen) {
          if (id.split(":")[1] === entry.id && !messages.has(id)) messages.set(id, { id, missionId: entry.id, entry });
        }
      }
      const offer = currentOffer();
      const entry = card(offer?.missionId);
      if (offer && entry) {
        const isNew = !seen.has(offer.id) && !messages.has(offer.id);
        messages.set(offer.id, { ...offer, entry });
        if (delayedOfferSound !== offer.id) delayedOfferSound = null;
        if (isNew) {
          if (offerCanNotify(offer)) onNewMessage?.();
          else delayedOfferSound = offer.id;
        }
      }
      if (submitting && (state?.run?.missionId === submitting || previous?.offer?.id !== offer?.id)) submitting = null;
      const result=state?.phoneResult;
      if(phonePending&&result?.requestId===phonePending.requestId){
        const request=phonePending;phonePending=null;clearTimeout(phoneTimer);
        if(result.ok&&result.missionId===request.missionId&&state.run?.missionId===request.missionId&&state.run.status==="active"){
          writeSeen(request.offerId);
          onMissionNavigate?.(state);
          close();
        }else{
          lastError=result.code==="EXIT_BUILDING"?"Exit the building first.":result.code==="ANOTHER_MISSION"?ui("Finish or abandon the current mission first."):ui("Mission unavailable.");
          key="";
        }
      }
      // A failed/abandoned run re-offers the same mission under the same
      // offer id the player already read once. Un-see it so the retry
      // text pops again instead of silently waiting in the inbox.
      if (offer && previous?.run?.status === "active" &&
          ["failed", "abandoned"].includes(state?.run?.status) &&
          state.run.missionId === offer.missionId && seen.delete(offer.id)) {
        try { sessionStorage.setItem(storageKey, [...seen].slice(-60).join("|")); } catch {}
      }
      if (stage === "incoming" && incoming !== offer?.id) close();
      const terminal = card(state?.run?.missionId);
      replay.textContent = terminal?.firstClearOnly ? ui("Restart story playtest") : t("dockside.replay");
      replay.hidden = !beforeReplay || !state?.ready || state.run?.status !== "succeeded" || Boolean(offer);
      updatePill();
      refreshAvailability();
      render();
    },
  };
}
