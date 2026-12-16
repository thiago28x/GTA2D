import { DOCKSIDE_REGION, DOCKSIDE_MARINA_ID, DOCKSIDE_NPC, docksideLocations } from "./dockside-playtest.js";
import { storyPoint } from "./story-anchors.js";
import { TALK_RANGE } from "./npc-relationship.js";
import { npcPropertyForAssetType } from "../buildings3d/recipes.js";

export const WAKE_UP_BROKE = "wake_up_broke";
export const WAKE_HOME_ASSET = "house:detailed_jake_blue_stilt";
export const WAKE_HOME_ID = npcPropertyForAssetType(WAKE_HOME_ASSET).id;
export const WAKE_HOME_ROAD_ID = "vk-jake-beach-lane";
export const WAKE_CAR_ID = "elCamino";
export const WAKE_CAR_PAINT = "#ffc52e";
export const WAKE_DEBT = 2500;
export const WAKE_STARTING_CASH = 0;
export const WAKE_VERSION = 1;
export const WAKE_STEPS = Object.freeze([
  { id: "jake", npcId: "jake-duval", label: "wake.jake.objective", line: "wake.jake.line" },
  { id: "luana", npcId: "luana-caminos", label: "wake.luana.objective", line: "wake.luana.line" },
  { id: "redban", npcId: DOCKSIDE_NPC, label: "wake.redban.objective", line: "wake.redban.line" },
  { id: "bob", npcId: "bob-mechanic", label: "wake.bob.objective", line: "wake.bob.line" },
].map(Object.freeze));

const EN = {
  "wake.title": "Wake Up Broke",
  "wake.briefing": "You woke at Jake and Luana’s beach house with no money and an ankle monitor. Talk to Jake on the sand.",
  "wake.jake.objective": "Talk to Jake outside the blue stilt house (T).",
  "wake.jake.line": "You’re up. Redban pulled you out after the crash. I found you at the dock and brought you back here. You’re broke. My Caminbro out front won’t start, either. Talk to Luana.",
  "wake.luana.objective": "Talk to Luana outside the blue stilt house (T).",
  "wake.luana.line": "With that ankle monitor, we’re staying on Vice Key for now. First we pay Redban back. Then we earn the right to cross the bridge. Find him at his marina.",
  "wake.redban.objective": "Head to Redban Marina and talk to Redban (T).",
  "wake.redban.line": "I fished you out. Now you’re on my books for ${debt}. I’ve got courier work if you want to start making it back. Talk to Bob before you go.",
  "wake.bob.objective": "Talk to Bob at the marina (T). Redban’s debt: ${debt}.",
  "wake.bob.line": "I saw Jake’s busted Caminbro by the beach house. It’s not going anywhere today, but I’ll fix it later. Redban can lend you wheels for his courier work.",
  "wake.done": "Contacts and Redban’s courier jobs are open. Watch for his text.",
  "wake.car.dead": "Engine won’t start · F to get out",
  "wake.car.deadTouch": "Engine won’t start · Exit",
  "wake.talk": "T to talk: ${name}",
  "wake.story": "Story",
  "wake.inSequence": "Follow the next story objective",
  "wake.continue": "Continue",
};
export function wakeText(key, vars = {}) {
  const message = EN[key];
  if (message === undefined) throw new Error("Missing Wake Up Broke text: " + key);
  return message.replace(/\$\{(\w+)\}/g, (_match, name) => String(vars[name] ?? ""));
}
export function wakeDebtText() {
  return "$" + new Intl.NumberFormat("en-US").format(WAKE_DEBT);
}

// The four placements are offsets from stable building IDs in the same
// authored Vice Key map on both client and server. Local offsets follow rotation.
const HOME_REF = Math.PI / 2;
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
export function wakeUpBrokeLocations(map) {
  if (map?.regionId !== DOCKSIDE_REGION) throw new Error("Wake Up Broke only takes place on Vice Key");
  const home = landmark(map, WAKE_HOME_ID);
  const marina = landmark(map, DOCKSIDE_MARINA_ID);
  const byHome = (x, z) => at(home, x, z, HOME_REF);
  const jake = storyPoint(map, "wake.jake", byHome(5.25, 0.825));
  const start = storyPoint(map, "wake.spawn", byHome(6.5, -1.9));
  const spawn = { ...start, heading: start.heading ?? Math.atan2(jake.x - start.x, jake.z - start.z) };
  return {
    spawn,
    signatureCar: storyPoint(map, "wake.car", { ...byHome(6.75, -5.1), heading: home.rotY - HOME_REF,
      modelId: WAKE_CAR_ID, color: WAKE_CAR_PAINT }),
    positions: {
      "jake-duval": jake,
      "luana-caminos": storyPoint(map, "wake.luana", byHome(4.45, -4.04)),
      [DOCKSIDE_NPC]: docksideLocations(map).meet,
      "bob-mechanic": storyPoint(map, "wake.bob", at(marina, 4.4, 4.6, -Math.PI / 2)),
    },
  };
}
export function wakeUpBrokeRun(index, layout) {
  const step = WAKE_STEPS[index];
  return {
    missionId: WAKE_UP_BROKE,
    status: step ? "active" : "succeeded",
    stepIndex: index,
    stepCount: WAKE_STEPS.length,
    remainingSec: null,
    objective: step ? {
      ...layout.positions[step.npcId],
      npcId: step.npcId,
      radius: TALK_RANGE,
      kind: "talk",
      label: wakeText(step.label, { debt: wakeDebtText() }),
    } : null,
  };
}
