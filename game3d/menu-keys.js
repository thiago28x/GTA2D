// A menu owns its two shortcuts, even if its current action is unavailable.
export function isEditingMenuField(target) {
  return Boolean(target?.isContentEditable ||
    target?.closest?.("input, textarea, select, [role='textbox']"));
}

export function isPlainGameKey(event) {
  return !event.defaultPrevented && !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey;
}

export function routeMenuKey(event, layers, fallbackClose, { cycle = false, playSound } = {}) {
  const key = event.key?.toLowerCase();
  const action = key === "escape" ? "close" : key === "e" ? "confirm" : key === "q" && cycle ? "cycle" : null;
  if (!action || !isPlainGameKey(event)) return false;
  if (action !== "close" && isEditingMenuField(event.target)) return false;
  const layer = layers.find(({ open }) => open());
  if (!layer && (action !== "close" || !fallbackClose)) return false;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (!event.repeat) {
    const handled = (layer ? layer[action] : fallbackClose)?.(event);
    // Pause owns its own sound, while a passive-overlay fallback reports if
    // it dismissed anything. Menu-specific audio moves with the menu layer.
    const cue = action === "close" ? "menuClose" : "confirm";
    if (layer ? (layer.sound !== false && layer.sound?.[action] !== false && (action !== "cycle" || handled)) : handled) {
      playSound?.(cue);
    }
  }
  return true;
}

export function activateMenuButton(button) {
  if (!button || button.disabled || button.closest("[hidden], [inert], [aria-disabled='true']")) return;
  button.click();
}
