/** Shared dimensions and mounting points for the two player-operated yachts. */
export const YACHTS = Object.freeze({
  slipHappens: Object.freeze({
    id: "slipHappens", name: "Slip Happens Express", length: 6.3, width: 2.46, height: 2.94,
    color: "#234762", waterline: .52, seatLocal: { x: -.14, y: 1.32, z: -.55 },
  }),
  pierPressure: Object.freeze({
    id: "pierPressure", name: "Pier Pressure Flybridge", length: 10.4, width: 3.65, height: 4.80,
    color: "#304868", waterline: .69, seatLocal: { x: .35, y: 3.02, z: -.52 },
  }),
});
export const getYacht = id => Object.hasOwn(YACHTS, id) ? YACHTS[id] : null;
