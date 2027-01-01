import { gameText as t } from "./game-ui-locale.js";
// Crime leveling HUD: XP bar, spree pool indicator, +N popups, level-up toast.
// All state comes from the server (snapshot.crime); this only renders it.
import { API_URL } from "./auth.js";

const POPUP_MS = 1600;
const TOAST_MS = 3600;
const XP_MS = 3000;
const XP_FADE_MS = 350;
const SPREE_MS = 2800;
const SPREE_FADE_MS = 400;
const COMBO_WINDOW_MS = 5000;
const COMBO_FAST_MS = 2000;
const COMBO_FADE_MS = 280;
const COMBO_MILESTONES = new Set([3, 5, 10, 15, 20, 25]);
const COMBO_EVENTS = new Set(["killNpc", "killPolice", "runOver", "destroyVehicle", "carjack"]);

const COMBO_CALLOUTS = {
  kill: [
    [10, "UNSTOPPABLE!"],
    [8, "RAMPAGE!"],
    [5, "MEGA KILL!"],
    [4, "QUAD KILL!"],
    [3, "TRIPLE KILL!"],
    [2, "DOUBLE KILL!"],
  ],
  runOver: [
    [8, "SIDEWALK SWEEPER!"],
    [5, "HUMAN PLOW!"],
    [3, "BOWLING!"],
    [2, "SPEED BUMP!"],
  ],
  cop: [
    [5, "PUBLIC ENEMY!"],
    [3, "PRECINCT PROBLEM!"],
    [2, "BADGE BUSTER!"],
  ],
  wreck: [
    [5, "CARMAGEDDON!"],
    [3, "CHAIN REACTION!"],
    [2, "SCRAP YARD!"],
  ],
  generic: [
    [15, "MAYHEM!"],
    [10, "CHAOS KING!"],
    [5, "ON FIRE!"],
    [3, "COMBO!"],
    [2, "CHAIN!"],
  ],
};

function pickCallout(table, count) {
  for (const [min, label] of table) {
    if (count >= min) return label;
  }
  return null;
}

class ComboTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.total = 0;
    this.kills = 0;
    this.runOvers = 0;
    this.cops = 0;
    this.wrecks = 0;
    this.lastAt = 0;
  }

  record(kind, now = Date.now()) {
    if (!COMBO_EVENTS.has(kind)) return null;
    const elapsed = this.lastAt ? now - this.lastAt : Infinity;
    if (elapsed > COMBO_WINDOW_MS) this.reset();
    this.lastAt = now;
    this.total++;

    const isKill = kind === "killNpc" || kind === "killPolice";
    if (isKill) this.kills++;
    if (kind === "killPolice") this.cops++;
    if (kind === "runOver") this.runOvers++;
    if (kind === "destroyVehicle") this.wrecks++;

    // Only surface the big combo UI once the player has at least a x2 chain.
    if (this.total < 2) return null;

    let label = null;
    if (kind === "killPolice" && this.cops >= 2) {
      label = pickCallout(COMBO_CALLOUTS.cop, this.cops);
    } else if (kind === "runOver" && this.runOvers >= 2) {
      label = pickCallout(COMBO_CALLOUTS.runOver, this.runOvers);
    } else if (kind === "destroyVehicle" && this.wrecks >= 2) {
      label = pickCallout(COMBO_CALLOUTS.wreck, this.wrecks);
    } else if (isKill && this.kills >= 2) {
      label = pickCallout(COMBO_CALLOUTS.kill, this.kills);
    }
    if (!label) label = pickCallout(COMBO_CALLOUTS.generic, this.total) ?? "COMBO!";

    const fast = elapsed <= COMBO_FAST_MS;
    const kicker = fast
      ? (this.total >= 5 ? "HOT STREAK!" : elapsed <= 1100 ? "BACK-TO-BACK!" : "FAST!")
      : null;

    const milestone = COMBO_MILESTONES.has(this.total) || (this.total > 25 && this.total % 5 === 0);
    const tier = this.total >= 10 ? 3 : this.total >= 5 ? 2 : 1;

    return { count: this.total, label, kicker, milestone, tier };
  }
}

function ensureLayer() {
  let layer = document.getElementById("crimeFx");
  if (layer) return layer;
  layer = document.createElement("div");
  layer.id = "crimeFx";
  Object.assign(layer.style, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    overflow: "hidden",
    zIndex: "6",
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  });
  document.body.appendChild(layer);
  return layer;
}

