import { DOCKSIDE_MISSION, docksideText as t } from "../shared/dockside-playtest.js";
import { missionFailureText } from "./mission-ui.js";
export const DOCKSIDE_SESSION = "tv-dockside-playtest-v1";

export async function loadDocksideProfile({ fresh = false } = {}) {
  const token = fresh ? null : sessionStorage.getItem(DOCKSIDE_SESSION);
  const res = await fetch("/__dockside-playtest", {
    method: "POST",
    headers: token ? { Authorization: "Bearer " + token } : {},
    cache: "no-store",
  });
  if (!res.ok) throw new Error(t("dockside.loadingError"));
  const profile = await res.json();
  sessionStorage.setItem(DOCKSIDE_SESSION, profile.token);
  return profile;
}

export function createDocksidePhone({ action, canUse, beforeReplay, profileId }) {
  const storageKey = "tv-dockside-sms-v1:" + profileId;
  const pill = document.createElement("button");
  pill.type = "button";
  pill.className = "dockside-sms-pill";
  pill.textContent = t("phone.open");
  pill.hidden = true;
  const replay = document.createElement("button");
  replay.type = "button";
  replay.className = "dockside-sms-pill dockside-replay-pill";
  replay.textContent = t("dockside.replay");
  replay.hidden = true;
  const panel = document.createElement("section");
  panel.className = "dockside-phone";
  panel.hidden = true;
  panel.setAttribute("aria-label", t("phone.label"));
  panel.innerHTML = '<div class="dockside-notch"></div><div class="dockside-screen">' +
    '<header class="dockside-top"></header><div class="dockside-from"><img alt=""><div><strong></strong><small></small></div></div>' +
    '<div class="dockside-thread"><strong></strong><p></p><small role="status"></small></div>' +
    '<div class="dockside-actions"><button type="button"></button><button type="button"></button></div></div>';
  document.body.append(pill, replay, panel);
  const q = (sel) => panel.querySelector(sel);
  const avatar = q("img"), sender = q(".dockside-from strong"), label = q(".dockside-from small");
  const thread = q(".dockside-thread"), heading = thread.querySelector("strong"), copy = thread.querySelector("p");
  const note = q('[role="status"]'), [primary, back] = panel.querySelectorAll("button");
  q("header").textContent = t("phone.label");

  let stage = "closed", mission = null, state = null, offered = null, rendered = "", acceptedRequest = false;
  const seen = new Set((sessionStorage.getItem(storageKey) || "").split("|").filter(Boolean));
  // Transaction receipts are ordinary texts, not mission offers. Display
  // the whole message non-modally while the shutter runs, then keep it
  // available for replay without interrupting the next mission offer.
  const receipt = document.createElement("section");
  receipt.className = "dockside-phone dockside-respray-sms";
  receipt.dataset.stage = "incoming";
  receipt.hidden = true;
  receipt.setAttribute("aria-label", "Pay ’n Spray text message");
  const phoneNotch = document.createElement("div");
  phoneNotch.className = "dockside-notch";
  const receiptScreen = document.createElement("div");
  receiptScreen.className = "dockside-screen";
  const receiptHeader = document.createElement("header");
  receiptHeader.className = "dockside-top";
  const receiptBody = document.createElement("div");
  receiptBody.className = "dockside-thread";
  receiptBody.setAttribute("role", "status");
  const receiptCopy = document.createElement("p");
  receiptBody.append(receiptCopy);
  receiptScreen.append(receiptHeader, receiptBody);
  receipt.append(phoneNotch, receiptScreen);
  const receiptPill = document.createElement("button");
  receiptPill.type = "button";
  receiptPill.className = "dockside-sms-pill dockside-respray-pill";
  receiptPill.textContent = "Travis’s text";
  receiptPill.hidden = true;
  document.body.append(receipt, receiptPill);
  let latestReceiptId, receiptTimer;
  function showReceipt() {
    clearTimeout(receiptTimer);
    receipt.hidden = false;
    receiptTimer = setTimeout(() => { receipt.hidden = true; }, 7800);
  }
  receiptPill.onclick = () => {
    if (receipt.hidden) showReceipt();
    else receipt.hidden = true;
  };
  function receiveText(message) {
    if (!message?.id || !message.text || message.id === latestReceiptId) return;
    latestReceiptId = message.id;
    receiptHeader.textContent = `SMS / ${message.sender || "Travis"}`;
    receiptCopy.textContent = message.text;
    receiptPill.hidden = false;
    // A reconnected session should retain the text but not pop it again.
    if (seen.has(latestReceiptId)) return;
    seen.add(latestReceiptId);
    try { sessionStorage.setItem(storageKey, [...seen].slice(-40).join("|")); } catch {}
    showReceipt();
  }
  const status = () => (state?.run?.missionId === mission?.id && state?.run?.status)
    || (mission?.completed ? "succeeded" : "offer");
  function markSeen() {
    if (!offered) return;
    seen.add(offered.id);
    sessionStorage.setItem(storageKey, [...seen].slice(-40).join("|"));
  }
  function render() {
    if (!mission || stage === "closed") return;
    const runStatus = status(), key = [mission.id, mission.giver?.npcId, mission.briefing, mission.rewardCash, stage, runStatus].join(":");
    if (key === rendered) return;
    rendered = key;
    if (mission.giver?.portrait) {
      if (avatar.getAttribute("src") !== mission.giver.portrait) avatar.src = mission.giver.portrait;
      avatar.hidden = false;
    } else {
      avatar.removeAttribute("src");
      avatar.hidden = true;
    }
    sender.textContent = mission.giver?.name || t("phone.sender");
    label.textContent = t(stage === "incoming" ? "phone.incoming" : stage === "inbox" ? "phone.inbox" : "phone.sms");
    heading.textContent = mission.title;
    thread.hidden = stage === "incoming";
    copy.textContent = stage === "inbox" ? mission.preview ?? t("phone.preview") : mission.briefing;
    note.textContent = stage !== "detail" ? "" : ({
      active: t("phone.accepted"),
      failed: mission.id === DOCKSIDE_MISSION && state?.run?.failureReason === "timeout"
        ? t("dockside.timeout") : missionFailureText(state?.run?.failureReason),
      reward_pending: t("dockside.pending"),
      succeeded: t("dockside.paid", { cash: "$" + mission.rewardCash }),
    }[runStatus] || "");
    primary.textContent = stage !== "detail" ? t("phone.readKey")
      : runStatus === "succeeded" ? replay.textContent
      : runStatus === "failed" || runStatus === "abandoned" ? t("dockside.retry") : t("phone.closeKey");
    back.textContent = t(stage === "incoming" ? "phone.ignoreKey" : "phone.closeEsc");
  }
  function setStage(next) {
    const priorFocus = document.activeElement;
    stage = next;
    rendered = "";
    panel.dataset.stage = stage;
    panel.hidden = stage === "closed";
    pill.setAttribute("aria-expanded", String(!panel.hidden));
    document.body.classList.toggle("dockside-phone-open", !panel.hidden);
    if (panel.hidden) {
      if (panel.contains(priorFocus)) document.getElementById("gameCanvas")?.focus({ preventScroll: true });
      return;
    }
    render();
    // An incoming notification never takes focus. If a keyboard/pointer
    // user explicitly opened SMS via its button, move to Read message.
    if (priorFocus === pill) primary.focus({ preventScroll: true });
  }
  function dismiss() {
    if (stage === "incoming") markSeen();
    setStage("closed");
  }
  function sendOffer() {
    if (!offered || !canUse() || !action(offered.id)) {
      note.textContent = t("dockside.sendFailed");
      return false;
    }
    acceptedRequest = true;
    markSeen();
    return true;
  }
  function read() {
    if (stage === "incoming" || stage === "inbox") {
      const send = offered && !acceptedRequest;
      setStage("detail");
      if (send) sendOffer();
    }
  }
  function show() {
    if (stage !== "closed" || !state?.ready || !canUse()) return;
    const next = state?.catalog?.find(({ id }) => id === state?.offer?.missionId);
    if (next && mission?.id !== next.id) {
      mission = next;
      offered = state.offer;
      acceptedRequest = false;
    }
    if (mission) setStage("inbox");
  }
  async function replayPlaytest() {
    // Create the new disposable profile before navigating away from the
    // paid receipt. Never replay a URL tagged for the previous session.
    if (replay.disabled) return;
    replay.disabled = true;
    primary.disabled = true;
    try {
      await loadDocksideProfile({ fresh: true });
      sessionStorage.removeItem(storageKey);
      await beforeReplay?.();
      const next = new URL("./game.html", location.href);
      next.searchParams.set("playtest", "dockside");
      location.replace(next.href);
    } catch {
      replay.disabled = false;
      primary.disabled = false;
      if (stage === "closed") setStage("detail");
      note.textContent = t("dockside.sendFailed");
    }
  }
  pill.onclick = show;
  replay.onclick = replayPlaytest;
  back.onclick = dismiss;
  primary.onclick = () => {
    if (stage !== "detail") return read();
    if (status() === "failed" || status() === "abandoned") {
      if (sendOffer()) dismiss();
    } else if (status() === "succeeded") replayPlaytest();
    else dismiss();
  };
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
    if (event.repeat && heldPhoneKeys.has(key)) {
      ownKey(event, key);
      return;
    }
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || isTextInput(event.target)) return;
    const target = event.target;
    if ((key === "enter" || key === " ") && target instanceof HTMLButtonElement &&
        (panel.contains(target) || target === pill || target === replay)) {
      ownKey(event, key);
      if (!event.repeat) target.click();
      return;
    }
    if (stage === "closed") {
      if (key !== "p" || !mission || !canUse()) return;
      ownKey(event, key);
      if (!event.repeat) show();
      return;
    }
    if (key === "escape" || key === "p" || (key === "e" && stage === "detail")) {
      ownKey(event, key);
      if (!event.repeat) dismiss();
    } else if (key === "e") {
      ownKey(event, key);
      if (!event.repeat) {
        if (canUse()) read();
        else label.textContent = t("dockside.sendFailed");
      }
    }
    // Everything else reaches the game unchanged, including movement
    // key-up, F, and pointer input outside the physical phone panel.
  }, true);
  window.addEventListener("keyup", (event) => {
    if (heldPhoneKeys.delete(event.key.toLowerCase())) event.stopImmediatePropagation();
  }, true);
  window.addEventListener("blur", () => heldPhoneKeys.clear());
  function refreshAvailability() {
    if (state?.ready && offered && !seen.has(offered.id) && stage === "closed" && canUse()) setStage("incoming");
  }
  return {
    show,
    receiveText,
    refreshAvailability,
    resetPlaytest() {
      setStage("closed");
      acceptedRequest = false;
      clearTimeout(receiptTimer);
      receipt.hidden = receiptPill.hidden = true;
      latestReceiptId = null;
    },
    update(next) {
      state = next;
      const previousMission = mission?.id;
      const offeredCard = state?.catalog?.find(({ id }) => id === state?.offer?.missionId);
      const currentCard = state?.catalog?.find(({ id }) => id === state?.run?.missionId);
      mission = (stage === "detail" && state?.catalog?.find(({ id }) => id === previousMission))
        || offeredCard || (currentCard?.story ? null : currentCard)
        || state?.catalog?.find(({ id }) => id === DOCKSIDE_MISSION) || null;
      if (mission?.id !== previousMission || ["failed", "abandoned"].includes(status())) acceptedRequest = false;
      offered = state?.offer && mission?.id === state.offer.missionId ? state.offer : null;
      pill.hidden = (!mission && !offeredCard) || !state?.ready;
      replay.textContent = mission?.firstClearOnly ? "Restart story playtest" : t("dockside.replay");
      replay.hidden = !state?.ready || status() !== "succeeded" || Boolean(offeredCard);
      pill.classList.toggle("has-sms", Boolean(offeredCard));
      refreshAvailability();
      render();
    },
  };
}
