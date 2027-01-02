import { gameText as t } from "./game-ui-locale.js";
/**
 * Shared mission UI components — ONE component set for every mission type
 * (contracts, taxi fares, future storyline/repo jobs). Offer cards, the
 * active tracker, status chips and the JOB DONE receipt all come from here
 * and are styled by css/theme.css, so new missions inherit the look for free.
 * Presentation only: mission logic/rewards live in shared/missions.js and
 * server/services/mission-service.js.
 */
import { portraitElement, prettyRole } from "./npc-ui.js";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import { isRoadMissionCar } from "../shared/missions.js";
import { wakeText } from "../shared/wake-up-broke.js";
import { viceKeyText } from "./vice-key-mission-i18n.js";
import { TOAST_PRIORITY } from "./hud-director.js";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0,
});

const categoryLabels = {
  story: "Story", composite: "Composite", fetch: "Delivery", passenger: "Passenger", drive_car: "Driving",
  combat: "Combat", drive_boat: "Boating", drive_plane: "Flight",
};
export function missionFailureText(reason) {
  return viceKeyText(({
    caught: "You were caught. Try again from Missions.",
    wanted: "Stephanie saw the wanted level. Try the drive again.",
    passenger_car_lost: "The passenger's car was lost. Start the job again.",
    escort_lost: "The Corsa was left behind. Restart the escort.",
    escort_blocked: "The Corsa couldn't get through. Restart the escort.",
    depot_cab_lost: "The depot cab was lost. Restart the fare to take another one.",
    story_truck_lost: "Jake’s truck was lost. Retry the job to get a fresh start.",
    van_lost: "Redban’s van is gone. Retry from Missions.",
    cargo_lost: "The crate’s shot to pieces. Retry from Missions.",
    driver_lost: "Travis lost his driver. Retry from Missions.",
    timeout: "Time's up. Try again from Missions.",
  })[reason] ?? "Mission failed. Try again from Missions.");
}

const outcomes = {
  reward_pending: "Job done. Sending payout…",
  failed: "Time’s up. Try again from Missions.",
  abandoned: "Run abandoned.",
};

/** Status language shared by cards, tracker and receipts. */
export const MISSION_STATUS = {
  available: "Available",
  active: "In progress",
  busy: "On a job",
  reward_pending: "Saving payout",
  completed: "Completed",
  succeeded: "Completed",
  failed: "Failed",
  abandoned: "Dropped",
  locked: "Locked",
};

/**
 * Mission-list order (Thiago, 2026-12-22): what you can do next floats to
 * the top, finished work sinks. In-progress first, then a just-finished
 * payout still saving, then incomplete missions you can start now
 * (available, or failed/dropped and ready to retry), then blocked ones,
 * and completed missions last. Within a group the later catalog entry is
 * the newer mission, so it comes first and the oldest ends up furthest
 * down — the server sends the catalog in story order (Wake Up Broke
 * first), which makes catalog position a valid age proxy. Every
 * player-facing mission list uses this: the phone Missions/Taxi tabs and
 * the menu Missions panel.
 */
export function sortMissionsForList(catalog, run) {
  const rank = (entry) => {
    if (run?.missionId === entry.id && run.status === "active") return 0;
    if (entry.rewardPending) return 1;
    if (entry.completed) return 4;
    if (entry.blocked) return 3;
    return 2;
  };
  return (catalog ?? [])
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => rank(a.entry) - rank(b.entry) || b.index - a.index)
    .map(({ entry }) => entry);
}

export function missionKind(entry) {
  return (entry?.id?.startsWith("taxi_") || /^taxi:/i.test(entry?.title ?? "")) ? "taxi" : "contract";
}

export function missionStatusChip(status, label = MISSION_STATUS[status] ?? status) {
  const chip = document.createElement("span");
  chip.className = `mission-chip is-${status}`;
  chip.textContent = t(label);
  return chip;
}

export function missionKindChip(entry) {
  const kind = missionKind(entry);
  const chip = document.createElement("span");
  chip.className = `mission-chip is-kind-${kind}`;
  chip.textContent = t(categoryLabels[entry?.category] || (entry?.story ? viceKeyText(wakeText("wake.story")) : kind === "taxi" ? "Taxi" : "Contract"));
  return chip;
}

function giverRow(entry) {
  const giver = document.createElement("div");
  giver.className = "mission-giver";
  if (entry.giver) {
    const giverName = document.createElement("span");
    giverName.textContent = entry.giver.role
      ? `${entry.giver.name} · ${prettyRole(entry.giver.role)}` : entry.giver.name;
    giver.append(portraitElement(entry.giver), giverName);
  }
  return giver;
}