let audioCtx = null;
function levelUpSound() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime;
    // Little three-note fanfare, no asset needed.
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.16, t + i * 0.11 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 0.34);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 0.36);
    });
  } catch {}
}

function comboSound(count, milestone) {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime;
    const base = Math.min(880, 330 + count * 28);
    const notes = milestone ? [base, base * 1.25] : [base];
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = milestone ? "square" : "triangle";
      osc.frequency.value = freq;
      const start = t + i * 0.055;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(milestone ? 0.09 : 0.07, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (milestone ? 0.22 : 0.11));
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + (milestone ? 0.24 : 0.13));
    });
  } catch {}
}

export class CrimeUI {
  constructor({ onLevelUp = null } = {}) {
    this.onLevelUp = onLevelUp;
    this.levelEl = document.getElementById("hudLevel");
    this.titleEl = document.getElementById("hudTitle");
    this.textEl = document.getElementById("hudXpText");
    this.fillEl = document.getElementById("hudXpFill");
    this.xpEl = document.getElementById("hudXpWidget");
    this.xpKey = null;
    this.lastXpPct = 0;
    this.xpFadeTimer = null;
    this.xpHideTimer = null;
    this.spreeEl = document.getElementById("hudSpree");
    this.comboEl = document.getElementById("hudCombo");
    this.combo = new ComboTracker();
    this.comboFadeTimer = null;
    this.comboHideTimer = null;
    this.state = null;
    this.popupSlot = 0;
    this.lastSpree = 0;
    this.lastStreak = 0;
    this.spreeFadeTimer = null;
    this.spreeHideTimer = null;
  }

  ensureComboEls() {
    if (!this.comboEl) return null;
    if (!this.comboEl.dataset.ready) {
      const kicker = document.createElement("div");
      kicker.className = "combo-kicker";
      kicker.hidden = true;
      const badge = document.createElement("div");
      badge.className = "combo-badge";
      const main = document.createElement("div");
      main.className = "combo-main";
      const mult = document.createElement("span");
      mult.className = "combo-mult";
      const label = document.createElement("span");
      label.className = "combo-label";
      main.append(mult, label);
      const timer = document.createElement("div");
      timer.className = "combo-timer";
      const fill = document.createElement("div");
      fill.className = "combo-timer-fill";
      timer.append(fill);
      badge.append(main, timer);
      this.comboEl.append(kicker, badge);
      this.comboEl.dataset.ready = "1";
      this.comboParts = { kicker, mult, label, fill };
    }
    return this.comboParts;
  }

  hideCombo(reset = true) {
    clearTimeout(this.comboFadeTimer);
    clearTimeout(this.comboHideTimer);
    this.comboFadeTimer = null;
    this.comboHideTimer = null;
    if (reset) this.combo.reset();
    if (this.comboEl) {
      this.comboEl.hidden = true;
      this.comboEl.classList.remove("is-fading", "is-pop", "is-milestone", "is-t1", "is-t2", "is-t3");
    }
  }

  showCombo(info) {
    const parts = this.ensureComboEls();
    if (!parts) return;
    clearTimeout(this.comboFadeTimer);
    clearTimeout(this.comboHideTimer);

    parts.mult.textContent = `x${info.count}`;
    parts.label.textContent = t(info.label);
    parts.kicker.hidden = !info.kicker;
    if (info.kicker) parts.kicker.textContent = t(info.kicker);

    this.comboEl.hidden = false;
    this.comboEl.classList.remove("is-fading", "is-pop", "is-milestone", "is-t1", "is-t2", "is-t3");
    this.comboEl.classList.add(`is-t${info.tier}`);

    // Restart drain bar transition cleanly.
    parts.fill.style.transition = "none";
    parts.fill.style.transform = "scaleX(1)";
    void this.comboEl.offsetWidth;
    this.comboEl.classList.add(info.milestone ? "is-milestone" : "is-pop");
    parts.fill.style.transition = `transform ${COMBO_WINDOW_MS}ms linear`;
    parts.fill.style.transform = "scaleX(0)";

    comboSound(info.count, info.milestone);

    this.comboFadeTimer = setTimeout(() => {
      this.comboEl.classList.add("is-fading");
    }, COMBO_WINDOW_MS - COMBO_FADE_MS);
    this.comboHideTimer = setTimeout(() => {
      this.hideCombo(true);
    }, COMBO_WINDOW_MS);
  }

  hideXp() {
    clearTimeout(this.xpFadeTimer);
    clearTimeout(this.xpHideTimer);
    this.xpFadeTimer = null;
    this.xpHideTimer = null;
    if (this.xpEl) {
      this.xpEl.hidden = true;
      this.xpEl.classList.remove("is-fading");
    }
  }

