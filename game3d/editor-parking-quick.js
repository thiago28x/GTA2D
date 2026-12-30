import { VEHICLE_IDS, VEHICLE_SPECS, isPremiumVehicle } from "../shared/vehicle-catalog.js";
import { GENERIC_PARKING_SPAWN_CHANCE, isPierParkingModel, isPierParkingTarget,
  isSeaplaneParkingModel, PIER_BOAT_SPAWN_CHANCE } from "../shared/parking-spots.js";

const byName = (a, b) => VEHICLE_SPECS[a].name.localeCompare(VEHICLE_SPECS[b].name);
const pierChoices = VEHICLE_IDS.filter(isPierParkingModel).sort(byName);
const landChoices = VEHICLE_IDS.filter(id => !isPremiumVehicle(id) &&
  !["watercraft", "aircraft"].includes(VEHICLE_SPECS[id].category)).sort(byName);

export function quickParkingModelAllowed(owner, id) {
  return (isPierParkingTarget(owner) ? pierChoices : landChoices).includes(id);
}

export function quickParkingModelChoice(owner, spot, id) {
  if (id && !quickParkingModelAllowed(owner, id)) return null;
  if (id) return { ...spot, allowedCategories: [], allowedModels: [id], spawnChance: 1 };
  const water = isPierParkingTarget(owner);
  const plane = water && (spot.allowedCategories?.includes("seaplane") ||
    spot.allowedModels?.some(id => isSeaplaneParkingModel(VEHICLE_SPECS[id])));
  return { ...spot, allowedModels: [],
    allowedCategories: [water ? (plane ? "seaplane" : "watercraft") : "commercial"],
    spawnChance: water ? (plane ? 0.5 : PIER_BOAT_SPAWN_CHANCE) : GENERIC_PARKING_SPAWN_CHANCE };
}

export function createQuickParkingPicker({ root, findOwner, findSpot, chooseModel, removeSpot, openManager, focusCanvas }) {
  const title = root.querySelector("#parkingQuickTitle"), detail = root.querySelector("#parkingQuickDetail");
  const input = root.querySelector("#parkingQuickSearch"), choices = root.querySelector("#parkingQuickChoices");
  const automatic = root.querySelector("#parkingQuickAuto"), note = root.querySelector("#parkingQuickNote");
  let current = null;

  function close(restoreFocus = false) {
    if (!current) return;
    current = null;
    root.hidden = true;
    if (restoreFocus) focusCanvas();
  }

  function render() {
    if (!current) return;
    const owner = findOwner(current.ownerId), spot = findSpot(owner, current.spotId);
    if (!owner || !spot) { close(); return; }
    const water = isPierParkingTarget(owner);
    const model = (spot.allowedCategories?.length ?? 0) === 0 && spot.allowedModels?.length === 1 ? spot.allowedModels[0] : null;
    const query = input.value.trim().toLowerCase();
    title.textContent = spot.label || (water ? "Water berth" : "Parking spot");
    detail.textContent = owner.name || owner.id;
    input.placeholder = water ? "Find a boat or seaplane" : "Find a vehicle";
    automatic.setAttribute("aria-pressed", String(!model));
    automatic.hidden = Boolean(query);
    choices.replaceChildren();
    const available = water ? pierChoices : landChoices;
    const ordered = !query && model && available.includes(model) ? [model, ...available.filter(id => id !== model)] : available;
    for (const id of ordered) {
      const name = VEHICLE_SPECS[id].name;
      if (query && !name.toLowerCase().includes(query) && !id.toLowerCase().includes(query)) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.model = id;
      button.textContent = name;
      button.setAttribute("aria-pressed", String(id === model));
      choices.append(button);
    }
    if (!choices.childElementCount) {
      const empty = document.createElement("p");
      empty.textContent = "No matching vehicles.";
      choices.append(empty);
    }
  }

  function apply(id) {
    if (!current) return;
    const message = chooseModel(current.ownerId, current.spotId, id);
    if (!current) return; // A model that needs more room starts map placement.
    render();
    note.textContent = message || (id ? "Specific model selected at 100% spawn chance." : "Automatic vehicle selection restored.");
    if (message) note.classList.add("warning");
    else note.classList.remove("warning");
    if (!id) automatic.focus();
    else choices.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  input.addEventListener("input", render);
  input.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const first = choices.querySelector("button");
    if (first) apply(first.dataset.model);
  });
  choices.addEventListener("click", e => {
    const button = e.target.closest("button[data-model]");
    if (button) apply(button.dataset.model);
  });
  automatic.addEventListener("click", () => apply(null));
  root.querySelector("#parkingQuickClose").onclick = () => close(true);
  root.querySelector("#parkingQuickRemove").onclick = () => {
    if (!current) return;
    const { ownerId, spotId } = current;
    close(true);
    removeSpot(ownerId, spotId);
  };
  root.querySelector("#parkingQuickManager").onclick = () => {
    if (!current) return;
    const { ownerId, spotId } = current;
    close();
    openManager(ownerId, spotId);
  };
  document.addEventListener("pointerdown", e => {
    if (current && !root.contains(e.target)) close();
  }, true);
  window.addEventListener("resize", () => close());

  return {
    get isOpen() { return Boolean(current); },
    get ownerId() { return current?.ownerId ?? null; },
    close,
    open(ownerId, spotId, x, y, { preferLeft = false, minX = 8, maxX = innerWidth - 8 } = {}) {
      current = { ownerId, spotId };
      root.hidden = false;
      input.value = "";
      note.textContent = "Drag the outline on the map to move this spot.";
      note.classList.remove("warning");
      render();
      const w = root.offsetWidth, h = root.offsetHeight;
      const left = x - w - 22, right = x + 22;
      const fitsLeft = left >= minX, fitsRight = right + w <= maxX;
      const beside = fitsLeft && (preferLeft || !fitsRight) ? left :
        fitsRight ? right : Math.max(minX, Math.min(maxX - w, preferLeft ? left : right));
      root.style.left = Math.max(8, Math.min(innerWidth - w - 8, beside)) + "px";
      root.style.top = Math.max(8, Math.min(innerHeight - h - 8, y - 34)) + "px";
      input.focus({ preventScroll: true });
    },
  };
}