function payoutBar(entry) {
  const bar = document.createElement("div");
  bar.className = "mission-payout-bar";
  const label = document.createElement("span");
  const amount = document.createElement("strong");
  if (entry.rewardPending) {
    label.textContent = t("Saving");
    amount.textContent = "…";
  } else if (entry.completed) {
    label.textContent = t("Collected");
    amount.textContent = dollars.format(entry.rewardCash);
    bar.classList.add("is-collected");
  } else {
    label.textContent = t("Payout");
    amount.textContent = dollars.format(entry.rewardCash);
  }
  bar.append(label, amount);
  return bar;
}

/** Offer/briefing card used by the mission list for every mission type. */
export function missionCard(entry, run, onAction) {
  const active = run?.status === "active";
  const isCurrent = run?.missionId === entry.id;
  const status = entry.rewardPending ? "reward_pending"
    : active && isCurrent ? "active"
    : entry.completed ? "completed"
    : entry.blocked ? "locked"
    : isCurrent && MISSION_STATUS[run?.status] ? run.status
    : active ? "busy"
    : "available";

  const card = document.createElement("article");
  card.className = `mission-card is-${status}`;

  const head = document.createElement("div");
  head.className = "mission-card-head";
  const chips = document.createElement("div");
  chips.className = "mission-chips";
  chips.append(missionKindChip(entry), missionStatusChip(status));
  head.append(giverRow(entry), chips);

  const title = document.createElement("strong");
  title.textContent = entry.title;
  const briefing = document.createElement("span");
  briefing.textContent = t(entry.blocked || entry.briefing);

  const foot = document.createElement("div");
  foot.className = "mission-card-foot";
  const action = document.createElement("button");
  action.type = "button";
  action.className = "mission-action" + (active && isCurrent ? " is-abandon" : "");
  action.dataset.missionId = entry.id;
  action.textContent = t(entry.story ? viceKeyText(wakeText("wake.inSequence")) : active && isCurrent ? "Abandon run"
    : entry.completed ? (entry.firstClearOnly ? "Completed" : "Replay")
      : entry.blocked ? "Awaiting map pin" : isCurrent ? "Try again" : "Start contract");
  if (entry.story) foot.append(action);
  else foot.append(payoutBar(entry), action);
  action.addEventListener("click", () =>
    onAction(active && isCurrent ? "abandon" : "start", entry.id));

  card.append(head, title, briefing, foot);
  return { card, action };
}

const MISSION_NOTICE_MS = 6500;
const NEXT_MISSION_OFFER_DELAY_MS = 20000;

// Ignore countdown ticks, identical snapshots, and sub-meter marker updates.
// A different step can legitimately keep the same display label.
export function missionNoticeKey(run, missionId, objectiveText) {
  return run && missionId ? JSON.stringify([
    missionId, run.status, run.stepIndex, run.objective?.kind, run.objective?.stepId, run.objective?.presentationEvent, objectiveText,
  ]) : null;
}

function updateText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function updateClock(element, remainingSec) {
  element.hidden = !Number.isFinite(remainingSec);
  updateText(element, element.hidden ? "" : `${remainingSec}s`);
}

/** Correct car, not a hidden negative requirement in a parking indicator. */
export function missionVehicleRequirement(run, player, translate = t) {
  const objective = run?.status === "active" && run.objective;
  if (!objective || !(objective.vehicleModel || objective.vehicleKind || objective.mode === "vehicle")) return "";
  const model = player?.isInVehicle && (player.vehicle?.carId ?? player.vehicle?.modelId);
  if (objective.vehicleModel) {
    if (model === objective.vehicleModel) return "";
    return translate(`${VEHICLE_SPECS[objective.vehicleModel]?.name ?? objective.vehicleModel} required`);
  }
  return player?.isInVehicle && (objective.vehicleKind !== "roadCar" || isRoadMissionCar(model)) ? "" : translate("Car required");
}

