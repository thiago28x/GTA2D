import { expect, test } from "bun:test";
import { createRoomDockside } from "../../shared/room-dockside.js";
import { getMissionState, stepMission } from "../../shared/missions.js";
import { createReactionQueue, deliveryChatter } from "../../shared/mission-chatter.js";
import { materializeWorkshop, validateWorkshop } from "../../shared/story-workshop.js";
import { DOCKSIDE_CAR_ID, DOCKSIDE_MISSION } from "../../shared/dockside-playtest.js";
import { DOCKSIDE_WAVES } from "../../shared/dockside-chase.js";
import { presentObjective } from "../../shared/mission-presentation.js";
import story from "../../data/missions/story-workshop.json" with { type: "json" };

test("a surprise is disclosed on actual combat transitions without changing the delivery target", () => {
  const van = { netId: 7, modelId: DOCKSIDE_CAR_ID, x: 0, z: 0, heading: 0, speed: 0 };
  const player = { vehicleId: van.netId };
  const vehicles = new Map([[van.netId, van]]);
  const room = createRoomDockside({ vehicles: { vehicles, get: id => vehicles.get(id) } });
  const mission = materializeWorkshop(story).find(m => m.id === DOCKSIDE_MISSION);
  const stepIndex = mission.steps.findIndex(step => step.modifiers?.docksideStage === "delivery");
  const step = mission.steps[stepIndex];
  step.label = "Deliver the parcel";
  step.presentation = { disclosure: "surprise", objectives: { combat: "Escape", safe: "Park", lull: "Drive" } };
  const target = { x: 0, z: 500, radius: 4 };
  const run = { mission, stepIndex, status: "active", elapsed: 0 };
  const runner = { run, anchors: { [step.anchor]: target } };
  const tick = () => stepMission(runner, player, .01, { stepDockside: room.step });
  const objective = () => getMissionState(runner).objective;
  tick();
  expect(objective().label).toBe(step.label);
  // Reaching a threshold without a usable spawn must not give away the attack.
  const chase = run.docksideChase;
  chase.distance = DOCKSIDE_WAVES[0].traveled;
  tick();
  expect(objective().label).toBe(step.label);
  chase.nextSpawn = 0;
  van.z = target.z - 10;
  expect(tick()).toBe(true);
  expect(objective()).toMatchObject({ ...target, label: "Escape" });
  expect(tick()).toBe(false);
  delete run.chaseView; // Reconnecting before the next pose update.
  expect(objective().label).toBe("Escape");
  for (const rider of chase.bikers) rider.escaped = true;
  expect(tick()).toBe(true);
  expect(objective().label).toBe("Drive");
  chase.nextSpawn = 0;
  expect(tick()).toBe(true);
  expect(objective().label).toBe("Escape");
  for (const rider of chase.bikers) rider.escaped = true;
  expect(tick()).toBe(true);
  expect(objective()).toMatchObject({ ...target, label: "Park" });
  expect(run.stepIndex).toBe(stepIndex);
});

test("authoring checks supported events, resolves tokens and drops stale or muted speech", () => {
  const draft = structuredClone(story);
  const job = draft.missions.find(m => m.id === DOCKSIDE_MISSION);
  const step = job.steps.find(s => s.modifiers?.docksideStage === "delivery");
  step.presentation = {
    disclosure: "anticipated", objectives: { anticipated: "Watch your mirrors" },
    sms: { combat: "Keep the ${car} moving" }, chatter: { ride: [], first: ["Travis · Go!"] },
  };
  const saved = materializeWorkshop(validateWorkshop(draft)).find(m => m.id === job.id).steps.find(s => s.id === step.id);
  expect(presentObjective(saved, {}).label).toBe("Watch your mirrors");
  expect(presentObjective(saved, {}).eventSms).toBeUndefined();
  const view = presentObjective(saved, { docksideChase: { phase: "chasing", wave: 1 } });
  expect(view.eventSms).toMatch(/^Keep the [^$]+ moving$/);
  const queue = createReactionQueue(deliveryChatter, view.chatter, () => 0);
  queue.cue("ride", 0);
  expect(queue.take(0)).toBeUndefined();
  queue.cue("demand", 1);
  queue.cue("first", 1);
  expect(queue.take(1).text).toBe("Travis · Go!");
  queue.cue("first", 6);
  expect(queue.take(6)).toBeUndefined();
  queue.cue("miss", 7);
  queue.interrupt();
  expect(queue.take(8)).toBeUndefined();
  step.presentation.chatter.nonexistent = ["No"];
  expect(() => validateWorkshop(draft)).toThrow();
  const timed = { label: "Go", modifiers: { timeLimitSec: 60 }, presentation: { objectives: { lowTime: "Hurry!" } } };
  expect(presentObjective(timed, { elapsed: 47 }).label).toBe("Go");
  expect(presentObjective(timed, { elapsed: 48 }).label).toBe("Hurry!");
});
