// Shared definitions used by the local Afterhours prototype and live garage.
// Live gameplay must never import from the local-only /auto-shop route.
import { STREET_PART_PRICES } from "./economy-balance.js";

export const AFTERHOURS_STREET_PARTS = Object.freeze({
  engine: Object.freeze(["street","Street ECU",STREET_PART_PRICES.engine,"+12% pull and a little more speed."]),
  brakes: Object.freeze(["street","Sport pads",STREET_PART_PRICES.brakes,"More bite under hard braking."]),
  turbo: Object.freeze(["street","Quick-spool turbo",STREET_PART_PRICES.turbo,"Early boost for tight streets."]),
});