export class MissionHUD {
  constructor({ list, banner, current, shortcut, onAction, hudDirector = null, noticeDock = null, phoneObjectives = false, onObjectiveNotice = null, now = () => performance.now() }) {
    this.list = list;
    this.banner = banner;
    this.hudDirector = hudDirector;
    this.noticeDock = noticeDock;
    this.phoneObjectives = Boolean(phoneObjectives);
    this.onObjectiveNotice = onObjectiveNotice;
    this.lastObjective = null;
    this.title = banner.querySelector("strong");
    this.objective = banner.querySelector("[role=status]");
    this.clock = banner.querySelector("time");
    this.current = current;
    this.currentHeading = current.querySelector("h4");
    this.currentTitle = current.querySelector("strong");
    this.currentObjective = current.querySelector("p");
    this.currentClock = current.querySelector("time");
    this.shortcut = shortcut;
    this.shortcutClock = shortcut.querySelector("time");
    const label = viceKeyText("Current mission");
    this.banner.setAttribute("aria-label", label);
    this.currentHeading.textContent = label;
    this.shortcutLabel = this.shortcut.querySelector("span");
    this.shortcutLabel.textContent = label;
    this.requirement = document.createElement("small");
    this.requirement.style.cssText = "color:#e83a2a;font-weight:900";
    this.requirement.hidden = true;
    this.objective.insertAdjacentElement("afterend", this.requirement);
    this.onAction = onAction;
    this.menuKey = "";
    this.clearTimer = null;
    this.receiptTimer = null;
    this.finishReceipt = null;
    this.nextMissionOfferAt = 0;
    this.now = now;
    this.noticeKey = null;
    this.hasCurrentMission = false;
    this.prevRun = null;
    this.lastReceiptKey = "";
    this.receipt = this.buildReceipt();
    this.update(null);
  }

  setVehicleRequirement(run, player) {
    const requirement = missionVehicleRequirement(run,player);
    if (requirement !== this.lastRequirement) {
      this.lastRequirement = requirement;
      updateText(this.requirement,requirement);
      this.requirement.hidden = !requirement;
      updateText(this.shortcutLabel,requirement || viceKeyText("Current mission"));
      if (this.phoneObjectives && requirement && this.lastObjective && run?.status === "active" && run.missionId !== "get_travis_a_car") {
        this.onObjectiveNotice?.({
          ...this.lastObjective,
          requirement,
          key: `${this.lastObjective.key}|req:${requirement}`,
        });
      }
    }
  }

  updateNotice(key, payload = null) {
    if (this.phoneObjectives && payload?.mission?.id !== "get_travis_a_car") {
      this.banner.hidden = true;
      if (key !== this.noticeKey) {
        this.noticeKey = key;
        if (key !== null && payload) this.onObjectiveNotice?.(payload);
      }
      const timed = this.hasCurrentMission && !this.shortcutClock.hidden;
      this.shortcut.hidden = !timed;
      return;
    }
    if (this.noticeDock && this.hudDirector) {
      if (key !== this.noticeKey) {
        this.noticeKey = key;
        this.hudDirector.dismissToast("mission-objective");
        if (key !== null && this.hasCurrentMission) this.hudDirector.enqueueToast({
          id: "mission-objective",
          priority: TOAST_PRIORITY.OBJECTIVE,
          durationMs: MISSION_NOTICE_MS,
          isValid: () => this.noticeKey === key,
          show: () => { this.banner.hidden = false; this.shortcut.hidden = true; },
          hide: () => { this.banner.hidden = true; this.shortcut.hidden = !this.hasCurrentMission; },
        });
      }
      this.shortcut.hidden = !this.hasCurrentMission || !this.banner.hidden;
      return;
    }
    if (key !== this.noticeKey) {
      this.noticeKey = key;
      clearTimeout(this.clearTimer);
      this.banner.hidden = key === null;
      if (key !== null) {
        this.clearTimer = setTimeout(() => {
          this.banner.hidden = true;
          this.shortcut.hidden = !this.hasCurrentMission;
        }, MISSION_NOTICE_MS);
      }
    }
    this.shortcut.hidden = !this.hasCurrentMission || !this.banner.hidden;
  }

  // Receipt (reference art/UI/mission-done-UI.png) for done/failed/dropped,
  // shared by every mission type.
  buildReceipt() {
    const el = document.createElement("div");
    el.className = "mission-receipt";
    el.hidden = true;
    el.setAttribute("role", "status");
    const kicker = document.createElement("div");
    kicker.className = "receipt-kicker";
    kicker.textContent = "* Turbo Vice *";
    this.receiptTitle = document.createElement("div");
    this.receiptTitle.className = "receipt-title";
    this.receiptMission = document.createElement("div");
    this.receiptMission.className = "receipt-mission";
    const paidBar = document.createElement("div");
    paidBar.className = "receipt-paid";
    this.receiptBarLabel = document.createElement("span");
    this.receiptAmount = document.createElement("strong");
    paidBar.append(this.receiptBarLabel, this.receiptAmount);
    this.receiptThanks = document.createElement("div");
    this.receiptThanks.className = "receipt-thanks";
    const hint = document.createElement("div");
    hint.className = "receipt-dismiss-hint";
    const okKey = document.createElement("kbd");
    okKey.textContent = "E";
    const escKey = document.createElement("kbd");
    escKey.textContent = "Esc";
    hint.append(okKey, ` ${t("OK")} · `, escKey);
    el.append(kicker, this.receiptTitle, this.receiptMission, paidBar, this.receiptThanks, hint);
    el.addEventListener("click", () => this.dismissReceipt());
    (this.noticeDock ?? document.body).append(el);
    return el;
  }

