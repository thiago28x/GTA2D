import { OCEAN_SURFACE_Y } from "../shared/island-math.js";
import { getYacht } from "../shared/yachts.js";

// Local Y where the water meets each hull or set of floats.
const WATERLINES = { jetSki: 0.30, wakeComplaint: 0.30, speedboat: 0.43,
  sailboat: 0.49, airboat: 0.24, seaplane: 0.26, goose: 0.53 };

export function vehicleWaterY(modelId) {
  return OCEAN_SURFACE_Y - (getYacht(modelId)?.waterline ?? WATERLINES[modelId] ?? 0.32);
}
