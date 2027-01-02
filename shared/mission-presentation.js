// Presentation is a projection of the current step, never a progression flag.
// A checkpoint needs only its existing simulation state to recover the right text.
export const DISCLOSURES = ["surprise", "anticipated", "explicit"];
const countdown = { lowTime: { title: "12 seconds left" } };
const timed = {
  ...countdown,
  late: { title: "Late delivery" },
};
const delivery = {
  anticipated: { title: "Hint before departure", text: "Get the shipment to Sundial Bait & Ice. Watch your mirrors." },
  explicit: { title: "Warning before departure", text: "Protect the crate. Lose the bikers, then park at Sundial Bait & Ice." },
  combat: { title: "Attack in progress", text: "Protect the shipment. Lose the bikers." },
  lull: { title: "Between attacks", text: "Keep driving to Sundial Bait & Ice." },
  safe: { title: "Pursuit over", text: "Park at Sundial Bait & Ice before time runs out." },
  recover: { title: "Left the van", text: "Return to Redban’s van" },
};

export function objectiveTriggers(step) {
  const mods = step.modifiers;
  if (mods?.docksideStage === "delivery") return delivery;
  if (!mods?.timeLimitSec) return null;
  return mods.latePayoutPercent != null ? timed : countdown;
}

// The quiet interval between waves is not a win. A failed spawn can resolve
// without combat, so wave count alone is never a reason to announce an attack.
export function encounterPhase(chase) {
  if (chase?.phase === "chasing") return "combat";
  if (chase?.phase === "quiet" && chase.wave > 0) return "lull";
  if (chase?.phase === "escaped" || chase?.phase === "cleared") return "safe";
  return "approach";
}

export function presentObjective(step, run) {
  const config = step.presentation;
  let event, quietTip = false;
  if (step.modifiers?.docksideStage === "delivery") {
    const phase = encounterPhase(run.docksideChase ?? run.chaseView);
    // The driving shortcut and passenger handle the live alert. Keep the inbox current.
    quietTip = !!run.recoverVan || phase !== "approach";
    event = run.recoverVan ? "recover" : phase === "approach" ? config?.disclosure ?? "surprise" : phase;
  } else if (config) {
    if (run.late) event = "late";
    else if (step.modifiers.timeLimitSec - run.elapsed <= 12) event = "lowTime";
  }
  const sms = config?.sms?.[event];
  const label = config?.objectives?.[event] ?? (event && objectiveTriggers(step)?.[event]?.text);
  return {
    label: label ?? step.label,
    ...(label || sms ? { presentationEvent: event } : {}),
    ...(quietTip ? { quietTip } : {}),
    ...(sms ? { eventSms: sms } : {}),
    ...(config?.chatter ? { chatter: config.chatter } : {}),
  };
}

const record = value => value != null && Object.getPrototypeOf(value) === Object.prototype;
const only = (obj, keys) => record(obj) && Object.keys(obj).every(key => Object.hasOwn(keys, key));
const validText = text => typeof text === "string" && !!text.trim() && text.length <= 240;

export function validatePresentation(step, groups, tokens) {
  const config = step.presentation;
  if (config === undefined) return;
  const triggers = objectiveTriggers(step);
  const fail = () => { throw new Error("Invalid objective or reactive dialogue on step " + step.id); };
  if (!triggers || !only(config, { disclosure: true, objectives: true, sms: true, chatter: true })) fail();
  if (config.disclosure !== undefined && (!triggers.explicit || !DISCLOSURES.includes(config.disclosure))) fail();
  const valid = text => validText(text) && [...text.matchAll(/\$\{(\w+)\}/g)].every(m => tokens.includes(m[1]));
  if (config.objectives !== undefined && (!only(config.objectives, triggers) ||
      !Object.values(config.objectives).every(valid))) fail();
  if (config.sms !== undefined && (!only(config.sms, triggers) ||
      Object.entries(config.sms).some(([key, text]) => DISCLOSURES.includes(key) || !valid(text)))) fail();
  if (config.chatter !== undefined) {
    if (!groups || !only(config.chatter, groups)) fail();
    for (const lines of Object.values(config.chatter)) {
      if (!Array.isArray(lines) || lines.length > 6 || lines.some(line => !valid(line))) fail();
    }
  }
}

export function formatPresentation(config, format) {
  const map = (object, fn) => Object.fromEntries(Object.entries(object).map(([k, value]) => [k, fn(value)]));
  return {
    ...config,
    ...(config.objectives && { objectives: map(config.objectives, format) }),
    ...(config.sms && { sms: map(config.sms, format) }),
    ...(config.chatter && { chatter: map(config.chatter, lines => lines.map(format)) }),
  };
}
