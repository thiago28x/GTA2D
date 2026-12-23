// This button belongs to the per-frame prompt. Keep its owner and accessible
// labels consistent without rebuilding the text/child nodes each frame.
export function setHudLabel(button, text, aria = text) {
  if (button.firstElementChild || button.textContent !== text) button.textContent = text;
  if (button.getAttribute("aria-label") !== aria) button.setAttribute("aria-label", aria);
}

export function createTouchActionHud(button, translate) {
  let action, model, previousLabel, previousDescription, previousLanguage, aria;
  return {
    default(inVehicle) {
      if (!button) return;
      button.classList.remove("vehicle-available");
      setHudLabel(button, translate(inVehicle ? "EXIT" : "ENTER"),
        translate(inVehicle ? "Exit vehicle" : "Enter nearby vehicle"));
    },
    prompt(label, description, vehicleName, language) {
      if (!button) return;
      const isVehicle = Boolean(vehicleName);
      button.classList.toggle("vehicle-available", isVehicle);
      if (previousLabel !== label || previousDescription !== description || previousLanguage !== language) {
        aria = (description || label).split(" • ").map(copy => translate(copy)).join(" • ");
        previousLabel = label;
        previousDescription = description;
        previousLanguage = language;
      }
      if (isVehicle) {
        action ??= button.ownerDocument.createElement("span");
        if (!model) {
          model = button.ownerDocument.createElement("span");
          model.className = "mobile-action-vehicle-name";
        }
        if (button.firstElementChild !== action) button.replaceChildren(action, model);
        const enter = translate("ENTER");
        if (action.textContent !== enter) action.textContent = enter;
        if (model.textContent !== vehicleName) model.textContent = vehicleName;
        if (button.getAttribute("aria-label") !== aria) button.setAttribute("aria-label", aria);
      } else {
        setHudLabel(button, translate(label), aria);
      }
    },
  };
}
