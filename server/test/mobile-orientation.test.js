import { expect, mock, test } from "bun:test";
import { setupMobileOrientation } from "../../game3d/mobile-orientation.js";

function phone(lock, requestFullscreen = mock(async () => {})) {
  const view = new EventTarget();
  const blocker = Object.assign(new EventTarget(), { hidden: true });
  const button = { querySelector: () => ({}) };
  const elements = { orientationBlocker: blocker, requestLandscape: button, orientationTitle: {}, orientationStatus: {} };
  let timeout;
  Object.assign(view, {
    innerWidth: 390, innerHeight: 800,
    screen: { orientation: { lock } },
    document: {
      documentElement: { requestFullscreen },
      body: { classList: { toggle: mock() } },
      getElementById: id => elements[id],
    },
    setTimeout(fn) { timeout = fn; },
    clearTimeout() { timeout = undefined; },
  });
  setupMobileOrientation(view);
  return {
    blocker, button, requestFullscreen,
    tap: () => blocker.dispatchEvent(new Event("click")),
    expire: () => timeout?.(),
    resize(width) {
      view.innerWidth = width;
      view.dispatchEvent(new Event("resize"));
    },
  };
}

test("tries landscape once per portrait entry without fullscreen and waits for a real resize", async () => {
  const lock = mock(async () => {});
  const ui = phone(lock);
  await Promise.resolve();
  ui.resize(400);
  expect(lock).toHaveBeenCalledTimes(1);
  expect(lock).toHaveBeenCalledWith("landscape");
  expect(ui.requestFullscreen).not.toHaveBeenCalled();
  expect(ui.blocker.hidden).toBe(false);
  ui.resize(900);
  expect(ui.blocker.hidden).toBe(true);
  ui.resize(390);
  expect(lock).toHaveBeenCalledTimes(2);
});

test("one tap anywhere retries the lock even if fullscreen is denied", async () => {
  const deny = () => Promise.reject(new DOMException("Denied", "SecurityError"));
  const lock = mock(deny);
  const ui = phone(lock, mock(deny));
  await Promise.resolve();
  ui.tap();
  ui.tap();
  expect(ui.button.disabled).toBe(true);
  await Bun.sleep(0);
  expect(ui.requestFullscreen).toHaveBeenCalledTimes(1);
  expect(lock).toHaveBeenCalledTimes(2);
  expect(ui.button.disabled).toBe(false);
  expect(ui.blocker.hidden).toBe(false);
});

test("unsupported orientation locking only offers manual rotation", async () => {
  for (const lock of [undefined, async () => { throw new DOMException("Unsupported", "NotSupportedError"); }]) {
    const ui = phone(lock);
    await Promise.resolve();
    expect(ui.button.hidden).toBe(true);
    ui.tap();
    expect(ui.requestFullscreen).not.toHaveBeenCalled();
    ui.resize(900);
    expect(ui.blocker.hidden).toBe(true);
  }
});

test("a stalled request allows retry and late fullscreen completion cannot restart a lock", async () => {
  const pending = Promise.withResolvers();
  const lock = mock(async () => {});
  const ui = phone(lock, mock(() => pending.promise));
  ui.tap();
  ui.expire();
  expect(ui.button.disabled).toBe(false);
  ui.tap();
  expect(ui.requestFullscreen).toHaveBeenCalledTimes(2);
  ui.resize(900);
  pending.resolve();
  await Promise.resolve();
  expect(lock).toHaveBeenCalledTimes(1);
  expect(ui.blocker.hidden).toBe(true);
});
