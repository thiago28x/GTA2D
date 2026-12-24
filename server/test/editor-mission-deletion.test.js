import { expect, test } from "bun:test";
import { storyDeletionImpacts, storyDeletionPrompt } from "../../game3d/editor-mission-deletion.js";

const trailer = { id: "vk-lot-15", name: "Oyster Mill Trailer", assetType: "house:randomAny" };
const bait = { id: "vk-lot-198", name: "Sundial Bait & Ice", assetType: "house:baitShop" };
const hotel = { id: "laurel-inn", name: "Laurel Bay Art Deco Hotel", assetType: "house:hillHotel" };
const depot = { id: "vk-taxi-depot", name: "Vice Key Taxi Depot", assetType: "house:taxiDepot", category: "flat" };
const marina = { id: "new-marina-id", name: "Redban Marina", assetType: "house:redban" };
const diner = { id: "shoreline-diner", name: "Seagrape Diner", assetType: "house:diner" };
const normal = { ...bait, id: "ordinary-shop" };
const make = (storyAnchors = {}) => ({ regionId: "vice-key-1", objects: [trailer, bait, hotel, depot, marina, diner, normal], storyAnchors });
const titles = impact => impact.missions.map(m => m.title);

test("a wrong-model safehouse still warns about Pay Redban and a saved pin cannot substitute", () => {
  const [impact] = storyDeletionImpacts(make({ "vicekey.owned_trailer": { x: 20, z: 56 } }), [trailer]);
  expect(titles(impact)).toEqual(["Pay Redban"]);
  expect(impact.missions[0].roles).toContain("safehouse deed reward");
  expect(storyDeletionPrompt([impact], "Delete the selected objects")).toContain("A saved pin does not replace it.");
});

test("shared buildings list missions and choice branches; Dockside pin stays in use", () => {
  const found = storyDeletionImpacts(
    make({ "dockside.drop": { x: 20, z: 56 } }), [bait, hotel, marina, diner]);
  const [shop, inn, pier, restaurant] = [bait, hotel, marina, diner].map(o => found.find(i => i.building.id === o.id));
  expect(titles(shop)).toContain("Dockside Drop");
  expect(titles(shop)).toContain("Pay Redban");
  expect(titles(shop).filter(title => title.includes("Courier Overtime"))).toHaveLength(2);
  expect(shop.effect).toContain("saved delivery pin stays in use");
  expect(shop.effect).toContain("Indoor mission actions require the actual venue");
  expect(inn.missions.find(m => m.title === "Pay Redban").roles.some(role => /skim|hotel/i.test(role))).toBe(true);
  expect(titles(pier)).toContain("Wake Up Broke");
  expect(titles(pier)).toContain("Dockside Drop");
  expect(titles(pier)).toContain("Leave Vice Key");
  expect(titles(restaurant)).toContain("Taxi: Diner Shift");
});

test("taxi depot links all authored fares despite its flat category; ordinary lots never prompt", () => {
  const [impact] = storyDeletionImpacts(make(), [depot, normal, { ...bait, deleted: true }]);
  expect(impact.building).toBe(depot);
  expect(impact.missions.filter(m => m.title.startsWith("Taxi:"))).toHaveLength(3);
  expect(storyDeletionImpacts(make(), [normal])).toEqual([]);
  expect(storyDeletionImpacts({ ...make(), regionId: "mangrove-bay-2" }, [bait])).toEqual([]);
  expect(storyDeletionPrompt([], "Clear all objects")).toBe("");
});
