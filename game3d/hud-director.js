/**
 * HUD Director — centralized UI presentation hierarchy and staggered toast queue.
 *
 * Any feature that opens a cutscene, fullscreen overlay, dialogue, phone panel,
 * or transient notification plugs into this single engine so UI layers never
 * overlap or compete for screen space.
 *
 * Plugging in a new blocker (cutscene, modal, shop, minigame):
 *   hudDirector.setLock("my-feature", HUD_TIER.OVERLAY, isOpen);
 *
 * Plugging in a new transient notification (receipt, mission tip, SMS, alert):
 *   hudDirector.enqueueToast({
 *     id: "my-toast",
 *     priority: TOAST_PRIORITY.AMBIENT,
 *     durationMs: 4500,
 *     show: () => { el.hidden = false; },
 *     hide: () => { el.hidden = true; },
 *   });
 */

export const HUD_TIER = Object.freeze({
  HUD: 0,
  TOAST: 1,
  PHONE: 2,
  DIALOGUE: 3,
  OVERLAY: 4,
  CUTSCENE: 5,
});

export const TOAST_PRIORITY = Object.freeze({
  AMBIENT: 10,
  OBJECTIVE: 20,
  RECEIPT: 30,
});

const DEFAULT_STAGGER_MS = 400;
const DEFAULT_DURATION_MS = 5000;

export function createHudDirector({
  staggerMs = DEFAULT_STAGGER_MS,
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (id) => globalThis.clearTimeout(id),
} = {}) {
  const locks = new Map(); // id -> tier
  const listeners = new Set();
  const queue = [];
  let activeTier = HUD_TIER.HUD;
  let current = null; // { item, timer }
  let staggerTimer = null;
  let seq = 0;

  function computeTier() {
    let top = HUD_TIER.HUD;
    for (const tier of locks.values()) {
      if (tier > top) top = tier;
    }
    return top;
  }

  function notify() {
    const snapshot = { activeTier, currentToastId: current?.item.id ?? null };
    for (const fn of listeners) {
      try { fn(snapshot); } catch {}
    }
  }

  function clearStagger() {
    if (staggerTimer !== null) {
      clearTimer(staggerTimer);
      staggerTimer = null;
    }
  }

  function hideCurrent({ requeue = false } = {}) {
    if (!current) return;
    const { item, timer } = current;
    if (timer !== null) clearTimer(timer);
    current = null;
    try { item.hide?.(); } catch {}
    if (requeue && item.requeueOnInterrupt !== false && (!item.isValid || item.isValid())) {
      insertQueued(item);
    } else {
      try { item.onDismiss?.(); } catch {}
    }
  }

  function insertQueued(item) {
    queue.push(item);
    // Higher priority first; FIFO within the same priority.
    queue.sort((a, b) => (b.priority - a.priority) || (a._seq - b._seq));
  }

  function pump() {
    if (current || staggerTimer !== null) return;
    if (activeTier > HUD_TIER.HUD) return;
    while (queue.length > 0) {
      const next = queue.shift();
      if (next.isValid && !next.isValid()) {
        try { next.onDismiss?.(); } catch {}
        continue;
      }
      const durationMs = Math.max(250, Number(next.durationMs) || DEFAULT_DURATION_MS);
      const entry = { item: next, timer: null };
      current = entry;
      try { next.show?.(); } catch {}
      // show() could synchronously dismiss or lock; guard before arming timer.
      if (current !== entry) return;
      entry.timer = setTimer(() => {
        if (current !== entry) return;
        hideCurrent({ requeue: false });
        scheduleNext();
        notify();
      }, durationMs);
      notify();
      return;
    }
  }

  function scheduleNext() {
    clearStagger();
    if (activeTier > HUD_TIER.HUD || queue.length === 0) return;
    staggerTimer = setTimer(() => {
      staggerTimer = null;
      pump();
    }, staggerMs);
  }

  function setLock(id, tier, active) {
    if (!id || typeof tier !== "number") return activeTier;
    const had = locks.get(id);
    if (active) {
      if (had === tier) return activeTier;
      locks.set(id, tier);
    } else {
      if (had === undefined) return activeTier;
      locks.delete(id);
    }
    const nextTier = computeTier();
    if (nextTier === activeTier) return activeTier;
    const prevTier = activeTier;
    activeTier = nextTier;
    if (activeTier > HUD_TIER.HUD) {
      clearStagger();
      if (current) hideCurrent({ requeue: true });
    } else if (prevTier > HUD_TIER.HUD) {
      // Give the player a short breath after closing a dialogue/phone/cutscene.
      scheduleNext();
    }
    notify();
    return activeTier;
  }

  function canPresent(tier) {
    if (tier === HUD_TIER.TOAST) return activeTier === HUD_TIER.HUD;
    return activeTier < tier;
  }

  function enqueueToast(raw) {
    if (!raw?.id || typeof raw.show !== "function") return false;
    const item = {
      id: raw.id,
      dedupeKey: raw.dedupeKey ?? raw.id,
      priority: Number.isFinite(raw.priority) ? raw.priority : TOAST_PRIORITY.AMBIENT,
      durationMs: Number.isFinite(raw.durationMs) ? raw.durationMs : DEFAULT_DURATION_MS,
      requeueOnInterrupt: raw.requeueOnInterrupt !== false,
      show: raw.show,
      hide: raw.hide,
      isValid: raw.isValid,
      onDismiss: raw.onDismiss,
      _seq: ++seq,
    };

    // Dedupe against currently displayed toast.
    if (current && (current.item.id === item.id || current.item.dedupeKey === item.dedupeKey)) {
      if (current.timer !== null) clearTimer(current.timer);
      current.item = item;
      try { item.show(); } catch {}
      const entry = current;
      entry.timer = setTimer(() => {
        if (current !== entry) return;
        hideCurrent({ requeue: false });
        scheduleNext();
        notify();
      }, Math.max(250, item.durationMs));
      return true;
    }

    // Replace any queued duplicate while preserving priority order.
    const existingIdx = queue.findIndex((q) => q.id === item.id || q.dedupeKey === item.dedupeKey);
    if (existingIdx >= 0) queue.splice(existingIdx, 1);

    insertQueued(item);
    if (!current && staggerTimer === null && activeTier === HUD_TIER.HUD) {
      pump();
    }
    return true;
  }

  function dismissToast(id) {
    if (current && current.item.id === id) {
      hideCurrent({ requeue: false });
      scheduleNext();
      notify();
      return true;
    }
    const idx = queue.findIndex((q) => q.id === id);
    if (idx >= 0) {
      const [removed] = queue.splice(idx, 1);
      try { removed.onDismiss?.(); } catch {}
      return true;
    }
    return false;
  }

  function clearToasts(predicate = null) {
    for (let i = queue.length - 1; i >= 0; i--) {
      if (!predicate || predicate(queue[i])) {
        const [removed] = queue.splice(i, 1);
        try { removed.onDismiss?.(); } catch {}
      }
    }
    if (current && (!predicate || predicate(current.item))) {
      hideCurrent({ requeue: false });
      scheduleNext();
      notify();
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function dispose() {
    clearStagger();
    hideCurrent({ requeue: false });
    queue.length = 0;
    locks.clear();
    listeners.clear();
    activeTier = HUD_TIER.HUD;
  }

  return {
    get activeTier() { return activeTier; },
    get currentToastId() { return current?.item.id ?? null; },
    get queuedCount() { return queue.length; },
    setLock,
    canPresent,
    enqueueToast,
    dismissToast,
    clearToasts,
    subscribe,
    dispose,
  };
}
