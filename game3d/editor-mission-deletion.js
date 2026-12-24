import { createMissionRunner } from "../shared/missions.js";
import { STORY_MISSIONS, STORY_POINTS, STORY_REGION, storyPoint } from "../shared/story-anchors.js";
import { DOCKSIDE_MARINA_ID, soleDocksideMarina } from "../shared/dockside-playtest.js";
import { storyCatalog, storyPinForAnchor } from "./editor-story-routes.js";

const story = storyCatalog();
const storyById = new Map(story.map(mission => [mission.id, mission]));
const DEED_PIN = "vicekey.owned_trailer";
const TAXI_PIN = "vicekey.taxi_depot";

function referencedPin(anchor, { contract = false } = {}) {
  if (contract && anchor === "TAXI_ALVAREZ_DINER") return "vicekey.rosa_diner";
  if (anchor === "BOB_TEST_DRIVE" || anchor === "MARINA_CROSSING") return "vicekey." + anchor.toLowerCase();
  return storyPinForAnchor(anchor);
}

// Bob's test drive and the island exit approach are also derived from the
// actual placed marina, although their editable pins have no building labels.
function buildingForPin(id, marinaId) {
  if (id === "vicekey.bob_test_drive" || id === "vicekey.marina_crossing") return marinaId;
  const building = STORY_POINTS[id]?.buildingId;
  return building === DOCKSIDE_MARINA_ID ? marinaId : building;
}

const shortRoles = {
  "wake.spawn": "opening spawn", "wake.crash": "crash scene", "wake.luana": "Luana nearby",
  "wake.travis": "Travis nearby", "wake.jake": "Jake nearby", "wake.redban": "Redban scene",
  "wake.bob": "Bob scene", "wake.car": "Jake's Caminbro",
  "travis.spray": "respray bay", "travis.return": "truck return", "travis.handoff": "truck handoff",
  "dockside.car": "delivery car", "dockside.pickup": "parcel pickup",
  "dockside.drop": "bait shop delivery", "dockside.spawn": "playtest spawn",
  "marta.pickup": "Marta pickup", "marta.hotel": "hotel stop",
  "vicekey.taxi_depot": "assigned cab and depot stalls",
  "vicekey.rosa_diner": "diner stop", "vicekey.ray_surf": "surf shop stop",
  "vicekey.bob_marina": "Bob's garage", "vicekey.bob_test_drive": "test-drive ring",
  "vicekey.jake_marina": "crate pickup", "vicekey.jake_diner_back": "rear diner handoff",
  "vicekey.stephanie_diner": "diner checkpoint", "vicekey.marina_crossing": "departure approach",
  [DEED_PIN]: "safehouse deed reward",
};

function addMissionDependencies(mission, add, contract = false) {
  for (const [index, step] of mission.steps.entries()) {
    const pin = step.pin ?? referencedPin(step.anchor, { contract });
    if (pin) add(mission, pin, shortRoles[pin] ?? STORY_POINTS[pin]?.role);
    for (const option of step.options ?? []) {
      const anchor = option.route?.anchor ?? (step.options.some(choice => choice.route?.anchor)
        ? mission.steps[index + 1]?.anchor : null);
      const branch = referencedPin(anchor);
      if (branch) add(mission, branch, option.label);
    }
  }
  if (mission.reward?.debtCash) add(mission, DEED_PIN);
}

// Only live, exactly bound objects count. Don't guess from a name, from
// proximity to coordinate-only contracts, or from a generic asset type.
export function storyDeletionImpacts(map, candidates) {
  if (map?.regionId !== STORY_REGION || !candidates.length) return [];
  const active = new Map(candidates.filter(o => !o.deleted).map(o => [o.id, o]));
  const marinaId = soleDocksideMarina(map)?.id;
  const impacts = new Map();
  function add(mission, id, role = shortRoles[id]) {
    const buildingId = buildingForPin(id, marinaId);
    if (!active.has(buildingId) || !mission) return;
    if (!impacts.has(buildingId)) impacts.set(buildingId, {
      building: active.get(buildingId), missions: new Map(), pins: new Set(),
    });
    const impact = impacts.get(buildingId);
    if (!impact.missions.has(mission.id)) impact.missions.set(mission.id, { title: mission.title, roles: new Set() });
    if (role) impact.missions.get(mission.id).roles.add(role);
    impact.pins.add(id);
  }
  for (const mission of story) addMissionDependencies(mission, add);
  // Actor, cutscene and test-spawn pins don't always appear as playable steps.
  for (const group of STORY_MISSIONS) {
    const mission = storyById.get(group.id);
    for (const point of group.points) if (point.auxiliary) add(mission, point.id);
  }
  // The live opening and Dockside playtest also stage these NPCs at the marina.
  add(storyById.get("wake_up_broke"), "wake.jake", "required opening landmark");
  add(storyById.get("wake_up_broke"), "wake.redban");
  add(storyById.get("wake_up_broke"), "wake.bob");
  for (const mission of createMissionRunner(map.regionId).catalog) {
    if (!storyById.has(mission.id)) addMissionDependencies(mission, add, true);
  }
  return [...impacts.values()].map(({ building, missions, pins }) => ({
    building,
    missions: [...missions.values()].map(({ title, roles }) => ({ title, roles: [...roles] })),
    effect: effectsForBuilding(building.id, pins, map),
  }));
}

function effectsForBuilding(buildingId, pins, map) {
  if (pins.has(DEED_PIN)) return "Pay Redban needs the actual trailer to award the safehouse. A saved pin does not replace it.";
  if (pins.has(TAXI_PIN)) return "The assigned cab needs the actual Taxi Depot and its stalls. A saved pin does not replace it.";
  if ([...pins].some(id => id.startsWith("vicekey.venue_"))) {
    const extra = pins.has("dockside.drop") && storyPoint(map, "dockside.drop", null)
      ? " The saved delivery pin stays in use for Dockside." : "";
    return "Indoor mission actions require the actual venue and entrance. A saved pin does not replace them." + extra;
  }
  if (buildingId === STORY_POINTS["wake.spawn"].buildingId || buildingId === STORY_POINTS["wake.car"].buildingId)
    return "The opening requires this building even if its pins are saved.";
  if (pins.has("travis.spray")) return "The truck needs a respray bay, not just a pin. The authored garage will be removed.";
  const saved = [...pins].filter(id => storyPoint(map, id, null));
  if (!saved.length) return "Building-based stops may be unplaced until you restore the building or assign replacement Story pins.";
  if (saved.length === pins.size) {
    if (pins.size === 1 && pins.has("dockside.drop"))
      return "The saved delivery pin stays in use; only the shop and its automatic fallback are removed.";
    return "Saved pins stay in place; the building and its automatic approaches are removed.";
  }
  return "Saved pins stay in place. Unsaved building-based stops may be unplaced.";
}

export function storyDeletionPrompt(impacts, action) {
  if (!impacts.length) return "";
  return [
    action + "? This affects " + (impacts.length === 1 ? "a mission building:" : impacts.length + " mission buildings:"),
    ...impacts.map(({ building, missions, effect }) => [
      building.name || "Mission building",
      ...missions.map(({ title, roles }) => "- " + title + (roles.length ? ": " + roles.join(", ") : "")),
      effect,
    ].join("\n")),
    "OK continues. Cancel keeps the map unchanged.",
  ].join("\n\n");
}
