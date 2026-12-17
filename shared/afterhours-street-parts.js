// Shared definitions used by the local Afterhours prototype and live garage.
// Live gameplay must never import from the local-only /auto-shop route.
export const AFTERHOURS_STREET_PARTS = Object.freeze({
  engine: Object.freeze(["street","Street ECU",3400,"+12% pull and a little more speed."]),
  brakes: Object.freeze(["street","Sport pads",2200,"More bite under hard braking."]),
  turbo: Object.freeze(["street","Quick-spool turbo",6400,"Early boost for tight streets."]),
});
