import { expect, test } from "bun:test";
import { createCollectingBag } from "../../game3d/collecting-bag-ui.js";

// Minimal fake DOM: enough for createCollectingBag's construction-time work.
function fakeDom(hudRow) {
  const created = [];
  function element(label) {
    return {
      label,
      children: [],
      style: {},
      className: "",
      hidden: false,
      appendChild(child) { this.children.push(child); return child; },
      prepend(child) { this.children.unshift(child); },
      addEventListener() {}, setAttribute(name,value) { this[name]=value; },
      querySelector() { return element("stub"); },
      querySelectorAll() { return []; },
    };
  }
  const document = {
    body: element("body"),
    head: element("head"),
    createElement(label) { const el = element(label); created.push(el); return el; },
    querySelector(selector) { return selector === ".hud-hp-row" ? hudRow : null; },
  };
  return { created, document };
}

function withDom(hudRow, fn) {
  const { created, document } = fakeDom(hudRow);
  // createCollectingBag appends its overlay to document.body before the button.
  document.body = document.createElement("body");
  const oldDocument = globalThis.document;
  const oldWindow = globalThis.window;
  globalThis.document = document;
  globalThis.window = { addEventListener() {} };
  try {
    createCollectingBag();
    fn(created, document);
  } finally {
    if (oldDocument === undefined) delete globalThis.document; else globalThis.document = oldDocument;
    if (oldWindow === undefined) delete globalThis.window; else globalThis.window = oldWindow;
  }
}

test("bag button mounts first in the vitals row, left of the companion party HUD", () => {
  const party = { label: "party" };
  const heart = { label: "heart" };
  const row = {
    children: [party, heart],
    prepend(child) { this.children.unshift(child); },
  };
  withDom(row, (created) => {
    const bag = created.find((el) => el.className === "collecting-bag-button");
    expect(bag).toBeDefined();
    // Left of both the optional companion card and the health bar.
    expect(row.children[0]).toBe(bag);
    expect(row.children[1]).toBe(party);
    expect(row.children[2]).toBe(heart);
    expect(bag.style.cssText).toContain("pointer-events:auto");
    expect(bag.style.cssText).not.toContain("position:fixed");
    expect(bag.style.cssText).not.toContain("bottom:96px");
  });
});

test("bag button falls back to the old fixed bottom-right slot without a vitals row", () => {
  withDom(null, (created, document) => {
    const bag = created.find((el) => el.className === "collecting-bag-button");
    expect(bag).toBeDefined();
    expect(document.body.children).toContain(bag);
    expect(bag.style.cssText).toContain("position:fixed");
    expect(bag.style.cssText).toContain("bottom:96px");
  });
});
