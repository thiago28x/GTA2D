import { validatePresentation, formatPresentation } from "./mission-presentation.js";
import { chatterGroups } from "./mission-chatter.js";
import { getNpc, namedNpcs, resolveMissionNpc } from "./npc-registry.js";
import { MISSIONS, isRoadMissionCar, validateMissionSteps } from "./missions.js";
import { DOCKSIDE_CAR_NAME, DOCKSIDE_MISSION, DOCKSIDE_OFFER } from "./dockside-playtest.js";
import { WAKE_ENGLISH, WAKE_INTRO_CUES, WAKE_STEPS, WAKE_UP_BROKE, WAKE_VERSION, WAKE_DEBT, WAKE_CAR_ID, WAKE_CAR_PAINT } from "./wake-up-broke.js";
import { VEHICLE_IDS, VEHICLE_SPECS } from "./vehicle-catalog.js";
import { VENUE_ANCHOR_LABELS } from "./vice-key-locations.js";

export const MISSION_CATEGORIES = Object.freeze({
  story: "Story", composite: "Composite", fetch: "Fetch / delivery", passenger: "Passenger",
  drive_car: "Drive a car", combat: "Combat", drive_boat: "Drive a boat", drive_plane: "Fly a plane",
});
export const WORKSHOP_ANCHORS = Object.freeze({
  ...VENUE_ANCHOR_LABELS,
  MARINA: "Redban Marina • pickup", BAIT_SHOP: "Sundial Bait & Ice • delivery",
  REDBAN_MEET: "Redban Marina • meet Redban", MARINA_VAN: "Redban Marina • Redban's van",
  MARINA_LOAD: "Citrus Fish Packing • loading dock",
  TAXI_DEPOT: "Vice Key Taxi Depot",
  MARTA_TRAILER: "Trailer Row • Bellflower Bend", MARTA_HOTEL: "Laurel Bay Art Deco Hotel",
  JAKE_BLUE_STILT: "Jake Blue Stilt", PAY_N_SPRAY: "Pay ’n Spray", TRAVIS_TRAILER: "Travis's motorhome", TRAVIS_HANDOFF: "Travis's motorhome • handoff",
  ROSA_DINER: "Seagrape Diner", RAY_SURF: "Laurel Surf Club",
  BEACH_CHECKPOINT_1: "Legacy beach checkpoint 1", BEACH_CHECKPOINT_2: "Legacy beach checkpoint 2",
  BEACH_CHECKPOINT_3: "Legacy beach checkpoint 3", BEACH_CHECKPOINT_4: "Pearl Inlet · swimmer pickup curb",
  BOB_MARINA: "Bob’s Garage • workshop", BOB_TEST_DRIVE: "Marina test drive",
  JAKE_DINER_BACK: "Road behind Seagrape Diner",
  JAKE_MARINA: "Redban Marina • Jake's pickup",
  LUANA_CHECKPOINT_1: "Getaway checkpoint 1", LUANA_CHECKPOINT_2: "Getaway checkpoint 2",
  LUANA_CHECKPOINT_3: "Getaway checkpoint 3", LUANA_CHECKPOINT_4: "Getaway checkpoint 4",
  LUANA_CHECKPOINT_5: "Getaway checkpoint 5", STEPHANIE_DINER: "Seagrape Diner • parole stop",
  MARINA_CROSSING: "Redban Marina · departure pier", OWNED_TRAILER: "Your Oyster Mill trailer",
});
const ID = /^[a-z][a-z0-9_]{0,47}$/;
const text = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const shape = (value, keys) => !!value && Object.getPrototypeOf(value) === Object.prototype
  && Object.keys(value).every((key) => keys.includes(key));
const placeholders = (value) => [...new Set([...value.matchAll(/\$\{(\w+)\}/g)].map((match) => match[1]))].sort().join(",");
const selectNpc = (value) => shape(value, ["npcId"]) && namedNpcs().some(({ id }) => id === value.npcId);
const rescuedSwimmerId = "archetype-swimmer_max";
const GENERATED_OVERTIME_IDS=["redban_overtime_1","redban_overtime_2"];
const RESERVED_WORKSHOP_IDS=new Set([...Object.values(MISSIONS).filter(m=>m.id!==DOCKSIDE_MISSION).map(m=>m.id),...GENERATED_OVERTIME_IDS]);
const selectPassenger = (value) => selectNpc(value)
  || (shape(value, ["npcId"]) && value.npcId === rescuedSwimmerId && !!getNpc(rescuedSwimmerId));

