/**
 * Shared mission UI components — ONE component set for every mission type
 * (contracts, taxi fares, future storyline/repo jobs). Offer cards, the
 * active tracker, status chips and the JOB DONE receipt all come from here
 * and are styled by css/theme.css, so new missions inherit the look for free.
 * Presentation only: mission logic/rewards live in shared/missions.js and
 * server/services/mission-service.js.
 */
import { portraitElement, prettyRole } from "./npc-ui.js";
import { wakeText } from "../shared/wake-up-broke.js";
import { viceKeyText } from "./vice-key-mission-i18n.js";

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
    timeout: "Time's up. Try again from Missions.",
  })[reason] ?? "Mission failed. Try again from Missions.");
}

const outcomes = {
  reward_pending: "Job done. Saving payout…",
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

export function missionKind(entry) {
  return (entry?.id?.startsWith("taxi_") || /^taxi:/i.test(entry?.title ?? "")) ? "taxi" : "contract";
}

export function missionStatusChip(status, label = MISSION_STATUS[status] ?? status) {
  const chip = document.createElement("span");
  chip.className = `mission-chip is-${status}`;
  chip.textContent = label;
  return chip;
}

export function missionKindChip(entry) {
  const kind = missionKind(entry);
  const chip = document.createElement("span");
  chip.className = `mission-chip is-kind-${kind}`;
  chip.textContent = categoryLabels[entry?.category] || (entry?.story ? viceKeyText(wakeText("wake.story")) : kind === "taxi" ? "Taxi" : "Contract");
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
    label.textContent = "Saving";
    amount.textContent = "…";
  } else if (entry.completed) {
    label.textContent = "Collected";
    amount.textContent = dollars.format(entry.rewardCash);
    bar.classList.add("is-collected");
  } else {
    label.textContent = "Payout";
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
  briefing.textContent = entry.blocked || entry.briefing;

  const foot = document.createElement("div");
  foot.className = "mission-card-foot";
  const action = document.createElement("button");
  action.type = "button";
  action.className = "mission-action" + (active && isCurrent ? " is-abandon" : "");
  action.dataset.missionId = entry.id;
  action.textContent = entry.story ? viceKeyText(wakeText("wake.inSequence")) : active && isCurrent ? "Abandon run"
    : entry.completed ? (entry.firstClearOnly ? "Completed" : "Replay")
      : entry.blocked ? "Awaiting map pin" : isCurrent ? "Try again" : "Start contract";
  if (entry.story) foot.append(action);
  else foot.append(payoutBar(entry), action);
  action.addEventListener("click", () =>
    onAction(active && isCurrent ? "abandon" : "start", entry.id));

  card.append(head, title, briefing, foot);
  return { card, action };
}

export class MissionHUD {
  constructor({ list, banner, onAction }) {
    this.list = list;
    this.banner = banner;
    this.title = banner.querySelector("strong");
    this.objective = banner.querySelector("[role=status]");
    this.clock = banner.querySelector("time");
    this.onAction = onAction;
    this.menuKey = "";
    this.clearTimer = null;
    this.receiptTimer = null;
    this.flashTimer = null;
    this.prevRun = null;
    this.lastReceiptKey = "";
    this.buildTracker();
    this.receipt = this.buildReceipt();
    this.update(null);
  }

  /** Active tracker: giver portrait + title/objective + chips/step dots + timer. */
  buildTracker() {
    this.trackerPortrait = document.createElement("div");
    this.trackerPortrait.className = "mission-tracker-portrait";
    const main = document.createElement("div");
    main.className = "mission-tracker-main";
    this.trackerMeta = document.createElement("div");
    this.trackerMeta.className = "mission-tracker-meta";
    main.append(this.title, this.objective, this.trackerMeta);
    this.banner.replaceChildren(this.trackerPortrait, main, this.clock);
  }

  renderTrackerMeta(mission, run, flashStepDone = false) {
    const chips = document.createElement("span");
    chips.className = "mission-chips";
    chips.append(missionKindChip(mission));
    if (flashStepDone) {
      chips.append(missionStatusChip("completed", "Step done!"));
    } else if (run.status === "active") {
      chips.append(missionStatusChip("active",
        `Step ${(run.stepIndex ?? 0) + 1}/${run.stepCount ?? 1}`));
    } else {
      chips.append(missionStatusChip(run.status));
    }
    const dots = document.createElement("span");
    dots.className = "mission-steps";
    const total = run.stepCount ?? 1;
    const done = run.status === "succeeded" || run.status === "reward_pending"
      ? total : (run.stepIndex ?? 0);
    for (let i = 0; i < total; i++) {
      const dot = document.createElement("span");
      dot.className = "mission-step-dot" + (i < done ? " is-done" : i === done && run.status === "active" ? " is-current" : "");
      dots.append(dot);
    }
    this.trackerMeta.replaceChildren(chips, dots);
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
    el.append(kicker, this.receiptTitle, this.receiptMission, paidBar, this.receiptThanks);
    el.addEventListener("click", () => { el.hidden = true; });
    document.body.append(el);
    return el;
  }

  showReceipt(mission, variant, { paid = false } = {}) {
    const key = `${mission.id}:${variant}:${paid}`;
    if (key === this.lastReceiptKey && !this.receipt.hidden) return;
    this.lastReceiptKey = key;
    this.receipt.className = `mission-receipt is-${variant}`;
    this.receiptMission.textContent = mission.title;
    if (variant === "done") {
      this.receiptTitle.textContent = "Job Done";
      if (mission.debtPaid) {
        this.receiptBarLabel.textContent = "Debt paid";
        this.receiptAmount.textContent = dollars.format(mission.debtCash);
        this.receiptThanks.textContent = viceKeyText("Your Oyster Mill trailer is now your safehouse.");
      } else if (mission.noPayout) {
        this.receiptBarLabel.textContent = "Delivered";
        this.receiptAmount.textContent = "Caminbro";
        this.receiptThanks.textContent = viceKeyText("Travis took the repainted Caminbro.");
      } else if (paid) {
        this.receiptBarLabel.textContent = "Paid";
        this.receiptAmount.textContent = dollars.format(mission.rewardCash);
        this.receiptThanks.textContent = mission.late ? "Late arrival · reduced payout" : "Thank you, come again";
      } else {
        this.receiptBarLabel.textContent = "Crime pts";
        this.receiptAmount.textContent = "Banked";
        this.receiptThanks.textContent = "First-clear cash already collected";
      }
    } else if (variant === "failed") {
      this.receiptTitle.textContent = "Job Failed";
      this.receiptBarLabel.textContent = "Payout";
      this.receiptAmount.textContent = dollars.format(0);
      this.receiptThanks.textContent = missionFailureText(mission.failureReason);
    } else {
      this.receiptTitle.textContent = "Job Dropped";
      this.receiptBarLabel.textContent = "Payout";
      this.receiptAmount.textContent = dollars.format(0);
      this.receiptThanks.textContent = "No hard feelings";
    }
    this.receipt.hidden = false;
    clearTimeout(this.receiptTimer);
    this.receiptTimer = setTimeout(() => { this.receipt.hidden = true; }, 4500);
  }

  update(state, { paid = false } = {}) {
    const { run, catalog } = state || {};
    const mission = catalog?.find(({ id }) => id === run?.missionId);
    clearTimeout(this.clearTimer);
    this.banner.hidden = !mission;
    if (mission) {
      this.title.textContent = mission.title;
      const line = (run.settlementShortfall > 0 ? "You still need " + dollars.format(run.settlementShortfall) + ". You can leave this attempt and take Redban's extra courier work." : null)
        ?? (run.late && run.objective ? viceKeyText("Late fare: reduced pay. ") + run.objective.label : run.objective?.label)
        ?? (mission.story && run.status === "succeeded" ? viceKeyText(wakeText("wake.done")) : null)
        ?? (run.status === "failed" ? missionFailureText(run.failureReason) : outcomes[run.status]) ??
        (mission.debtPaid ? "Redban is paid. The Oyster Mill trailer is yours."
          : mission.noPayout ? "Travis took the Caminbro."
          : paid ? `Mission complete. +${dollars.format(mission.rewardCash)}` : "Complete.");
      const localizedLine = viceKeyText(line);
      if (this.objective.textContent !== localizedLine) this.objective.textContent = localizedLine;
      this.clock.hidden = run.remainingSec === null;
      this.clock.textContent = run.remainingSec === null ? "" : `${run.remainingSec}s`;
      this.banner.classList.toggle("urgent", run.remainingSec !== null && run.remainingSec <= 10);
      this.banner.dataset.status = run.status;
      const portraitKey = mission.id + ":" + (mission.giver?.npcId ?? mission.giver?.name ?? "");
      if (this.trackerPortrait.dataset.missionId !== portraitKey) {
        this.trackerPortrait.dataset.missionId = portraitKey;
        this.trackerPortrait.replaceChildren(
          ...(mission.giver ? [portraitElement(mission.giver, "npc-portrait-sm")] : []));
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

      const stepDone = sameRun && run.status === "active"
        && (run.stepIndex ?? 0) > (prev.stepIndex ?? 0);
      this.renderTrackerMeta(mission, run, stepDone);
      clearTimeout(this.flashTimer);
      if (stepDone) {
        this.flashTimer = setTimeout(() => this.renderTrackerMeta(mission, run), 1600);
      }

      if (run.status !== "active" && run.status !== "reward_pending") {
        this.clearTimer = setTimeout(() => { this.banner.hidden = true; }, 5000);
      }
    }
    this.prevRun = run
      ? { missionId: run.missionId, status: run.status, stepIndex: run.stepIndex }
      : null;

    const menuKey = JSON.stringify([catalog, state?.ready, run?.missionId, run?.status]);
    if (this.menuKey === menuKey) return;
    this.menuKey = menuKey;
    const focusedMission = this.list.contains(document.activeElement)
      ? document.activeElement.dataset.missionId : null;
    this.list.replaceChildren();
    if (!catalog?.length || !state.ready) {
      const message = document.createElement("p");
      message.textContent = !state
        ? "Connect to a room to take a contract."
        : !state.ready ? "Loading mission progress…" : "No contracts on this island.";
      this.list.append(message);
      return;
    }
    for (const entry of catalog) {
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
    clearTimeout(this.flashTimer);
    this.receipt.remove();
    this.list.replaceChildren();
    this.banner.hidden = true;
  }
}
