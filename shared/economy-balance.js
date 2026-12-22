// Versioned game-cash rules. Never convert USD/HEAT into cash. Vehicle
// catalog prices remain editable appraisal values; the cash dealer uses
// this single retail curve, so future vehicles inherit the same scale.
export const ECONOMY_BALANCE_VERSION = 1;
export const VEHICLE_RETAIL_RATIO = 0.10;
export const STREET_CASH_DAILY_CAP = 1200;
export const STREET_CASH_COOLDOWN_MS = 180_000;
export const STREET_CASH_WINDOW_MS = 86_400_000;

export function vehicleRetailPrice(appraisal) {
  if (!Number.isSafeInteger(appraisal) || appraisal <= 0) return null;
  const raw = appraisal * VEHICLE_RETAIL_RATIO;
  const step = raw < 1000 ? 50 : raw < 100_000 ? 100 : 1000;
  return Math.max(100, Math.round(raw / step) * step);
}

// Prices are based on the $400 repeatable job, not a game-clock multiplier.
// First-tier parts fit a few fares; specialist race gear remains a sink.
export const STREET_PART_PRICES = Object.freeze({engine:1000,brakes:600,turbo:2000});
