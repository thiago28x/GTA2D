// Clicky UI sounds for every menu and button, shared by the game (which
// plays them through its SFX master gain) and the lobby / setup pages
// (which have no sound engine of their own and use the standalone player).
//
// One capture-phase listener set covers the whole page, so buttons added
// later, buttons inside modules, and buttons whose own click handler calls
// stopPropagation() (weapon HUD, weapon wheel, interior menus) all sound.
// Pointerdown gives instant feedback; the click listener is only a
// fallback for keyboard / programmatic activation and is de-duplicated.

export const UI_CLICK_SELECTOR = [
  "button",
  "a[href]",
  "[role='button']",
  "[role='tab']",
  "[role='menuitem']",
  "[role='menuitemradio']",
  "[role='option']",
  "[role='switch']",
  "summary",
  "label",
  "input[type='checkbox']",
  "input[type='radio']",
  "input[type='submit']",
  "input[type='button']",
  "input[type='reset']",
  ".person-card.is-tappable",
  "[data-ui-sfx]",
].join(",");

const KINDS = new Set([
  "click", "tab", "toggleOn", "toggleOff", "back", "confirm", "denied",
  "tick", "weapon", "weaponSame", "menuOpen", "menuClose",
]);

// Pure classification from a plain descriptor, so it is unit-testable
// without a DOM. `nextChecked` is the toggle state the press leads to.
export function uiClickKind({
  tag = "", role = "", type = "", id = "", className = "", ariaLabel = "",
  text = "", ariaPressed = null, nextChecked = null, disabled = false,
  ariaDisabled = false, dataUiSfx = null,
} = {}) {
  if (dataUiSfx === "none") return null;
  if (dataUiSfx && KINDS.has(dataUiSfx)) return dataUiSfx;
  if (disabled || ariaDisabled) return "denied";
  const classes = String(className).split(/\s+/);
  if (classes.includes("weapon-hud-slot") || classes.includes("weapon-wheel-slot")) {
    return "weapon";
  }
  if (role === "tab") return "tab";
  if (ariaPressed !== null && ariaPressed !== undefined) {
    return ariaPressed === "true" || ariaPressed === true ? "toggleOff" : "toggleOn";
  }
  if (type === "checkbox" || type === "radio" || role === "switch") {
    return nextChecked ? "toggleOn" : "toggleOff";
  }
  const haystack = `${id} ${className} ${ariaLabel}`
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  const label = String(text).trim().toLowerCase();
  if (/(^|[-_\s])(close|cancel|back|dismiss|exit)([-_\s]|$)/.test(haystack) ||
      label === "×" || label === "✕" || label === "close" || label === "cancel" ||
      label === "back") {
    return "back";
  }
  if (type === "submit") return "confirm";
  if (tag === "SELECT") return "tick";
  return "click";
}

function tone(ctx, output, { type = "triangle", f0, f1 = null, dur = 0.05, vol = 0.03, delay = 0, filterFreq = null }) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, f0), now);
  if (f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + Math.min(0.012, dur * 0.3));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  if (filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq;
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }
  gain.connect(output);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

