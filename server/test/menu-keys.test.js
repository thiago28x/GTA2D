import { describe, expect, test } from "bun:test";
import { routeMenuKey } from "../../game3d/menu-keys.js";

const event = (key, props = {}) => ({
  key, ...props,
  preventDefault() { this.defaultPrevented = true; },
  stopImmediatePropagation() { this.stopped = true; },
});

describe("game menu keyboard routing", () => {
  test("targets only the top open layer, with no fallthrough after it closes", () => {
    const seen = [];
    let open = true;
    const layers = [
      { open: () => open, close: () => { seen.push("top close"); open = false; } },
      { open: () => true, close: () => seen.push("under close"), confirm: () => seen.push("under confirm") },
    ];
    const unsupported = event("e");
    expect(routeMenuKey(unsupported, layers)).toBe(true);
    expect(unsupported).toMatchObject({defaultPrevented: true, stopped: true});
    expect(routeMenuKey(event("Escape"), layers)).toBe(true);
    expect(routeMenuKey(event("Escape", {repeat: true}), layers)).toBe(true);
    expect(routeMenuKey(event("E"), layers)).toBe(true);
    expect(seen).toEqual(["top close", "under confirm"]);
  });

  test("does not confirm while editing, composing, holding a key or using modified E", () => {
    let confirmed = 0, closed = 0;
    const layers = [{ open: () => true, confirm: () => confirmed++, close: () => closed++ }];
    for (const extra of [{isComposing: true}, {ctrlKey: true}, {metaKey: true}, {altKey: true}, {target: {isContentEditable: true}}, {target: {closest: () => true}}]) {
      const e = event("e", extra);
      expect(routeMenuKey(e, layers)).toBe(false);
      expect(e.defaultPrevented).toBeUndefined();
    }
    expect(routeMenuKey(event("e", {repeat: true}), layers)).toBe(true);
    expect(confirmed).toBe(0);
    expect(routeMenuKey(event("Escape", {target: {isContentEditable: true}}), layers)).toBe(true);
    expect(closed).toBe(1);
  });

  test("leaves gameplay E alone; Escape opens pause only on a fresh key", () => {
    let paused = 0;
    const pause = () => paused++;
    expect(routeMenuKey(event("e"), [], pause)).toBe(false);
    expect(routeMenuKey(event("m"), [], pause)).toBe(false);
    expect(routeMenuKey(event("Escape", {repeat: true}), [], pause)).toBe(true);
    expect(paused).toBe(0);
    expect(routeMenuKey(event("Escape"), [], pause)).toBe(true);
    expect(paused).toBe(1);
  });
});


test("Q never falls through a focused menu to cycle a lower menu or spend money in gameplay", () => {
  const seen = [];
  let top = true;
  const layers = [
    { open: () => top },
    { open: () => true, cycle: () => { seen.push("cycle"); return true; } },
  ];
  const options = { cycle: true, playSound: cue => seen.push(cue) };
  const blocked = event("q");
  expect(routeMenuKey(blocked, layers, null, options)).toBe(true);
  expect(blocked).toMatchObject({ defaultPrevented: true, stopped: true });
  expect(seen).toHaveLength(0);
  top = false;
  expect(routeMenuKey(event("q", { repeat: true }), layers, null, options)).toBe(true);
  expect(routeMenuKey(event("q", { target: { closest: () => true } }), layers, null, options)).toBe(false);
  expect(routeMenuKey(event("q"), [], null, options)).toBe(false);
  expect(routeMenuKey(event("q"), layers, null, options)).toBe(true);
  expect(seen).toEqual(["cycle", "confirm"]);
});

test("menu sound ownership and passive fallback follow actions rather than numeric precedence", () => {
  const seen = [];
  const options = { playSound: cue => seen.push(cue) };
  const layer = {
    open: () => true,
    close: () => seen.push("close"),
    confirm: () => seen.push("my-own-confirm"),
    sound: { confirm: false },
  };
  const layers = [{ open: () => false }, layer];
  routeMenuKey(event("e"), layers, null, options);
  routeMenuKey(event("Escape"), layers, null, options);
  routeMenuKey(event("Escape"), [], () => false, options); // pause already sounded
  routeMenuKey(event("Escape"), [], () => true, options); // passive overlay closed
  expect(seen).toEqual(["my-own-confirm", "close", "menuClose", "menuClose"]);
});
