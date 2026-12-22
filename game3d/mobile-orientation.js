import { gameText as t } from "./game-ui-locale.js";

export function setupMobileOrientation(view = window) {
  const { document, screen } = view;
  const blocker = document.getElementById("orientationBlocker");
  const title = document.getElementById("orientationTitle");
  const status = document.getElementById("orientationStatus");
  const button = document.getElementById("requestLandscape");
  const label = button.querySelector("span");
  let canLock = typeof screen.orientation?.lock === "function";
  let attempt = 0;
  let timeout;

  function showInstructions(manual) {
    title.textContent = t(manual ? "Rotate your phone" : "Play in landscape");
    status.textContent = t(manual
      ? "Hold your phone sideways to play. If the screen stays upright, turn off rotation lock."
      : "Tap anywhere to rotate the game or turn your phone sideways.");
    button.hidden = !canLock;
    button.disabled = false;
    label.textContent = t(manual ? "Tap to retry" : "Tap to rotate");
  }

  async function requestLandscape(tapped) {
    const id = ++attempt;
    if (tapped) {
      button.disabled = true;
      label.textContent = t("Rotating…");
      // A browser can leave a request pending or resolve it without resizing.
      timeout = view.setTimeout(() => {
        ++attempt;
        showInstructions(true);
      }, 3500);
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        try {
          await document.documentElement.requestFullscreen();
        } catch {
          // A direct orientation lock may still work without fullscreen.
        }
      }
      if (id !== attempt) return;
    }

    try {
      await screen.orientation.lock("landscape");
      // Only the viewport dimensions can confirm that gameplay fits.
      if (id === attempt) update();
    } catch (error) {
      if (id !== attempt) return;
      if (error?.name === "NotSupportedError") canLock = false;
      if (tapped || !canLock) {
        view.clearTimeout(timeout);
        showInstructions(true);
      }
    }
  }

  function update() {
    const portrait = view.innerWidth <= view.innerHeight;
    if (portrait === !blocker.hidden) return;
    ++attempt;
    view.clearTimeout(timeout);
    document.body.classList.toggle("mobile-portrait-blocked", portrait);
    blocker.hidden = !portrait;
    if (!portrait) return;
    showInstructions(!canLock);
    // Try once per portrait entry. Fullscreen stays inside the tap handler.
    if (canLock) requestLandscape(false);
  }

  blocker.addEventListener("click", () => {
    if (!blocker.hidden && canLock && !button.disabled) requestLandscape(true);
  });
  view.addEventListener("resize", update);
  view.addEventListener("orientationchange", update);
  screen.orientation?.addEventListener?.("change", update);
  update();
}
