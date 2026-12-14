import { portraitElement, prettyRole } from "./npc-ui.js";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0,
});

const outcomes = {
  reward_pending: "Job done. Saving payout…",
  failed: "Time’s up. Try again from Missions.",
  abandoned: "Run abandoned.",
};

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
    this.update(null);
  }

  update(state, { paid = false } = {}) {
    const { run, catalog } = state || {};
    const mission = catalog?.find(({ id }) => id === run?.missionId);
    clearTimeout(this.clearTimer);
    this.banner.hidden = !mission;
    if (mission) {
      this.title.textContent = mission.title;
      const line = run.objective?.label ?? outcomes[run.status] ??
        (paid ? `Fare complete. +${dollars.format(mission.rewardCash)}` : "Complete.");
      if (this.objective.textContent !== line) this.objective.textContent = line;
      this.clock.hidden = run.remainingSec === null;
      this.clock.textContent = run.remainingSec === null ? "" : `${run.remainingSec}s`;
      this.banner.classList.toggle("urgent", run.remainingSec !== null && run.remainingSec <= 10);
      if (run.status !== "active" && run.status !== "reward_pending") {
        this.clearTimer = setTimeout(() => { this.banner.hidden = true; }, 5000);
      }
    }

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
      const card = document.createElement("article");
      card.className = "mission-card";
      if (entry.giver) {
        const giver = document.createElement("div");
        giver.className = "mission-giver";
        const giverName = document.createElement("span");
        giverName.textContent = entry.giver.role
          ? `${entry.giver.name} · ${prettyRole(entry.giver.role)}` : entry.giver.name;
        giver.append(portraitElement(entry.giver), giverName);
        card.append(giver);
      }
      const title = document.createElement("strong");
      title.textContent = entry.title;
      const briefing = document.createElement("span");
      briefing.textContent = entry.briefing;
      const reward = document.createElement("span");
      reward.textContent = entry.rewardPending ? "Saving payout…" : entry.completed
        ? "First-clear payout collected"
        : `First-clear payout ${dollars.format(entry.rewardCash)}`;
      const action = document.createElement("button");
      action.type = "button";
      action.dataset.missionId = entry.id;
      const active = run?.status === "active";
      const isCurrent = run?.missionId === entry.id;
      action.textContent = active && isCurrent ? "Abandon run"
        : entry.completed ? "Replay" : isCurrent ? "Try again" : "Start contract";
      action.disabled = catalog.some((item) => item.rewardPending) || (active && !isCurrent);
      action.addEventListener("click", () =>
        this.onAction(active && isCurrent ? "abandon" : "start", entry.id));
      card.append(title, briefing, reward, action);
      this.list.append(card);
      if (focusedMission === entry.id) action.focus();
    }
  }

  destroy() {
    clearTimeout(this.clearTimer);
    this.list.replaceChildren();
    this.banner.hidden = true;
  }
}
