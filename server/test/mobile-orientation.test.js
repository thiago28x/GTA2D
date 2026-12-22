import { expect, mock, test } from "bun:test";
import { gamePage, mountLandscapeGame, setupLoadingFullscreen } from "../../game3d/mobile-orientation.js";

test("fullscreen is optional, targets the outer document and allows retry after denial", async () => {
  const { view, frame } = phone(390, 800);
  mountLandscapeGame(view);
  const child = { frameElement: frame, parent: view };
  const label = {};
  const button = { hidden: true, querySelector: () => label };
  const request = mock(async () => { throw new Error("denied"); });
  view.document.documentElement = { requestFullscreen: request };
  setupLoadingFullscreen(button, "Retry", view);
  expect(button.hidden).toBe(true);
  view.document.fullscreenEnabled = false;
  setupLoadingFullscreen(button, "Retry", child);
  expect(button.hidden).toBe(true);
  view.document.fullscreenEnabled = true;
  setupLoadingFullscreen(button, "Retry", child);
  expect(button.hidden).toBe(false);
  expect(request).not.toHaveBeenCalled();
  await button.onclick();
  expect(button.disabled).toBe(false);
  expect(label.textContent).toBe("Retry");
  request.mockResolvedValueOnce(undefined);
  await button.onclick();
  expect(button.hidden).toBe(true);
});

function phone(width, height, lock) {
  const viewport = { clientWidth: width, clientHeight: height, append: mock() };
  const frame = { style: {}, focus: mock() };
  let fit;
  const view = {
    navigator: { maxTouchPoints: 1 },
    matchMedia: query => ({ matches: query === "(pointer: coarse)" }),
    location: { href: "https://example.test/game.html?ticket=a%2Bb&lang=pt#region" },
    screen: { orientation: { lock } },
    ResizeObserver: class {
      constructor(callback) { fit = callback; }
      observe(element) { expect(element).toBe(viewport); }
    },
    document: {
      body: { style: {}, replaceChildren: mock() },
      createElement: tag => tag === "iframe" ? frame : viewport,
    },
  };
  return {
    frame, view, viewport,
    resize(width, height) {
      viewport.clientWidth = width;
      viewport.clientHeight = height;
      fit();
    },
  };
}

test("portrait plays sideways immediately even if native orientation lock is denied", async () => {
  const lock = mock(async () => { throw new Error("Gesture required"); });
  const { view, frame, viewport, resize } = phone(390, 800, lock);
  expect(mountLandscapeGame(view)).toBe(true);
  expect(frame.style).toEqual({ width: "800px", height: "390px", transform: "rotate(90deg) translateY(-100%)" });
  await Promise.resolve();
  resize(390, 760);
  expect(frame.style.width).toBe("760px");
  expect(lock).toHaveBeenCalledTimes(1);
  expect(lock).toHaveBeenCalledWith("landscape");
  resize(800, 390);
  expect(frame.style).toEqual({ width: "800px", height: "390px", transform: "none" });
  expect(viewport.append).toHaveBeenCalledTimes(1);
});

test("starting in landscape supports later turns without a native orientation API", () => {
  const { view, frame, viewport, resize } = phone(800, 390);
  view.screen.orientation = undefined;
  mountLandscapeGame(view);
  expect(frame.style.transform).toBe("none");
  resize(350, 710);
  expect(frame.style.width).toBe("710px");
  expect(frame.style.height).toBe("350px");
  expect(frame.style.transform).toContain("90deg");
  expect(viewport.append).toHaveBeenCalledTimes(1);
});

test("preserves join parameters and directs navigation to the game page without nesting frames", () => {
  const { view, frame } = phone(390, 800);
  mountLandscapeGame(view);
  const src = new URL(frame.src);
  expect(src.searchParams.get("ticket")).toBe("a+b");
  expect(src.searchParams.get("lang")).toBe("pt");
  expect(src.hash).toBe("#region");
  expect(src.href).not.toBe(view.location.href);
  const child = { frameElement: frame, parent: view };
  expect(gamePage(child)).toBe(view);
  expect(mountLandscapeGame(child)).toBe(false);
});

test("desktop and fine pointers keep the original game document", () => {
  const { view } = phone(400, 900);
  view.navigator.maxTouchPoints = 0;
  expect(mountLandscapeGame(view)).toBe(false);
  view.navigator.maxTouchPoints = 1;
  view.matchMedia = () => ({ matches: false });
  expect(mountLandscapeGame(view)).toBe(false);
  expect(view.document.body.replaceChildren).not.toHaveBeenCalled();
});
