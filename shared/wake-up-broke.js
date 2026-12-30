
import { DOCKSIDE_REGION, DOCKSIDE_NPC, dryMarinaNpcOrPark } from "./dockside-playtest.js";
import { storyPoint } from "./story-anchors.js";
import { getEffectiveParkingSpots, localOffsetToWorldSpot } from "./parking-spots.js";
import { TALK_RANGE } from "./npc-relationship.js";
import { npcPropertyForAssetType } from "../buildings3d/recipes.js";

export const WAKE_UP_BROKE = "wake_up_broke";
export const TRAVIS_CAR_MISSION = "get_travis_a_car";
export const WAKE_TRAILER_ID = "vk-lot-3";
export const WAKE_HOME_ASSET = "house:detailed_jake_blue_stilt";
export const WAKE_HOME_ID = npcPropertyForAssetType(WAKE_HOME_ASSET).id;
export const WAKE_HOME_ROAD_ID = "vk-jake-beach-lane";
export const WAKE_CAR_ID = "elCamino";
export const WAKE_CAR_PAINT = "#ffc52e";
export const WAKE_DEBT = 2500;
export const WAKE_STARTING_CASH = 0;
export const WAKE_VERSION = 3;
export const WAKE_STEPS = Object.freeze([
  Object.freeze({ id: "intro", kind: "intro", npcId: "travis-philips", label: "wake.intro.objective" }),
]);

// Cue times leave room for each English voice line (see WAKE_INTRO_VOICE_EN
// seconds) plus a short beat, so subtitles and speech never overlap.
// Times are seconds into the cutscene: crash at 1.6, Travis/Luana exit
// 3.12-4.42, so dialogue only starts once they are out of the car.
export const WAKE_INTRO_CUES = Object.freeze([
  [4.70, "travis-philips", "wake.intro.travis.drive"],
  [8.61, "luana-caminos", "wake.intro.luana.crash"],
  [14.05, "travis-philips", "wake.intro.travis.wall"],
  [17.09, "luana-caminos", "wake.intro.luana.stuff"],
  [21.20, "travis-philips", "wake.intro.travis.jake"],
  [26.99, "luana-caminos", "wake.intro.luana.gta"],
  [29.78, "travis-philips", "wake.intro.travis.worse"],
  [34.25, "luana-caminos", "wake.intro.luana.job"],
]);
export const WAKE_INTRO_END = 41.4;
// English voice for the crash intro only; other languages slot in beside
// assets/voice/wake-intro/en/ later. Travis: loud raspy gravel, speed 115.
// Luana: angry/bright, speed 112.
export const WAKE_INTRO_VOICE_EN = Object.freeze({
  "wake.intro.travis.drive": Object.freeze({ file: "travis-drive.mp3", seconds: 3.56 }),
  "wake.intro.luana.crash": Object.freeze({ file: "luana-crash.mp3", seconds: 5.09 }),
  "wake.intro.travis.wall": Object.freeze({ file: "travis-wall.mp3", seconds: 2.69 }),
  "wake.intro.luana.stuff": Object.freeze({ file: "luana-stuff.mp3", seconds: 3.76 }),
  "wake.intro.travis.jake": Object.freeze({ file: "travis-jake.mp3", seconds: 5.44 }),
  "wake.intro.luana.gta": Object.freeze({ file: "luana-gta.mp3", seconds: 2.44 }),
  "wake.intro.travis.worse": Object.freeze({ file: "travis-worse.mp3", seconds: 4.12 }),
  "wake.intro.luana.job": Object.freeze({ file: "luana-job.mp3", seconds: 6.51 }),
});

export const WAKE_ENGLISH = Object.freeze({
  "wake.title": "Wake Up Broke",
  "wake.briefing": "You're broke after Miami. Now Luana's Corsa is toast, and Travis needs a replacement.",
  "wake.intro.objective": "Watch the opening at Travis's trailer.",
  "wake.intro.travis.drive": "That smoke's fine. It means the engine's still in there.",
  "wake.intro.luana.crash": "My Corsa! Were you driving with your eyes closed or your ego open?",
  "wake.intro.travis.wall": "Wait. That's my trailer.",
  "wake.intro.luana.stuff": "That was my car, Travis. Now how the hell are you getting around?",
  "wake.intro.travis.jake": "I need a new ride. Hey, kid. Jake's got a yellow Caminbro at that blue stilt house.",
  "wake.intro.luana.gta": "You gonna GTA Jake?!",
  "wake.intro.travis.worse": "Ohhhhhh, we made a lot worse today, sweet cheeks!",
  "wake.intro.luana.job": "Fine. Bring the truck back here for Travis. If Jake calls, tell him I miss him. Not enough to walk.",
  "wake.done": "Travis needs a replacement car.",
  "wake.car.dead": "Engine won't start · F to get out",
  "wake.car.deadTouch": "Engine won't start · Exit",
  "wake.talk": "E to talk: ${name}",
  "wake.story": "Story",
  "wake.inSequence": "Follow the next story objective",
  "wake.continue": "Continue",
  "wake.intro.skip": "Skip intro",
});

