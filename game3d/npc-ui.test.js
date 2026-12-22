import { expect, test } from "bun:test";
import { findMeshPortraitBuilt } from "./npc-ui.js";

test("mesh portrait lookup finds street and interior NPCs by every id shape", () => {
  const streetBuilt = { id: "street" };
  const jenBuilt = { id: "jen" };
  const companionBuilt = { id: "companion" };
  const streetEntries = new Map([["ambient_7", { built: streetBuilt }]]);
  const interiorActors = [
    { actor: { id: "barber/1", npcId: null }, built: jenBuilt },
    { actor: { id: "visit/bia", npcId: "bia_lux" }, built: companionBuilt },
  ];
  const find = (id) => findMeshPortraitBuilt(id, { streetEntries, interiorActors });
  expect(find("ambient_7")).toBe(streetBuilt);
  // Interior/shop dialogue (Jen in the barber) by actor id.
  expect(find("barber/1")).toBe(jenBuilt);
  // Named NPC talked to while indoors, and the companion bubble id form.
  expect(find("bia_lux")).toBe(companionBuilt);
  expect(find("town_bia_lux")).toBe(companionBuilt);
  expect(find("nobody")).toBeNull();
  expect(find(null)).toBeNull();
  expect(findMeshPortraitBuilt("barber/1", {})).toBeNull();
});
