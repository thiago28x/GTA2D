import { expect, test } from "bun:test";
import { createDocksidePhone } from "./dockside-phone.js";
import { createHudDirector, HUD_TIER } from "./hud-director.js";
import { MissionHUD } from "./mission-ui.js";

function withMissionPanels(check) {
  let now = 0, nextId = 0;
  const timers = new Map();
  const director = createHudDirector({
    setTimer(fn, ms) { const id = ++nextId; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimer(id) { timers.delete(id); },
  });
  const advance = (ms) => {
    const target = now + ms;
    while (true) {
      const next = [...timers].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      timers.delete(next[0]);
      now = next[1].at;
      next[1].fn();
    }
    now = target;
  };

  function element() {
    const nodes = new Map(), listeners = new Map();
    return {
      children: [], dataset: {}, style: {}, classList: { add() {}, toggle() {}, contains: () => false },
      append(...nodes) { this.children.push(...nodes); },
      prepend(...nodes) { this.children.unshift(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      querySelector(selector) {
        if (!nodes.has(selector)) nodes.set(selector, element());
        return nodes.get(selector);
      },
      addEventListener(type, listener) { listeners.set(type, listener); },
      click() { listeners.get("click")?.(); },
      setAttribute() {}, insertAdjacentElement() {}, contains: () => false, focus() {}, scrollTo() {},
    };
  }

  const globals = {
    document: { body: element(), createElement: element, createElementNS: element, getElementById: () => null },
    window: { addEventListener() {} },
    location: { search: "" }, t: (s) => s,
    sessionStorage: { getItem: () => "", setItem() {} },
  };
  const previous = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true });
    const hud = new MissionHUD({
      list: element(), banner: element(), current: element(), shortcut: element(),
      hudDirector: director, now: () => now,
    });
    const sounds = [];
    const phone = createDocksidePhone({
      action: () => true,
      canUse: () => true, canAccept: () => true, canPresentMissionOffer: () => hud.nextMissionOfferReady,
      hudDirector: director, onNewMessage: () => sounds.push(now),
    });
    const catalog = [
      { id: "first-job", title: "First job", briefing: "Deliver a box", rewardCash: 75 },
      { id: "next-job", title: "Next job", briefing: "Take an envelope", rewardCash: 50 },
    ];
    function publish(status, offerId) {
      const run = status ? { missionId: "first-job", status } : null;
      const offer = offerId ? { id: "offer:" + offerId, missionId: offerId } : null;
      const state = { ready: true, run, offer, catalog };
      hud.update(state, { paid: status === "succeeded", notify: true });
      phone.update(state);
    }
    check({ hud, phone, director, advance, sounds, publish });
  } finally {
    director.dispose();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

test("a temporary HUD takeover does not start the next-mission SMS countdown", () => {
  withMissionPanels(({ hud, phone, director, advance, sounds, publish }) => {
    publish("active");
    publish("succeeded", "next-job");
    expect(hud.receiptOpen).toBe(true);
    expect(phone.isOpen).toBe(false);
    expect(sounds).toEqual([]);
    director.setLock("dialogue", HUD_TIER.DIALOGUE, true);
    advance(25000);
    expect(hud.receiptOpen).toBe(false);
    expect(hud.nextMissionOfferReady).toBe(false);
    director.setLock("dialogue", HUD_TIER.DIALOGUE, false);
    phone.refreshAvailability();
    expect(phone.isOpen).toBe(false);
    advance(400);
    expect(hud.receiptOpen).toBe(true);

    advance(4500);
    expect(hud.receiptOpen).toBe(false);
    advance(19999);
    phone.refreshAvailability();
    expect(phone.isOpen).toBe(false);
    expect(sounds).toEqual([]);
    advance(1);
    phone.refreshAvailability();
    expect(phone.isOpen).toBe(true);
    expect(sounds).toEqual([49900]);
    phone.close();
    phone.refreshAvailability();
    expect(phone.isOpen).toBe(false);
    expect(sounds).toHaveLength(1);
  });
});

test("clicking Job Done closes it and starts the full 20-second delay", () => {
  withMissionPanels(({ hud, phone, director, advance, sounds, publish }) => {
    director.setLock("overlay", HUD_TIER.OVERLAY, true);
    publish("active");
    publish("succeeded", "next-job");
    advance(25000);
    expect(hud.nextMissionOfferReady).toBe(false);
    director.setLock("overlay", HUD_TIER.OVERLAY, false);
    advance(1400);
    expect(hud.receiptOpen).toBe(true);
    hud.receipt.click();
    expect(hud.receiptOpen).toBe(false);
    advance(19999);
    phone.refreshAvailability();
    expect(phone.isOpen).toBe(false);
    expect(sounds).toEqual([]);
    advance(1);
    phone.refreshAvailability();
    expect(phone.isOpen).toBe(true);
    expect(sounds).toEqual([46400]);
  });
});

test("initial offers and same-mission retries still appear without the delay", () => {
  withMissionPanels(({ phone, sounds, publish }) => {
    publish(null, "first-job");
    expect(phone.isOpen).toBe(true);
    expect(sounds).toEqual([0]);
    phone.close();

    publish("active");
    publish("failed", "first-job");
    expect(phone.isOpen).toBe(true);
  });
});
