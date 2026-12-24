import { expect, test } from "bun:test";
import { createHudDirector, HUD_TIER, TOAST_PRIORITY } from "./hud-director.js";

function createFakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    setTimer(fn, ms) {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    advance(ms) {
      const target = now + ms;
      while (true) {
        let soonest = null;
        for (const [id, t] of timers) {
          if (t.at <= target && (!soonest || t.at < soonest.t.at)) soonest = { id, t };
        }
        if (!soonest) break;
        timers.delete(soonest.id);
        now = soonest.t.at;
        soonest.t.fn();
      }
      now = target;
    },
  };
}

test("staggers toasts one at a time in priority order with a breath gap", () => {
  const clock = createFakeClock();
  const director = createHudDirector({ staggerMs: 400, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  const events = [];

  // Enqueue low-priority ambient first (starts showing immediately), then
  // higher-priority receipt and objective while ambient is on screen.
  director.enqueueToast({
    id: "sms-1", priority: TOAST_PRIORITY.AMBIENT, durationMs: 1000,
    show: () => events.push("show:sms-1"), hide: () => events.push("hide:sms-1"),
  });
  director.enqueueToast({
    id: "obj-1", priority: TOAST_PRIORITY.OBJECTIVE, durationMs: 1000,
    show: () => events.push("show:obj-1"), hide: () => events.push("hide:obj-1"),
  });
  director.enqueueToast({
    id: "rcpt-1", priority: TOAST_PRIORITY.RECEIPT, durationMs: 1000,
    show: () => events.push("show:rcpt-1"), hide: () => events.push("hide:rcpt-1"),
  });

  expect(events).toEqual(["show:sms-1"]);
  expect(director.currentToastId).toBe("sms-1");

  clock.advance(1000);
  expect(events).toEqual(["show:sms-1", "hide:sms-1"]);
  expect(director.currentToastId).toBeNull();

  // During the 400ms stagger gap nothing pops yet.
  clock.advance(399);
  expect(director.currentToastId).toBeNull();

  // Receipt outranks objective in the queue.
  clock.advance(1);
  expect(events).toEqual(["show:sms-1", "hide:sms-1", "show:rcpt-1"]);
  expect(director.currentToastId).toBe("rcpt-1");

  clock.advance(1400);
  expect(events).toEqual(["show:sms-1", "hide:sms-1", "show:rcpt-1", "hide:rcpt-1", "show:obj-1"]);

  clock.advance(1000);
  expect(events).toEqual(["show:sms-1", "hide:sms-1", "show:rcpt-1", "hide:rcpt-1", "show:obj-1", "hide:obj-1"]);
  expect(director.queuedCount).toBe(0);
});

test("higher tiers hide and requeue active toasts and gate lower presentations", () => {
  const clock = createFakeClock();
  const director = createHudDirector({ staggerMs: 400, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  const events = [];

  director.enqueueToast({
    id: "obj-1", priority: TOAST_PRIORITY.OBJECTIVE, durationMs: 2000,
    show: () => events.push("show:obj-1"), hide: () => events.push("hide:obj-1"),
  });
  expect(director.currentToastId).toBe("obj-1");

  // Dialogue opens: hides toast and blocks incoming phone offers.
  director.setLock("npc-dialogue", HUD_TIER.DIALOGUE, true);
  expect(events).toEqual(["show:obj-1", "hide:obj-1"]);
  expect(director.currentToastId).toBeNull();
  expect(director.canPresent(HUD_TIER.PHONE)).toBe(false);
  expect(director.canPresent(HUD_TIER.OVERLAY)).toBe(true);

  // Closing dialogue waits the stagger gap, then resumes the requeued objective toast.
  director.setLock("npc-dialogue", HUD_TIER.DIALOGUE, false);
  expect(director.canPresent(HUD_TIER.PHONE)).toBe(true);
  clock.advance(399);
  expect(director.currentToastId).toBeNull();
  clock.advance(1);
  expect(director.currentToastId).toBe("obj-1");
  expect(events).toEqual(["show:obj-1", "hide:obj-1", "show:obj-1"]);
});

test("dedupeKey updates an active or queued toast in place and dismissToast advances cleanly", () => {
  const clock = createFakeClock();
  const director = createHudDirector({ staggerMs: 300, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  const shown = [];

  director.enqueueToast({
    id: "tip", dedupeKey: "mission:marta", priority: TOAST_PRIORITY.OBJECTIVE, durationMs: 1000,
    show: () => shown.push("step-1"), hide: () => shown.push("hide-1"),
  });
  director.enqueueToast({
    id: "tip", dedupeKey: "mission:marta", priority: TOAST_PRIORITY.OBJECTIVE, durationMs: 1000,
    show: () => shown.push("step-1-taxi"), hide: () => shown.push("hide-2"),
  });
  director.enqueueToast({
    id: "sms-2", priority: TOAST_PRIORITY.AMBIENT, durationMs: 1000,
    show: () => shown.push("sms-2"), hide: () => shown.push("hide-sms"),
  });

  expect(shown).toEqual(["step-1", "step-1-taxi"]);
  expect(director.queuedCount).toBe(1);

  director.dismissToast("tip");
  expect(shown).toEqual(["step-1", "step-1-taxi", "hide-2"]);
  clock.advance(300);
  expect(shown).toEqual(["step-1", "step-1-taxi", "hide-2", "sms-2"]);
});
