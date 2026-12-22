import { gameText as t } from "./game-ui-locale.js";
// Floating neon Club Hype combo HUD for the bar "make it rain" mechanic.
// Self-injects scoped styles so it needs no global stylesheet edits.

const STYLE_ID = "vk-rain-hype-style";

const STYLES = `
.vk-rain-hype {
  position: fixed;
  top: 74px;
  left: 50%;
  transform: translateX(-50%) translateY(-10px) scale(0.92);
  z-index: 42;
  pointer-events: none;
  min-width: 230px;
  padding: 10px 16px 11px;
  border-radius: 14px;
  background: linear-gradient(150deg, rgba(20, 10, 34, 0.88), rgba(11, 7, 22, 0.92));
  border: 1.5px solid var(--hype-color, #5ef083);
  box-shadow:
    0 10px 28px rgba(0, 0, 0, 0.48),
    0 0 22px color-mix(in srgb, var(--hype-color, #5ef083) 40%, transparent),
    inset 0 0 14px color-mix(in srgb, var(--hype-color, #5ef083) 14%, transparent);
  color: #fff;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  text-align: center;
  opacity: 0;
  transition: opacity 0.22s ease, transform 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.25), border-color 0.2s ease, box-shadow 0.2s ease;
  backdrop-filter: blur(8px);
}
.vk-rain-hype.is-visible {
  opacity: 1;
  transform: translateX(-50%) translateY(0) scale(1);
}
.vk-rain-hype.is-pop {
  animation: vk-rain-pop 0.26s cubic-bezier(0.18, 1.45, 0.35, 1);
}
.vk-rain-hype.is-tier-up {
  animation: vk-rain-tier-up 0.46s cubic-bezier(0.18, 1.4, 0.35, 1);
}
.vk-rain-hype.is-shake {
  animation: vk-rain-shake 0.34s ease;
}
.vk-rain-hype-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 2px;
}
.vk-rain-hype-tier {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--hype-color, #5ef083);
  text-shadow: 0 0 10px color-mix(in srgb, var(--hype-color, #5ef083) 65%, transparent);
}
.vk-rain-hype-cost {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--hype-color, #5ef083) 20%, rgba(255, 255, 255, 0.06));
  color: #fff;
  border: 1px solid color-mix(in srgb, var(--hype-color, #5ef083) 50%, transparent);
}
.vk-rain-hype-main {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 10px;
  line-height: 1.05;
  margin: 2px 0 7px;
}
.vk-rain-hype-mult {
  font-size: 30px;
  font-weight: 900;
  font-style: italic;
  letter-spacing: -0.02em;
  color: var(--hype-color, #5ef083);
  text-shadow: 0 0 16px color-mix(in srgb, var(--hype-color, #5ef083) 75%, transparent);
}
.vk-rain-hype-streak {
  font-size: 13px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.85);
}
.vk-rain-hype-pips {
  display: flex;
  gap: 4px;
  justify-content: center;
  margin-bottom: 7px;
}
.vk-rain-hype-pip {
  width: 14px;
  height: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  transition: background 0.15s ease, box-shadow 0.15s ease;
}
.vk-rain-hype-pip.is-filled {
  background: var(--hype-color, #5ef083);
  box-shadow: 0 0 6px var(--hype-color, #5ef083);
}
.vk-rain-hype-timer-track {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}
.vk-rain-hype-timer-fill {
  height: 100%;
  width: 100%;
  background: linear-gradient(90deg, var(--hype-color, #5ef083), #ffffff);
  transform-origin: left center;
  transform: scaleX(1);
}
.vk-rain-hype-float {
  position: absolute;
  left: 50%;
  top: -8px;
  font-size: 13px;
  font-weight: 900;
  color: var(--hype-color, #5ef083);
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.8);
  pointer-events: none;
  animation: vk-rain-float 0.65s ease-out forwards;
  white-space: nowrap;
}
@keyframes vk-rain-pop {
  0% { transform: translateX(-50%) scale(0.95); }
  45% { transform: translateX(-50%) scale(1.08); }
  100% { transform: translateX(-50%) scale(1); }
}
@keyframes vk-rain-tier-up {
  0% { transform: translateX(-50%) scale(0.92); filter: brightness(1.0); }
  40% { transform: translateX(-50%) scale(1.18); filter: brightness(1.55); }
  100% { transform: translateX(-50%) scale(1); filter: brightness(1.0); }
}
@keyframes vk-rain-shake {
  0%, 100% { transform: translateX(-50%); }
  22% { transform: translateX(calc(-50% - 8px)); }
  50% { transform: translateX(calc(-50% + 8px)); }
  78% { transform: translateX(calc(-50% - 4px)); }
}
@keyframes vk-rain-float {
  0% { opacity: 1; transform: translateX(-50%) translateY(0) scale(0.95); }
  100% { opacity: 0; transform: translateX(-50%) translateY(-28px) scale(1.12); }
}
`;

