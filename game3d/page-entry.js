import { BOOT_FAILURE_COPY, bootText } from "./boot-copy.js";
import { mountLandscapeGame } from "./mobile-orientation.js";

// The outer touch document is only a viewport shell. It must not load the
// renderer, map, phone, or auth graph before its actual game iframe exists.
export async function bootGamePage({
  // The Studio already provides its own fixed same-origin game iframe.
  mount = () => !globalThis.__GAME_CONFIG__?.missionStudio && mountLandscapeGame(),
  load = loadBootstrap,
  onError = showBootError,
} = {}) {
  try {
    if (mount()) return;
    const { startGame } = await load();
    await startGame();
  } catch (error) {
    onError(error);
  }
}

function loadBootstrap() {
  const base = globalThis.__GAME_BUNDLE_BASE__;
  return base ? import(base + "bootstrap.js") : import("./bootstrap.js");
}

function showBootError(error) {
  console.error("Game failed to load.", error);
  const status = document.getElementById("loadingStatus");
  if (status) status.textContent = bootText(BOOT_FAILURE_COPY[0]);
  document.getElementById("loadingScreen")?.classList.add("error");
}

if (typeof window !== "undefined") void bootGamePage();
