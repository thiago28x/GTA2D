// This button belongs to the per-frame prompt. Keep its owner and accessible
// labels consistent without rebuilding the text/child nodes each frame.
export function setHudLabel(button, text, aria = text) {
  if (button.firstElementChild || button.textContent !== text) button.textContent = text;
  if (button.getAttribute("aria-label") !== aria) button.setAttribute("aria-label", aria);
}

export function createTouchActionHud(button, translate) {
  let action, model, previousLabel, previousDescription, previousTarget, previousVehicle, previousLanguage, aria;
  return {
    default(inVehicle) {
      if (!button) return;
      if (button.hidden === inVehicle) button.hidden = !inVehicle;
      button.classList.remove("vehicle-available");
      setHudLabel(button, translate(inVehicle ? "EXIT" : "ENTER"),
        translate(inVehicle ? "Exit vehicle" : "Enter nearby vehicle"));
    },
    prompt(label, description, target, language, { vehicle = Boolean(target) } = {}) {
      if (!button) return;
      if (button.hidden) button.hidden = false;
      const isVehicle = vehicle;
      button.classList.toggle("vehicle-available", isVehicle);
      if (previousLabel !== label || previousDescription !== description || previousTarget !== target ||
          previousVehicle !== isVehicle || previousLanguage !== language) {
        aria = description
          ? description.split(" • ").map(copy => translate(copy)).join(" • ")
          : translate(isVehicle ? "ENTER" : label) + (target ? " · " + target : "");
        previousLabel = label;
        previousDescription = description;
        previousTarget = target;
        previousVehicle = isVehicle;
        previousLanguage = language;
      }
      if (target) {
        action ??= button.ownerDocument.createElement("span");
        if (!model) {
          model = button.ownerDocument.createElement("span");
          model.className = "mobile-action-vehicle-name";
        }
        if (button.firstElementChild !== action) button.replaceChildren(action, model);
        const copy = translate(isVehicle ? "ENTER" : label);
        if (action.textContent !== copy) action.textContent = copy;
        if (model.textContent !== target) model.textContent = target;
        if (button.getAttribute("aria-label") !== aria) button.setAttribute("aria-label", aria);
      } else {
        setHudLabel(button, translate(label), aria);
      }
    },
  };
}