  get receiptOpen() {
    return !this.receipt.hidden;
  }

  get nextMissionOfferReady() {
    return this.nextMissionOfferAt === 0 || this.now() >= this.nextMissionOfferAt;
  }

  // E (confirm) / Esc (close) route here through main.js menuLayers, so the
  // key that dismisses the receipt never also interacts or opens pause.
  dismissReceipt({ includeQueued = false } = {}) {
    if (this.receipt.hidden && !(includeQueued && this.finishReceipt)) return false;
    clearTimeout(this.receiptTimer);
    this.receipt.hidden = true;
    this.hudDirector?.dismissToast("mission-receipt");
    this.finishReceipt?.();
    return true;
  }

  showReceipt(mission, variant, { paid = false } = {}) {
    const key = `${mission.id}:${variant}:${paid}`;
    if (key === this.lastReceiptKey && this.finishReceipt) return;
    // A newer receipt can replace this toast without an onDismiss callback.
    this.finishReceipt?.();
    this.lastReceiptKey = key;
    if (variant === "done") this.nextMissionOfferAt = Infinity;
    const finish = () => {
      if (this.finishReceipt !== finish) return;
      this.finishReceipt = null;
      if (variant === "done") this.nextMissionOfferAt = this.now() + NEXT_MISSION_OFFER_DELAY_MS;
    };
    this.finishReceipt = finish;
    const applyReceipt = () => {
      this.receipt.className = `mission-receipt is-${variant}`;
      this.receiptMission.textContent = mission.title;
      if (variant === "done") {
        this.receiptTitle.textContent = t("Job Done");
        if (mission.debtPaid) {
          this.receiptBarLabel.textContent = t("Debt paid");
          this.receiptAmount.textContent = t(dollars.format(mission.debtCash));
          this.receiptThanks.textContent = t(viceKeyText("Your Oyster Mill trailer is now your safehouse."));
        } else if (mission.noPayout) {
          this.receiptBarLabel.textContent = t("Delivered");
          this.receiptAmount.textContent = t("Caminbro");
          this.receiptThanks.textContent = t(viceKeyText("Travis took the repainted Caminbro."));
        } else if (paid) {
          this.receiptBarLabel.textContent = t("Paid");
          this.receiptAmount.textContent = t(dollars.format(mission.rewardCash));
          this.receiptThanks.textContent = mission.id === "dockside_drop"
            ? viceKeyText("Travis · Still cold. Somebody get me a drink.")
            : t(mission.late ? "Late arrival · reduced payout" : "Thank you, come again");
        } else {
          this.receiptBarLabel.textContent = t("Crime pts");
          this.receiptAmount.textContent = t("Banked");
          this.receiptThanks.textContent = t("First-clear cash already collected");
        }
      } else if (variant === "failed") {
        this.receiptTitle.textContent = t("Job Failed");
        this.receiptBarLabel.textContent = t("Payout");
        this.receiptAmount.textContent = t(dollars.format(0));
        this.receiptThanks.textContent = t(missionFailureText(mission.failureReason));
      } else {
        this.receiptTitle.textContent = t("Job Dropped");
        this.receiptBarLabel.textContent = t("Payout");
        this.receiptAmount.textContent = t(dollars.format(0));
        this.receiptThanks.textContent = t("No hard feelings");
      }
    };
    if (this.hudDirector) {
      this.hudDirector.enqueueToast({
        id: "mission-receipt",
        dedupeKey: `mission-receipt:${key}`,
        priority: TOAST_PRIORITY.RECEIPT,
        durationMs: 4500,
        show: () => { applyReceipt(); this.receipt.hidden = false; },
        hide: () => { this.receipt.hidden = true; },
        // A HUD lock temporarily hides and requeues the receipt. Start the
        // cooldown only once the toast really expires or is dismissed.
        onDismiss: finish,
      });
      return;
    }
    applyReceipt();
    this.receipt.hidden = false;
    clearTimeout(this.receiptTimer);
    this.receiptTimer = setTimeout(() => this.dismissReceipt(), 4500);
  }

