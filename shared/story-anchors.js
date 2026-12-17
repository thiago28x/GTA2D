
export const STORY_REGION = "vice-key-1";

// Stable wire/editor/saved-map keys. Order in each mission is the display
// sequence; auxiliary vehicle/staging markers do not draw extra route legs.
export const STORY_MISSIONS = Object.freeze([
  {
    id: "wake_up_broke", name: "Wake Up Broke", points: [
      { id: "wake.spawn", label: "Wake at Travis's Trailer", role: "Spawn", heading: true, buildingId: "vk-lot-3" },
      { id: "wake.car", label: "Steal Jake's yellow Caminbro", role: "Vehicle", heading: true, buildingId: "vk-jake-blue-stilt" },
      { id: "wake.redban", label: "Bring it to Redban Marina", role: "NPC", buildingId: "vk-redban-marina" },
      { id: "wake.bob", label: "Talk to Bob", role: "NPC", buildingId: "vk-redban-marina" },
      { id: "wake.crash", label: "Opening Corsa crash", role: "Scene", auxiliary: true, buildingId: "vk-lot-3" },
      { id: "wake.luana", label: "Luana at the trailer", role: "NPC", auxiliary: true, buildingId: "vk-lot-3" },
      { id: "wake.travis", label: "Travis at the trailer", role: "NPC", auxiliary: true, buildingId: "vk-lot-3" },
      { id: "wake.jake", label: "Jake at the stilt house", role: "NPC", auxiliary: true, buildingId: "vk-jake-blue-stilt" },
    ],
  },
  {
    id: "dockside_drop", name: "Dockside Drop", points: [
      { id: "dockside.car", label: "Take Redban’s Gulf", role: "Vehicle", heading: true, buildingId: "vk-redban-marina" },
      { id: "dockside.pickup", label: "Collect the marina parcel", role: "Pickup", buildingId: "vk-redban-marina" },
      { id: "dockside.drop", label: "Deliver to Sundial Bait & Ice", role: "Delivery", buildingId: "vk-lot-198" },
      { id: "dockside.spawn", label: "Dockside-only playtest start", role: "Spawn", heading: true, auxiliary: true, buildingId: "vk-redban-marina" },
    ],
  },
  {
    id: "martas_check_in", name: "Marta's Check-In", points: [
      { id: "marta.pickup", label: "Pick up Marta on Bellflower Bend", role: "Pickup", buildingId: "vk-lot-116" },
      { id: "marta.hotel", label: "Drop Marta at Laurel Bay Art Deco Hotel", role: "Delivery", buildingId: "laurel-inn" },
    ],
  },
].map((mission) => Object.freeze({ ...mission, points: Object.freeze(mission.points.map(Object.freeze)) })));

export const STORY_POINTS = Object.freeze(Object.fromEntries(
  STORY_MISSIONS.flatMap((mission) => mission.points.map((point) => [point.id, point])),
));

export function validStoryOverride(regionId, id, value) {
  const point = Object.hasOwn(STORY_POINTS, id) ? STORY_POINTS[id] : null;
  return regionId === STORY_REGION && !!point && !!value && !Array.isArray(value) &&
    typeof value === "object" && Number.isFinite(value.x) && Math.abs(value.x) <= 4000 &&
    Number.isFinite(value.z) && Math.abs(value.z) <= 4000 &&
    (value.heading === undefined || (point.heading === true && Number.isFinite(value.heading) && Math.abs(value.heading) <= Math.PI * 2));
}

export function normalizeStoryOverrides(regionId, raw) {
  return Object.fromEntries(Object.entries(raw ?? {}).flatMap(([id, value]) =>
    validStoryOverride(regionId, id, value) ? [[id, {
      x: Math.round(value.x * 100) / 100,
      z: Math.round(value.z * 100) / 100,
      ...(value.heading === undefined ? {} : { heading: value.heading }),
    }]] : []));
}

export function storyPoint(map, id, fallback) {
  const override = map?.storyAnchors?.[id];
  if (!validStoryOverride(map?.regionId, id, override)) return fallback;
  const { x, z, heading } = override;
  return { ...fallback, x, z, ...(heading === undefined ? {} : { heading }) };
}
