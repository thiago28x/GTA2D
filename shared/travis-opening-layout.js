import { storyPoint } from "./story-anchors.js";
import { wakeUpBrokeLocations, WAKE_TRAILER_ID } from "./wake-up-broke.js";
import { closestPointOnSegment2D, sampleRoadCurve } from "./road-network.js";
import {
  garageApproachAssets, PAY_N_SPRAY_APPROACH_RADIUS, PAY_N_SPRAY_ASSET,
  PAY_N_SPRAY_ID, RESPRAY_DEFAULT_GARAGE, resprayGarage,
} from "./pay-n-spray-location.js";
export { PAY_N_SPRAY_ASSET, PAY_N_SPRAY_ID, resprayGarage } from "./pay-n-spray-location.js";

export const TRAVIS_MOTORHOME_ASSET = "house:travis_motorhome_70s";
export const TRAVIS_BLUE_PAINT = "#2f78d2";
export const REDBAN_HANDOFF_DELAY_MS = 4000;
export const TRAVIS_REACTION = Object.freeze({
  id: "luana-caminos:get_travis_a_car:2",
  npcId: "luana-caminos", sender: "Luana",
  text: "Travis liked the truck. Thanks for getting it here.",
});

export function withTravisOpeningAssets(map) {
  if (map?.regionId !== "vice-key-1") return map;
  const trailer = map.objects.find((entry) => entry.id === WAKE_TRAILER_ID && !entry.deleted);
  if (!trailer) throw new Error("The opening needs the authored Travis trailer object.");
  const existing = map.objects.find((entry) => entry.id === PAY_N_SPRAY_ID && !entry.deleted);
  if (existing && existing.assetType !== PAY_N_SPRAY_ASSET) throw new Error("Pay ’n Spray ID conflicts with an authored map object.");
  const garage = existing ?? { ...RESPRAY_DEFAULT_GARAGE, pos: [...RESPRAY_DEFAULT_GARAGE.pos], pad: { ...RESPRAY_DEFAULT_GARAGE.pad } };
  const generated = garageApproachAssets(garage);
  const generatedIds = new Set(generated.map(({id}) => id));
  // The scripted motorhome has no trailer parking bay. Keep the authored lot intact.
  const motorhome = { ...trailer, assetType: TRAVIS_MOTORHOME_ASSET, name: "Travis’s Motorhome" };
  delete motorhome.trailerParking;
  return {
    ...map,
    objects: [...map.objects.filter((entry) => !(entry.id === PAY_N_SPRAY_ID && entry.deleted) && !generatedIds.has(entry.id)).map((entry) =>
      entry.id === trailer.id ? motorhome : entry),
      ...(existing ? [] : [garage]), ...generated,
    ],
  };
}

const point = (x,z) => ({x,z});

function handoffEscape(map, handoff) {
  if (!handoff) return [];
  const road = map.roads?.paths?.find((path) => path.id === "blue-spine");
  if (!road?.points?.length) return [];
  const curve = sampleRoadCurve(road.points, road.smooth, 2);
  let best;
  for (let i = 1; i < curve.length; i++) {
    const hit = closestPointOnSegment2D(handoff.x, handoff.z, ...curve[i-1], ...curve[i]);
    if (!best || hit.dist < best.dist) best = { ...hit, index: i };
  }
  if (!best || best.dist > 12) return [];
  const out = [point(best.x,best.z)];
  let length = 0;
  for (let i=best.index; i<curve.length && length<36; i++) {
    const [x,z] = curve[i], previous=out.at(-1);
    const distance=Math.hypot(x-previous.x,z-previous.z);
    if(distance<.3)continue;
    length+=distance; out.push(point(x,z));
  }
  return out;
}

export function travisOpeningLocations(map, wake = wakeUpBrokeLocations(map)) {
  const location = resprayGarage(map);
  if (!location) return { PAY_N_SPRAY: undefined, TRAVIS_HANDOFF: wake.returnCar, escape: handoffEscape(map,wake.returnCar) };
  const { approach: fallback, ...garage } = location;
  const approach = storyPoint(map, "travis.spray", fallback);
  const handoff = storyPoint(map, "travis.handoff", wake.returnCar);
  return {
    PAY_N_SPRAY: { ...approach, radius: PAY_N_SPRAY_APPROACH_RADIUS },
    TRAVIS_HANDOFF: handoff && { ...handoff, radius: 8 },
    garage,
    escape: handoffEscape(map, handoff),
  };
}
