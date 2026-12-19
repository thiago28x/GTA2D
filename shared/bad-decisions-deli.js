// Preserve a genuine clear drive-up lane at either rotation of this preset.
// Only the former bank and wall-mounted pickup canopy supports are solid.
export const BAD_DECISIONS_DELI = Object.freeze({
  lotW: 24.8, lotD: 22.8,
  building: Object.freeze({ x: -1.8, z: -1.35, w: 12.4, d: 7.5 }),
  pickup: Object.freeze({ x: 4.4, z: -.8, laneX: 7.45, rearLaneZ: -8.15, exitX: -10.15 }),
});

export function badDecisionsDeliBodyParts(factor) {
  const { x, z, w, d } = BAD_DECISIONS_DELI.building;
  return [{ x: x * factor, z: z * factor, heading: 0, halfW: w * factor / 2, halfD: d * factor / 2 }];
}
