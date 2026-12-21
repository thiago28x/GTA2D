// A menu owns its two shortcuts, even if its current action is unavailable.
export function isEditingMenuField(target) {
  return Boolean(target?.isContentEditable ||
    target?.closest?.("input, textarea, select, [role='textbox']"));
}

export function routeMenuKey(event, layers, fallbackClose) {
  const key = event.key?.toLowerCase();
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
      (key !== "escape" && key !== "e")) return false;
  const layer = layers.find(({open}) => open());
  if (!layer && (key !== "escape" || !fallbackClose)) return false;
  if (key === "e" && isEditingMenuField(event.target)) return false;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (!event.repeat) {
    if (key === "escape") (layer ? layer.close : fallbackClose)?.(event);
    else layer?.confirm?.(event);
  }
  return true;
}

export function activateMenuButton(button) {
  if (!button || button.disabled || button.closest("[hidden], [inert], [aria-disabled='true']")) return;
  button.click();
}