// A mission-wide token is only meaningful when the job has one named model.
export function missionCarName(mission) {
  if (mission.id === DOCKSIDE_MISSION) return DOCKSIDE_CAR_NAME;
  const models = new Set(mission.steps.map(step => step?.vehicleModel).filter(Boolean));
  return models.size === 1 ? VEHICLE_SPECS[models.values().next().value]?.name : undefined;
}

export function validateWorkshop(input) {
  const fail = (message) => { throw new Error(message); };
  if (!shape(input, ["schema", "wake", "missions"]) || input.schema !== 1 ||
      !shape(input.wake, ["category", "copy"]) || !Object.hasOwn(MISSION_CATEGORIES, input.wake.category) ||
      !shape(input.wake.copy, Object.keys(WAKE_ENGLISH)) || !Array.isArray(input.missions) ||
      input.missions.length < 1 || input.missions.length > 40) fail("Invalid mission catalog or Wake Up Broke settings.");
  for (const [key, value] of Object.entries(input.wake.copy)) {
    if (!text(value, 900) || placeholders(value) !== placeholders(WAKE_ENGLISH[key])) {
      fail(key + ": enter text and keep its original placeholders.");
    }
  }
  const ids = new Set([WAKE_UP_BROKE]);
  for (const mission of input.missions) {
    if(RESERVED_WORKSHOP_IDS.has(mission?.id))fail(mission.id+": this ID is reserved for a menu contract or generated courier overtime mission.");
    if (!shape(mission, ["id", "version", "category", "title", "giver", "requires", "briefing", "preview", "reward", "steps", "docksideDialogue", "enabled"]) ||
        (Object.hasOwn(mission, "enabled") && typeof mission.enabled !== "boolean") ||
        typeof mission.id !== "string" || !ID.test(mission.id) || ids.has(mission.id) || !Number.isSafeInteger(mission.version)
        || mission.version < 1 || !Object.hasOwn(MISSION_CATEGORIES, mission.category)
        || !text(mission.title, 80) || !selectNpc(mission.giver) || !text(mission.briefing, 900)
        || !text(mission.preview, 200) || !shape(mission.reward, ["cash", "debtCash"]) || !Number.isSafeInteger(mission.reward.cash)
        || (mission.reward.debtCash !== undefined && (mission.id !== "pay_redban" || mission.reward.debtCash !== WAKE_DEBT))
        || mission.reward.cash < 0 || mission.reward.cash > 100000 || !Array.isArray(mission.requires)
        || mission.requires.length > 8 || !Array.isArray(mission.steps) || mission.steps.length > 12) {
      fail("Invalid mission or parameter: " + (mission?.id ?? "(missing ID)"));
    }
    if (mission.requires.some((dep) => typeof dep !== "string" || !ids.has(dep))
        || new Set(mission.requires).size !== mission.requires.length) {
      fail(mission.id + ": prerequisites must be distinct and appear earlier in the list.");
    }
    if (mission.docksideDialogue !== undefined && (mission.id !== DOCKSIDE_MISSION ||
        !shape(mission.docksideDialogue, ["intro", "loading"]) ||
        Object.values(mission.docksideDialogue).some(line => !text(line, 240)))) {
      fail("Dockside dialogue must contain 1–240 characters per line.");
    }
    const legalTokens = missionCarName(mission) ? ["cash", "car"] : ["cash"];
    if ([mission.briefing, mission.preview, ...Object.values(mission.docksideDialogue ?? {})].some((line) => placeholders(line).split(",").some((token) => token && !legalTokens.includes(token)))) {
      fail(mission.id + ": unknown message placeholder.");
    }
    validateMissionSteps(mission);
    let passenger = null;
    for (const [index, step] of mission.steps.entries()) {
      if (!shape(step, ["id", "type", "anchor", "mode", "vehicleModel", "vehiclePaint", "vehicleKind", "role", "passenger", "label", "modifiers", "options", "interaction", "presentation"])
          || typeof step.id !== "string" || !ID.test(step.id) || !text(step.label, 240)
          || !Object.hasOwn(WORKSHOP_ANCHORS, step.anchor)
          || (step.vehicleModel !== undefined && (!VEHICLE_IDS.includes(step.vehicleModel) || !isRoadMissionCar(step.vehicleModel)))
          || (step.modifiers !== undefined && (!shape(step.modifiers, ["timeLimitSec", "latePayoutPercent", "startWantedStars", "requireWantedClear", "failIfWanted", "escort", "repairedEscortCar", "travisStage", "depotCab", "docksideStage", "curbsideHandoff", "driveThrough"])
            || step.modifiers.timeLimitSec > 7200))
          || [step.label, step.interaction?.line ?? ""].some(line => placeholders(line).split(",").some((token) => token && !legalTokens.includes(token)))) {
        fail(mission.id + ": invalid step " + (index + 1) + ".");
      }
      validatePresentation(step, chatterGroups(step), legalTokens);
      if (step.type === "choice") {
        if(step.options.some(({route})=>route?.anchor&&!Object.hasOwn(WORKSHOP_ANCHORS,route.anchor)))fail(mission.id+": one of the choices refers to an unknown route location.");
        if(step.options.some(({label})=>placeholders(label).split(",").some(token=>token&&!legalTokens.includes(token))))fail(mission.id+": unknown choice label placeholder.");
      }
      if (step.vehicleModel || step.vehicleKind || step.passenger || step.role) {
        if (step.mode !== "vehicle") fail(mission.id + ": vehicle/passenger steps must require a vehicle.");
      }
      if (step.passenger && (!selectPassenger(step.passenger) || !step.role)) fail(mission.id + ": invalid passenger.");
      if (step.role === "pickup") {
        if (passenger || !step.passenger) fail(mission.id + ": finish the current passenger before another pickup.");
        passenger = step.passenger.npcId;
      } else if (step.role === "ride" || step.role === "dropoff") {
        if (!passenger || passenger !== step.passenger?.npcId) fail(mission.id + ": ride/drop-off must match the preceding pickup.");
        if (step.role === "dropoff") passenger = null;
      } else if (passenger) fail(mission.id + ": use same-passenger ride steps before the matching drop-off.");
    }
    if (passenger) fail(mission.id + ": a pickup needs a drop-off.");
    ids.add(mission.id);
  }
  if (!ids.has(DOCKSIDE_MISSION)) fail("Keep Dockside Drop: it connects the opening story to paid work.");
  const byId=new Map(input.missions.map(m=>[m.id,m]));
  const settlement=byId.get("pay_redban");
  if(settlement?.reward.debtCash){
    const seen=new Set(),pending=[...settlement.requires];
    while(pending.length){
      const id=pending.pop();
      if(seen.has(id))continue;seen.add(id);pending.push(...(byId.get(id)?.requires??[]));
    }
    if(!seen.has("parole_check"))fail("pay_redban: the story debt settlement must follow Parole Check; its chapter and courier overtime depend on that milestone.");
  }
  const finale = byId.get("leave_vice_key");
  if (finale && (!finale.requires.includes("pay_redban")
      || input.missions.find(({ id }) => id === "pay_redban")?.reward.debtCash !== WAKE_DEBT)) {
    fail("Leave Vice Key must follow the paid Redban debt and existing trailer entitlement.");
  }
  return input;
}

