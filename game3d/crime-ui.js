// Crime leveling HUD: XP bar, spree pool indicator, +N popups, level-up toast.
// All state comes from the server (snapshot.crime); this only renders it.
import { API_URL } from "./auth.js";

const POPUP_MS = 1600;
const TOAST_MS = 3600;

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
  const style = document.createElement("style");
  style.textContent = `
    @keyframes crime-popup {
      0% { opacity: 0; transform: translateY(8px) scale(0.9); }
      12% { opacity: 1; transform: translateY(0) scale(1.08); }
      30% { transform: translateY(-6px) scale(1); }
      100% { opacity: 0; transform: translateY(-44px) scale(1); }
    }
    @keyframes crime-toast {
      0% { opacity: 0; transform: translate(-50%, -16px) scale(0.92); }
      10% { opacity: 1; transform: translate(-50%, 0) scale(1.04); }
      18% { transform: translate(-50%, 0) scale(1); }
      85% { opacity: 1; }
      100% { opacity: 0; transform: translate(-50%, -10px) scale(1); }
    }
  `;
  document.head.appendChild(style);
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

export class CrimeUI {
  constructor() {
    this.levelEl = document.getElementById("hudLevel");
    this.titleEl = document.getElementById("hudTitle");
    this.textEl = document.getElementById("hudXpText");
    this.fillEl = document.getElementById("hudXpFill");
    this.spreeEl = document.getElementById("hudSpree");
    this.state = null;
    this.popupSlot = 0;
  }

  update(crime) {
    if (!crime) return;
    this.state = crime;
    if (this.levelEl) this.levelEl.textContent = `Lv ${crime.level}`;
    if (this.titleEl) this.titleEl.textContent = crime.title;
    if (this.textEl) this.textEl.textContent = `${crime.into}/${crime.needed}`;
    if (this.fillEl) this.fillEl.style.width = `${Math.round(crime.fraction * 100)}%`;
    if (this.spreeEl) {
      const show = crime.spree > 0;
      this.spreeEl.hidden = !show;
      if (show) {
        const streak = crime.streak > 0 ? ` · streak x${crime.streak + 1}` : "";
        this.spreeEl.textContent = `🔥 ${crime.spree} pts at risk${streak} — escape to bank`;
      }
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
    set("profileTitle", crime.title);
    set("profilePoints", crime.points);
    set("profileKills", crime.counters.kills);
    set("profileCarsStolen", crime.counters.carsStolen);
    set("profileMissions", crime.counters.missions);
    set("profileFares", crime.counters.fares);
    set("profileEscapes", crime.counters.escapes);
    set("profileArrests", crime.counters.arrests);
    set("profileXpText", `${crime.into}/${crime.needed} pts to level ${crime.level + 1}`);
    const fill = document.getElementById("profileXpFill");
    if (fill) fill.style.width = `${Math.round(crime.fraction * 100)}%`;
  }

  showEvent(event) {
    if (event.kind === "levelUp") return this.showLevelUp(event);
    const layer = ensureLayer();
    const el = document.createElement("div");
    const banked = event.banked;
    const lost = event.lost > 0;
    el.textContent = lost
      ? `${event.label} −${event.lost} pts`
      : `+${event.amount} ${event.label}${banked ? "" : " (at risk)"}`;
    Object.assign(el.style, {
      position: "absolute",
      right: "22px",
      top: `${150 + (this.popupSlot++ % 4) * 26}px`,
      color: lost ? "#ff7a6b" : banked ? "#9ef056" : "#f6c667",
      fontSize: "17px",
      fontWeight: "900",
      letterSpacing: "0.02em",
      textShadow: "-2px -2px 0 #1c1821, 2px -2px 0 #1c1821, -2px 2px 0 #1c1821, 2px 2px 0 #1c1821",
      animation: `crime-popup ${POPUP_MS}ms ease-out forwards`,
      whiteSpace: "nowrap",
    });
    layer.appendChild(el);
    setTimeout(() => el.remove(), POPUP_MS + 50);
  }

  showLevelUp(event) {
    levelUpSound();
    const layer = ensureLayer();
    const el = document.createElement("div");
    el.innerHTML = "";
    const head = document.createElement("div");
    head.textContent = `LEVEL ${event.level}`;
    Object.assign(head.style, { fontSize: "34px", fontWeight: "900", color: "#f6c667" });
    const sub = document.createElement("div");
    sub.textContent = `${event.title}${event.cash ? ` · +$${event.cash} bonus` : ""}`;
    Object.assign(sub.style, { fontSize: "16px", fontWeight: "800", color: "#f5efe0" });
    el.append(head, sub);
    Object.assign(el.style, {
      position: "absolute",
      left: "50%",
      top: "18%",
      transform: "translate(-50%, 0)",
      textAlign: "center",
      padding: "14px 30px",
      background: "rgba(28, 24, 33, 0.88)",
      border: "3px solid #f6c667",
      boxShadow: "5px 5px 0 rgba(0,0,0,0.7)",
      letterSpacing: "0.06em",
      textShadow: "2px 2px 0 #1c1821",
      animation: `crime-toast ${TOAST_MS}ms ease-out forwards`,
      whiteSpace: "nowrap",
    });
    layer.appendChild(el);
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
      empty.textContent = "No bounties yet — be the first name on the poster.";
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
      title.textContent = `${entry.title} · Lv ${entry.level}`;
      name.append(title);
      const points = document.createElement("span");
      points.className = "leaderboard-points";
      points.textContent = `${new Intl.NumberFormat("en-US").format(entry.points)} pts`;
      const meta = document.createElement("span");
      meta.className = "leaderboard-meta";
      meta.textContent = `$${new Intl.NumberFormat("en-US").format(entry.money)} · ${entry.kills} kills · ${entry.missions} jobs`;
      row.append(rank, name, points, meta);
      list.append(row);
    }
  } catch {
    list.replaceChildren();
    const empty = document.createElement("div");
    empty.className = "people-empty";
    empty.textContent = "Leaderboard unavailable offline.";
    list.append(empty);
  }
}
