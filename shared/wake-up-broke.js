
import { DOCKSIDE_REGION, DOCKSIDE_NPC, docksideMarinaPoint } from "./dockside-playtest.js";
import { storyPoint } from "./story-anchors.js";
import { TALK_RANGE } from "./npc-relationship.js";
import { npcPropertyForAssetType } from "../buildings3d/recipes.js";

export const WAKE_UP_BROKE = "wake_up_broke";
export const WAKE_TRAILER_ID = "vk-lot-3";
export const WAKE_HOME_ASSET = "house:detailed_jake_blue_stilt";
export const WAKE_HOME_ID = npcPropertyForAssetType(WAKE_HOME_ASSET).id;
export const WAKE_HOME_ROAD_ID = "vk-jake-beach-lane";
export const WAKE_CAR_ID = "elCamino";
export const WAKE_CAR_PAINT = "#ffc52e";
export const WAKE_DEBT = 2500;
export const WAKE_STARTING_CASH = 0;
export const WAKE_VERSION = 2;
export const WAKE_MARINA_CAR_RADIUS = 17;
export const WAKE_STEPS = Object.freeze([
  { id: "take", kind: "take_car", npcId: "luana-caminos", label: "wake.take.objective" },
  { id: "redban", kind: "talk", npcId: DOCKSIDE_NPC, label: "wake.redban.objective", line: "wake.redban.line" },
  { id: "bob", kind: "talk", npcId: "bob-mechanic", label: "wake.bob.objective", line: "wake.bob.line" },
].map(Object.freeze));

export const WAKE_INTRO_CUES = Object.freeze([
  [0.7, "travis-philips", "wake.intro.travis.drive"],
  [2.8, "luana-caminos", "wake.intro.luana.crash"],
  [5.7, "travis-philips", "wake.intro.travis.wall"],
  [7.6, "luana-caminos", "wake.intro.luana.stuff"],
  [10.5, "travis-philips", "wake.intro.travis.jake"],
  [13.5, "luana-caminos", "wake.intro.luana.gta"],
  [15.7, "travis-philips", "wake.intro.travis.worse"],
  [18.8, "luana-caminos", "wake.intro.luana.job"],
]);

export const WAKE_ENGLISH = Object.freeze({
  "wake.title": "Wake Up Broke",
  "wake.briefing": "Luana's Corsa is toast and the stuff still needs to get to Redban. Take Jake's yellow Caminbro from his blue stilt house.",
  "wake.intro.travis.drive": "That smoke's fine. It means the engine's still in there.",
  "wake.intro.luana.crash": "My Corsa! Were you driving with your eyes closed or your ego open?",
  "wake.intro.travis.wall": "That wall came out of nowhere.",
  "wake.intro.luana.stuff": "We still need to deliver the stuff. And now we're down to three good wheels.",
  "wake.intro.travis.jake": "Hey, new kid. Jake's got a yellow Caminbro. Blue stilt house. Go steal it.",
  "wake.intro.luana.gta": "You gonna GTA Jake?!",
  "wake.intro.travis.worse": "Ohhhhhh, we made a lot worse today, sweet cheeks!",
  "wake.intro.luana.job": "Fine. Get the Caminbro to Redban's marina. If Jake calls, tell him I miss him. Not enough to walk.",
  "wake.take.objective": "Steal Jake's yellow Chevre El Caminbro at Jake Blue Stilt (F).",
  "wake.luana.line": "I live here with Travis. Jake's still my lover. He calls it complicated; I call it having a spare car. Get his yellow Caminbro and take it to Redban.",
  "wake.travis.line": "Jake says it's not cheating if everybody knows. Hell, even his car's got a better grasp on the arrangement. Go get it.",
  "wake.jake.line": "Is Luana coming? She said she needed space. I thought she meant the truck bed.",
  "wake.redban.objective": "Drive the Caminbro to Redban Marina, get out, and talk to Redban (T).",
  "wake.redban.needCar": "Where's the Caminbro? I said bring the stuff, not come over here to talk about your feelings.",
  "wake.redban.line": "I'll take the stuff from here. I pulled you out of the bay, so you still owe me ${debt}. Jake texted me to ask if his car misses him. Talk to Bob before this gets sadder.",
  "wake.bob.objective": "Talk to Bob at the marina (T). Redban's debt: ${debt}.",
  "wake.bob.line": "The Caminbro runs fine. Jake's dignity is the write-off. Leave it here. Redban's got a Gulf and some paid work if you want to get off his books.",
  "wake.done": "Watch for Redban's text. The courier job pays cash.",
  "wake.car.dead": "Engine won't start · F to get out",
  "wake.car.deadTouch": "Engine won't start · Exit",
  "wake.talk": "T to talk: ${name}",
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

function landmark(map, id) {
  const site = map?.objects?.find((o) => o.id === id && !o.deleted);
  if (!site) throw new Error("Wake Up Broke needs map landmark " + id);
  return site;
}
function at(site, dx, dz, baseRotation) {
  const rotation = site.rotY - baseRotation;
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  return { x: site.pos[0] + dx * cos + dz * sin, z: site.pos[2] - dx * sin + dz * cos };
}

export function wakeUpBrokeLocations(map, { allowUnplaced = false } = {}) {
  if (map?.regionId !== DOCKSIDE_REGION) throw new Error("Wake Up Broke only takes place on Vice Key");
  const home = landmark(map, WAKE_HOME_ID);
  const trailer = landmark(map, WAKE_TRAILER_ID);
  const byHome = (x, z) => at(home, x, z, Math.PI / 2);
  const byTrailer = (x, z) => at(trailer, x, z, -.648);
  const luana = storyPoint(map, "wake.luana", byTrailer(2.927, -5.175));
  const start = storyPoint(map, "wake.spawn", byTrailer(-.07, -5.8));
  const impact = storyPoint(map, "wake.crash", byTrailer(-1.25, -8.9));
  return {
    spawn: { ...start, heading: start.heading ?? Math.atan2(luana.x - start.x, luana.z - start.z) },
    crash: impact,
    signatureCar: storyPoint(map, "wake.car", {
      ...byHome(6.75, -5.1), heading: home.rotY - Math.PI / 2, modelId: WAKE_CAR_ID, color: WAKE_CAR_PAINT,
    }),
    positions: {
      "jake-duval": storyPoint(map, "wake.jake", byHome(5.25, .825)),
      "luana-caminos": luana,
      "travis-philips": storyPoint(map, "wake.travis", byTrailer(-3.073, -4.775)),
      [DOCKSIDE_NPC]: docksideMarinaPoint(map, "wake.redban", 6.2, 0.2, { allowUnplaced }),
      "bob-mechanic": docksideMarinaPoint(map, "wake.bob", 4.6, -4.4, { allowUnplaced }),
    },
  };
}

export function wakeSignatureVehicle(layout, vehicle) {
  return !!vehicle && vehicle.modelId === layout.signatureCar.modelId && vehicle.colorHex === layout.signatureCar.color;
}

export function wakeUpBrokeRun(index, layout, copy) {
  const step = WAKE_STEPS[index];
  const taking = step?.kind === "take_car";
  const pos = taking ? layout.signatureCar : layout.positions[step?.npcId];
  return {
    missionId: WAKE_UP_BROKE, status: step ? "active" : "succeeded", stepIndex: index,
    stepCount: WAKE_STEPS.length, remainingSec: null,
    objective: step ? {
      x: pos.x, z: pos.z, npcId: taking ? undefined : step.npcId, radius: TALK_RANGE,
      kind: step.kind, label: wakeText(step.label, { debt: wakeDebtText() }, copy),
    } : null,
  };
}
