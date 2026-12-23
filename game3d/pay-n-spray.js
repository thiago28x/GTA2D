import { mountPaintMenu, normalizePaintHex } from "./respray-paint-menu.js";
import { getResprayPaintById } from "../shared/respray-paints.js";

const TIMEOUT = 8_000;
const FALLBACK = "The garage couldn’t complete that request. Try again.";
const messages = {
  EDITION_PAINT_LOCKED: "This collector edition has a fixed finish. Repairs are available at Sudden Foam.",
  INSUFFICIENT_FUNDS: "Not enough cash for this paint job.",
  DRIVER_REQUIRED: "Pull into the garage in a road vehicle.",
  DRIVE_TO_APPROACH: "Stop on the garage apron to get a quote.",
  STOP_VEHICLE: "Stop on the garage apron before repainting.",
  INVALID_SELECTION: "Choose one of the listed paint presets.",
  QUOTE_EXPIRED: "That quote expired. Close this menu and ask for a new one.",
  VEHICLE_CHANGED: "You changed vehicles. Ask for a new quote.",
  GARAGE_UNAVAILABLE: "The paint garage is unavailable right now.",
  CHECKOUT_PENDING: "The garage is still checking your payment. Try the same color again.",
  STORY_VEHICLE_UNAVAILABLE: "Bring Jake’s Caminbro to this garage for Travis.",
  PAYMENT_FAILED: "The garage couldn’t complete the payment. Try again.",
};
function resultError(error) {
  if (typeof error !== "string") return FALLBACK;
  return messages[error.toUpperCase()] || (/[a-z][ .]/i.test(error) ? error : FALLBACK);
}

export function isAtPayNSpray(vehicle, garage) {
  if (!vehicle || !garage || !Number.isFinite(vehicle.x) || !Number.isFinite(vehicle.z)
      || !Number.isFinite(vehicle.speed) || Math.abs(vehicle.speed) > 2.5) return false;
  const distance = (point) => Math.hypot(vehicle.x - point.x, vehicle.z - point.z);
  return distance(garage.apron) <= 4.2 || distance(garage.approach) <= 4.2;
}

/** Quotes are bound to the server's driver and car. No client paint,
 * persistence or cash mutation happens before an authoritative receipt. */