const PIP_COUNT = 10;

export class MakeItRainHUD {
  constructor() {
    this._ensureStyles();
    this.root = document.createElement("div");
    this.root.className = "vk-rain-hype";
    this.root.setAttribute("aria-live", "polite");

    const top = document.createElement("div");
    top.className = "vk-rain-hype-top";
    this.tierEl = document.createElement("span");
    this.tierEl.className = "vk-rain-hype-tier";
    this.costEl = document.createElement("span");
    this.costEl.className = "vk-rain-hype-cost";
    top.append(this.tierEl, this.costEl);

    const main = document.createElement("div");
    main.className = "vk-rain-hype-main";
    this.multEl = document.createElement("span");
    this.multEl.className = "vk-rain-hype-mult";
    this.streakEl = document.createElement("span");
    this.streakEl.className = "vk-rain-hype-streak";
    main.append(this.multEl, this.streakEl);

    const pipsWrap = document.createElement("div");
    pipsWrap.className = "vk-rain-hype-pips";
    this.pips = [];
    for (let i = 0; i < PIP_COUNT; i++) {
      const pip = document.createElement("span");
      pip.className = "vk-rain-hype-pip";
      pipsWrap.appendChild(pip);
      this.pips.push(pip);
    }

    const track = document.createElement("div");
    track.className = "vk-rain-hype-timer-track";
    this.timerFill = document.createElement("div");
    this.timerFill.className = "vk-rain-hype-timer-fill";
    track.appendChild(this.timerFill);

    this.root.append(top, main, pipsWrap, track);
    document.body.appendChild(this.root);

    this._lastMultiplier = 0;
    this._hideTimer = null;
  }

  _ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = STYLES;
    document.head.appendChild(style);
  }

  _restartAnim(cls) {
    this.root.classList.remove("is-pop", "is-tier-up", "is-shake");
    // Force reflow so rapid presses replay the pop cleanly.
    void this.root.offsetWidth;
    this.root.classList.add(cls);
  }

  _spawnFloat(text) {
    const el = document.createElement("span");
    el.className = "vk-rain-hype-float";
    el.textContent = t(text);
    this.root.appendChild(el);
    window.setTimeout(() => el.remove(), 680);
  }

  showHit({ combo = 1, multiplier = 1, tierLabel = "WARMING UP", tierColor = "#5ef083", cost = 5, comboWindowMs = 2400 }) {
    const tierUp = multiplier > this._lastMultiplier && this._lastMultiplier > 0;
    this._lastMultiplier = multiplier;

    this.root.style.setProperty("--hype-color", tierColor);
    this.tierEl.textContent = t(tierLabel);
    this.costEl.textContent = t(`-$${cost}`);
    this.multEl.textContent = `x${multiplier}`;
    this.streakEl.textContent = t(combo >= 10 ? `${combo} HIT 🔥` : `${combo} HIT`);

    const filled = Math.min(PIP_COUNT, combo);
    for (let i = 0; i < this.pips.length; i++) {
      this.pips[i].classList.toggle("is-filled", i < filled);
    }

    // Reset decaying combo timer bar.
    this.timerFill.style.transition = "none";
    this.timerFill.style.transform = "scaleX(1)";
    void this.timerFill.offsetWidth;
    this.timerFill.style.transition = `transform ${comboWindowMs}ms linear`;
    this.timerFill.style.transform = "scaleX(0)";

    this.root.classList.add("is-visible");
    this._restartAnim(tierUp ? "is-tier-up" : "is-pop");
    this._spawnFloat(tierUp ? `${tierLabel}! -$${cost}` : `-$${cost}`);

    window.clearTimeout(this._hideTimer);
    this._hideTimer = window.setTimeout(() => this.hide(), comboWindowMs + 120);
  }

  showBroke(cost = 5) {
    this.root.style.setProperty("--hype-color", "#ff5b6e");
    this.tierEl.textContent = t("LOW CASH");
    this.costEl.textContent = t(`NEED $${cost}`);
    this.root.classList.add("is-visible");
    this._restartAnim("is-shake");
    window.clearTimeout(this._hideTimer);
    this._hideTimer = window.setTimeout(() => this.hide(), 1300);
  }

  hide() {
    window.clearTimeout(this._hideTimer);
    this._hideTimer = null;
    this._lastMultiplier = 0;
    this.root.classList.remove("is-visible", "is-pop", "is-tier-up", "is-shake");
  }

  dispose() {
    this.hide();
    this.root.remove();
  }
}
