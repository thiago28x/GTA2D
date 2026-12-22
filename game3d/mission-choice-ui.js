import { gameText as t } from "./game-ui-locale.js";
import { PLAYER_MODE } from "../shared/protocol.js";
import { portraitElement } from "./npc-ui.js";

const STYLE = `
.mission-choice-panel[hidden] { display: none; }
.mission-choice-panel {
  position: fixed; z-index: 46; left: 50%; bottom: max(8vh, env(safe-area-inset-bottom));
  transform: translateX(-50%); box-sizing: border-box; width: min(560px, calc(100vw - 32px));
  padding: 14px; border: 3px solid var(--th-ink); border-top: 5px solid var(--th-yellow);
  background: var(--th-cream); color: var(--th-ink); box-shadow: var(--th-shadow-sm);
  font: 700 14px/1.35 var(--th-body); pointer-events: auto;
}
.mission-choice-head { display: flex; align-items: center; gap: 12px; }
.mission-choice-portrait .npc-portrait { width: 44px; height: 44px; display: block; border: 2px solid var(--th-ink); border-radius: 4px; }
.mission-choice-portrait .npc-portrait-fallback { display: grid; }
.mission-choice-portrait:empty { display: none; }
.mission-choice-kicker {
  display: block; margin: 0 0 2px; color: var(--th-muted); font-size: 10px;
  font-weight: 900; letter-spacing: .11em; text-transform: uppercase;
}
.mission-choice-title { margin: 0; font-size: 16px; overflow-wrap: anywhere; }
.mission-choice-actions {
  display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px;
}
.mission-choice-actions button {
  flex: 1 1 145px; min-height: 42px; padding: 6px 9px; border: 2px solid var(--th-ink);
  box-shadow: 2px 2px 0 var(--th-ink); background: var(--th-paper); color: var(--th-ink);
  font: inherit; overflow-wrap: anywhere; cursor: pointer;
}
.mission-choice-actions button:hover:not(:disabled) { background: var(--th-yellow); }
.mission-choice-actions button:focus-visible { outline: 3px solid var(--th-teal-dark); outline-offset: 2px; }
.mission-choice-actions button:disabled { opacity: .55; cursor: wait; }
.mission-choice-status { color: var(--th-muted); margin: 9px 0 0; font-size: 11px; }
.mission-choice-status:empty { display: none; }
@media (pointer: coarse) { .mission-choice-panel { bottom: max(18vh, env(safe-area-inset-bottom)); } }
`;

const hasText = (value) => typeof value === "string" && value.trim().length > 0;

/** UI gate only. The server re-checks the mission, step, mode and position. */
export function visibleMissionChoice(run, player) {
  const objective = run?.objective;
  if (run?.status !== "active" || !hasText(run.missionId) || !player ||
      objective?.kind !== "choice" || !hasText(objective.stepId) || !hasText(objective.label) ||
      !Array.isArray(objective.options) || objective.options.length < 2 ||
      !objective.options.every((option) => hasText(option?.id) && hasText(option?.label)) ||
      new Set(objective.options.map(({ id }) => id)).size !== objective.options.length) return null;

  const mode = player.mode ?? (player.isInVehicle ? PLAYER_MODE.IN_VEHICLE
    : player.isSwimming ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT);
  if (objective.mode && objective.mode !== mode) return null;
  const { x, z } = (mode === PLAYER_MODE.IN_VEHICLE && player.vehicle) || player;
  const { radius } = objective;
  if (![x, z, objective.x, objective.z, radius].every(Number.isFinite) || radius <= 0 ||
      Math.hypot(x - objective.x, z - objective.z) > radius) return null;
  return objective;
}

/** Nonmodal mission decisions. Confirm requires an intentionally focused option. */
export function createMissionChoiceUI({ send }) {
  const style = document.createElement("style");
  style.textContent = STYLE;
  document.head.append(style);

  const panel = document.createElement("section");
  panel.className = "mission-choice-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Mission choice");
  const head = document.createElement("div");
  head.className = "mission-choice-head";
  const portrait = document.createElement("div");
  portrait.className = "mission-choice-portrait";
  portrait.setAttribute("aria-hidden", "true");
  const heading = document.createElement("div");
  const kicker = document.createElement("small");
  kicker.className = "mission-choice-kicker";
  const title = document.createElement("h2");
  title.className = "mission-choice-title";
  title.setAttribute("aria-live", "polite");
  heading.append(kicker, title);
  head.append(portrait, heading);
  const actions = document.createElement("div");
  actions.className = "mission-choice-actions";
  const status = document.createElement("p");
  status.className = "mission-choice-status";
  status.setAttribute("role", "status");
  panel.append(head, actions, status);
  document.body.append(panel);

  let rendered = "", current = null, pending = "", dismissed = "", retryTimer, buttons = [];
  function allowRetry(message = "") {
    clearTimeout(retryTimer);
    pending = "";
    for (const button of buttons) button.disabled = false;
    status.textContent = t(t(message));
  }

  function choose(event, optionId, renderedKey) {
    event.stopPropagation();
    if (!current || current.key !== renderedKey || panel.hidden || pending) return;
    const { missionId, stepId } = current;
    if (!send({ missionId, stepId, optionId })) {
      status.textContent = t("Not connected. Try again.");
      return;
    }
    pending = renderedKey;
    for (const button of buttons) button.disabled = true;
    status.textContent = t("Waiting for confirmation…");
    retryTimer = setTimeout(() => allowRetry("No confirmation yet. Try again."), 2200);
  }

  function update(run, player, giver = null) {
    const objective = visibleMissionChoice(run, player);
    if (!objective) {
      current = null;
      dismissed = "";
      if (!panel.hidden && panel.contains(document.activeElement)) {
        document.getElementById("gameCanvas")?.focus({ preventScroll: true });
      }
      panel.hidden = true;
      return;
    }
    const { missionId, stepIndex } = run;
    const { stepId, label, options } = objective;
    const key = JSON.stringify([missionId, stepIndex, stepId, label, options, giver?.name, giver?.portrait]);
    current = { key, missionId, stepId };
    panel.hidden = key === dismissed;
    if (key === rendered) return;
    dismissed = "";
    rendered = key;
    allowRetry();
    kicker.textContent = giver?.name ? giver.name + " / " + t("Mission choice") : t("Mission choice");
    title.textContent = t(label);
    portrait.replaceChildren(...(giver ? [portraitElement(giver)] : []));
    buttons = options.map(({ id, label: optionLabel }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = t(optionLabel);
      button.addEventListener("click", (event) => choose(event, id, key));
      // Leave native activation intact; prevent focused Space from also making
      // the player jump or brake. Never capture keys outside these buttons.
      for (const type of ["keydown", "keyup"]) button.addEventListener(type, (event) => {
        if (event.key === " " || event.key === "Enter") event.stopPropagation();
      });
      return button;
    });
    actions.replaceChildren(...buttons);
  }

  return {
    update,
    get isOpen() { return !panel.hidden; },
    close() {
      if (!current || pending) return;
      dismissed = current.key;
      panel.hidden = true;
      if (panel.contains(document.activeElement)) document.getElementById("gameCanvas")?.focus({ preventScroll: true });
    },
    confirmMenu() {
      const focused = document.activeElement;
      if (!panel.hidden && buttons.includes(focused) && !focused.disabled) focused.click();
    },
    destroy() {
      clearTimeout(retryTimer);
      panel.remove();
      style.remove();
    },
  };
}