  // Show the XP widget after a points change, animate the fill from its
  // last shown width, then fade it back out when changes stop.
  flashXp(pct) {
    if (!this.xpEl || !this.fillEl) return;
    clearTimeout(this.xpFadeTimer);
    clearTimeout(this.xpHideTimer);
    this.xpEl.classList.remove("is-fading");
    if (this.xpEl.hidden) {
      this.fillEl.style.transition = "none";
      this.fillEl.style.width = `${this.lastXpPct}%`;
      this.xpEl.hidden = false;
      void this.xpEl.offsetWidth;
      this.fillEl.style.transition = "";
    }
    this.fillEl.style.width = `${pct}%`;
    this.lastXpPct = pct;
    this.xpFadeTimer = setTimeout(() => {
      this.xpEl?.classList.add("is-fading");
    }, XP_MS - XP_FADE_MS);
    this.xpHideTimer = setTimeout(() => this.hideXp(), XP_MS);
  }

  hideSpree() {
    clearTimeout(this.spreeFadeTimer);
    clearTimeout(this.spreeHideTimer);
    this.spreeFadeTimer = null;
    this.spreeHideTimer = null;
    if (this.spreeEl) {
      this.spreeEl.hidden = true;
      this.spreeEl.classList.remove("is-fading", "is-pop");
    }
  }

  flashSpree(spree, streakCount) {
    if (!this.spreeEl) return;
    clearTimeout(this.spreeFadeTimer);
    clearTimeout(this.spreeHideTimer);
    const streak = streakCount > 0 ? ` · streak x${streakCount + 1}` : "";
    this.spreeEl.textContent = `🔥 ${spree} pts${streak}`;
    this.spreeEl.hidden = false;
    this.spreeEl.classList.remove("is-fading", "is-pop");
    // Restart pop animation when updated again while visible.
    void this.spreeEl.offsetWidth;
    this.spreeEl.classList.add("is-pop");
    this.spreeFadeTimer = setTimeout(() => {
      this.spreeEl.classList.add("is-fading");
    }, SPREE_MS - SPREE_FADE_MS);
    this.spreeHideTimer = setTimeout(() => {
      this.hideSpree();
    }, SPREE_MS);
  }

  update(crime) {
    if (!crime) return;
    this.state = crime;
    if (this.levelEl) this.levelEl.textContent = t(`Lv ${crime.level}`);
    if (this.titleEl) this.titleEl.textContent = t(crime.title);
    if (this.textEl) this.textEl.textContent = `${crime.into}/${crime.needed}`;
    const pct = Math.round(crime.fraction * 100);
    // Only render the bar when points actually change; the first snapshot
    // just records state so it does not flash on login.
    const xpKey = `${crime.level}|${crime.points}|${crime.into}|${crime.needed}`;
    const xpChanged = this.xpKey !== null && xpKey !== this.xpKey;
    this.xpKey = xpKey;
    if (xpChanged) this.flashXp(pct);
    else if (this.fillEl && this.xpEl && !this.xpEl.hidden) this.fillEl.style.width = `${pct}%`;
    else if (this.fillEl) this.lastXpPct = pct;
    if (this.spreeEl) {
      if (crime.spree <= 0) {
        this.hideSpree();
      } else if (crime.spree !== this.lastSpree || crime.streak !== this.lastStreak) {
        this.flashSpree(crime.spree, crime.streak);
      }
      this.lastSpree = crime.spree;
      this.lastStreak = crime.streak;
    }
    this.updateProfile(crime);
    for (const event of crime.events ?? []) this.showEvent(event);
  }

