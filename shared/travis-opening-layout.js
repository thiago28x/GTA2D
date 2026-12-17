import { storyPoint } from "./story-anchors.js";
import { wakeUpBrokeLocations, WAKE_TRAILER_ID } from "./wake-up-broke.js";
import { closestPointOnSegment2D, sampleRoadCurve } from "./road-network.js";

export const TRAVIS_MOTORHOME_ASSET = "house:travis_motorhome_70s";
export const PAY_N_SPRAY_ASSET = "house:pay_n_spray";
export const PAY_N_SPRAY_ID = "story-pay-n-spray";
export const TRAVIS_BLUE_PAINT = "#2f78d2";
export const REDBAN_HANDOFF_DELAY_MS = 4000;
export const TRAVIS_REACTION = Object.freeze({
  id: "luana-caminos:get_travis_a_car:2",
  npcId: "luana-caminos", sender: "Luana",
  text: "He repainted Jake’s truck and still peeled out like everyone knew it was him. Thanks for taking care of it.",
});

const garageDefault = Object.freeze({
  id: PAY_N_SPRAY_ID, category: "building", source: "added", deleted: false,
  name: "Pay ’n Spray", assetType: PAY_N_SPRAY_ASSET, seed: 88421,
  // Tested on the saved Vice Key map, ≈352m from Travis’s trailer,
  // dry and clear on a vacant lot next to Juniper Cove Crescent.
  pos: [151.12535, 0, -43.17853], rotY: -.83576662, scale: 1,
  pad: { mode: "hidden", setback: .2, width: 1, depth: 1, x: 0, z: 0 },
});

function garageApproachAssets(garage) {
  const [x,y,z] = garage.pos;
  const scale = garage.scale;
  const facing = [Math.sin(garage.rotY), Math.cos(garage.rotY)];
  return [
    ["apron", "Garage approach apron", "arrival-apron", 10.66],
    ["hold", "Painted garage hold line", "arrival-stop", 9.16],
    ["entry", "Painted garage entrance cue", "arrival-chevron", 10.45, .62],
  ].map(([suffix,name,type,distance,markScale = 1]) => ({
    id: `${garage.id}-frontage-${suffix}`,
    source: "added", category: "flat", deleted: false, name, seed: 1,
    assetType: `house:rh-${type}`, parentId: garage.id,
    pos: [x + facing[0]*distance*scale, y, z + facing[1]*distance*scale],
    rotY: garage.rotY, scale: scale * markScale,
  }));
}

export function withTravisOpeningAssets(map) {
  if (map?.regionId !== "vice-key-1") return map;
  const trailer = map.objects.find((entry) => entry.id === WAKE_TRAILER_ID && !entry.deleted);
  if (!trailer) throw new Error("The opening needs the authored Travis trailer object.");
  const existing = map.objects.find((entry) => entry.id === PAY_N_SPRAY_ID && !entry.deleted);
  if (existing && existing.assetType !== PAY_N_SPRAY_ASSET) throw new Error("Pay ’n Spray ID conflicts with an authored map object.");
  const garage = existing ?? { ...garageDefault, pos: [...garageDefault.pos], pad: { ...garageDefault.pad } };
  const generated = garageApproachAssets(garage);
  const generatedIds = new Set(generated.map(({id}) => id));
  return {
    ...map,
    objects: [...map.objects.filter((entry) => !(entry.id === PAY_N_SPRAY_ID && entry.deleted) && !generatedIds.has(entry.id)).map((entry) =>
      entry.id === trailer.id ? { ...entry, assetType: TRAVIS_MOTORHOME_ASSET, name: "Travis’s Motorhome" } : entry),
      ...(existing ? [] : [garage]), ...generated,
    ],
  };
}

const point = (x,z) => ({x,z});

function handoffEscape(map, handoff) {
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
  const garage = map.objects.find(({ id, deleted, assetType }) => id === PAY_N_SPRAY_ID && !deleted && assetType === PAY_N_SPRAY_ASSET);
  if (!garage) return { PAY_N_SPRAY: undefined, TRAVIS_HANDOFF: wake.returnCar, escape: handoffEscape(map,wake.returnCar) };
  const [x,,z] = garage.pos;
  const angle = garage.rotY, scale = garage.scale;
  const facing = { x: Math.sin(angle), z: Math.cos(angle) };
  const offset = d => point(x + facing.x*d*scale, z + facing.z*d*scale);
  const approach = storyPoint(map, "travis.spray", offset(9.2));
  const handoff = storyPoint(map, "travis.handoff", wake.returnCar);
  return {
    PAY_N_SPRAY: { ...approach, radius: 4.2 },
    TRAVIS_HANDOFF: { ...handoff, radius: 8 },
    garage: { id: garage.id, bay: offset(-.1), apron: offset(8.6), facing, heading: Math.atan2(-facing.x,-facing.z) },
    escape: handoffEscape(map, handoff),
  };
}
