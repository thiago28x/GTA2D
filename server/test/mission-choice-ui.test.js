import { describe, expect, test } from "bun:test";
import { visibleMissionChoice } from "../../game3d/mission-choice-ui.js";

const choice = {
  kind: "choice", stepId: "flyer", label: "What do you do with the flyer?",
  x: 10, z: 20, radius: 5, mode: "foot",
  options: [{ id: "keep", label: "Keep the flyer" }, { id: "tear", label: "Tear up the flyer" }],
};
const run = { status: "active", missionId: "parole_check", stepIndex: 1, objective: choice };
const player = { x: 13, z: 24 };

describe("mission choice visibility", () => {
  test("shows only an active, actionable prompt within the accepted radius", () => {
    expect(visibleMissionChoice(run, player)).toBe(choice);
    expect(visibleMissionChoice(run, { x: 13, z: 24.1 })).toBeNull();
    expect(visibleMissionChoice({ ...run, status: "succeeded" }, player)).toBeNull();
    expect(visibleMissionChoice({ ...run, objective: { ...choice, kind: "reach_zone" } }, player)).toBeNull();
    expect(visibleMissionChoice(run, { x: NaN, z: 20 })).toBeNull();
  });

  test("checks movement mode and the current vehicle position", () => {
    const inCar = { ...player, isInVehicle: true, vehicle: { x: 10, z: 20 } };
    expect(visibleMissionChoice(run, inCar)).toBeNull();
    expect(visibleMissionChoice(run, { ...player, isSwimming: true })).toBeNull();
    const fromCar = { ...choice, mode: "vehicle" };
    expect(visibleMissionChoice({ ...run, objective: fromCar }, { ...inCar, x: 100, z: 200 })).toBe(fromCar);
    expect(visibleMissionChoice({ ...run, objective: fromCar }, { ...inCar, vehicle: { x: 100, z: 200 } })).toBeNull();
  });

  test("neither missing nor duplicate option IDs can create a prompt", () => {
    expect(visibleMissionChoice({ ...run, objective: { ...choice, options: [choice.options[0]] } }, player)).toBeNull();
    expect(visibleMissionChoice({ ...run, objective: { ...choice, options: [choice.options[0], choice.options[0]] } }, player)).toBeNull();
  });
});