  updateProfile(crime) {
    const set = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(value);
    };
    set("profileLevel", crime.level);
    set("profileTitle", t(crime.title));
    set("profilePoints", crime.points);
    set("profileKills", crime.counters.kills);
    set("profileCarsStolen", crime.counters.carsStolen);
    set("profileMissions", crime.counters.missions);
    set("profileFares", crime.counters.fares);
    set("profileEscapes", crime.counters.escapes);
    set("profileArrests", crime.counters.arrests);
    set("profileXpText", t(`${crime.into}/${crime.needed} pts to level ${crime.level + 1}`));
    const fill = document.getElementById("profileXpFill");
    if (fill) fill.style.width = `${Math.round(crime.fraction * 100)}%`;
  }

  showEvent(event) {
    if (event.kind === "levelUp") return this.showLevelUp(event);
    if (event.kind === "busted") {
      this.hideCombo(true);
    } else {
      const info = this.combo.record(event.kind);
      if (info) this.showCombo(info);
    }
    const layer = ensureLayer();
    const el = document.createElement("div");
    el.className = "crime-popup";
    const banked = event.banked;
    const lost = event.lost > 0;
    el.textContent = lost
      ? `${t(event.label)} −${event.lost} pts`
      : `+${event.amount} ${t(event.label)}`;
    Object.assign(el.style, {
      position: "absolute",
      right: "22px",
      top: `${200 + (this.popupSlot++ % 4) * 26}px`,
      color: lost ? "#ff5b4d" : banked ? "#8ee63a" : "#ffc61a",
      fontSize: "17px",
      fontWeight: "900",
      letterSpacing: "0.02em",
      textShadow: "-2px -2px 0 #23203a, 2px -2px 0 #23203a, -2px 2px 0 #23203a, 2px 2px 0 #23203a, 3px 3px 0 rgba(23,20,43,0.5)",
      whiteSpace: "nowrap",
      opacity: "1",
      transition: `opacity ${POPUP_MS}ms ease-out, transform ${POPUP_MS}ms ease-out`,
    });
    layer.appendChild(el);
    // Visible by default; fade/rise is progressive enhancement only.
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(-44px)";
    }, 60);
    setTimeout(() => el.remove(), POPUP_MS + 100);
  }

  showLevelUp(event) {
    levelUpSound();
    if (this.onLevelUp) {
      const cash = event.cash ? ` · +$${event.cash}` : "";
      this.onLevelUp(`${t(`LEVEL ${event.level}`)} · ${t(event.title)}${cash}`, TOAST_MS);
      return;
    }
    const layer = ensureLayer();
    const el = document.createElement("div");
    el.className = "crime-toast";
    el.innerHTML = "";
    const head = document.createElement("div");
    head.className = "crime-toast-head";
    head.textContent = t(`LEVEL ${event.level}`);
    Object.assign(head.style, { fontSize: "34px", fontWeight: "900", color: "#f6c667" });
    const sub = document.createElement("div");
    sub.className = "crime-toast-sub";
    sub.textContent = `${t(event.title)}${event.cash ? ` · +$${event.cash} bonus` : ""}`;
    Object.assign(sub.style, { fontSize: "16px", fontWeight: "800", color: "#f5efe0" });
    el.append(head, sub);
    Object.assign(el.style, {
      position: "absolute",
      left: "50%",
      top: "27%",
      textAlign: "center",
      padding: "14px 30px",
      transform: "translate(-50%, 0) rotate(-1.2deg)",
      letterSpacing: "0.06em",
      whiteSpace: "nowrap",
      opacity: "1",
      transition: "opacity 450ms ease-out",
    });
    layer.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; }, TOAST_MS - 450);
    setTimeout(() => el.remove(), TOAST_MS + 50);
  }
}

/** Fetch the public top-10 and render it into the player-menu tab. */
export async function loadLeaderboard(ownName) {
  const list = document.getElementById("leaderboardList");
  if (!list) return;
  try {
    const res = await fetch(`${API_URL}/leaderboard`);
    const board = await res.json();
    const entries = board.entries ?? [];
    list.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement("div");
      empty.className = "people-empty";
      empty.textContent = t("No bounties yet — be the first name on the poster.");
      list.append(empty);
      return;
    }
    for (const entry of entries) {
      const row = document.createElement("div");
      row.className = "leaderboard-row" + (ownName && entry.name === ownName ? " me" : "");
      const rank = document.createElement("span");
      rank.className = "leaderboard-rank";
      rank.textContent = `#${entry.rank}`;
      const name = document.createElement("span");
      name.className = "leaderboard-name";
      name.textContent = entry.name;
      const title = document.createElement("span");
      title.textContent = `${t(entry.title)} · ${t(`Lv ${entry.level}`)} · $${new Intl.NumberFormat("en-US").format(entry.money)} · ${t(`${entry.kills} kills`)} · ${t(`${entry.missions} jobs`)}`;
      name.append(title);
      const points = document.createElement("span");
      points.className = "leaderboard-points";
      points.textContent = `${new Intl.NumberFormat("en-US").format(entry.points)} pts`;
      row.append(rank, name, points);
      list.append(row);
    }
  } catch {
    list.replaceChildren();
    const empty = document.createElement("div");
    empty.className = "people-empty";
    empty.textContent = t("Leaderboard unavailable offline.");
    list.append(empty);
  }
}