export function missionOfferId(mission) {
  if (mission.id === DOCKSIDE_MISSION && mission.giver.npcId === "redban" && mission.version === 2) return DOCKSIDE_OFFER;
  return mission.giver.npcId + ":" + mission.id + ":" + mission.version;
}
const dollars = (cash) => "$" + new Intl.NumberFormat("en-US").format(cash);
export function materializeWorkshop(snapshot, { enabledOnly = false } = {}) {
  let missions = snapshot.missions;
  if (enabledOnly) {
    // Prerequisites are validated in source order. Bypass disabled jobs without
    // modifying their authored dependencies or fabricating completion receipts.
    const bypass = new Map();
    missions = missions.flatMap(mission => {
      const requires = [...new Set(mission.requires.flatMap(id => bypass.get(id) ?? [id]))];
      if (mission.enabled === false) {
        bypass.set(mission.id, requires);
        return [];
      }
      return [{ ...mission, requires }];
    });
  }
  return missions.map((mission) => {
    const vars = { cash: dollars(mission.reward.cash), car: missionCarName(mission) ?? "" };
    const format = (value) => value.replace(/\$\{(\w+)\}/g, (_match, key) => vars[key] ?? "");
    return {
      ...mission, trigger: { type: "sms" }, briefing: format(mission.briefing), preview: format(mission.preview),
      ...(mission.docksideDialogue ? { docksideDialogue: Object.fromEntries(
        Object.entries(mission.docksideDialogue).map(([key, line]) => [key, format(line)])) } : {}),
      steps: mission.steps.map(step=>({
        ...step,label:format(step.label),
        ...(step.presentation ? { presentation: formatPresentation(step.presentation, format) } : {}),
        ...(step.interaction?.line ? {interaction:{...step.interaction,line:format(step.interaction.line)}} : {}),
        ...(step.options?{options:step.options.map(option=>({...option,label:format(option.label)}))}:{}),
      })),
    };
  });
}

