import workshop from "../data/missions/story-workshop.json" with { type: "json" };
import { DOCKSIDE_MISSION, docksideLocations } from "../shared/dockside-playtest.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { surfaceHeight } from "../shared/island-math.js";
import { martaLocations } from "../shared/marta-locations.js";
import { missionSiteContext, venueArrival } from "../shared/mission-site-locations.js";
import { effectiveStep } from "../shared/missions.js";
import { getRoadLayout, roadFurnitureColliders } from "../shared/road-furniture.js";
import { STORY_POINTS, STORY_REGION } from "../shared/story-anchors.js";
import { addCourierOvertime, materializeWorkshop, WORKSHOP_ANCHORS } from "../shared/story-workshop.js";
import { travisOpeningLocations, withTravisOpeningAssets } from "../shared/travis-opening-layout.js";
import { viceKeyLocations } from "../shared/vice-key-locations.js";
import { WAKE_HOME_ID, WAKE_STEPS, WAKE_UP_BROKE, wakeText, wakeUpBrokeLocations } from "../shared/wake-up-broke.js";
import { MissionNav } from "./mission-nav.js";

// The runner overrides the generic trailer roadside with the Caminbro return point.
const pinIds = {
  MARINA: "dockside.pickup", BAIT_SHOP: "dockside.drop",
  REDBAN_MEET: "wake.redban", MARINA_VAN: "dockside.car", MARINA_LOAD: "dockside.load",
  MARTA_TRAILER: "marta.pickup", MARTA_HOTEL: "marta.hotel",
  JAKE_BLUE_STILT: "wake.car", PAY_N_SPRAY: "travis.spray",
  TRAVIS_TRAILER: "travis.return", TRAVIS_HANDOFF: "travis.handoff",
};
export function storyPinForAnchor(anchor) {
  const id = pinIds[anchor] ?? "vicekey." + anchor?.toLowerCase();
  return Object.hasOwn(STORY_POINTS, id) ? id : null;
}

export function storyCatalog(snapshot = workshop) {
  const copy = key => wakeText(key, {}, snapshot.wake.copy);
  return [{
    id: WAKE_UP_BROKE, title: copy("wake.title"), preview: copy("wake.briefing"),
    steps: WAKE_STEPS.map(step => ({ ...step, label: copy(step.label), pin: "wake.spawn" })),
  }, ...addCourierOvertime(materializeWorkshop(snapshot))];
}

const finite = p => Number.isFinite(p?.x) && Number.isFinite(p?.z);

export function storyScene(raw) {
  if (raw.regionId !== STORY_REGION) return { map: raw, places: {} };
  let map = raw, error;
  // Use the same generated garage and motorhome as the opening playtest.
  // A broken opening should still leave unrelated jobs available for editing.
  try {
    map = withTravisOpeningAssets(raw);
  } catch (e) { error = e.message; }
  if (!map.objects.some(o => o.id === WAKE_HOME_ID && !o.deleted)) {
    error = "The opening playtest needs Jake Blue Stilt (" + WAKE_HOME_ID + ").";
  }
  const wake = wakeUpBrokeLocations(map, { allowUnplaced: true });
  const dock = docksideLocations(map, { allowUnplaced: true });
  const travis = travisOpeningLocations(map, wake);
  const anchors = {
    ...viceKeyLocations(map), ...martaLocations(map, { allowUnplaced: true }),
    MARINA: dock.MARINA, BAIT_SHOP: dock.BAIT_SHOP,
    REDBAN_MEET: dock.REDBAN_MEET, MARINA_VAN: dock.MARINA_VAN, MARINA_LOAD: dock.MARINA_LOAD,
    JAKE_BLUE_STILT: wake.signatureCar, TRAVIS_TRAILER: wake.returnCar,
    PAY_N_SPRAY: travis.PAY_N_SPRAY, TRAVIS_HANDOFF: travis.TRAVIS_HANDOFF,
  };
  const places = {
    "wake.spawn": wake.spawn, "wake.crash": wake.crash,
    "wake.jake": wake.positions["jake-duval"], "wake.luana": wake.positions["luana-caminos"],
    "wake.travis": wake.positions["travis-philips"], "wake.bob": wake.positions["bob-mechanic"],
    "wake.redban": dock.meet, "dockside.car": dock.car, "dockside.spawn": dock.spawn,
    "dockside.load": dock.MARINA_LOAD, "dockside.door": dock.MARINA_LOAD?.door,
  };
  for (const [anchor, position] of Object.entries(anchors)) {
    const id = storyPinForAnchor(anchor);
    if (id) places[id] = position;
  }
  for (const [id, point] of Object.entries(places)) if (!finite(point)) delete places[id];
  return { map, places, error };
}

