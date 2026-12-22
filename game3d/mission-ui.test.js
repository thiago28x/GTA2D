import { expect, test } from "bun:test";
import { missionNoticeKey } from "./mission-ui.js";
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
