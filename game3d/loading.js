import { bootText } from "./boot-copy.js";
// Loading-screen controller for the game boot flow.
// The markup lives in game.html (#loadingScreen); this module only drives it.
// Kept standalone so a future lobby/queue screen can reuse the same API.

const SCREEN_ID = "loadingScreen";
const FILL_ID = "loadingProgressFill";
const LABEL_ID = "loadingStatus";
const PERCENT_ID = "loadingPercent";

let progress = 0;
let finished = false;

function el(id) {
  return document.getElementById(id);
}

/** Advance the bar (never backwards) and optionally update the status text. */
export function setLoadProgress(value, label, values) {
  if (finished) return;
  const next = Math.max(progress, Math.min(100, Math.max(0, Number(value) || 0)));
  progress = next;
  const fill = el(FILL_ID);
  if (fill) fill.style.width = `${next}%`;
  const percent = el(PERCENT_ID);
  if (percent) percent.textContent = `${Math.round(next)}%`;
  if (label) {
    const status = el(LABEL_ID);
    if (status) status.textContent = bootText(label, values);
  }
}

/** Yield long enough for the current progress value to actually paint. */
export function nextFrame() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

/** Reveal the game once everything is ready. */
export function finishLoading(label = "Ready") {
  if (finished) return;
  setLoadProgress(100, label);
  finished = true;
  const screen = el(SCREEN_ID);
  if (!screen) return;
  screen.classList.add("done");
  // Keep the element in the DOM (hidden) so a future lobby can reuse it.
  setTimeout(() => { screen.hidden = true; }, 500);
}

/** Surface a boot failure instead of leaving a misleading loading bar. */
export function showLoadError(message) {
  const status = el(LABEL_ID);
  if (status) status.textContent = bootText(message);
  const screen = el(SCREEN_ID);
  if (screen) screen.classList.add("error");
}


// Bound visible loading after module evaluation. Background tabs are allowed
// to wait for their first real draw rather than timing out while rAF pauses.
export function waitForFirstFrame(ready, {
  doc = document, timeoutMs = 30000,
  schedule = (fn, ms) => setTimeout(fn, ms), cancel = timer => clearTimeout(timer),
} = {}) {
  return new Promise((resolve, reject) => {
    let timer = null;
    let settled = false;
    function finish(callback, value) {
      if (settled) return;
      settled = true;
      if (timer !== null) cancel(timer);
      doc.removeEventListener("visibilitychange", scheduleIfVisible);
      callback(value);
    }
    function scheduleIfVisible() {
      if (timer !== null) cancel(timer);
      timer = doc.hidden ? null : schedule(() => {
        if (!doc.hidden) finish(reject, new Error("The first game frame did not render."));
      }, timeoutMs);
    }
    doc.addEventListener("visibilitychange", scheduleIfVisible);
    Promise.resolve(ready).then(value => finish(resolve, value), error => finish(reject, error));
    scheduleIfVisible();
  });
}
