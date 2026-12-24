import { expect, test } from "bun:test";
import source from "../data/missions/story-workshop.json" with {type:"json"};
import { materializeWorkshop, addCourierOvertime } from "../shared/story-workshop.js";
import { resolveMissionNpc } from "../shared/npc-registry.js";
import { REDBAN_INTRO_LINES, WORKER_LOAD_LINE } from "../shared/dockside-mission.js";
import { viceKeyText } from "./vice-key-mission-i18n.js";

test("each authored mission action has at most one compact localizable NPC line", () => {
  const interactions = addCourierOvertime(materializeWorkshop(source))
    .flatMap(m => m.steps.map(s => s.interaction).filter(Boolean));
  expect(interactions.length).toBeGreaterThan(0);
  for (const { npcId, line } of interactions) {
    if (npcId) expect(resolveMissionNpc({npcId})).toBeTruthy();
    if (!line) continue;
    expect(line.length).toBeLessThanOrEqual(140);
    expect(line).not.toMatch(/[\r\n]/);
    for (const locale of ["pt","es","it"]) {
      expect(viceKeyText(line, locale), locale + ": " + line).not.toBe(line);
    }
  }
});

test("Dockside keeps one introduction box and one worker line in every language", () => {
  expect(REDBAN_INTRO_LINES).toHaveLength(1);
  for (const line of [REDBAN_INTRO_LINES[0].line, WORKER_LOAD_LINE]) {
    expect(line.length).toBeLessThanOrEqual(140);
    for (const locale of ["pt","es","it"]) expect(viceKeyText(line, locale)).not.toBe(line);
  }
});

test("new parking requirements localize the actual model name", () => {
  expect(viceKeyText("Car required","pt")).toBe("Carro necessário");
  expect(viceKeyText("Caminbro required","es")).toBe("Se requiere Caminbro");
  expect(viceKeyText("Caminbro required","it")).toBe("Serve Caminbro");
});
