import { PLAYER_MODE } from "./protocol.js";

const SAFE_ID = /^[a-z][a-z0-9_]{0,47}$/;
const SAFE_ANCHOR = /^[A-Z][A-Z0-9_]{0,63}$/;
const OPTION_KEYS = ["id", "label", "route"];
const ROUTE_KEYS = ["anchor", "bonusCash", "startWantedStars", "requireWantedClear"];

function shape(value, keys) {
  return !!value && Object.getPrototypeOf(value) === Object.prototype
    && Object.keys(value).every((key) => keys.includes(key));
}

export function validateChoiceStep(step, hasNextStep) {
  const fail = (message) => {
    throw new Error("Choice " + (step?.id ?? "(missing ID)") + ": " + message);
  };
  if (!Array.isArray(step?.options) || step.options.length < 2 || step.options.length > 4) {
    fail("add two to four options.");
  }
  const ids = new Set();
  for (const option of step.options) {
    if (!shape(option, OPTION_KEYS) || typeof option.id !== "string" || !SAFE_ID.test(option.id) ||
        ids.has(option.id) || typeof option.label !== "string" ||
        !option.label.trim() || option.label.length > 160) {
      fail("each option needs a unique safe ID and a label of 1–160 characters.");
    }
    ids.add(option.id);
    if (!Object.hasOwn(option, "route")) continue;
    const route = option.route;
    if (!hasNextStep || !shape(route, ROUTE_KEYS) || !Object.keys(route).length ||
        (Object.hasOwn(route, "anchor") && (typeof route.anchor !== "string" || !SAFE_ANCHOR.test(route.anchor))) ||
        (Object.hasOwn(route, "bonusCash") && (!Number.isSafeInteger(route.bonusCash) || route.bonusCash < 0 || route.bonusCash > 5000)) ||
        (Object.hasOwn(route, "startWantedStars") && (!Number.isInteger(route.startWantedStars) || route.startWantedStars < 1 || route.startWantedStars > 5)) ||
        (Object.hasOwn(route, "requireWantedClear") && route.requireWantedClear !== true)) {
      fail("each route needs a next step and only supported route parameters.");
    }
  }
}

/** Position for a mission action is authoritative and belongs to exactly one
 * coordinate space. Outdoor world coordinates can never satisfy an indoor
 * action, and a visit ID from a different (or previous) room is invalid. */
export function missionActionInRange(step, anchor, player, visitId) {
  if (!step || !anchor || !player || player.pendingRespawn || player.storyFreeze ||
      (step.mode !== undefined && (!Object.values(PLAYER_MODE).includes(step.mode) || step.mode !== player.mode))) return false;
  const venue = anchor.venue;
  if (venue) {
    const visit = player.interior;
    const pos = visit?.position;
    if (!visit || !pos || typeof visitId !== "string" || visitId !== visit.visitId ||
        visit.doorId !== venue.doorId || visit.type !== venue.type ||
        player.mode !== PLAYER_MODE.ON_FOOT || player.vehicleId != null) return false;
    const expectedY = venue.elevY ?? 0;
    const actualY = pos.elevY ?? 0;
    if (![expectedY, actualY, pos.x, pos.z, venue.x, venue.z, venue.radius].every(Number.isFinite) ||
        venue.radius <= 0 || Math.abs(actualY - expectedY) > .55) return false;
    return Math.hypot(pos.x - venue.x, pos.z - venue.z) <= venue.radius;
  }
  if (player.interior || visitId != null || (step.type === "interaction" && player.vehicleId != null) ||
      ![anchor.x, anchor.z, anchor.radius, player.x, player.z].every(Number.isFinite) || anchor.radius <= 0) return false;
  return Math.hypot(player.x - anchor.x, player.z - anchor.z) <= anchor.radius;
}

export function choiceInRange(step, anchor, player, visitId) {
  return missionActionInRange(step, anchor, player, visitId);
}

// Call only after verifying the player and current active step. The runner
// owns advancement, so selection and replay cannot award or finish a step.
export function applyMissionChoice(run, step, optionId) {
  if (!run || typeof step?.id !== "string" || !SAFE_ID.test(step.id) ||
      !Number.isSafeInteger(run.stepIndex) || run.stepIndex < 0 || typeof optionId !== "string" ||
      (run.choices && Object.hasOwn(run.choices, step.id))) return false;
  const option = step.options?.find(({ id }) => id === optionId);
  if (!option) return false;
  run.choices ??= Object.create(null);
  run.choices[step.id] = option.id;
  if (option.route) run.choiceRoute = { ...option.route, stepIndex: run.stepIndex + 1 };
  run.rewardBonus = (run.rewardBonus ?? 0) + (option.route?.bonusCash ?? 0);
  return true;
}
