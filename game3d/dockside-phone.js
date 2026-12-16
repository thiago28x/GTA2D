import { DOCKSIDE_MISSION, docksideText as t } from "../shared/dockside-playtest.js";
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

export function createDocksidePhone({ action, canUse, onOpen, beforeReplay, profileId }) {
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
  const panel = document.createElement("dialog");
  panel.className = "dockside-phone";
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
  let seen = sessionStorage.getItem(storageKey) || "";
  const status = () => state?.run?.status || (mission?.completed ? "succeeded" : "offer");
  function markSeen() {
    if (!offered) return;
    seen = offered.id;
    sessionStorage.setItem(storageKey, seen);
  }
  function render() {
    if (!mission || stage === "closed") return;
    const runStatus = status(), key = stage + ":" + runStatus;
    if (key === rendered) return;
    rendered = key;
    if (mission.giver?.portrait && !avatar.getAttribute("src")) avatar.src = mission.giver.portrait;
    sender.textContent = mission.giver?.name || t("phone.sender");
    label.textContent = t(stage === "incoming" ? "phone.incoming" : stage === "inbox" ? "phone.inbox" : "phone.sms");
    heading.textContent = mission.title;
    thread.hidden = stage === "incoming";
    copy.textContent = stage === "inbox" ? t("phone.preview") : mission.briefing;
    note.textContent = stage !== "detail" ? "" : ({
      active: t("phone.accepted"), failed: t("dockside.timeout"), reward_pending: t("dockside.pending"),
      succeeded: t("dockside.paid", { cash: "$" + mission.rewardCash }),
    }[runStatus] || "");
    primary.textContent = stage !== "detail" ? t("phone.readKey")
      : runStatus === "succeeded" ? t("dockside.replay")
      : runStatus === "failed" || runStatus === "abandoned" ? t("dockside.retry") : t("phone.closeKey");
    back.textContent = t(stage === "incoming" ? "phone.ignoreKey" : "phone.closeEsc");
  }
  function setStage(next) {
    stage = next;
    rendered = "";
    panel.dataset.stage = stage;
    if (stage === "closed") {
      if (panel.open) panel.close();
      document.body.classList.remove("dockside-phone-open");
      document.getElementById("gameCanvas")?.focus({ preventScroll: true });
      return;
    }
    if (!panel.open) {
      onOpen?.();
      document.body.classList.add("dockside-phone-open");
      panel.showModal();
    }
    render();
    primary.focus({ preventScroll: true });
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
  function show() { if (stage === "closed" && mission && canUse()) setStage("inbox"); }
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
  panel.addEventListener("cancel", (event) => { event.preventDefault(); dismiss(); });
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (stage === "closed") {
      if (key !== "p" || !mission || /^(input|textarea|select)$/i.test(event.target?.tagName ?? "") || !canUse()) return;
    } else if (key === "tab") return;
    if (!(["enter", " "].includes(key) && event.target?.tagName === "BUTTON")) event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (stage === "closed") show();
    else if (key === "escape") dismiss();
    else if (key === "e") {
      if (stage === "detail") dismiss();
      else read();
    }
  }, true);
  window.addEventListener("keyup", (ev) => {
    if (panel.open && ev.key.toLowerCase() !== "tab") ev.stopImmediatePropagation();
  }, true);
  return {
    show,
    get isOpen() { return panel.open; },
    update(next) {
      state = next;
      mission = state?.catalog?.find(({ id }) => id === DOCKSIDE_MISSION) || null;
      offered = state?.offer || null;
      if (["failed", "abandoned"].includes(status())) acceptedRequest = false;
      pill.hidden = !mission || !state?.ready;
      replay.hidden = !state?.ready || status() !== "succeeded";
      pill.classList.toggle("has-sms", Boolean(offered));
      if (state?.ready && offered && !seen && stage === "closed" && canUse()) setStage("incoming");
      render();
    },
  };
}
