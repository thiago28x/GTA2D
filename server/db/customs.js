import { CARS, SLOTS, allowed, getOption, liveRecord, quote } from "../../auto-shop/catalog.js";
import { DEALERSHIP_BY_MODEL } from "../../shared/vehicle-ownership.js";

export async function prepareBuild(tx, vehicle, draft) {
  const car = CARS.find((c) => c.id === vehicle.modelId);
  if (!car || !draft?.options || SLOTS.some((s) => !allowed(car, s.id, draft.options[s.id]))) {
    return { error: "INVALID_BUILD" };
  }
  const items = await tx`SELECT item_id FROM player_entitlements WHERE player_id=${vehicle.ownerId}`;
  const record = liveRecord(
    car,
    vehicle,
    items.map((i) => i.item_id),
  );
  const { setup, changes, total } = quote(car, record, draft);
  for (const { id } of SLOTS) {
    const option = setup.options[id];
    if (getOption(id, option).premium && !record.owned[id].includes(option)) {
      return { error: "ENTITLEMENT_REQUIRED" };
    }
    if (!record.owned[id].includes(option)) record.owned[id].push(option);
    // Premium ownership lives only in player_entitlements. Preserve cash parts
    // even when the current choice in this slot is a premium cosmetic.
    record.owned[id] = record.owned[id].filter((key) => !getOption(id, key).premium);
  }
  if (!changes.length) return { error: "NO_CHANGES" };
  const upgrades = { build: setup };
  for (const id of ["engine", "brakes", "turbo", "decal"]) {
    if (setup.options[id] !== "stock") upgrades[id] = id + ":" + setup.options[id];
  }
  const paint = setup.options.paint;
  const color =
    paint === record.installed.options.paint && setup.baseColor === record.installed.baseColor
      ? vehicle.paint
      : paint === "custom"
        ? setup.baseColor
        : (getOption("paint", paint).color ?? DEALERSHIP_BY_MODEL[car.id].defaultPaint);
  return { total, color, customization: { upgrades, parts: record.owned } };
}
