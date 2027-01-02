import { viceKeyText as t } from "./vice-key-mission-i18n.js";
import { HUD_TIER, TOAST_PRIORITY } from "./hud-director.js";
import { deliveryChatter, createReactionQueue } from "../shared/mission-chatter.js";
import { encounterPhase } from "../shared/mission-presentation.js";

const TOAST = "dockside-speech";

// Subtitles share the timed mission shortcut. Keep just the most urgent recent
// beat so an interrupted or lagging client never recites the fight afterwards.
export function createDocksideChatter(missionHud) {
  const { shortcut, hudDirector } = missionHud;
  let stats, speech, session;
  function start(overrides) {
    if (!stats) {
      stats = document.createElement("span");
      stats.className = "drive-stats";
      speech = document.createElement("span");
      speech.className = "drive-speech";
      speech.setAttribute("role", "status");
      speech.hidden = true;
    }
    shortcut.append(stats, speech);
    shortcut.classList.add("dockside-drive");
    session = { time: 0, stopped: 0, queue: createReactionQueue(deliveryChatter, overrides), closest: Infinity };
  }
  function end() {
    if (!session) return;
    hudDirector.dismissToast(TOAST);
    stats.remove();
    speech.remove();
    shortcut.classList.remove("dockside-drive", "drive-paused", "in-danger");
    session = null;
  }
  function cue(key) {
    session.queue.cue(key, session.time);
  }
  function speak(s) {
    if (hudDirector.currentToastId || shortcut.hidden) return;
    const item = s.queue.take(s.time);
    if (!item) return;
    hudDirector.enqueueToast({
      id: TOAST, priority: TOAST_PRIORITY.OBJECTIVE, durationMs: 2750,
      isValid: () => session === s && s.time <= item.until, requeueOnInterrupt: false,
      show() { speech.textContent = t(item.text); speech.hidden = false; },
      hide() { speech.hidden = true; },
    });
  }
  function update(run, van, player, dt, enabled = true) {
    const dock = run?.objective?.dockside;
    if (run?.status !== "active" || dock?.stage !== "delivery" || !dock.chase) return end();
    if (!session) start(run.objective.chatter);
    const s = session, chase = dock.chase;
    s.time += dt;
    const paused = !enabled || hudDirector.activeTier >= HUD_TIER.PHONE;
    if (s.paused !== paused) {
      s.paused = paused;
      shortcut.classList.toggle("drive-paused", paused);
      if (paused) hudDirector.dismissToast(TOAST);
    }
    if (paused) return;
    const condition = chase.vanMaxHp ? Math.round(100 * chase.vanHp / chase.vanMaxHp) : null;
    const cargo = Math.ceil(chase.cargo);
    const recover = dock.recoverVan;
    const phase = encounterPhase(chase);
    const fighting = phase === "combat";
    if (s.phase !== chase.phase || s.recover !== recover) {
      // Interrupt the old line before it can cover the reveal or play after escape.
      s.queue.interrupt();
      hudDirector.dismissToast(TOAST);
      s.closest = Infinity;
      s.stopped = 0;
    }
    const showDown = fighting || phase === "lull" || chase.hits + chase.misses + chase.kills > 0;
    const goal = recover ? "Return to Redban’s van" : dock.phase === "unloading" ? "Unloading…"
      : fighting ? "Lose the bikes" : "Sundial Bait & Ice";
    if (s.condition !== condition || s.cargo !== cargo || s.kills !== chase.kills || s.goal !== goal || s.showDown !== showDown) {
      s.condition = condition;
      s.cargo = cargo;
      s.kills = chase.kills;
      s.goal = goal;
      s.showDown = showDown;
      stats.textContent = `${t(goal)} · ${t("Cargo")} ${cargo}% · ${t("Van")} ${condition === null ? "—" : condition + "%"}`
        + (showDown ? ` · ${t("Down")} ${chase.kills}` : "");
      shortcut.classList.toggle("in-danger", cargo <= 40 || (condition !== null && condition <= 35));
    }
    if (recover) {
      if (!s.recover) cue("recover");
    } else if (fighting) {
      // A checkpoint restored mid-fight should not replay the initial surprise.
      if (s.phase !== chase.phase && (s.phase != null || !(chase.hits + chase.misses + chase.travisShots))) {
        cue(chase.wave > 1 ? "wave" : "first");
      }
      if (s.killed < chase.kills) cue("down");
      if (s.hits < chase.hits) cue("hit");
      if (s.misses < chase.misses) cue("miss");
      if (cargo <= 40) cue("critical");
      if (condition !== null && condition <= 55) cue("smoke");
      s.stopped = Math.abs(van?.speed ?? 0) < 1 ? s.stopped + dt : 0;
      if (s.stopped > 2 && s.time >= (s.nextStuck ?? 0)) {
        cue("stuck");
        s.nextStuck = s.time + 12;
      }
      let gap = Infinity;
      if (van) for (const b of chase.bikers) {
        if (b.hp > 0) gap = Math.min(gap, Math.hypot(van.x - b.x, van.z - b.z));
      }
      if (gap < 14) cue("demand");
      if (s.closest < 14 && gap > 23 && gap < Infinity) cue("lead");
      s.closest = Math.min(gap, s.closest);
    } else if (chase.phase === "quiet") {
      if (s.phase === "chasing") cue("lull");
      if (phase === "approach" && s.time < 4) cue("ride");
    } else {
      if (s.phase === "chasing") cue(chase.phase);
      if (van && Math.hypot(van.x - run.objective.x, van.z - run.objective.z) < 58) cue("finish");
    }
    if (run.remainingSec > 0 && run.remainingSec <= 12 && !recover) cue("hurry");
    s.phase = chase.phase;
    s.recover = recover;
    s.killed = chase.kills;
    s.hits = chase.hits;
    s.misses = chase.misses;
    speak(s);
  }
  return { update, reset: end };
}