export function addCourierOvertime(catalog) {
  const dockside = catalog.find(({ id }) => id === DOCKSIDE_MISSION);
  const settlement = catalog.find(({ id }) => id === "pay_redban");
  if (!dockside || !settlement?.reward.debtCash) return catalog;
  const cash = Math.ceil(Math.max(0, settlement.reward.debtCash - settlement.reward.cash) / 2);
  if (!cash) return catalog;
  return [...catalog,...GENERATED_OVERTIME_IDS.map((id,index)=>({
    ...dockside,id, version:dockside.version+1, overtime: true, requires: ["parole_check"],
    title: "Redban's Courier Overtime " + (index+1),
    preview: "An optional paid run if you're short of Redban's settlement.",
    briefing: "Run another parcel to Sundial Bait & Ice for $" + cash + ".",
    reward: { cash },
    steps: [
      { id: "pickup", type: "reach_zone", anchor: "JAKE_MARINA", mode: "vehicle", vehicleKind: "roadCar", label: "Park at Redban's marina for the parcel.", interaction:{action:"receive",npcId:"redban",line:"Here you go. Sundial Bait & Ice."},modifiers:{curbsideHandoff:true} },
      { id: "delivery", type: "reach_zone", anchor: "BAIT_SHOP", mode: "vehicle", vehicleKind: "roadCar", label: "Park at Sundial Bait & Ice for the handoff.", interaction:{action:"deliver",npcId:"archetype-dock_worker",line:"Got it. Thanks."},modifiers: {curbsideHandoff:true,timeLimitSec: 65} },
    ],
  }))];
}

export function workshopMeta() {
  return {
    categories: MISSION_CATEGORIES, anchors: WORKSHOP_ANCHORS,reservedMissionIds:[...RESERVED_WORKSHOP_IDS],
    npcs: namedNpcs().map(({ id, name, portrait }) => ({ id, name, portrait })),
    additionalPassengers: [{ id: rescuedSwimmerId, name: "Stranded swimmer" }],
    cars: VEHICLE_IDS.filter(isRoadMissionCar),
    travisCar:{modelId:WAKE_CAR_ID,initialPaint:WAKE_CAR_PAINT},
    wake: { id: WAKE_UP_BROKE, version: WAKE_VERSION, reward: 0, english: WAKE_ENGLISH,
      cues: WAKE_INTRO_CUES, steps: WAKE_STEPS },
    legacy: Object.values(MISSIONS).filter(({ id }) => id !== DOCKSIDE_MISSION).map((m) => ({
      ...m, giverName: resolveMissionNpc(m.giver)?.name, category: "passenger",
    })),
  };
}