export function storySteps(mission, places, choices = {}) {
  const stops = [], missing = new Set(), extras = [], pins = new Set();
  const add = step => {
    const id = step.pin ?? storyPinForAnchor(step.anchor);
    if (id) pins.add(id);
    const name = WORKSHOP_ANCHORS[step.anchor]?.split(" • ")[0] ?? STORY_POINTS[id]?.label ?? step.anchor ?? "No location";
    const point = finite(places[id]) ? places[id] : undefined;
    if (!point) missing.add(WORKSHOP_ANCHORS[step.anchor] ?? name);
    stops.push({ ...step, pin: id, name, number: stops.length + 1, point });
  };
  let choiceRoute;
  for (const [stepIndex, original] of mission.steps.entries()) {
    const step = effectiveStep({ mission, stepIndex, choiceRoute });
    add(step);
    // The runner checks all possible destinations before offering a job.
    for (const anchor of [original.anchor, ...(step.options ?? []).map(o => o.route?.anchor)]) {
      if (!anchor) continue;
      const id = storyPinForAnchor(anchor);
      if (id) pins.add(id);
      if (!finite(places[id])) missing.add(WORKSHOP_ANCHORS[anchor] ?? anchor);
    }
    if (step.options) {
      const option = step.options.find(o => o.id === choices[step.id]) ?? step.options[0];
      choiceRoute = { ...option.route, stepIndex: stepIndex + 1 };
    }
  }
  if (mission.reward?.debtCash) {
    extras.push("vicekey.owned_trailer");
    pins.add("vicekey.owned_trailer");
    if (!finite(places["vicekey.owned_trailer"])) missing.add(WORKSHOP_ANCHORS.OWNED_TRAILER);
  }
  if (!stops.length) missing.add("No mission locations");
  return { stops, missing: [...missing], extras, pins };
}

export function createStoryRouter(map) {
  const nav = new MissionNav();
  const layout = buildIslandStaticLayout({ map });
  nav.setMap(map, getRoadLayout(map).sampledRoads, [...layout.colliders, ...roadFurnitureColliders(map)]);
  const arrivals = new Map();
  let siteContext;
  function roadArrival(point) {
    if (!point.venue) return point;
    if (!arrivals.has(point.venue.doorId)) {
      const site = map.objects?.find(o => o.id === point.buildingId && !o.deleted);
      const approach = venueArrival(siteContext ??= missionSiteContext(map, layout), site);
      arrivals.set(point.venue.doorId, approach ? { ...approach, radius: 2.4 } : null);
    }
    return arrivals.get(point.venue.doorId);
  }
  const xy = p => [p.x, p.z];
  function driveBetween(from, to) {
    // The shared location resolver may certify a road access segment longer
    // than the road graph's normal snap range. Use that actual road endpoint
    // rather than increasing the global snap limit or drawing a blind hop.
    const a = from.roadAccess ?? from, b = to.roadAccess ?? to;
    const road = nav.route(a, b, { connectDestination: true });
    if (!road) return null;
    return [...(from.roadAccess ? [xy(from)] : []), ...road,
      ...(to.roadAccess ? [xy(b), xy(to)] : [])];
  }
  const footConnector = (point, arrival, reversed = false) => {
    if (!point.venue || point === arrival) return [];
    const curb = arrival.passengerCurb;
    return reversed ? [...(curb ? [xy(curb)] : []), xy(point)] : [xy(point), ...(curb ? [xy(curb)] : [])];
  };
  const world = ([x, z]) => [x, surfaceHeight(x, z, map) + .15, z];
  return stops => {
    const legs = [], gaps = [], markers = [], distances = new Map();
    let previous, distance = 0;
    for (const stop of stops) {
      const { point, number } = stop;
      if (!finite(point)) { previous = null; continue; }
      const same = p => Math.hypot(point.x - p.x, point.z - p.z) < .1;
      const marker = markers.find(m => same(m.point));
      if (marker) marker.stops.push(stop);
      else markers.push({ point, stops: [stop] });
      if (previous && !same(previous.point)) {
        // A handoff on foot can be moved off the road. Never invent a
        // drive across water, or connect the neighbors of a missing stop.
        // Short on-foot approaches stay direct. A journey between
        // distant venues is a street route, not a literal walking shortcut
        // through the island or the rooms (which use local coordinates).
        const near = Math.hypot(previous.point.x - point.x, previous.point.z - point.z) <= 30;
        const footApproach = stop.mode === "foot" && (near || (!point.venue && !previous.point.venue));
        let path;
        if (footApproach) path = [xy(previous.point), xy(point)];
        else if (!near && (point.venue || (previous.point.venue && stop.mode === "vehicle"))) {
          const from = roadArrival(previous.point), to = roadArrival(point);
          // Drive between real approach bays, with short foot connectors to
          // doors. The car road router should never start inside a doorway.
          const drive = from && to && driveBetween(from, to);
          if (drive) path = [...footConnector(previous.point, from), ...drive, ...footConnector(point, to, true)];
          else path = nav.route({ ...previous.point, isInVehicle: false }, point, { connectDestination: true });
        } else if (stop.mode === "vehicle" && !previous.point.venue && !point.venue) {
          path = driveBetween(previous.point, point);
        } else path = nav.route(previous.point.venue || point.venue
          ? { ...previous.point, isInVehicle: false }
          : previous.point, point, { connectDestination: true });
        const leg = path?.map(world);
        if (leg?.length > 1 && leg.every(p => p.every(Number.isFinite))) {
          legs.push(leg);
          const start = distance;
          for (let i = 1; i < path.length; i++) {
            distance += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
          }
          distances.set(number, distance - start);
        } else gaps.push(previous.number + " → " + number);
      }
      previous = stop;
    }
    return { legs, gaps, markers, distances, distance };
  };
}

// Drawing both directions over the same street fills in the gaps between
// dashes. Keep the full legs for totals, but paint each road segment once.
export function routeLines(legs) {
  const drawn = new Set(), lines = [];
  const keyOf = point => point.map(value => Math.round(value * 100)).join(",");
  for (const leg of legs) {
    let line;
    for (let i = 1; i < leg.length; i++) {
      const a = leg[i - 1], b = leg[i];
      const key = [keyOf(a), keyOf(b)].sort().join("|");
      if (drawn.has(key)) { line = null; continue; }
      drawn.add(key);
      if (!line) lines.push(line = [a]);
      line.push(b);
    }
  }
  return lines;
}