// Short filtered noise burst: the actual "click" transient.
function clickNoise(ctx, output, { freq = 2600, freqEnd = null, q = 6, dur = 0.03, vol = 0.05, delay = 0 }) {
  const now = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(freq, now);
  if (freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(output);
  src.start(now);
  src.stop(now + dur + 0.02);
}

export function playUiClick(ctx, output, kind = "click") {
  if (!ctx || !output) return false;
  switch (kind) {
    case "tab":
      clickNoise(ctx, output, { freq: 3200, vol: 0.035, dur: 0.025 });
      tone(ctx, output, { f0: 880, f1: 760, dur: 0.04, vol: 0.022 });
      break;
    case "toggleOn":
      clickNoise(ctx, output, { freq: 2600, vol: 0.045 });
      tone(ctx, output, { f0: 740, f1: 990, dur: 0.06, vol: 0.03, delay: 0.03 });
      break;
    case "toggleOff":
      clickNoise(ctx, output, { freq: 2200, vol: 0.045 });
      tone(ctx, output, { f0: 740, f1: 520, dur: 0.06, vol: 0.03, delay: 0.03 });
      break;
    case "back":
      clickNoise(ctx, output, { freq: 1800, vol: 0.04 });
      tone(ctx, output, { f0: 520, f1: 380, dur: 0.06, vol: 0.028 });
      break;
    case "confirm":
      clickNoise(ctx, output, { freq: 2800, vol: 0.05 });
      tone(ctx, output, { f0: 660, dur: 0.05, vol: 0.03 });
      tone(ctx, output, { f0: 990, dur: 0.07, vol: 0.032, delay: 0.05 });
      break;
    case "denied":
      clickNoise(ctx, output, { freq: 700, q: 2, vol: 0.04, dur: 0.04 });
      tone(ctx, output, { type: "square", f0: 180, f1: 140, dur: 0.09, vol: 0.035, filterFreq: 700 });
      break;
    case "tick":
      clickNoise(ctx, output, { freq: 3400, vol: 0.025, dur: 0.02 });
      break;
    case "weapon": // mechanical click-clack of a weapon swap
      clickNoise(ctx, output, { freq: 2400, q: 8, vol: 0.07, dur: 0.035 });
      clickNoise(ctx, output, { freq: 1650, q: 8, vol: 0.06, dur: 0.04, delay: 0.055 });
      tone(ctx, output, { f0: 320, f1: 210, dur: 0.06, vol: 0.03, delay: 0.055 });
      break;
    case "weaponSame": // re-selecting the equipped weapon: one soft click
      clickNoise(ctx, output, { freq: 2200, q: 8, vol: 0.045, dur: 0.03 });
      break;
    case "menuOpen":
      clickNoise(ctx, output, { freq: 900, freqEnd: 1900, q: 1.4, vol: 0.03, dur: 0.09 });
      tone(ctx, output, { f0: 520, f1: 780, dur: 0.07, vol: 0.03 });
      break;
    case "menuClose":
      clickNoise(ctx, output, { freq: 1900, freqEnd: 900, q: 1.4, vol: 0.028, dur: 0.08 });
      tone(ctx, output, { f0: 760, f1: 480, dur: 0.07, vol: 0.028 });
      break;
    default: // "click"
      clickNoise(ctx, output, { freq: 2600, vol: 0.05 });
      tone(ctx, output, { f0: 660, f1: 520, dur: 0.05, vol: 0.03 });
      break;
  }
  return true;
}

function describe(el, phase) {
  const type = (el.getAttribute?.("type") || el.type || "").toLowerCase();
  let nextChecked = null;
  if (type === "checkbox" || type === "radio") {
    // On pointerdown the box has not flipped yet; on click it already has.
    nextChecked = phase === "pointerdown" ? !el.checked : Boolean(el.checked);
  }
  return {
    tag: el.tagName || "",
    role: el.getAttribute?.("role") || "",
    type,
    id: el.id || "",
    className: typeof el.className === "string" ? el.className : "",
    ariaLabel: el.getAttribute?.("aria-label") || "",
    text: (el.textContent || "").slice(0, 40),
    ariaPressed: el.getAttribute?.("aria-pressed"),
    nextChecked,
    disabled: Boolean(el.disabled),
    ariaDisabled: el.getAttribute?.("aria-disabled") === "true",
    dataUiSfx: el.getAttribute?.("data-ui-sfx"),
  };
}

// Install the page-wide listeners. `play(kind)` makes the sound;
// `skip(el)` excludes elements that have their own sound (gameplay hold
// buttons, weapon slots whose swap sound fires on select).
export function installUiClickSounds(play, { skip = null, root = null } = {}) {
  const doc = root || (typeof document !== "undefined" ? document : null);
  if (!doc || typeof play !== "function") return () => {};
  let lastEl = null;
  let lastAt = 0;
  let lastTickAt = 0;

  const sound = (el, phase) => {
    if (!el || el.closest?.("[hidden], [inert]")) return;
    if (skip?.(el)) return;
    const kind = uiClickKind(describe(el, phase));
    if (!kind) return;
    lastEl = el;
    lastAt = performance.now();
    play(kind);
  };

  const onPointerDown = (e) => {
    if (e.button > 0) return; // right / middle click is not a UI press
    let el = e.target?.closest?.(UI_CLICK_SELECTOR);
    if (!el && Number.isFinite(e.clientX)) {
      // Disabled controls do not receive pointer events, so the press lands
      // on their parent; hit-testing still finds them for a denied thock.
      const hit = doc.elementFromPoint?.(e.clientX, e.clientY);
      const hitEl = hit?.closest?.(UI_CLICK_SELECTOR);
      if (hitEl?.disabled) el = hitEl;
    }
    if (!el) return;
    // A label forwards the press to its control, which sounds itself.
    if (el.tagName === "LABEL" && (el.control || el.querySelector?.("input, select, textarea"))) return;
    // Selects sound on change, ranges tick while dragged (below).
    if (el.tagName === "SELECT") return;
    sound(el, "pointerdown");
  };

  const onClick = (e) => {
    const el = e.target?.closest?.(UI_CLICK_SELECTOR);
    if (!el || el.tagName === "SELECT") return;
    if (el === lastEl && performance.now() - lastAt < 600) return; // pointerdown already sounded
    if (el.tagName === "LABEL" && (el.control || el.querySelector?.("input, select, textarea"))) return;
    sound(el, "click");
  };

  const onChange = (e) => {
    if (e.target?.tagName === "SELECT" && !skip?.(e.target)) play("tick");
    if (e.target?.tagName === "INPUT" && e.target.type === "color" && !skip?.(e.target)) play("tick");
  };

  const onInput = (e) => {
    if (e.target?.tagName !== "INPUT" || e.target.type !== "range") return;
    if (skip?.(e.target)) return;
    const now = performance.now();
    if (now - lastTickAt < 90) return;
    lastTickAt = now;
    play("tick");
  };

  doc.addEventListener("pointerdown", onPointerDown, true);
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("change", onChange, true);
  doc.addEventListener("input", onInput, true);
  return () => {
    doc.removeEventListener("pointerdown", onPointerDown, true);
    doc.removeEventListener("click", onClick, true);
    doc.removeEventListener("change", onChange, true);
    doc.removeEventListener("input", onInput, true);
  };
}

// For pages with no sound engine (lobby, setup): own AudioContext, honoring
// the in-game SFX volume setting.
export function createStandaloneUiClickPlayer() {
  let ctx = null;
  let master = null;
  return (kind) => {
    let volume = 0.8;
    try {
      const saved = parseFloat(localStorage.getItem("turboHeatSfxVolume"));
      if (Number.isFinite(saved)) volume = Math.min(1, Math.max(0, saved));
    } catch { /* keep default */ }
    if (volume <= 0) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctx) {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    master.gain.value = volume;
    if (ctx.state === "suspended") ctx.resume()?.catch?.(() => {});
    playUiClick(ctx, master, kind);
  };
}
