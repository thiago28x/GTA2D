import { describe, expect, test } from "bun:test";
import { resprayMenuPrices } from "../../shared/respray-paints.js";
import { createPayNSpray, isAtPayNSpray } from "../../game3d/pay-n-spray.js";

function setup(mountStage = () => null) {
  let vehicle = { netId: 17 };
  let options;
  let money = 1250;
  const trace = [];
  const node = () => ({ append() {}, remove() { trace.push("removed"); } });
  const controller = createPayNSpray({
    sendQuote: () => { trace.push("quote"); return true; },
    sendConfirm: (...args) => { trace.push(args); return true; },
    getVehicle: () => vehicle,
    getMoney: () => money,
    doc: { createElement: node, body: node() },
    mountStage,
    mountMenu: (_element, config) => {
      options = config;
      return { destroy: () => trace.push("closed"), setError: message => trace.push(message),
        setColor: color => trace.push(color), setBalance: balance => trace.push(balance) };
    },
    notify: (text) => trace.push(text),
    onReceipt: (msg) => trace.push(msg.money),
  });
  return { controller, trace, options: () => options, swap: (next) => { vehicle = next; },
    setMoney: value => { money = value; },
    quote: (fields) => controller.receive({
      phase: "quote", ok: true, quoteId: "abc", vehicleId: 17, price: 100, color: "#e3ee11", prices: resprayMenuPrices(fields?.story === true), ...fields,
    }),
  };
}

describe("Pay ’n Spray gameplay client", () => {
  test("the apron and story approach are the only stopped-car interaction areas", () => {
    const garage = { apron: { x: 1, z: 2 }, approach: { x: 10, z: 11 } };
    expect(isAtPayNSpray({ x: 1, z: 2, speed: 0 }, garage)).toBe(true);
    expect(isAtPayNSpray({ x: 10, z: 11, speed: -2.5 }, garage)).toBe(true);
    expect(isAtPayNSpray({ x: 1, z: 2, speed: 2.6 }, garage)).toBe(false);
    expect(isAtPayNSpray({ x: 16, z: 17, speed: 0 }, garage)).toBe(false);
  });

  test("story opens automatically once per arrival, with the quoted free checkout", async () => {
    const { controller: c, trace, quote, options, swap } = setup();
    c.update({ storyEligible: true });
    c.update({ storyEligible: true });
    expect(trace).toEqual(["quote"]);
    quote({ price: 0, story: true });
    expect(options().quote).toEqual({ prices: resprayMenuPrices(true), story: true });
    expect(options().quote.prices["show-chrome"]).toBeUndefined();
    expect(options().color).toBe("#e3ee11");
    const settle = options().onConfirm("gray");
    expect(trace.at(-1)).toEqual(["abc", "gray"]);
    c.receive({ phase: "confirm", quoteId: "abc", ok: true, money: 200 });
    expect(await settle).toEqual({ ok: true });
    expect(c.active).toBe(false);
    expect(trace).toContain(200);
    c.update({ storyEligible: true });
    expect(trace.filter(v => v === "quote")).toHaveLength(1);
    swap(null);
    c.update({ storyEligible: true });
    swap({ netId: 17 });
    c.update({ storyEligible: true });
    expect(trace.filter(v => v === "quote")).toHaveLength(2);
    c.close();
  });

  test("manual purchase waits for the matching receipt; errors and cancel never debit locally", async () => {
    const { controller: c, trace, quote, options } = setup();
    c.open();
    quote();
    expect(options().quote.prices.gray).toBe(100);
    const settle = options().onConfirm("gray");
    c.receive({ phase: "confirm", quoteId: "unrelated", ok: true, money: 10 });
    expect(trace).not.toContain(10);
    c.receive({ phase: "confirm", quoteId: "abc", ok: false, error: "INSUFFICIENT_FUNDS" });
    expect((await settle).error).toMatch(/Not enough cash/);
    expect(c.active).toBe(true);
    options().onCancel();
    expect(c.active).toBe(false);
    expect(trace).toEqual(["quote", ["abc", "gray"], "closed", "removed"]);
  });

  test("the price menu reads the current cash balance and refreshes it while open", () => {
    const { controller: c, trace, quote, options, setMoney } = setup();
    c.open();
    setMoney(1200);
    quote();
    expect(options().balance).toBe(1200);
    setMoney(0);
    c.update({ storyEligible: false });
    expect(trace.at(-1)).toBe(0);
    c.close();
  });

  test("solo responses can arrive synchronously during send", async () => {
    const node = () => ({ append() {}, remove() {} });
    let options;
    const c = createPayNSpray({
      sendQuote: () => {
        c.receive({ phase: "quote", ok: true, quoteId: "solo", vehicleId: 17, price: 100 });
        return true;
      },
      sendConfirm: (quoteId) => {
        c.receive({ phase: "confirm", ok: true, quoteId });
        return true;
      },
      getVehicle: () => ({ netId: 17 }),
      doc: { createElement: node, body: node() },
      mountStage: () => null,
      mountMenu: (_, config) => { options = config; return { destroy() {} }; },
    });
    expect(c.open()).toBe(true);
    expect(c.active).toBe(true);
    expect(await options.onConfirm("gray")).toEqual({ ok: true });
    expect(c.active).toBe(false);
  });

  test("preview is interior-only, and story waits for the authoritative exit cue", async () => {
    const seen = [];
    let enter, leave;
    const a = setup((_host, config) => ({
      setColor: (color, finish) => seen.push([color, finish]),
      enter: () => new Promise(resolve => { enter = resolve; }),
      exit: () => new Promise(resolve => { leave = resolve; }),
      destroy: () => seen.push("destroyed"),
    }));
    const tick = () => new Promise(resolve => setTimeout(resolve, 0));
    a.controller.open();
    a.quote({ price: 0, story: true });
    await tick();
    expect(a.options()).toBeUndefined();
    enter();
    await tick();
    a.options().onPreview("#087c83", "stock");
    expect(a.trace).toEqual(["quote"]);
    const result = a.options().onConfirm("petrol");
    a.controller.receive({ phase: "confirm", quoteId: "abc", ok: true, color: "#087c83", finish: "stock" });
    expect(await result).toEqual({ ok: true });
    a.swap(null);
    a.controller.update({ storyEligible: false, storyPhase: "spray_closed" });
    expect(a.controller.active).toBe(true);
    expect(leave).toBeUndefined();
    a.controller.update({ storyEligible: false, storyPhase: "spray_exit" });
    await tick();
    leave();
    await tick();
    expect(a.controller.active).toBe(false);
    expect(seen).toEqual([["#087c83", "stock"], ["#087c83", "stock"], "destroyed"]);
  });

  test("cancel restores the current paint in the stage before leaving", async () => {
    const seen = [];
    const a = setup(() => ({ enter() {}, exit() { seen.push("exit"); }, destroy() {},
      setColor: (color, finish) => seen.push([color, finish]) }));
    a.controller.open();
    a.quote();
    await new Promise(resolve => setTimeout(resolve, 0));
    a.options().onPreview("#c5d8e8", "chrome");
    a.options().onCancel();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(seen).toEqual([["#c5d8e8", "chrome"], ["#e3ee11", "stock"], "exit"]);
    expect(a.trace.filter(Array.isArray)).toHaveLength(0);
    expect(a.controller.active).toBe(false);
  });

  test("delayed quote doesn't open after switching cars", () => {
    const { controller: c, quote, swap } = setup();
    c.open();
    swap({ netId: 20 });
    quote();
    expect(c.active).toBe(false);
  });
});
