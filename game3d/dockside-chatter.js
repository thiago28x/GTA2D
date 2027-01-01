import { viceKeyText as t } from "./vice-key-mission-i18n.js";
import { HUD_TIER, TOAST_PRIORITY } from "./hud-director.js";

const lines = {
  ride: ["Travis · Why does the glove box have a lock on the INSIDE?", "Travis · You smell fish? Good. Keep telling yourself it’s fish."],
  first: ["Travis · Bikes! They want the crate. You drive, I shoot!"],
  wave: ["You · More bikes! Who the hell did you piss off?", "Travis · Oh, good. They brought the whole damn club!"],
  demand: ["Biker · Pull over or we peel this van like a can!", "Biker · Give us the box and keep your teeth!"],
  miss: ["You · That was my mirror, asshole!", "Travis · That one parted my hair!"],
  hit: ["Travis · They’re punching holes in the cooler!", "You · I can see daylight through the door!"],
  down: ["Travis · One down! Watch the road!", "You · There goes his bike!", "Travis · Eat asphalt, jackass!"],
  smoke: ["You · That’s smoke, Travis. We’re losing the engine!"],
  critical: ["Travis · The crate’s coming apart! Get us out!"],
  stuck: ["Travis · Hit the gas! We’re sitting ducks!", "You · I’m trying! Get ’em off my bumper!"],
  lead: ["Travis · We’re pulling away. Floor it!"],
  escaped: ["You · Mirrors are clear. How’s the box?"],
  cleared: ["Travis · That’s the last one. My ears are ringing."],
  finish: ["Travis · There’s Sundial. Park it in the green bay!"],
  hurry: ["Travis · The ice is slush! Move, move, MOVE!"],
  recover: ["Travis · Wrong way! Get back in Redban’s van!"],
};

const TOAST = "dockside-speech";

// Subtitles share the timed mission shortcut. Keep just the most urgent recent
// beat so an interrupted or lagging client never recites the fight afterwards.
export function createDocksideChatter(missionHud) {
  const { shortcut, hudDirector } = missionHud;
  let stats, speech, session;
  function start() {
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
    session = { time: 0, stopped: 0, said: new Set(), next: 0, turns: {}, closest: Infinity };
  }
  function end() {
    if (!session) return;
    hudDirector.dismissToast(TOAST);
    stats.remove();
    speech.remove();
    shortcut.classList.remove("dockside-drive", "drive-paused", "in-danger");
    session = null;
  }
  function cue(key, priority = 1, ttl = 2.5) {
    const s = session;
    if (s.said.has(key) || (s.pending && s.pending.priority > priority)) return;
    s.pending = { key, priority, until: s.time + ttl };
  }
  function speak(s) {
    const item = s.pending;
    if (!item || s.time < s.next || hudDirector.currentToastId || shortcut.hidden) return;
    s.pending = null;
    if (item.until < s.time) return;
    const { key } = item;
    const options = lines[key];
    const index = s.turns[key] ?? Math.floor(Math.random() * options.length);
    s.turns[key] = (index + 1) % options.length;
    if (key !== "down" && key !== "stuck" && key !== "recover") s.said.add(key);
    s.next = s.time + 3.2;
    hudDirector.enqueueToast({
      id: TOAST, priority: TOAST_PRIORITY.OBJECTIVE, durationMs: 2750,
      isValid: () => session === s && s.time <= item.until, requeueOnInterrupt: false,
      show() { speech.textContent = t(options[index]); speech.hidden = false; },
      hide() { speech.hidden = true; },
    });
  }
  function update(run, van, player, dt, enabled = true) {
    const dock = run?.objective?.dockside;
    if (run?.status !== "active" || dock?.stage !== "delivery" || !dock.chase) return end();
    if (!session) start();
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
    const fighting = chase.phase === "chasing";
    const goal = recover ? "Return to Redban’s van" : dock.phase === "unloading" ? "Unloading…"
      : fighting ? "Lose the bikes" : "Sundial Bait & Ice";
    if (s.condition !== condition || s.cargo !== cargo || s.kills !== chase.kills || s.goal !== goal) {
      s.condition = condition;
      s.cargo = cargo;
      s.kills = chase.kills;
      s.goal = goal;
      stats.textContent = `${t(goal)} · ${t("Cargo")} ${cargo}% · ${t("Van")} ${condition === null ? "—" : condition + "%"} · ${t("Down")} ${chase.kills}`;
      shortcut.classList.toggle("in-danger", cargo <= 40 || (condition !== null && condition <= 35));
    }
    if (recover) {
      if (!s.recover) cue("recover", 10);
    } else if (fighting) {
      if (s.phase !== chase.phase) cue(chase.wave > 1 ? "wave" : "first", 9, 5);
      if (s.wave < chase.wave) cue("wave", 8, 4);
      if (s.killed < chase.kills) cue("down", 6, 3.5);
      if (s.hits < chase.hits) cue("hit", 4);
      if (s.misses < chase.misses) cue("miss", 3);
      if (cargo <= 40) cue("critical", 8);
      if (condition !== null && condition <= 55) cue("smoke", 7);
      s.stopped = Math.abs(van?.speed ?? 0) < 1 ? s.stopped + dt : 0;
      if (s.stopped > 2 && s.time >= (s.nextStuck ?? 0)) {
        cue("stuck", 5);
        s.nextStuck = s.time + 12;
      }
      let gap = Infinity;
      if (van) for (const b of chase.bikers) {
        if (b.hp > 0) gap = Math.min(gap, Math.hypot(van.x - b.x, van.z - b.z));
      }
      if (gap < 14) cue("demand");
      if (s.closest < 14 && gap > 23 && gap < Infinity) cue("lead", 3);
      s.closest = Math.min(gap, s.closest);
    } else if (chase.phase === "quiet") {
      if (s.time < 4) cue("ride");
    } else {
      if (s.phase === "chasing") cue(chase.phase, 9, 4);
      if (van && Math.hypot(van.x - run.objective.x, van.z - run.objective.z) < 58) cue("finish", 5);
    }
    if (run.remainingSec > 0 && run.remainingSec <= 12 && !recover) cue("hurry", 7);
    s.phase = chase.phase;
    s.recover = recover;
    s.killed = chase.kills;
    s.wave = chase.wave;
    s.hits = chase.hits;
    s.misses = chase.misses;
    speak(s);
  }
  return { update };
}
