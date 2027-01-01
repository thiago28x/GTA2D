
export const STORY_REGION = "vice-key-1";
export const STORY_TAXI_DEPOT_ID = "vk-taxi-depot";
export const RAY_SURF_BUILDING_ID = "vk-lot-225";

// Stable saved-map keys, grouped by origin. Workshop steps determine route order.
export const STORY_MISSIONS = Object.freeze([
  {
    id: "wake_up_broke", name: "Wake Up Broke", points: [
      { id: "wake.spawn", label: "Wake at Travis's Trailer", role: "Spawn", heading: true, buildingId: "vk-lot-3" },

      { id: "wake.crash", label: "Opening Corsa crash", role: "Scene", auxiliary: true, buildingId: "vk-lot-3" },
      { id: "wake.luana", label: "Luana at the trailer", role: "NPC", auxiliary: true, buildingId: "vk-lot-3" },
      { id: "wake.travis", label: "Travis at the trailer", role: "NPC", auxiliary: true, buildingId: "vk-lot-3" },
    ],
  },
  {
    id: "get_travis_a_car", name: "Get Travis a Car", points: [
      { id: "wake.car", label: "Take Jake's yellow Caminbro", role: "Vehicle", heading: true, buildingId: "vk-jake-blue-stilt" },
      { id: "travis.spray", label: "Respray the Caminbro at Pay ’n Spray", role: "Scene", buildingId: "story-pay-n-spray" },
      { id: "travis.return", label: "Bring the repainted Caminbro to Travis's motorhome", role: "Delivery", buildingId: "vk-lot-3" },
      { id: "travis.handoff", label: "Hand the truck over to Travis", role: "Handoff", buildingId: "vk-lot-3" },
      { id: "wake.jake", label: "Jake at the stilt house", role: "NPC", auxiliary: true, buildingId: "vk-jake-blue-stilt" },
    ],
  },
  {
    id: "dockside_drop", name: "Dockside Drop", points: [
      { id: "dockside.car", label: "Take Redban’s van", role: "Vehicle", heading: true, buildingId: "vk-redban-marina" },
      { id: "dockside.pickup", label: "Collect the marina parcel", role: "Pickup", buildingId: "vk-redban-marina" },
      { id: "dockside.load", label: "Loading dock at Citrus Fish Packing", role: "Pickup", buildingId: "vk-lot-91" },
      { id: "dockside.door", label: "Warehouse door the dock worker uses", role: "NPC", auxiliary: true, buildingId: "vk-lot-91" },
      { id: "dockside.drop", label: "Deliver to Sundial Bait & Ice", role: "Delivery", heading: true, buildingId: "vk-lot-198" },
      { id: "dockside.spawn", label: "Dockside-only playtest start", role: "Spawn", heading: true, auxiliary: true, buildingId: "vk-redban-marina" },
      { id: "wake.redban", label: "Redban at the marina", role: "NPC", auxiliary: true, buildingId: "vk-redban-marina" },
      { id: "wake.bob", label: "Bob at the marina", role: "NPC", auxiliary: true, buildingId: "vk-redban-marina" },
    ],
  },
  {
    id: "martas_check_in", name: "Marta's Check-In", points: [
      { id: "vicekey.taxi_depot", label: "Take assigned cab at Vice Key Taxi Depot", role: "Vehicle", buildingId: STORY_TAXI_DEPOT_ID, siteBound: true },
      { id: "marta.pickup", label: "Pick up Marta on Bellflower Bend", role: "Pickup", buildingId: "vk-lot-116" },
      { id: "marta.hotel", label: "Drop Marta at Laurel Bay Art Deco Hotel", role: "Delivery", buildingId: "laurel-inn" },
    ],
  },
  {
    id: "vice_key_workshop", name: "Vice Key follow-up pins", points: [
      { id: "vicekey.rosa_diner", label: "Rosa's diner arrival", role: "Pickup", buildingId: "shoreline-diner" },
      { id: "vicekey.venue_diner", label: "Seagrape Diner service counter", role: "NPC", buildingId: "shoreline-diner", siteBound: true },
      { id: "vicekey.venue_hotel", label: "Laurel Bay reception", role: "Delivery", buildingId: "laurel-inn", siteBound: true },
      { id: "vicekey.venue_redban", label: "Redban mezzanine office", role: "NPC", buildingId: "added-1-house-redban", siteBound: true },
      { id: "vicekey.venue_bait", label: "Sundial Bait & Ice counter", role: "Delivery", buildingId: "vk-lot-198", siteBound: true },
      { id: "vicekey.venue_bob", label: "Bob’s workshop", role: "NPC", buildingId: "vk-lot-90", siteBound: true },
      { id: "vicekey.venue_surf", label: "Sundial Surf Repair counter", role: "NPC", buildingId: RAY_SURF_BUILDING_ID, siteBound: true },
      { id: "vicekey.venue_fish", label: "Citrus Fish Packing receiving desk", role: "Delivery", buildingId: "vk-lot-91", siteBound: true },
      { id: "vicekey.beach_rescue", label: "Lifeguard beach swimmer", role: "NPC" },
      { id: "vicekey.travis_porch", label: "Travis’s motorhome porch", role: "NPC", buildingId: "vk-lot-3" },
      { id: "vicekey.ray_surf", label: "Ray's surf shop (Sundial)", role: "Checkpoint", buildingId: RAY_SURF_BUILDING_ID },
      ...Array.from({ length: 4 }, (_, i) => ({
        id: "vicekey.beach_checkpoint_" + (i + 1), label: i===3?"Lifeguard beach swimmer pickup curb":"Legacy beach checkpoint " + (i + 1), role: i===3?"Pickup":"Checkpoint",
      })),
      { id: "vicekey.bob_marina", label: "Bob's workshop arrival", role: "Delivery", buildingId: "vk-lot-90" },
      { id: "vicekey.bob_test_drive", label: "Marina test drive", role: "Checkpoint" },
      { id: "vicekey.jake_marina", label: "Jake's marina pickup", role: "Pickup", buildingId: "vk-redban-marina" },
      { id: "vicekey.jake_diner_back", label: "Jake's handoff behind Seagrape Diner", role: "Delivery", buildingId: "shoreline-diner" },
      ...Array.from({ length: 5 }, (_, i) => ({
        id: "vicekey.luana_checkpoint_" + (i + 1), label: "Getaway checkpoint " + (i + 1), role: "Checkpoint",
      })),
      { id: "vicekey.stephanie_diner", label: "Stephanie's diner stop", role: "Checkpoint", buildingId: "shoreline-diner" },
      { id: "vicekey.marina_crossing", label: "Redban marina departure pier", role: "Delivery" },
      { id: "vicekey.owned_trailer", label: "Your Oyster Mill safehouse", role: "Spawn", auxiliary: true, buildingId: "vk-lot-15" },
    ],
  },
].map((mission) => Object.freeze({ ...mission, points: Object.freeze(mission.points.map(Object.freeze)) })));

export const STORY_POINTS = Object.freeze(Object.fromEntries(
  STORY_MISSIONS.flatMap((mission) => mission.points.map((point) => [point.id, point])),
));

export function validStoryOverride(regionId, id, value) {
  const point = Object.hasOwn(STORY_POINTS, id) ? STORY_POINTS[id] : null;
  return regionId === STORY_REGION && !!point && !point.siteBound && !!value && !Array.isArray(value) &&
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
