import { VEHICLE_SPECS, formatVehiclePrice } from "../shared/vehicle-catalog.js";

const FLASH_MS = 10_000;
// Fill color follows damage taken (0% = pristine), not the smoke/fire
// stage thresholds: green up to 20% DMG, yellow above 20%, red above 80%.
const COLORS = {
  healthy: "repeating-linear-gradient(-45deg, #8ee63a 0 9px, #63c41f 9px 18px)",
  warn: "repeating-linear-gradient(-45deg, #ffc61a 0 9px, #ffe08a 9px 18px)",
  danger: "repeating-linear-gradient(-45deg, #e83a2a 0 9px, #ff7a1a 9px 18px)",
};

function damageColorKey(dmgPct) {
  return dmgPct > 80 ? "danger" : dmgPct > 20 ? "warn" : "healthy";
}

function catalogSpec(vehicle) {
  const id = vehicle?.carId || vehicle?.modelId || vehicle?.spec?.id;
  return id && Object.hasOwn(VEHICLE_SPECS, id) ? VEHICLE_SPECS[id] : null;
}

export function getVehicleDisplayName(vehicle) {
  // Catalog first: parked-car map data can contain an old model name.
  return catalogSpec(vehicle)?.name || vehicle?.name || "vehicle";
}

export function getVehicleShortName(vehicle) {
  return getVehicleDisplayName(vehicle).split(" ")[0];
}

export function createVehicleHud({
  card, name, healthFill, status, speed, unit,
  translate = copy => copy, displayPrice = formatVehiclePrice,
} = {}) {
  let currentVehicle = null;
  let enteredAt = 0;
  let renderedName, renderedPrice, renderedHp, renderedColor, renderedStage, locale;

  function updateVehicle(vehicle, showVehicle, timestamp, language) {
    if (!card) return;
    const damage = vehicle?.damage;
    if (!damage) {
      if (!card.hidden) card.hidden = true;
      currentVehicle = null;
      return;
    }
    if (vehicle !== currentVehicle) {
      currentVehicle = vehicle;
      enteredAt = timestamp;
    }
    const stage = damage.stage;
    const hidden = !showVehicle && timestamp - enteredAt >= FLASH_MS && stage !== "burning";
    if (card.hidden !== hidden) card.hidden = hidden;
    if (hidden) return;

    const spec = catalogSpec(vehicle);
    const model = spec?.name || vehicle.name || "vehicle";
    const price = spec?.price;
    if (name && (model !== renderedName || price !== renderedPrice)) {
      const value = displayPrice(price);
      name.textContent = value ? `${model} · ${value}` : model;
      renderedName = model;
      renderedPrice = price;
    }
    const hp = Number(damage.hp);
    const maxHp = Math.max(1, Number(damage.maxHp) || 1);
    // Bar width is remaining health; the label is damage taken, so a
    // pristine car reads DMG 0% over a full bar (not DMG 100%).
    const pct = Number.isFinite(hp) ? Math.max(0, Math.min(100, Math.round(hp / maxHp * 100))) : 0;
    const dmgPct = 100 - pct;
    const colorKey = damageColorKey(dmgPct);
    if (healthFill) {
      if (renderedHp !== pct) healthFill.style.width = `${pct}%`;
      const color = COLORS[colorKey];
      if (renderedColor !== color) healthFill.style.background = color;
      renderedColor = color;
    }
    if (status && (renderedStage !== stage || renderedHp !== pct || locale !== language)) {
      const severity = stage === "burning" || colorKey === "danger" ? " danger" : colorKey === "warn" ? " warn" : "";
      const css = `vehicle-hud-stage${severity}`;
      const text = translate(stage === "burning" ? "ON FIRE! F TO BAIL" : `DMG ${dmgPct}%`);
      if (status.className !== css) status.className = css;
      if (status.textContent !== text) status.textContent = text;
    }
    renderedHp = pct;
    renderedStage = stage;
    locale = language;
  }

  function updateSpeed(metersPerSecond) {
    const value = Number(metersPerSecond);
    const label = String(Number.isFinite(value) ? Math.round(Math.abs(value) * 2.4) : 0);
    if (speed && speed.textContent !== label) speed.textContent = label;
    if (unit && unit.textContent !== "MPH") unit.textContent = "MPH";
  }

  return { updateVehicle, updateSpeed };
}
