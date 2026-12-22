// +Z is the front. The shack's solid body excludes its porch and roof eaves.
export const FISHING_CAMP_PROPS = Object.freeze([
  { type: "prop:fishing-shack", id: "isletFishingShack", label: "Islet fishing shack", w: 3.91, d: 3.65 },
  { type: "prop:fishing-traps", id: "isletTrapStack", label: "Stacked crab pots & buoy", w: 1.94, d: 0.85 },
  { type: "prop:fishing-gear-rail", id: "isletGearRail", label: "Fishing rod & net rack", w: 2.17, d: 0.66 },
  { type: "prop:fishing-skiff-skids", id: "isletSkiffSkids", label: "Skiff haul-out skids", w: 1.35, d: 3.38 },
].map(Object.freeze));

export function fishingCampCollider(entry) {
  if (entry?.assetType !== FISHING_CAMP_PROPS[0].type || entry.deleted) return null;
  const scale = Number(entry.scale ?? 1);
  const rotY = Number(entry.rotY ?? 0);
  const x = Number(entry.pos?.[0]), z = Number(entry.pos?.[2]);
  if (!(scale > 0) || ![scale, rotY, x, z].every(Number.isFinite)) return null;
  const halfW = 1.65 * scale, halfD = 1.18 * scale, offsetZ = -.33 * scale;
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const body = { halfW, halfD, offsetZ };
  return { ownerId: entry.id, x, z, rotY, halfW: c * halfW + s * (halfD + Math.abs(offsetZ)),
    halfD: s * halfW + c * (halfD + Math.abs(offsetZ)), body, drivingFootprint: body };
}