let configuredWakeCopy = null;

// Only the isolated playtest configures this browser default. Server callers
// pass their own snapshot so separate rooms never share mutable story text.
export function configureWakeText(copy) {
  configuredWakeCopy = copy == null ? null : Object.freeze({ ...copy });
}

export function wakeText(key, vars = {}, copy = configuredWakeCopy) {
  if (!Object.hasOwn(WAKE_ENGLISH, key)) throw new Error("Missing Wake Up Broke text: " + key);
  const override = copy && Object.hasOwn(copy, key) ? copy[key] : undefined;
  const message = typeof override === "string" ? override : WAKE_ENGLISH[key];
  return message.replace(/\$\{(\w+)\}/g, (_match, name) => String(vars[name] ?? ""));
}
export function wakeDebtText() {
  return "$" + new Intl.NumberFormat("en-US").format(WAKE_DEBT);
}

function landmark(map, id, allowUnplaced) {
  const site = map?.objects?.find((o) => o.id === id && !o.deleted);
  if (!site && !allowUnplaced) throw new Error("Wake Up Broke needs map landmark " + id);
  return site;
}
function at(site, dx, dz, baseRotation) {
  const rotation = site.rotY - baseRotation;
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  return { x: site.pos[0] + dx * cos + dz * sin, z: site.pos[2] - dx * sin + dz * cos };
}

export function wakeUpBrokeLocations(map, { allowUnplaced = false, getMarinaColliders } = {}) {
  if (map?.regionId !== DOCKSIDE_REGION) throw new Error("Wake Up Broke only takes place on Vice Key");
  const home = landmark(map, WAKE_HOME_ID, allowUnplaced);
  const bay = getEffectiveParkingSpots(home).find(s => s.allowedModels?.includes(WAKE_CAR_ID) && s.spawnChance !== 0);
  const carPose = storyPoint(map, "wake.car", bay && localOffsetToWorldSpot(home, bay));
  const trailer = landmark(map, WAKE_TRAILER_ID, allowUnplaced);
  const byHome = (x, z) => home && at(home, x, z, Math.PI / 2);
  const byTrailer = (x, z) => trailer && at(trailer, x, z, -.648);
  const luana = storyPoint(map, "wake.luana", byTrailer(2.927, -5.175));
  const start = storyPoint(map, "wake.spawn", byTrailer(-.07, -5.8));
  const impact = storyPoint(map, "wake.crash", byTrailer(-1.25, -8.9));
  const returnCar = storyPoint(map, "travis.return", byTrailer(6.1, -8.3));
  return {
    spawn: start && { ...start, heading: start.heading ?? (luana ? Math.atan2(luana.x - start.x, luana.z - start.z) : 0) },
    crash: impact,
    returnCar: returnCar && { ...returnCar, radius: 4 },
    signatureCar: carPose && { ...carPose, modelId: WAKE_CAR_ID, color: WAKE_CAR_PAINT },
    positions: {
      "jake-duval": storyPoint(map, "wake.jake", byHome(5.25, .825)),
      "luana-caminos": luana,
      "travis-philips": storyPoint(map, "wake.travis", byTrailer(-3.073, -4.775)),
      [DOCKSIDE_NPC]: dryMarinaNpcOrPark(map, "wake.redban", 6.2, 0.2, { allowUnplaced, getMarinaColliders }),
      "bob-mechanic": dryMarinaNpcOrPark(map, "wake.bob", 4.6, -4.4, { allowUnplaced, getMarinaColliders }),
    },
  };
}

export function wakeSignatureVehicle(layout, vehicle) {
  return !!vehicle && !!layout.signatureCar && vehicle.modelId === layout.signatureCar.modelId && vehicle.colorHex === layout.signatureCar.color;
}

export function wakeUpBrokeRun(index, layout, copy) {
  const step = WAKE_STEPS[index];
  const pos = layout.spawn;
  return {
    missionId: WAKE_UP_BROKE, status: step ? "active" : "succeeded", stepIndex: index,
    stepCount: WAKE_STEPS.length, remainingSec: null,
    objective: step ? {
      x: pos.x, z: pos.z, radius: TALK_RANGE,
      kind: step.kind, label: wakeText(step.label, {}, copy),
    } : null,
  };
}