  update(state, { paid = false, notify = false } = {}) {
    const { run, catalog } = state || {};
    const mission = catalog?.find(({ id }) => id === run?.missionId);
    this.hasCurrentMission = Boolean(mission && (run.status === "active" || run.status === "reward_pending"));
    this.current.hidden = !this.hasCurrentMission;
    let noticeKey = null;
    let noticePayload = null;
    if (mission) {
      updateText(this.title, mission.title);
      const line = (run.settlementShortfall > 0 ? "You still need " + dollars.format(run.settlementShortfall) + ". You can leave this attempt and take Redban's extra courier work." : null)
        ?? (run.late && run.objective ? viceKeyText("Late fare: reduced pay. ") + run.objective.label : run.objective?.label)
        ?? (mission.story && run.status === "succeeded" ? viceKeyText(wakeText("wake.done")) : null)
        ?? (run.status === "failed" ? missionFailureText(run.failureReason) : outcomes[run.status]) ??
        (mission.debtPaid ? "Redban is paid. The Oyster Mill trailer is yours."
          : mission.noPayout ? "Travis took the Caminbro."
          : paid ? `Mission complete. +${dollars.format(mission.rewardCash)}` : "Complete.");
      const localizedLine = t(line);
      updateText(this.objective, localizedLine);
      updateClock(this.clock, run.remainingSec);
      this.banner.classList.toggle("urgent", Number.isFinite(run.remainingSec) && run.remainingSec <= 10);
      this.banner.dataset.status = run.status;
      noticeKey = missionNoticeKey(run, mission.id, localizedLine);
      if (this.hasCurrentMission) {
        updateText(this.currentTitle, mission.title);
        updateText(this.currentObjective, localizedLine);
        updateClock(this.currentClock, run.remainingSec);
        updateClock(this.shortcutClock, run.remainingSec);
        noticePayload = {
          mission,
          run,
          text: localizedLine,
          requirement: this.lastRequirement || "",
          key: noticeKey,
          silent: run.objective?.quietTip === true,
        };
        this.lastObjective = noticePayload;
      } else {
        this.lastObjective = null;
      }

      // Outcome receipts on every transition, whatever the mission type.
      const prev = this.prevRun;
      const sameRun = prev && prev.missionId === run.missionId;
      if (!mission.story && (paid || (sameRun && prev.status !== "succeeded" && run.status === "succeeded"))) {
        this.showReceipt({ ...mission, late: run.late }, "done", { paid });
      } else if (sameRun && prev.status === "active" && run.status === "failed") {
        this.showReceipt({ ...mission, failureReason: run.failureReason }, "failed");
      } else if (sameRun && prev.status === "active" && run.status === "abandoned") {
        this.showReceipt(mission, "abandoned");
      }
    } else {
      this.lastObjective = null;
    }
    this.updateNotice(noticeKey, noticePayload);
    this.prevRun = run ? { missionId: run.missionId, status: run.status } : null;

    const menuKey = JSON.stringify([catalog, state?.ready, run?.missionId, run?.status]);
    if (this.menuKey === menuKey) return;
    this.menuKey = menuKey;
    const focusedMission = this.list.contains(document.activeElement)
      ? document.activeElement.dataset.missionId : null;
    this.list.replaceChildren();
    if (!catalog?.length || !state.ready) {
      const message = document.createElement("p");
      message.textContent = t(!state
        ? "Connect to a room to take a contract."
        : !state.ready ? "Loading mission progress…" : "No contracts on this island.");
      this.list.append(message);
      return;
    }
    for (const entry of sortMissionsForList(catalog, run)) {
      const { card, action } = missionCard(entry, run, this.onAction);
      action.disabled = entry.story || Boolean(entry.blocked) || (entry.firstClearOnly && entry.completed)
        || catalog.some((item) => item.rewardPending)
        || (run?.status === "active" && run.missionId !== entry.id);
      this.list.append(card);
      if (focusedMission === entry.id) action.focus();
    }
  }

  destroy() {
    clearTimeout(this.clearTimer);
    clearTimeout(this.receiptTimer);
    this.hudDirector?.dismissToast("mission-objective");
    this.hudDirector?.dismissToast("mission-receipt");
    this.receipt.remove();
    this.list.replaceChildren();
    this.banner.hidden = true;
    this.current.hidden = true;
    this.shortcut.hidden = true;
  }
}
