import { isCapacitorAndroid, setNativeGameMode } from "../shared/platform-runtime.js";

// Only our own same-origin frame should navigate the surrounding game page.
export function gamePage(view = window) {
  return view.frameElement?.id === "landscapeGame" ? view.parent : view;
}

export function hasTouchControls(view = window) {
  return view.navigator.maxTouchPoints > 0 && view.matchMedia("(pointer: coarse)").matches;
}

// Keep a single landscape viewport for the renderer, media queries and input.
// Browser hit testing maps touches through the frame transform automatically.
export function mountLandscapeGame(view = window) {
  if (isCapacitorAndroid(view)) {
    // Native Android locks sensorLandscape + immersive fullscreen for game.html,
    // so skip the CSS-rotated iframe wrapper and boot directly in the WebView.
    setNativeGameMode(true, view);
    return false;
  }
  if (gamePage(view) !== view || !hasTouchControls(view)) return false;

  const { document } = view;
  const viewport = document.createElement("div");
  viewport.id = "gameViewport";
  const frame = document.createElement("iframe");
  frame.id = "landscapeGame";
  frame.title = document.title;
  // A distinct URL avoids recursive-frame blocking. Preserve join parameters.
  const url = new URL(view.location.href);
  url.searchParams.set("landscapeFrame", "1");
  frame.src = url.href;
  document.body.style.background = "#17142b";
  document.body.replaceChildren(viewport);

  let rotated = false;
  function fit() {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (!width || !height) return;
    const portrait = height > width;
    frame.style.width = Math.max(width, height) + "px";
    frame.style.height = Math.min(width, height) + "px";
    frame.style.transform = portrait ? "rotate(90deg) translateY(-100%)" : "none";
    if (portrait && !rotated) tryNativeLandscape(view.screen.orientation);
    rotated = portrait;
  }
  fit();
  viewport.append(frame);
  frame.focus({ preventScroll: true });
  new view.ResizeObserver(fit).observe(viewport);
  return true;
}

// Fullscreen the outer document so the rotated frame keeps its dimensions.
export function setupLoadingFullscreen(button, retryLabel, view = window) {
  if (isCapacitorAndroid(view)) return;
  const page = gamePage(view);
  if (page === view) return;
  const doc = page.document;
  const root = doc.documentElement;
  const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
  if (!request || (doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled) === false ||
      doc.fullscreenElement || doc.webkitFullscreenElement || page.matchMedia("(display-mode: fullscreen)").matches) return;

  button.hidden = false;
  button.onclick = async () => {
    button.disabled = true;
    try {
      await request.call(root);
      button.hidden = true;
      if (page.innerHeight > page.innerWidth) tryNativeLandscape(page.screen.orientation);
    } catch {
      button.querySelector("span").textContent = retryLabel;
      button.disabled = false;
    }
  };
}

async function tryNativeLandscape(orientation) {
  try {
    await orientation?.lock?.("landscape");
  } catch {
    // The frame is already playable if the browser requires a gesture.
  }
}
