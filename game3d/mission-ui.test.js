import { expect, test } from "bun:test";
import { missionNoticeKey, sortMissionsForList } from "./mission-ui.js";
import { setMissionLanguage, viceKeyText } from "./vice-key-mission-i18n.js";

test("countdown and moving target snapshots do not reopen dismissed objective notices", () => {
  const run = { status: "active", stepIndex: 0, remainingSec: 42, objective: { x: 12, z: 15 } };
  const key = missionNoticeKey(run, "test", "Pick up Marta");
  expect(missionNoticeKey({ ...run, remainingSec: 41, objective: { x: 13, z: 15 } }, "test", "Pick up Marta")).toBe(key);
  expect(missionNoticeKey({ ...run }, "test", "Drop off Marta")).not.toBe(key);
  expect(missionNoticeKey({ ...run, stepIndex: 1 }, "test", "Pick up Marta")).not.toBe(key);
  expect(missionNoticeKey({ ...run, status: "failed" }, "test", "Pick up Marta")).not.toBe(key);
  expect(missionNoticeKey(run, "different-mission", "Pick up Marta")).not.toBe(key);
  expect(missionNoticeKey(null, null, "")).toBeNull();
});

test("the mission shortcut and menu heading are available in PT-BR, ES and IT", () => {
  expect(viceKeyText("Current mission", "pt")).toBe("Missão atual");
  expect(viceKeyText("Current mission", "es")).toBe("Misión actual");
  expect(viceKeyText("Missions", "pt")).toBe("Missões");
  expect(viceKeyText("Current mission", "it")).toBe("Missione attuale");
  expect(viceKeyText("Missions", "it")).toBe("Missioni");
  // Live language switch: already-translated text re-translates, and the
  // default locale follows setMissionLanguage without a refresh.
  expect(viceKeyText("Missione attuale", "en")).toBe("Current mission");
  expect(viceKeyText("Missione attuale", "pt")).toBe("Missão atual");
  setMissionLanguage("it");
  expect(viceKeyText("Missions")).toBe("Missioni");
  setMissionLanguage("en");
});

test("mission lists put available/incomplete on top and oldest completed furthest down", () => {
  // Catalog arrives in story order, Wake Up Broke first (Thiago's phone
  // screenshot, 2026-12-22: Marta's Check-In available under three
  // completed missions).
  const catalog = [
    { id: "wake_up_broke", completed: true },
    { id: "get_travis_a_car", completed: true },
    { id: "dockside_drop", completed: true },
    { id: "martas_check_in", completed: false },
  ];
  expect(sortMissionsForList(catalog, null).map(({ id }) => id)).toEqual([
    "martas_check_in", "dockside_drop", "get_travis_a_car", "wake_up_broke",
  ]);
  // Sorting never mutates the catalog other code reads by position.
  expect(catalog.map(({ id }) => id)).toEqual([
    "wake_up_broke", "get_travis_a_car", "dockside_drop", "martas_check_in",
  ]);
});

test("mission list order: active, saving payout, retryable, blocked, completed", () => {
  const catalog = [
    { id: "done_old", completed: true },
    { id: "blocked", completed: false, blocked: "Set the X pin" },
    { id: "failed_retry", completed: false },
    { id: "saving", completed: false, rewardPending: true },
    { id: "available_new", completed: false },
    { id: "current", completed: false },
    { id: "done_new", completed: true },
  ];
  const run = { missionId: "current", status: "active" };
  expect(sortMissionsForList(catalog, run).map(({ id }) => id)).toEqual([
    "current", "saving", "available_new", "failed_retry", "blocked", "done_new", "done_old",
  ]);
  // A failed run is incomplete and retryable, so it stays with the
  // available group instead of sinking with completed missions.
  const failed = { missionId: "failed_retry", status: "failed" };
  const failedOrder = sortMissionsForList(catalog, failed).map(({ id }) => id);
  expect(failedOrder.indexOf("failed_retry")).toBeLessThan(failedOrder.indexOf("blocked"));
  expect(failedOrder.indexOf("failed_retry")).toBeLessThan(failedOrder.indexOf("done_new"));
  expect(sortMissionsForList(null, null)).toEqual([]);
});
