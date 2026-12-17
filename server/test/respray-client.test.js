import { describe, expect, test } from "bun:test";
import { createPayNSpray, isAtPayNSpray } from "../../game3d/pay-n-spray.js";

function setup() {
  let vehicle = { netId: 17 };
  let options;
  const trace = [];
  const node = () => ({ append() {}, remove() { trace.push("removed"); } });
  const controller = createPayNSpray({
    sendQuote: () => { trace.push("quote"); return true; },
    sendConfirm: (...args) => { trace.push(args); return true; },
    getVehicle: () => vehicle,
    doc: { createElement: node, body: node() },
    mountMenu: (_element, config) => {
      options = config;
      return { destroy: () => trace.push("closed"), setError: message => trace.push(message),
        setColor: color => trace.push(color) };
    },
    notify: (text) => trace.push(text),
    onReceipt: (msg) => trace.push(msg.money),
  });
  return { controller, trace, options: () => options, swap: (next) => { vehicle = next; },
    quote: (fields) => controller.receive({
      phase: "quote", ok: true, quoteId: "abc", vehicleId: 17, price: 100, color: "#e3ee11", ...fields,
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
    expect(options().quote).toEqual({ price: 0, story: true });
    expect(options().color).toBe("#e3ee11");
    const settle = options().onConfirm("#0123ab");
    expect(trace.at(-1)).toEqual(["abc", "#0123ab"]);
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
    expect(options().quote.price).toBe(100);
    const settle = options().onConfirm("#0123ab");
    c.receive({ phase: "confirm", quoteId: "unrelated", ok: true, money: 10 });
    expect(trace).not.toContain(10);
    c.receive({ phase: "confirm", quoteId: "abc", ok: false, error: "INSUFFICIENT_FUNDS" });
    expect((await settle).error).toMatch(/Not enough cash/);
    expect(c.active).toBe(true);
    options().onCancel();
    expect(c.active).toBe(false);
    expect(trace).toEqual(["quote", ["abc", "#0123ab"], "closed", "removed"]);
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
      mountMenu: (_, config) => { options = config; return { destroy() {} }; },
    });
    expect(c.open()).toBe(true);
    expect(c.active).toBe(true);
    expect(await options.onConfirm("#006611")).toEqual({ ok: true });
    expect(c.active).toBe(false);
  });

  test("delayed quote doesn't open after switching cars", () => {
    const { controller: c, quote, swap } = setup();
    c.open();
    swap({ netId: 20 });
    quote();
    expect(c.active).toBe(false);
  });
});
