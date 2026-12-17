import { expect, test } from "bun:test";
import { applyMissionChoice, choiceInRange, validateChoiceStep } from "./mission-choice.js";

const selection = {
  id: "delivery_route", type: "choice", mode: "foot",
  options: [
    { id: "clean", label: "Straight delivery" },
    { id: "alternate", label: "Alternate destination", route: {
      anchor: "MARTA_HOTEL", bonusCash: 500, startWantedStars: 2, requireWantedClear: true,
    } },
  ],
};

test("choice validates two to four uniquely named options, with bounded route fields and a next step", () => {
  expect(() => validateChoiceStep(selection, true)).not.toThrow();
  expect(() => validateChoiceStep(selection, false)).toThrow();
  expect(() => validateChoiceStep({ ...selection, options: [selection.options[0], {
    id: "say_nothing", label: "Say nothing",
  }] }, false)).not.toThrow();

  for (const options of [
    [],
    Array.from({ length: 5 }, (_, i) => ({ id: "choice_" + i, label: "Option" })),
    [selection.options[0], { id: "clean", label: "Duplicate" }],
    [selection.options[0], { id: "__proto__", label: "Invalid" }],
    [selection.options[0], { id: "bad", label: "   " }],
    [selection.options[0], { id: "bad", label: "x".repeat(161) }],
    [selection.options[0], { id: "bad", label: "Invalid", badge: true }],
    ...[
      null, [], {}, { anchor: "../BAD" }, { bonusCash: -1 }, { bonusCash: 5001 }, { bonusCash: 0.5 },
      { startWantedStars: 0 }, { startWantedStars: 6 }, { requireWantedClear: false }, { unexpected: true },
    ].map((route) => [selection.options[0], { id: "bad", label: "Invalid route", route }]),
  ]) {
    expect(() => validateChoiceStep({ ...selection, options }, true)).toThrow();
  }
});

test("choices require finite, authoritative position and required player mode", () => {
  const anchor = { x: 10, z: 20, radius: 5 };
  const player = { x: 13, z: 24, mode: "foot" };
  expect(choiceInRange(selection, anchor, player)).toBe(true);
  expect(choiceInRange(selection, anchor, { ...player, z: 24.001 })).toBe(false);
  expect(choiceInRange(selection, anchor, { ...player, mode: "vehicle" })).toBe(false);
  expect(choiceInRange(selection, anchor, { ...player, interior: {} })).toBe(false);
  expect(choiceInRange(selection, anchor, { ...player, x: Infinity })).toBe(false);
  expect(choiceInRange(selection, { ...anchor, radius: 0 }, player)).toBe(false);
  expect(choiceInRange(selection, null, player)).toBe(false);
  expect(choiceInRange({ id: "any" }, anchor, player)).toBe(true);
});

test("selection pins only the next step's route, updates the bonus once and never advances", () => {
  const run = { stepIndex: 2, rewardBonus: 100 };
  expect(applyMissionChoice(run, selection, "missing")).toBe(false);
  expect(run).toEqual({ stepIndex: 2, rewardBonus: 100 });
  expect(applyMissionChoice(run, selection, "alternate")).toBe(true);
  expect(run.stepIndex).toBe(2);
  expect(run.choices.delivery_route).toBe("alternate");
  expect(run.choiceRoute).toEqual({ ...selection.options[1].route, stepIndex: 3 });
  expect(run.rewardBonus).toBe(600);
  expect(applyMissionChoice(run, selection, "clean")).toBe(false);
  expect(run.choices.delivery_route).toBe("alternate");
  expect(run.rewardBonus).toBe(600);

  const cleanRun = { stepIndex: 0 };
  expect(applyMissionChoice(cleanRun, selection, "clean")).toBe(true);
  expect(cleanRun.choices.delivery_route).toBe("clean");
  expect(cleanRun.rewardBonus).toBe(0);
  expect(cleanRun.choiceRoute).toBeUndefined();
});