export function createPayNSpray({
  sendQuote, sendConfirm, getVehicle, getMoney, notify,
  onOpened, onClosed, onReceipt, mountMenu = mountPaintMenu, mountStage = null,
  doc = document, timeout = TIMEOUT,
}) {
  let overlay, menu, quote, pendingQuote, pendingConfirm, attemptedPaintId;
  let storyVisit = false;
  let stage, entering = false, departing = false, waitingForStoryExit = false, storyExitTimer;

  function close(message) {
    if (!overlay && !pendingQuote) return;
    if (pendingQuote) clearTimeout(pendingQuote.timer);
    pendingQuote = null;
    if (pendingConfirm) {
      clearTimeout(pendingConfirm.timer);
      pendingConfirm.resolve({ ok: false, error: message || FALLBACK });
    }
    pendingConfirm = null;
    const wasOpen = Boolean(overlay);
    clearTimeout(storyExitTimer);
    entering = departing = waitingForStoryExit = false;
    menu?.destroy();
    stage?.destroy();
    stage = null;
    overlay?.remove();
    menu = overlay = quote = attemptedPaintId = null;
    if (wasOpen) onClosed?.();
    if (message) notify?.(message);
  }

  function playExit() {
    if (!departing || !overlay) return;
    waitingForStoryExit = false;
    clearTimeout(storyExitTimer);
    const activeOverlay = overlay, activeStage = stage;
    activeOverlay.setAttribute?.("data-phase", "exiting");
    Promise.resolve().then(() => activeStage?.exit()).catch(() => {}).finally(() => {
      if (overlay === activeOverlay) close();
    });
  }

  function finishVisit(color, finish, { story = false } = {}) {
    if (!stage) { close(); return; }
    if (departing) return;
    departing = true;
    stage.setColor(color, finish);
    overlay.setAttribute?.("data-phase", "settling");
    menu?.destroy();
    menu = null;
    if (!story) { playExit(); return; }
    // The real story vehicle enters and leaves under server control.
    // Keep its presentation on the same exit cue but never trap input
    // if a reconnect or a dropped update hides that cue.
    waitingForStoryExit = true;
    storyExitTimer = setTimeout(playExit, 4600);
  }

  function open({ automatic = false } = {}) {
    const vehicle = getVehicle();
    if (!vehicle || overlay || pendingQuote) return false;
    pendingQuote = {
      automatic, vehicleId: vehicle.netId,
      timer: setTimeout(() => {
        pendingQuote = null;
        if (!automatic) notify?.("The garage didn’t answer. Try again.");
      }, timeout),
    };
    if (!sendQuote()) {
      clearTimeout(pendingQuote?.timer);
      pendingQuote = null;
      if (!automatic) notify?.("The garage is offline.");
      return false;
    }
    return true;
  }

  function confirm(paintId) {
    if (!quote || pendingConfirm || entering || departing) return Promise.resolve({ ok: false, error: FALLBACK });
    // An interrupted request must retry the exact same quote and preset.
    if (attemptedPaintId && paintId !== attemptedPaintId) {
      menu?.selectPaint?.(attemptedPaintId);
      return Promise.resolve({ ok: false, error: "Retry the same color while the garage checks your last request." });
    }
    return new Promise(resolve => {
      const previous = attemptedPaintId;
      attemptedPaintId = paintId;
      pendingConfirm = {
        resolve,
        timer: setTimeout(() => {
          pendingConfirm = null;
          resolve({ ok: false, error: "No receipt yet. Retry to check the same paint job; you won’t be charged twice." });
        }, timeout),
      };
      if (!sendConfirm(quote.quoteId, paintId)) {
        clearTimeout(pendingConfirm?.timer);
        pendingConfirm = null;
        attemptedPaintId = previous;
        resolve({ ok: false, error: "Reconnecting to the garage. Try again once you’re online." });
      }
    });
  }

  function receive(msg) {
    if (msg.phase === "quote") {
      if (!pendingQuote) return;
      const requested = pendingQuote;
      clearTimeout(requested.timer);
      pendingQuote = null;
      if (!msg.ok) {
        if (!requested.automatic) notify?.(resultError(msg.error));
        return;
      }
      // Don’t open a delayed quote after a player exited or switched cars.
      const vehicle = getVehicle();
      if (!msg.quoteId || msg.vehicleId !== requested.vehicleId || msg.vehicleId !== vehicle?.netId) return;
      quote = msg;
      overlay = doc.createElement("div");
      overlay.className = "game-respray-overlay";
      overlay.setAttribute?.("style", "position:fixed;inset:0;z-index:72;overflow:hidden");
      const host = doc.createElement("div");
      doc.body.append(overlay);
      const activeOverlay = overlay;
      // The preview stage owns its separate vehicle and renderer. It may
      // never mutate paint or position on the driven world vehicle.
      try { stage = mountStage?.(overlay, { vehicle, modelId: vehicle.carId, color: msg.color, finish: msg.finish }); }
      catch { stage = null; }
      const initialColor = stage?.initialColor ?? normalizePaintHex(msg.color) ?? normalizePaintHex(vehicle.colorHex);
      const initialFinish = stage?.initialFinish ?? msg.finish ?? "stock";
      overlay.append(host);
      onOpened?.();
      function showMenu() {
        if (overlay !== activeOverlay || departing) return;
        entering = false;
        overlay.setAttribute?.("data-phase", "choosing");
        menu = mountMenu(host, {
          theme: "pay-n-spray", color: initialColor,
          finish: initialFinish, balance: getMoney?.(),
          quote: { prices: msg.prices, story: msg.story },
          onPreview: (color, finish) => stage?.setColor(color, finish),
          onConfirm: confirm, onCancel: () => finishVisit(initialColor, initialFinish),
        });
      }
      if (stage) {
        entering = true;
        overlay.setAttribute?.("data-phase", "entering");
        const activeStage = stage;
        Promise.resolve().then(() => {
          if (overlay === activeOverlay) return activeStage.enter();
        }).catch(() => {}).finally(showMenu);
      } else showMenu();
      return;
    }
    if (msg.phase !== "confirm") return;
    if (!quote || departing || msg.quoteId !== quote.quoteId) return;
    if (msg.ok) onReceipt?.(msg);
    const current = pendingConfirm;
    if (current) clearTimeout(current.timer);
    pendingConfirm = null;
    if (msg.ok) {
      current?.resolve({ ok: true });
      const paint = getResprayPaintById(attemptedPaintId);
      finishVisit(msg.color ?? paint?.color ?? quote.color, msg.finish ?? paint?.finish ?? quote.finish, { story: quote.story });
    } else {
      if (String(msg.error).toUpperCase() !== "CHECKOUT_PENDING") attemptedPaintId = null;
      const error = resultError(msg.error);
      current?.resolve({ ok: false, error });
      if (!current) menu?.setError(error);
    }
  }

  function update({ storyEligible, storyPhase = null }) {
    menu?.setBalance?.(getMoney?.());
    if (departing) {
      if (waitingForStoryExit && storyPhase === "spray_exit") playExit();
      return;
    }
    const vehicle = getVehicle();
    if (!vehicle) {
      storyVisit = false;
      if (!pendingConfirm) close();
      return;
    }
    if (!storyEligible) { storyVisit = false; return; }
    if (!storyVisit) {
      storyVisit = true;
      open({ automatic: true });
    }
  }

  return {
    open, receive, update, close,
    cancelMenu() {
      if (pendingConfirm || departing) return;
      if (entering) close();
      else menu?.cancel?.();
    },
    confirmMenu: () => menu?.confirm?.(),
    get active() { return Boolean(overlay); },
  };
}
