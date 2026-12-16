import { DOCKSIDE_MISSION, docksideText as t } from "../shared/dockside-playtest.js";

export const DOCKSIDE_SESSION = "tv-dockside-playtest-v1";

export async function loadDocksideProfile() {
  const token = sessionStorage.getItem(DOCKSIDE_SESSION);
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

export function createDocksidePhone({ action, canUse }) {
  const panel = document.createElement("section");
  panel.className = "dockside-phone";
  panel.setAttribute("aria-label", t("phone.open"));

  const head = document.createElement("div");
  head.className = "dockside-phone-head";
  const toggle = document.createElement("button");
  toggle.type = "button";
  head.append(toggle);

  const body = document.createElement("div");
  body.className = "dockside-phone-body";
  const tagline = document.createElement("small");
  tagline.textContent = t("phone.label");
  const sender = document.createElement("strong");
  sender.textContent = t("phone.sender");
  const message = document.createElement("p");
  message.setAttribute("aria-live", "polite");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dockside-accept";
  const note = document.createElement("small");
  note.setAttribute("role", "status");
  body.append(tagline, sender, message, button, note);
  panel.append(head, body);
  document.body.append(panel);

  let open = true, command = null, status = "", initialized = false;
  function setOpen(next) {
    open = next;
    body.hidden = !open;
    toggle.textContent = t(open ? "phone.close" : "phone.open");
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.onclick = () => {
    if (open || canUse()) setOpen(!open);
  };
  button.onclick = () => {
    if (!canUse()) return;
    if (command === "reset") {
      sessionStorage.removeItem(DOCKSIDE_SESSION);
      location.reload();
      return;
    }
    if (!command) return;
    if (!action(command)) note.textContent = t("dockside.sendFailed");
  };
  setOpen(true);
  return {
    show() { if (canUse()) setOpen(true); },
    update(state) {
      if (!state?.ready) {
        message.textContent = t("dockside.busy");
        button.hidden = true;
        return;
      }
      const mission = state.catalog?.find(({ id }) => id === DOCKSIDE_MISSION);
      const run = state.run;
      const next = run?.status || (mission?.completed ? "succeeded" : "offer");
      if (initialized && next === status && next !== "active") return;
      const firstActive = status !== "active";
      status = next;
      note.textContent = "";
      if (next === "failed" && !canUse()) note.textContent = t("dockside.exitToRetry");
      const reward = { cash: "$" + (mission?.rewardCash ?? 750) };
      const key = {
        offer: "dockside.offer",
        active: run?.stepIndex > 0 ? "dockside.deliver" : "dockside.pickup",
        failed: "dockside.timeout",
        abandoned: "dockside.offer",
        reward_pending: "dockside.pending",
        succeeded: "dockside.paid",
      }[next] || "dockside.busy";
      const copy = t(key, reward);
      if (message.textContent !== copy) message.textContent = copy;
      command = {
        offer: state.offer?.id, abandoned: state.offer?.id, failed: state.offer?.id, succeeded: "reset",
      }[next] || null;
      button.hidden = !command;
      button.textContent = t(next === "succeeded" ? "dockside.newProfile" : next === "failed" ? "dockside.retry" : "dockside.accept");
      if (next === "active" && firstActive) setOpen(false);
      if ((next === "failed" || next === "succeeded") && canUse()) setOpen(true);
      initialized = true;
    },
  };
}
